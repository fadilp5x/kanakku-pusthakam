import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildDailySiteLog,
  buildWorkerPassbook,
  calculateSiteTotals,
  calculateWorkerSummary,
  computeEarnedAmount,
  createExpenseRecord,
  createPaymentRecord,
  deleteWorkerPermanently,
  formatINR,
  generateExcelSafeCSV,
  getLocalDateString,
  parseBackupPayload,
  setWorkerActiveState,
  shiftLocalDate,
  updateAttendanceExtra,
  updateWorkerProfile,
  upsertAttendance,
} from './accounting';
import { createSampleLedgerState } from './sampleData';
import type { AttendanceRecord, PaymentRecord, Worker } from '../types/ledger';

test('formatINR formats Indian Rupee grouping as whole integers', () => {
  assert.equal(formatINR(112000), '₹1,12,000');
  assert.equal(formatINR(0), '₹0');
  assert.equal(formatINR(999.6), '₹1,000');
  assert.equal(formatINR(-500), '-₹500');
});

test('getLocalDateString uses local calendar components without UTC shift', () => {
  // 12:15 AM local time on Dec 3, 2026
  const earlyMorning = new Date(2026, 11, 3, 0, 15, 0);
  assert.equal(getLocalDateString(earlyMorning), '2026-12-03');
  assert.equal(shiftLocalDate('2026-12-03', -3), '2026-11-30');
  assert.equal(shiftLocalDate('2026-12-31', 1), '2027-01-01');
});

test('whole integer earned amount calculation with FULL, HALF, ABSENT, and +OT', () => {
  assert.equal(computeEarnedAmount('FULL', 1000, 0), 1000);
  assert.equal(computeEarnedAmount('HALF', 950, 0), 475);
  assert.equal(computeEarnedAmount('HALF', 751, 0), 376); // Math.round(375.5) = 376
  assert.equal(computeEarnedAmount('FULL', 1000, 250), 1250);
  assert.equal(computeEarnedAmount('ABSENT', 1000, 300), 0); // ABSENT always 0
});

test('wage snapshot immutability: editing dailyWage never alters past attendance records', () => {
  const worker: Worker = {
    id: 'w1',
    name: 'Raju M.',
    role: 'Mason',
    dailyWage: 1000,
    isActive: true,
    createdAt: '2026-12-01',
  };

  let attendance: AttendanceRecord[] = [];
  attendance = upsertAttendance(attendance, worker, '2026-12-01', 'FULL');
  assert.equal(attendance[0].wageSnapshot, 1000);
  assert.equal(attendance[0].earnedAmount, 1000);

  // Edit worker's daily wage to 1200 later
  const updatedWorkers = updateWorkerProfile([worker], 'w1', {
    name: 'Raju M.',
    role: 'Head Mason',
    dailyWage: 1200,
  });
  const updatedWorker = updatedWorkers[0];

  // Mark new day with new wage
  attendance = upsertAttendance(attendance, updatedWorker, '2026-12-02', 'FULL');

  const dec1 = attendance.find((a) => a.date === '2026-12-01')!;
  const dec2 = attendance.find((a) => a.date === '2026-12-02')!;

  assert.equal(dec1.wageSnapshot, 1000);
  assert.equal(dec1.earnedAmount, 1000);
  assert.equal(dec2.wageSnapshot, 1200);
  assert.equal(dec2.earnedAmount, 1200);

  // Changing historical Dec 1 from FULL to HALF uses Dec 1's snapshot (1000), not 1200
  attendance = upsertAttendance(attendance, updatedWorker, '2026-12-01', 'HALF');
  const dec1After = attendance.find((a) => a.date === '2026-12-01')!;
  assert.equal(dec1After.wageSnapshot, 1000);
  assert.equal(dec1After.earnedAmount, 500);
});

test('duplicate prevention & 4-state UNMARKED toggle + overtime updates', () => {
  const worker: Worker = {
    id: 'w1',
    name: 'Suresh',
    role: 'Helper',
    dailyWage: 800,
    isActive: true,
    createdAt: '2026-12-01',
  };

  let attendance: AttendanceRecord[] = [];
  attendance = upsertAttendance(attendance, worker, '2026-12-03', 'FULL');
  attendance = upsertAttendance(attendance, worker, '2026-12-03', 'HALF');
  assert.equal(attendance.length, 1);
  assert.equal(attendance[0].status, 'HALF');
  assert.equal(attendance[0].earnedAmount, 400);

  // Add +OT of 150
  attendance = updateAttendanceExtra(attendance, 'w1', '2026-12-03', 150);
  assert.equal(attendance[0].extraAmount, 150);
  assert.equal(attendance[0].earnedAmount, 550);

  // Reset to UNMARKED deletes record cleanly
  attendance = upsertAttendance(attendance, worker, '2026-12-03', 'UNMARKED');
  assert.equal(attendance.length, 0);
});

test('site-wide totals never net one worker advance against another worker pending due, and include inactive workers', () => {
  const workers: Worker[] = [
    { id: 'w1', name: 'Active Due', role: 'Mason', dailyWage: 1000, isActive: true, createdAt: '2026-12-01' },
    { id: 'w2', name: 'Active Adv', role: 'Helper', dailyWage: 800, isActive: true, createdAt: '2026-12-01' },
    { id: 'w3', name: 'Inactive Due', role: 'Painter', dailyWage: 900, isActive: true, createdAt: '2026-12-01' },
  ];

  // Deactivate w3 after working
  const updatedWorkers = setWorkerActiveState(workers, 'w3', false);

  const attendance: AttendanceRecord[] = [
    { id: 'w1_2026-12-01', workerId: 'w1', date: '2026-12-01', status: 'FULL', wageSnapshot: 1000, extraAmount: 0, earnedAmount: 1000 },
    { id: 'w2_2026-12-01', workerId: 'w2', date: '2026-12-01', status: 'FULL', wageSnapshot: 800, extraAmount: 0, earnedAmount: 800 },
    { id: 'w3_2026-12-01', workerId: 'w3', date: '2026-12-01', status: 'FULL', wageSnapshot: 900, extraAmount: 0, earnedAmount: 900 },
  ];

  const payments: PaymentRecord[] = [
    createPaymentRecord({ id: 'p1', workerId: 'w2', date: '2026-12-02', amount: 2000, method: 'CASH' })!,
  ];

  // w1 balance: +1000 Due
  // w2 balance: 800 - 2000 = -1200 Advance
  // w3 (inactive) balance: +900 Due
  const totals = calculateSiteTotals(updatedWorkers, attendance, payments, '2026-12', '2026-12-03');
  assert.equal(totals.totalPendingWages, 1900); // 1000 + 900 (NOT 1900 - 1200!)
  assert.equal(totals.totalAdvancesOut, 1200);
  assert.equal(totals.paidThisMonth, 2000);
  assert.equal(totals.activeWorkerCount, 2);
  assert.equal(totals.unmarkedTodayCount, 2);
});

test('passbook builds accurate running balance chronologically', () => {
  const attendance: AttendanceRecord[] = [
    { id: 'w1_2026-12-01', workerId: 'w1', date: '2026-12-01', status: 'FULL', wageSnapshot: 1000, extraAmount: 0, earnedAmount: 1000 },
    { id: 'w1_2026-12-02', workerId: 'w1', date: '2026-12-02', status: 'HALF', wageSnapshot: 1000, extraAmount: 100, earnedAmount: 600 },
  ];
  const payments: PaymentRecord[] = [
    { id: 'p1', workerId: 'w1', date: '2026-12-01', amount: 400, method: 'CASH', createdAt: 1000 },
    { id: 'p2', workerId: 'w1', date: '2026-12-02', amount: 1500, method: 'UPI', createdAt: 2000 },
  ];

  const asc = buildWorkerPassbook('w1', attendance, payments, 'ASC');
  assert.equal(asc.length, 4);
  assert.equal(asc[0].runningBalance, 1000); // Dec 1 att +1000
  assert.equal(asc[1].runningBalance, 600);  // Dec 1 pay -400
  assert.equal(asc[2].runningBalance, 1200); // Dec 2 att +600
  assert.equal(asc[3].runningBalance, -300); // Dec 2 pay -1500 (₹300 Adv)
});

test('Excel-safe CSV prepends UTF-8 BOM, double-quotes every field, and uses raw numbers without ₹ or commas', () => {
  const sample = createSampleLedgerState('2026-12-03');
  const csv = generateExcelSafeCSV(sample.workers, sample.attendance, sample.payments, '2026-12');

  assert.equal(csv.startsWith('\uFEFF'), true);
  assert.equal(csv.includes('₹'), false);
  const lines = csv.slice(1).split('\r\n');
  assert.ok(lines[0].startsWith('"Date"'));
  const summaryHeaderIdx = lines.findIndex((l) => l.includes('"MONTHLY & OVERALL SUMMARY"'));
  assert.ok(summaryHeaderIdx > 0);

  // Verify numeric cells in summary have no commas or currency signs
  const rajuRow = lines.find((l) => l.startsWith('"Raju M."'))!;
  assert.ok(rajuRow);
  const cols = rajuRow.split('","').map((c) => c.replace(/^"|"$/g, ''));
  // Daily wage column (index 3) should be raw "1000", not "1,000" or "₹1,000"
  assert.equal(cols[3], '1000');
  // Pending balance column (index 10) for Raju: earned 4700 - paid 2000 = 2700
  assert.equal(cols[10], '2700');
});

test('backup payload serialization & validation round-trip', () => {
  const sample = createSampleLedgerState('2026-12-03');
  const raw = JSON.stringify({
    version: 1,
    exportedAt: new Date().toISOString(),
    app: 'SiteKhata',
    data: sample,
  });
  const restored = parseBackupPayload(raw);
  assert.equal(restored.workers.length, 8);
  assert.equal(restored.attendance.length, sample.attendance.length);
  assert.equal(restored.payments.length, sample.payments.length);

  // Verify sample data invariants: Suresh has advance (-800), Imran is settled (0)
  const sureshSummary = calculateWorkerSummary('w_suresh', restored.attendance, restored.payments);
  assert.equal(sureshSummary.status, 'ADVANCE');
  assert.equal(sureshSummary.balance, -800);

  const imranSummary = calculateWorkerSummary('w_imran', restored.attendance, restored.payments);
  assert.equal(imranSummary.status, 'SETTLED');
  assert.equal(imranSummary.balance, 0);
  assert.equal(restored.expenses.length, sample.expenses.length);
});

test('additional expenses reconcile cleanly and never alter worker balances', () => {
  const sample = createSampleLedgerState('2026-12-03');
  const beforeTotals = calculateSiteTotals(
    sample.workers,
    sample.attendance,
    sample.payments,
    '2026-12',
    '2026-12-03',
    []
  );

  const extraExp = createExpenseRecord({
    id: 'exp_test_1',
    date: '2026-12-03',
    title: 'Bricks 500 pcs',
    category: 'MATERIAL',
    amount: 3750.4, // rounds to whole integer 3750
    method: 'UPI',
    note: 'Kiln delivery',
  })!;
  assert.ok(extraExp);
  assert.equal(extraExp.amount, 3750);

  // Invalid zero/negative or blank-title expense rejected
  assert.equal(
    createExpenseRecord({
      id: 'exp_bad',
      date: '2026-12-03',
      title: '   ',
      category: 'OTHER',
      amount: 100,
      method: 'CASH',
    }),
    null
  );
  assert.equal(
    createExpenseRecord({
      id: 'exp_zero',
      date: '2026-12-03',
      title: 'Tea',
      category: 'TEA_FOOD',
      amount: 0,
      method: 'CASH',
    }),
    null
  );

  const allExpenses = [...sample.expenses, extraExp];
  const afterTotals = calculateSiteTotals(
    sample.workers,
    sample.attendance,
    sample.payments,
    '2026-12',
    '2026-12-03',
    allExpenses
  );

  // Worker pending dues & advances MUST NOT change when site expenses are added
  assert.equal(afterTotals.totalPendingWages, beforeTotals.totalPendingWages);
  assert.equal(afterTotals.totalAdvancesOut, beforeTotals.totalAdvancesOut);
  assert.equal(afterTotals.paidThisMonth, beforeTotals.paidThisMonth);

  // Expense totals reconcile exactly: sample Dec expenses (240 + 650 + 4200 + 500 = 5590) + 3750 = 9340
  assert.equal(afterTotals.expensesThisMonth, 9340);
  // Today (2026-12-03): 240 + 650 + 3750 = 4640
  assert.equal(afterTotals.todayExpensesTotal, 4640);
});

test('buildDailySiteLog orders Today -> Yesterday -> older dates and reconciles 100% with raw ledger totals', () => {
  const sample = createSampleLedgerState('2026-12-03');
  const log = buildDailySiteLog(sample.attendance, sample.payments, sample.expenses, '2026-12-03');

  assert.equal(log[0].date, '2026-12-03');
  assert.equal(log[0].heading, 'Today');
  assert.equal(log[1].date, '2026-12-02');
  assert.equal(log[1].heading, 'Yesterday');

  // Verify Today counts & math: Raju F(1000), Suresh F(800), Imran F(950), Prakash F(950), Manoj A(0), Deepak H(550), Lakshmi F(750), Ramesh unmarked
  // Worked = 6 (5 full, 1 half), Absent = 1, Wages earned = 5000, Worker payments today = 950 (Imran), Expenses today = 240 + 650 = 890
  assert.equal(log[0].workersWorkedCount, 6);
  assert.equal(log[0].fullDayCount, 5);
  assert.equal(log[0].halfDayCount, 1);
  assert.equal(log[0].absentCount, 1);
  assert.equal(log[0].wagesEarnedTotal, 5000);
  assert.equal(log[0].workerPaymentsTotal, 950);
  assert.equal(log[0].expensesTotal, 890);
  assert.equal(log[0].totalCashOut, 950 + 890);
  assert.equal(log[0].totalDayCost, 5000 + 890);

  // Global conservation check: sums across all log days MUST equal raw array sums to the exact rupee
  const rawTotalEarned = sample.attendance.reduce((s, r) => s + r.earnedAmount, 0);
  const rawTotalPaid = sample.payments.reduce((s, p) => s + p.amount, 0);
  const rawTotalExpenses = sample.expenses.reduce((s, e) => s + e.amount, 0);

  const logTotalEarned = log.reduce((s, d) => s + d.wagesEarnedTotal, 0);
  const logTotalPaid = log.reduce((s, d) => s + d.workerPaymentsTotal, 0);
  const logTotalExpenses = log.reduce((s, d) => s + d.expensesTotal, 0);

  assert.equal(logTotalEarned, rawTotalEarned);
  assert.equal(logTotalPaid, rawTotalPaid);
  assert.equal(logTotalExpenses, rawTotalExpenses);

  // CSV export includes raw expense numbers with no currency symbols
  const csv = generateExcelSafeCSV(sample.workers, sample.attendance, sample.payments, '2026-12', sample.expenses);
  assert.equal(csv.includes('ADDITIONAL SITE EXPENSES'), true);
  assert.equal(csv.includes('"4200"'), true);
  assert.equal(csv.includes('₹'), false);
});

test('deleteWorkerPermanently removes worker, attendance, and payments from all site calculations without affecting others', () => {
  const sample = createSampleLedgerState('2026-12-03');
  const beforeTotals = calculateSiteTotals(
    sample.workers,
    sample.attendance,
    sample.payments,
    '2026-12',
    '2026-12-03',
    sample.expenses
  );
  const rajuSummary = calculateWorkerSummary('w_raju', sample.attendance, sample.payments);
  const rajuDecPaid = sample.payments
    .filter((p) => p.workerId === 'w_raju' && p.date.startsWith('2026-12'))
    .reduce((s, p) => s + p.amount, 0);
  const rajuTodayEarned = sample.attendance
    .filter((a) => a.workerId === 'w_raju' && a.date === '2026-12-03')
    .reduce((s, a) => s + a.earnedAmount, 0);

  const after = deleteWorkerPermanently(sample, 'w_raju');
  assert.equal(after.workers.length, sample.workers.length - 1);
  assert.equal(after.workers.some((w) => w.id === 'w_raju'), false);
  assert.equal(after.attendance.some((r) => r.workerId === 'w_raju'), false);
  assert.equal(after.payments.some((p) => p.workerId === 'w_raju'), false);
  assert.equal(after.expenses.length, sample.expenses.length);

  const afterTotals = calculateSiteTotals(
    after.workers,
    after.attendance,
    after.payments,
    '2026-12',
    '2026-12-03',
    after.expenses
  );

  // Raju's pending due (2700), Dec payments, and Today bill (1000) are removed to the exact rupee
  assert.equal(afterTotals.totalPendingWages, beforeTotals.totalPendingWages - rajuSummary.balance);
  assert.equal(afterTotals.paidThisMonth, beforeTotals.paidThisMonth - rajuDecPaid);
  assert.equal(afterTotals.todayWageBill, beforeTotals.todayWageBill - rajuTodayEarned);
  assert.equal(afterTotals.totalAdvancesOut, beforeTotals.totalAdvancesOut);
  assert.equal(afterTotals.expensesThisMonth, beforeTotals.expensesThisMonth);

  // Deleting Suresh (advance balance -800) removes his advance cleanly without touching pending wages
  const afterSuresh = deleteWorkerPermanently(after, 'w_suresh');
  const afterSureshTotals = calculateSiteTotals(
    afterSuresh.workers,
    afterSuresh.attendance,
    afterSuresh.payments,
    '2026-12',
    '2026-12-03',
    afterSuresh.expenses
  );
  assert.equal(afterSureshTotals.totalAdvancesOut, 0);
  assert.equal(afterSureshTotals.totalPendingWages, afterTotals.totalPendingWages);
});
