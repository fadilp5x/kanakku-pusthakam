import type {
  AttendanceRecord,
  AttendanceStatus,
  BackupPayload,
  BalanceStatus,
  DailyLogEntry,
  ExpenseCategory,
  ExpenseRecord,
  LedgerState,
  MarkedAttendanceStatus,
  PassbookEntry,
  PaymentMethod,
  PaymentRecord,
  SiteTotals,
  Worker,
  WorkerSummary,
} from '../types/ledger';

/**
 * Whole-integer rupee sanitizer. Never allows NaN, Infinity, decimals, or negatives.
 */
export function toWholeRupees(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.round(value));
}

/**
 * Formats an integer rupee amount using Indian numbering (en-IN), e.g., ₹1,12,000.
 */
const inrFormatter = new Intl.NumberFormat('en-IN', {
  maximumFractionDigits: 0,
  minimumFractionDigits: 0,
});

export function formatINR(amount: number): string {
  const rounded = Math.round(Number.isFinite(amount) ? amount : 0);
  if (rounded < 0) {
    return `-₹${inrFormatter.format(Math.abs(rounded))}`;
  }
  return `₹${inrFormatter.format(rounded)}`;
}

/**
 * Local timezone YYYY-MM-DD formatter.
 * NEVER uses toISOString() so IST early-morning entries (12:00 AM - 5:30 AM) never shift to yesterday.
 */
export function getLocalDateString(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Parses a YYYY-MM-DD string into a local Date at midday (12:00) to avoid DST edge cases.
 */
export function parseLocalDate(dateStr: string): Date {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr);
  if (!match) {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), now.getDate(), 12, 0, 0, 0);
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  return new Date(year, month - 1, day, 12, 0, 0, 0);
}

/**
 * Shifts a YYYY-MM-DD local date string by deltaDays without UTC drift.
 */
export function shiftLocalDate(dateStr: string, deltaDays: number): string {
  const d = parseLocalDate(dateStr);
  d.setDate(d.getDate() + deltaDays);
  return getLocalDateString(d);
}

/**
 * Returns YYYY-MM from a YYYY-MM-DD date string.
 */
export function getYearMonth(dateStr: string): string {
  return dateStr.slice(0, 7);
}

/**
 * Shifts a YYYY-MM string by deltaMonths cleanly in local time.
 */
export function shiftYearMonth(yearMonth: string, deltaMonths: number): string {
  const match = /^(\d{4})-(\d{2})$/.exec(yearMonth);
  const now = new Date();
  const year = match ? Number(match[1]) : now.getFullYear();
  const month = match ? Number(match[2]) : now.getMonth() + 1;
  const shifted = new Date(year, month - 1 + deltaMonths, 1, 12, 0, 0, 0);
  return `${shifted.getFullYear()}-${String(shifted.getMonth() + 1).padStart(2, '0')}`;
}

/**
 * Lists all YYYY-MM-DD dates in a given YYYY-MM month, newest first (capped at maxDate if provided).
 */
export function getDatesInMonthDescending(yearMonth: string, maxDateStr?: string): string[] {
  const match = /^(\d{4})-(\d{2})$/.exec(yearMonth);
  if (!match) return [];
  const year = Number(match[1]);
  const month = Number(match[2]);
  const lastDay = new Date(year, month, 0, 12, 0, 0, 0).getDate();
  const dates: string[] = [];
  for (let day = lastDay; day >= 1; day--) {
    const dateStr = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    if (!maxDateStr || dateStr <= maxDateStr) {
      dates.push(dateStr);
    }
  }
  return dates;
}

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function formatDisplayDate(dateStr: string): string {
  const d = parseLocalDate(dateStr);
  return `${WEEKDAYS[d.getDay()]}, ${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
}

export function formatShortSheetDate(dateStr: string): string {
  const d = parseLocalDate(dateStr);
  const dd = String(d.getDate()).padStart(2, '0');
  return `${WEEKDAYS[d.getDay()]} ${dd} ${MONTHS[d.getMonth()]}`;
}

export function formatMonthLabel(yearMonth: string): string {
  const match = /^(\d{4})-(\d{2})$/.exec(yearMonth);
  if (!match) return yearMonth;
  const year = Number(match[1]);
  const monthIdx = Number(match[2]) - 1;
  return `${MONTHS[monthIdx] ?? match[2]} ${year}`;
}

/**
 * Deterministic ID for an attendance record: enforces 1 record per (workerId, date).
 */
export function makeAttendanceId(workerId: string, date: string): string {
  return `${workerId}_${date}`;
}

/**
 * Pure earned amount calculation from status, wageSnapshot, and optional overtime/extra.
 * Whole integers only.
 */
export function computeEarnedAmount(
  status: MarkedAttendanceStatus,
  wageSnapshot: number,
  extraAmount: number = 0
): number {
  const safeWage = toWholeRupees(wageSnapshot);
  const safeExtra = toWholeRupees(extraAmount);
  if (status === 'FULL') {
    return safeWage + safeExtra;
  }
  if (status === 'HALF') {
    return Math.round(safeWage / 2) + safeExtra;
  }
  return 0;
}

/**
 * Upserts or clears (UNMARKED) a single attendance record for (worker.id, date).
 * - Prevents duplicates strictly by (workerId, date).
 * - Preserves historical wageSnapshot if updating an existing record.
 * - Snapshots worker.dailyWage for new records.
 */
export function upsertAttendance(
  records: AttendanceRecord[],
  worker: Worker,
  date: string,
  status: AttendanceStatus,
  extraAmountOverride?: number
): AttendanceRecord[] {
  const recordId = makeAttendanceId(worker.id, date);
  const existing = records.find((r) => r.workerId === worker.id && r.date === date);
  const filtered = records.filter((r) => !(r.workerId === worker.id && r.date === date));

  if (status === 'UNMARKED') {
    return filtered;
  }

  const wageSnapshot =
    existing && existing.wageSnapshot > 0
      ? toWholeRupees(existing.wageSnapshot)
      : toWholeRupees(worker.dailyWage);

  const extraAmount =
    status === 'ABSENT'
      ? 0
      : extraAmountOverride !== undefined
      ? toWholeRupees(extraAmountOverride)
      : toWholeRupees(existing?.extraAmount ?? 0);

  const nextRecord: AttendanceRecord = {
    id: recordId,
    workerId: worker.id,
    date,
    status,
    wageSnapshot,
    extraAmount,
    earnedAmount: computeEarnedAmount(status, wageSnapshot, extraAmount),
  };

  return [...filtered, nextRecord];
}

/**
 * Updates only the extraAmount (+OT) on an existing marked attendance record.
 * Never alters wageSnapshot. Returns unchanged array if no marked FULL/HALF record exists.
 */
export function updateAttendanceExtra(
  records: AttendanceRecord[],
  workerId: string,
  date: string,
  extraAmount: number
): AttendanceRecord[] {
  const safeExtra = toWholeRupees(extraAmount);
  return records.map((rec) => {
    if (rec.workerId !== workerId || rec.date !== date) return rec;
    if (rec.status === 'ABSENT') return rec;
    return {
      ...rec,
      extraAmount: safeExtra,
      earnedAmount: computeEarnedAmount(rec.status, rec.wageSnapshot, safeExtra),
    };
  });
}

/**
 * Adds a payment record (positive whole integer amount required).
 */
export function createPaymentRecord(params: {
  id: string;
  workerId: string;
  date: string;
  amount: number;
  method: PaymentMethod;
  note?: string;
  createdAt?: number;
}): PaymentRecord | null {
  const cleanAmount = toWholeRupees(params.amount);
  if (cleanAmount <= 0) return null;
  const trimmedNote = params.note?.trim();
  return {
    id: params.id,
    workerId: params.workerId,
    date: params.date,
    amount: cleanAmount,
    method: params.method,
    ...(trimmedNote ? { note: trimmedNote } : {}),
    createdAt: params.createdAt ?? Date.now(),
  };
}

const VALID_EXPENSE_CATEGORIES: ReadonlySet<ExpenseCategory> = new Set([
  'MATERIAL',
  'TRANSPORT',
  'TEA_FOOD',
  'TOOLS',
  'OTHER',
]);

export function sanitizeExpenseCategory(category: unknown): ExpenseCategory {
  if (typeof category === 'string' && VALID_EXPENSE_CATEGORIES.has(category as ExpenseCategory)) {
    return category as ExpenseCategory;
  }
  return 'OTHER';
}

/**
 * Creates a validated additional site expense record (positive whole integer INR only).
 * Site expenses never alter worker wage balances.
 */
export function createExpenseRecord(params: {
  id: string;
  date: string;
  title: string;
  category: ExpenseCategory;
  amount: number;
  method: PaymentMethod;
  note?: string;
  createdAt?: number;
}): ExpenseRecord | null {
  const cleanAmount = toWholeRupees(params.amount);
  const cleanTitle = params.title.trim().slice(0, 80);
  if (cleanAmount <= 0 || cleanTitle.length === 0) return null;
  const trimmedNote = params.note?.trim().slice(0, 140);
  return {
    id: params.id,
    date: params.date,
    title: cleanTitle,
    category: sanitizeExpenseCategory(params.category),
    amount: cleanAmount,
    method: params.method === 'UPI' ? 'UPI' : 'CASH',
    ...(trimmedNote ? { note: trimmedNote } : {}),
    createdAt: params.createdAt ?? Date.now(),
  };
}

/**
 * Soft-deactivate or reactivate a worker. Never deletes past records.
 */
export function setWorkerActiveState(
  workers: Worker[],
  workerId: string,
  isActive: boolean
): Worker[] {
  return workers.map((w) => (w.id === workerId ? { ...w, isActive } : w));
}

/**
 * Permanently deletes a worker along with all of their attendance and payment records.
 * Completely removes them from every calculation (Pending Dues, Advances, Paid This Month, Sheet, Daily Log).
 * Never alters other workers or site expenses.
 */
export function deleteWorkerPermanently(
  state: LedgerState,
  workerId: string
): LedgerState {
  return {
    workers: state.workers.filter((w) => w.id !== workerId),
    attendance: state.attendance.filter((r) => r.workerId !== workerId),
    payments: state.payments.filter((p) => p.workerId !== workerId),
    expenses: state.expenses,
  };
}

/**
 * Edits worker metadata/dailyWage. Never touches past AttendanceRecord snapshots.
 */
export function updateWorkerProfile(
  workers: Worker[],
  workerId: string,
  updates: { name: string; role: string; dailyWage: number }
): Worker[] {
  return workers.map((w) =>
    w.id === workerId
      ? {
          ...w,
          name: updates.name.trim(),
          role: updates.role.trim(),
          dailyWage: toWholeRupees(updates.dailyWage),
        }
      : w
  );
}

/**
 * Computes per-worker financial summary dynamically from raw ledger records.
 */
export function calculateWorkerSummary(
  workerId: string,
  attendance: AttendanceRecord[],
  payments: PaymentRecord[]
): WorkerSummary {
  let totalEarned = 0;
  let fullDays = 0;
  let halfDays = 0;
  let absentDays = 0;
  let totalExtra = 0;

  for (const rec of attendance) {
    if (rec.workerId !== workerId) continue;
    totalEarned += toWholeRupees(rec.earnedAmount);
    totalExtra += toWholeRupees(rec.extraAmount ?? 0);
    if (rec.status === 'FULL') fullDays += 1;
    else if (rec.status === 'HALF') halfDays += 1;
    else if (rec.status === 'ABSENT') absentDays += 1;
  }

  let totalPaid = 0;
  for (const pay of payments) {
    if (pay.workerId !== workerId) continue;
    totalPaid += toWholeRupees(pay.amount);
  }

  const balance = totalEarned - totalPaid;
  const status: BalanceStatus =
    balance > 0 ? 'DUE' : balance < 0 ? 'ADVANCE' : 'SETTLED';

  return {
    workerId,
    totalEarned,
    totalPaid,
    balance,
    status,
    fullDays,
    halfDays,
    absentDays,
    totalDaysWorked: fullDays + halfDays * 0.5,
    totalExtra,
  };
}

/**
 * Computes summaries for all workers as a lookup Map.
 */
export function calculateAllWorkerSummaries(
  workers: Worker[],
  attendance: AttendanceRecord[],
  payments: PaymentRecord[]
): Map<string, WorkerSummary> {
  const map = new Map<string, WorkerSummary>();
  for (const w of workers) {
    map.set(w.id, calculateWorkerSummary(w.id, attendance, payments));
  }
  return map;
}

/**
 * Computes site-wide accounting KPIs with zero netting errors:
 * - Total Pending Wages = sum(Math.max(0, balance)) across ALL workers (active + inactive).
 * - Total Advances Out = sum(Math.abs(Math.min(0, balance))) across ALL workers.
 * - Paid This Month = sum(payment.amount) for payments in selectedYearMonth.
 */
export function calculateSiteTotals(
  workers: Worker[],
  attendance: AttendanceRecord[],
  payments: PaymentRecord[],
  selectedYearMonth: string,
  targetDateStr: string,
  expenses: ExpenseRecord[] = []
): SiteTotals {
  const summaries = calculateAllWorkerSummaries(workers, attendance, payments);

  let totalPendingWages = 0;
  let totalAdvancesOut = 0;

  for (const summary of summaries.values()) {
    if (summary.balance > 0) {
      totalPendingWages += summary.balance;
    } else if (summary.balance < 0) {
      totalAdvancesOut += Math.abs(summary.balance);
    }
  }

  let paidThisMonth = 0;
  for (const pay of payments) {
    if (pay.date.startsWith(selectedYearMonth)) {
      paidThisMonth += toWholeRupees(pay.amount);
    }
  }

  let expensesThisMonth = 0;
  let todayExpensesTotal = 0;
  for (const exp of expenses) {
    const amt = toWholeRupees(exp.amount);
    if (exp.date.startsWith(selectedYearMonth)) {
      expensesThisMonth += amt;
    }
    if (exp.date === targetDateStr) {
      todayExpensesTotal += amt;
    }
  }

  const activeWorkers = workers.filter((w) => w.isActive);
  const activeIdSet = new Set(activeWorkers.map((w) => w.id));

  let presentTodayCount = 0;
  let markedActiveCount = 0;
  let todayWageBill = 0;

  for (const rec of attendance) {
    if (rec.date !== targetDateStr) continue;
    todayWageBill += toWholeRupees(rec.earnedAmount);
    if (activeIdSet.has(rec.workerId)) {
      markedActiveCount += 1;
      if (rec.status === 'FULL' || rec.status === 'HALF') {
        presentTodayCount += 1;
      }
    }
  }

  const unmarkedTodayCount = Math.max(0, activeWorkers.length - markedActiveCount);

  return {
    totalPendingWages,
    totalAdvancesOut,
    paidThisMonth,
    expensesThisMonth,
    presentTodayCount,
    activeWorkerCount: activeWorkers.length,
    unmarkedTodayCount,
    todayWageBill,
    todayExpensesTotal,
  };
}

/**
 * Builds the reverse-chronological Daily Site Log feed (Today -> Yesterday -> earlier dates).
 * Every number is dynamically summed in exact whole integers from raw attendance, payments, and expenses.
 */
export function buildDailySiteLog(
  attendance: AttendanceRecord[],
  payments: PaymentRecord[],
  expenses: ExpenseRecord[],
  todayDateStr: string
): DailyLogEntry[] {
  const yesterdayStr = shiftLocalDate(todayDateStr, -1);
  const dateSet = new Set<string>([todayDateStr]);

  for (const rec of attendance) {
    if (rec.date) dateSet.add(rec.date);
  }
  for (const pay of payments) {
    if (pay.date) dateSet.add(pay.date);
  }
  for (const exp of expenses) {
    if (exp.date) dateSet.add(exp.date);
  }

  // Ensure Yesterday appears right after Today whenever any history exists
  if (dateSet.size > 1) {
    dateSet.add(yesterdayStr);
  }

  const sortedDates = Array.from(dateSet).sort((a, b) => (a < b ? 1 : a > b ? -1 : 0));

  return sortedDates.map((date) => {
    let workersWorkedCount = 0;
    let fullDayCount = 0;
    let halfDayCount = 0;
    let absentCount = 0;
    let wagesEarnedTotal = 0;

    for (const rec of attendance) {
      if (rec.date !== date) continue;
      wagesEarnedTotal += toWholeRupees(rec.earnedAmount);
      if (rec.status === 'FULL') {
        fullDayCount += 1;
        workersWorkedCount += 1;
      } else if (rec.status === 'HALF') {
        halfDayCount += 1;
        workersWorkedCount += 1;
      } else if (rec.status === 'ABSENT') {
        absentCount += 1;
      }
    }

    let workerPaymentsTotal = 0;
    let workerPaymentsCount = 0;
    for (const pay of payments) {
      if (pay.date !== date) continue;
      workerPaymentsTotal += toWholeRupees(pay.amount);
      workerPaymentsCount += 1;
    }

    const dayExpenses = expenses
      .filter((e) => e.date === date)
      .sort((a, b) => b.createdAt - a.createdAt);

    let expensesTotal = 0;
    for (const exp of dayExpenses) {
      expensesTotal += toWholeRupees(exp.amount);
    }

    const formatted = formatDisplayDate(date);
    const heading =
      date === todayDateStr
        ? 'Today'
        : date === yesterdayStr
        ? 'Yesterday'
        : formatted;

    return {
      date,
      heading,
      subDate: formatted,
      workersWorkedCount,
      fullDayCount,
      halfDayCount,
      absentCount,
      wagesEarnedTotal,
      workerPaymentsTotal,
      workerPaymentsCount,
      expenses: dayExpenses,
      expensesTotal,
      totalCashOut: workerPaymentsTotal + expensesTotal,
      totalDayCost: wagesEarnedTotal + expensesTotal,
    };
  });
}

/**
 * Returns total paid to a specific worker on a specific date.
 */
export function getPaidOnDate(
  workerId: string,
  date: string,
  payments: PaymentRecord[]
): number {
  let total = 0;
  for (const p of payments) {
    if (p.workerId === workerId && p.date === date) {
      total += toWholeRupees(p.amount);
    }
  }
  return total;
}

/**
 * Returns workers who should appear in the Sheet View for a given month:
 * all active workers PLUS any inactive workers who had attendance or payment in that month.
 */
export function getSheetWorkersForMonth(
  workers: Worker[],
  attendance: AttendanceRecord[],
  payments: PaymentRecord[],
  yearMonth: string
): Worker[] {
  const activeInMonthIds = new Set<string>();
  for (const rec of attendance) {
    if (rec.date.startsWith(yearMonth)) activeInMonthIds.add(rec.workerId);
  }
  for (const pay of payments) {
    if (pay.date.startsWith(yearMonth)) activeInMonthIds.add(pay.workerId);
  }

  return workers.filter((w) => w.isActive || activeInMonthIds.has(w.id));
}

/**
 * Builds chronological passbook entries with exact running balance for a worker.
 * Ordered oldest -> newest for running balance math, returned newest -> oldest for display
 * (or chronological if requested).
 */
export function buildWorkerPassbook(
  workerId: string,
  attendance: AttendanceRecord[],
  payments: PaymentRecord[],
  order: 'ASC' | 'DESC' = 'DESC'
): PassbookEntry[] {
  const raw: Omit<PassbookEntry, 'runningBalance'>[] = [];

  for (const rec of attendance) {
    if (rec.workerId !== workerId) continue;
    raw.push({
      id: `att_${rec.id}`,
      date: rec.date,
      kind: 'ATTENDANCE',
      attendanceStatus: rec.status,
      wageSnapshot: rec.wageSnapshot,
      extraAmount: rec.extraAmount ?? 0,
      earned: toWholeRupees(rec.earnedAmount),
      paid: 0,
      sortKey: 0, // Attendance sorts before payment on the same date
    });
  }

  for (const pay of payments) {
    if (pay.workerId !== workerId) continue;
    raw.push({
      id: `pay_${pay.id}`,
      date: pay.date,
      kind: 'PAYMENT',
      earned: 0,
      paid: toWholeRupees(pay.amount),
      paymentMethod: pay.method,
      paymentNote: pay.note,
      paymentId: pay.id,
      sortKey: 1000 + (pay.createdAt % 1000000000),
    });
  }

  raw.sort((a, b) => {
    if (a.date !== b.date) return a.date < b.date ? -1 : 1;
    return a.sortKey - b.sortKey;
  });

  let running = 0;
  const withRunning: PassbookEntry[] = raw.map((item) => {
    running = running + item.earned - item.paid;
    return {
      ...item,
      runningBalance: running,
    };
  });

  return order === 'DESC' ? withRunning.reverse() : withRunning;
}

/**
 * Generates clean WhatsApp-ready passbook summary text for a worker.
 */
export function generateWhatsAppSummary(
  worker: Worker,
  summary: WorkerSummary,
  recentEntries: PassbookEntry[],
  siteName: string = 'SiteKhata'
): string {
  const statusLine =
    summary.balance > 0
      ? `Pending Due: ${formatINR(summary.balance)}`
      : summary.balance < 0
      ? `Advance Paid: ${formatINR(Math.abs(summary.balance))}`
      : 'Balance: Settled (₹0)';

  const lines: string[] = [
    `*${siteName} — Worker Passbook*`,
    `Worker: ${worker.name} (${worker.role})`,
    `Daily Wage: ${formatINR(worker.dailyWage)}/day`,
    `------------------------`,
    `Days Worked: ${summary.totalDaysWorked} (${summary.fullDays} Full, ${summary.halfDays} Half)`,
    `Total Earned: ${formatINR(summary.totalEarned)}`,
    `Total Paid: ${formatINR(summary.totalPaid)}`,
    `*${statusLine}*`,
  ];

  const topRecent = recentEntries.slice(0, 7);
  if (topRecent.length > 0) {
    lines.push(`------------------------`, `Recent Entries:`);
    for (const entry of topRecent) {
      const dateLbl = formatShortSheetDate(entry.date);
      if (entry.kind === 'ATTENDANCE') {
        const otText = entry.extraAmount && entry.extraAmount > 0 ? ` +OT ${formatINR(entry.extraAmount)}` : '';
        lines.push(`${dateLbl}: ${entry.attendanceStatus}${otText} (+${formatINR(entry.earned)})`);
      } else {
        lines.push(
          `${dateLbl}: Paid ${formatINR(entry.paid)} (${entry.paymentMethod ?? 'CASH'})${
            entry.paymentNote ? ` - ${entry.paymentNote}` : ''
          }`
        );
      }
    }
  }

  return lines.join('\n');
}

function csvCell(value: string | number): string {
  const str = String(value);
  return `"${str.replace(/"/g, '""')}"`;
}

/**
 * Excel-Safe UTF-8 BOM CSV Export for a selected month (YYYY-MM).
 * - Prepends \uFEFF (UTF-8 BOM)
 * - Wraps every field in double quotes
 * - Exports raw integer numbers (no ₹ or commas inside numeric cells) so =SUM() works immediately
 * - Includes daily rows (Date x Workers) + Summary Bottom Section (Total Days, Earned, Paid, Pending Balance)
 */
export function generateExcelSafeCSV(
  workers: Worker[],
  attendance: AttendanceRecord[],
  payments: PaymentRecord[],
  yearMonth: string,
  expenses: ExpenseRecord[] = []
): string {
  const sheetWorkers = getSheetWorkersForMonth(workers, attendance, payments, yearMonth);
  const dates = getDatesInMonthDescending(yearMonth);

  const attMap = new Map<string, AttendanceRecord>();
  for (const r of attendance) {
    if (r.date.startsWith(yearMonth)) {
      attMap.set(`${r.workerId}_${r.date}`, r);
    }
  }

  const payMap = new Map<string, number>();
  for (const p of payments) {
    if (p.date.startsWith(yearMonth)) {
      const key = `${p.workerId}_${p.date}`;
      payMap.set(key, (payMap.get(key) ?? 0) + toWholeRupees(p.amount));
    }
  }

  const lines: string[] = [];

  // Header row: Date + per worker (Status, Earned INR, Paid INR)
  const headerCells: string[] = [csvCell('Date')];
  for (const w of sheetWorkers) {
    headerCells.push(csvCell(`${w.name} Status`));
    headerCells.push(csvCell(`${w.name} Earned`));
    headerCells.push(csvCell(`${w.name} Paid`));
  }
  lines.push(headerCells.join(','));

  // Daily rows
  for (const date of dates) {
    const rowCells: string[] = [csvCell(date)];
    for (const w of sheetWorkers) {
      const key = `${w.id}_${date}`;
      const rec = attMap.get(key);
      const paid = payMap.get(key) ?? 0;

      let statusCode = '';
      if (rec) {
        const base = rec.status === 'FULL' ? 'F' : rec.status === 'HALF' ? 'H' : 'A';
        statusCode = rec.extraAmount > 0 ? `${base}+OT` : base;
      }

      rowCells.push(csvCell(statusCode));
      rowCells.push(csvCell(rec ? toWholeRupees(rec.earnedAmount) : 0));
      rowCells.push(csvCell(paid));
    }
    lines.push(rowCells.join(','));
  }

  // Blank separator row + Summary section
  lines.push('');
  lines.push(
    [
      csvCell('MONTHLY & OVERALL SUMMARY'),
      csvCell('Role'),
      csvCell('Active'),
      csvCell('Daily Wage'),
      csvCell('Month Days'),
      csvCell('Month Earned'),
      csvCell('Month Paid'),
      csvCell('Total Days'),
      csvCell('Total Earned'),
      csvCell('Total Paid'),
      csvCell('Pending Balance'),
    ].join(',')
  );

  for (const w of sheetWorkers) {
    const allTime = calculateWorkerSummary(w.id, attendance, payments);
    const monthAtt = attendance.filter((r) => r.workerId === w.id && r.date.startsWith(yearMonth));
    const monthPay = payments.filter((p) => p.workerId === w.id && p.date.startsWith(yearMonth));
    const monthSummary = calculateWorkerSummary(w.id, monthAtt, monthPay);

    lines.push(
      [
        csvCell(w.name),
        csvCell(w.role),
        csvCell(w.isActive ? 'Yes' : 'Inactive'),
        csvCell(toWholeRupees(w.dailyWage)),
        csvCell(monthSummary.totalDaysWorked),
        csvCell(monthSummary.totalEarned),
        csvCell(monthSummary.totalPaid),
        csvCell(allTime.totalDaysWorked),
        csvCell(allTime.totalEarned),
        csvCell(allTime.totalPaid),
        csvCell(allTime.balance),
      ].join(',')
    );
  }

  const monthExpenses = expenses
    .filter((e) => e.date.startsWith(yearMonth))
    .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : b.createdAt - a.createdAt));

  if (monthExpenses.length > 0) {
    lines.push('');
    lines.push(
      [
        csvCell('ADDITIONAL SITE EXPENSES'),
        csvCell('Item'),
        csvCell('Category'),
        csvCell('Method'),
        csvCell('Note'),
        csvCell('Amount'),
      ].join(',')
    );
    for (const exp of monthExpenses) {
      lines.push(
        [
          csvCell(exp.date),
          csvCell(exp.title),
          csvCell(exp.category),
          csvCell(exp.method),
          csvCell(exp.note ?? ''),
          csvCell(toWholeRupees(exp.amount)),
        ].join(',')
      );
    }
  }

  return `\uFEFF${lines.join('\r\n')}`;
}

/**
 * Validates and sanitizes an imported JSON backup payload into a clean LedgerState.
 */
export function parseBackupPayload(rawJson: string): LedgerState {
  const parsed = JSON.parse(rawJson) as Partial<BackupPayload> & Partial<LedgerState>;
  const source: Partial<LedgerState> =
    parsed && typeof parsed === 'object' && parsed.data && typeof parsed.data === 'object'
      ? parsed.data
      : parsed;

  if (!source || !Array.isArray(source.workers) || !Array.isArray(source.attendance) || !Array.isArray(source.payments)) {
    throw new Error('Invalid backup format. Expected workers, attendance, and payments lists.');
  }

  const workers: Worker[] = source.workers
    .filter((w) => w && typeof w.id === 'string' && typeof w.name === 'string')
    .map((w) => ({
      id: w.id,
      name: w.name.trim().slice(0, 80),
      role: typeof w.role === 'string' ? w.role.trim().slice(0, 50) : 'Worker',
      dailyWage: toWholeRupees(Number(w.dailyWage)),
      isActive: Boolean(w.isActive),
      createdAt: typeof w.createdAt === 'string' ? w.createdAt : getLocalDateString(),
    }));

  // Deduplicate attendance by (workerId, date)
  const attByKey = new Map<string, AttendanceRecord>();
  for (const r of source.attendance) {
    if (!r || typeof r.workerId !== 'string' || typeof r.date !== 'string') continue;
    if (r.status !== 'FULL' && r.status !== 'HALF' && r.status !== 'ABSENT') continue;
    const wageSnapshot = toWholeRupees(Number(r.wageSnapshot));
    const extraAmount = r.status === 'ABSENT' ? 0 : toWholeRupees(Number(r.extraAmount ?? 0));
    const earnedAmount = computeEarnedAmount(r.status, wageSnapshot, extraAmount);
    const id = makeAttendanceId(r.workerId, r.date);
    attByKey.set(id, {
      id,
      workerId: r.workerId,
      date: r.date,
      status: r.status,
      wageSnapshot,
      extraAmount,
      earnedAmount,
    });
  }

  const payments: PaymentRecord[] = source.payments
    .filter((p) => p && typeof p.id === 'string' && typeof p.workerId === 'string' && typeof p.date === 'string')
    .map((p) => {
      const amount = toWholeRupees(Number(p.amount));
      const method: PaymentMethod = p.method === 'UPI' ? 'UPI' : 'CASH';
      const note = typeof p.note === 'string' ? p.note.trim().slice(0, 140) : undefined;
      return {
        id: p.id,
        workerId: p.workerId,
        date: p.date,
        amount,
        method,
        ...(note ? { note } : {}),
        createdAt: Number.isFinite(Number(p.createdAt)) ? Number(p.createdAt) : Date.now(),
      };
    })
    .filter((p) => p.amount > 0);

  const expenses: ExpenseRecord[] = Array.isArray(source.expenses)
    ? source.expenses
        .filter((e) => e && typeof e.id === 'string' && typeof e.date === 'string' && typeof e.title === 'string')
        .map((e) => {
          const amount = toWholeRupees(Number(e.amount));
          const title = e.title.trim().slice(0, 80);
          const method: PaymentMethod = e.method === 'UPI' ? 'UPI' : 'CASH';
          const note = typeof e.note === 'string' ? e.note.trim().slice(0, 140) : undefined;
          return {
            id: e.id,
            date: e.date,
            title,
            category: sanitizeExpenseCategory(e.category),
            amount,
            method,
            ...(note ? { note } : {}),
            createdAt: Number.isFinite(Number(e.createdAt)) ? Number(e.createdAt) : Date.now(),
          };
        })
        .filter((e) => e.amount > 0 && e.title.length > 0)
    : [];

  return {
    workers,
    attendance: Array.from(attByKey.values()),
    payments,
    expenses,
  };
}
