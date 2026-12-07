import type { AttendanceRecord, ExpenseRecord, LedgerState, PaymentRecord, Worker } from '../types/ledger';
import { computeEarnedAmount, getLocalDateString, makeAttendanceId, shiftLocalDate } from './accounting';

/**
 * Generates realistic sample data for 8 Indian construction site workers across the last 5 days:
 * - Mix of Full days, Half days, Absents, Overtime (+OT)
 * - A mid-week advance (worker ends with negative balance / Advance)
 * - Partial settlements and a fully settled worker
 * - Leaves 1 active worker UNMARKED today so the unmarked badge and quick-mark flow are immediately visible
 */
export function createSampleLedgerState(baseDateStr: string = getLocalDateString()): LedgerState {
  const d0 = baseDateStr; // Today
  const d1 = shiftLocalDate(baseDateStr, -1);
  const d2 = shiftLocalDate(baseDateStr, -2);
  const d3 = shiftLocalDate(baseDateStr, -3);
  const d4 = shiftLocalDate(baseDateStr, -4);

  const workers: Worker[] = [
    { id: 'w_raju', name: 'Raju M.', role: 'Head Mason', dailyWage: 1000, isActive: true, createdAt: d4 },
    { id: 'w_suresh', name: 'Suresh K.', role: 'Helper', dailyWage: 800, isActive: true, createdAt: d4 },
    { id: 'w_imran', name: 'Imran S.', role: 'Bar Bender', dailyWage: 950, isActive: true, createdAt: d4 },
    { id: 'w_prakash', name: 'Prakash D.', role: 'Mason', dailyWage: 950, isActive: true, createdAt: d4 },
    { id: 'w_manoj', name: 'Manoj V.', role: 'Painter', dailyWage: 900, isActive: true, createdAt: d4 },
    { id: 'w_deepak', name: 'Deepak T.', role: 'Electrician', dailyWage: 1100, isActive: true, createdAt: d4 },
    { id: 'w_lakshmi', name: 'Lakshmi N.', role: 'Helper', dailyWage: 750, isActive: true, createdAt: d4 },
    { id: 'w_ramesh', name: 'Ramesh P.', role: 'Carpenter', dailyWage: 1050, isActive: true, createdAt: d4 },
  ];

  const byId = new Map(workers.map((w) => [w.id, w]));

  const att = (
    workerId: string,
    date: string,
    status: 'FULL' | 'HALF' | 'ABSENT',
    extraAmount = 0
  ): AttendanceRecord => {
    const w = byId.get(workerId)!;
    const safeExtra = status === 'ABSENT' ? 0 : extraAmount;
    return {
      id: makeAttendanceId(workerId, date),
      workerId,
      date,
      status,
      wageSnapshot: w.dailyWage,
      extraAmount: safeExtra,
      earnedAmount: computeEarnedAmount(status, w.dailyWage, safeExtra),
    };
  };

  const attendance: AttendanceRecord[] = [
    // Raju M. (1000/day): 4 Full + 1 Half + 200 OT = 4700 earned
    att('w_raju', d4, 'FULL'),
    att('w_raju', d3, 'FULL', 200),
    att('w_raju', d2, 'FULL'),
    att('w_raju', d1, 'HALF'),
    att('w_raju', d0, 'FULL'),

    // Suresh K. (800/day): 4 Full + 1 Absent = 3200 earned -> mid-week advance of 4000 -> ₹800 Adv!
    att('w_suresh', d4, 'FULL'),
    att('w_suresh', d3, 'FULL'),
    att('w_suresh', d2, 'ABSENT'),
    att('w_suresh', d1, 'FULL'),
    att('w_suresh', d0, 'FULL'),

    // Imran S. (950/day): 3 Full + 1 Half + 1 Absent = 3325 earned -> paid 3325 -> Settled!
    att('w_imran', d4, 'FULL'),
    att('w_imran', d3, 'HALF'),
    att('w_imran', d2, 'FULL'),
    att('w_imran', d1, 'ABSENT'),
    att('w_imran', d0, 'FULL'),

    // Prakash D. (950/day): 4 Full + 1 Full = 4750 earned -> partial settlement 2000 -> 2750 Due
    att('w_prakash', d4, 'FULL'),
    att('w_prakash', d3, 'FULL'),
    att('w_prakash', d2, 'FULL'),
    att('w_prakash', d1, 'FULL'),
    att('w_prakash', d0, 'FULL'),

    // Manoj V. (900/day): 3 Full + 1 Half + 1 Absent (today) = 3150 earned -> paid 1500 -> 1650 Due
    att('w_manoj', d4, 'FULL'),
    att('w_manoj', d3, 'FULL'),
    att('w_manoj', d2, 'HALF'),
    att('w_manoj', d1, 'FULL'),
    att('w_manoj', d0, 'ABSENT'),

    // Deepak T. (1100/day): 4 Full + 1 Half (today) = 4950 earned -> paid 2200 -> 2750 Due
    att('w_deepak', d4, 'FULL'),
    att('w_deepak', d3, 'FULL'),
    att('w_deepak', d2, 'FULL'),
    att('w_deepak', d1, 'FULL'),
    att('w_deepak', d0, 'HALF'),

    // Lakshmi N. (750/day): 4 Full + 1 Full (today) = 3750 earned -> paid 1500 -> 2250 Due
    att('w_lakshmi', d4, 'FULL'),
    att('w_lakshmi', d3, 'FULL'),
    att('w_lakshmi', d2, 'FULL'),
    att('w_lakshmi', d1, 'FULL'),
    att('w_lakshmi', d0, 'FULL'),

    // Ramesh P. (1050/day): 4 days past, UNMARKED today (d0) to show Unmarked state!
    att('w_ramesh', d4, 'FULL'),
    att('w_ramesh', d3, 'ABSENT'),
    att('w_ramesh', d2, 'FULL'),
    att('w_ramesh', d1, 'FULL'),
  ];

  const baseTs = Date.now() - 86400000 * 4;
  const payments: PaymentRecord[] = [
    {
      id: 'pay_raju_1',
      workerId: 'w_raju',
      date: d2,
      amount: 2000,
      method: 'UPI',
      note: 'Mid-week settlement',
      createdAt: baseTs + 1000,
    },
    {
      id: 'pay_suresh_adv',
      workerId: 'w_suresh',
      date: d2,
      amount: 4000,
      method: 'CASH',
      note: 'Family medical advance',
      createdAt: baseTs + 2000,
    },
    {
      id: 'pay_imran_1',
      workerId: 'w_imran',
      date: d2,
      amount: 2375,
      method: 'UPI',
      note: 'Partial wage payout',
      createdAt: baseTs + 3000,
    },
    {
      id: 'pay_imran_2',
      workerId: 'w_imran',
      date: d0,
      amount: 950,
      method: 'CASH',
      note: 'Today daily payout',
      createdAt: baseTs + 4000,
    },
    {
      id: 'pay_prakash_1',
      workerId: 'w_prakash',
      date: d1,
      amount: 2000,
      method: 'CASH',
      note: 'Partial settlement',
      createdAt: baseTs + 5000,
    },
    {
      id: 'pay_manoj_1',
      workerId: 'w_manoj',
      date: d1,
      amount: 1500,
      method: 'UPI',
      note: 'Weekly kharcha',
      createdAt: baseTs + 6000,
    },
    {
      id: 'pay_deepak_1',
      workerId: 'w_deepak',
      date: d1,
      amount: 2200,
      method: 'UPI',
      note: 'Two days payout',
      createdAt: baseTs + 7000,
    },
    {
      id: 'pay_lakshmi_1',
      workerId: 'w_lakshmi',
      date: d1,
      amount: 1500,
      method: 'CASH',
      note: 'Cash payout',
      createdAt: baseTs + 8000,
    },
    {
      id: 'pay_ramesh_1',
      workerId: 'w_ramesh',
      date: d1,
      amount: 1050,
      method: 'CASH',
      note: '1 day advance payout',
      createdAt: baseTs + 9000,
    },
  ];

  const expenses: ExpenseRecord[] = [
    {
      id: 'exp_today_tea',
      date: d0,
      title: 'Tea & Snacks for site',
      category: 'TEA_FOOD',
      amount: 240,
      method: 'CASH',
      note: 'Morning & afternoon chai',
      createdAt: baseTs + 40000,
    },
    {
      id: 'exp_today_wire',
      date: d0,
      title: 'Binding wire & nails',
      category: 'MATERIAL',
      amount: 650,
      method: 'CASH',
      note: 'Local hardware store',
      createdAt: baseTs + 35000,
    },
    {
      id: 'exp_yest_cement',
      date: d1,
      title: 'Cement 10 bags + Auto',
      category: 'MATERIAL',
      amount: 4200,
      method: 'UPI',
      note: 'Shree Balaji Traders',
      createdAt: baseTs + 25000,
    },
    {
      id: 'exp_d2_tempo',
      date: d2,
      title: 'Sand tempo unloading',
      category: 'TRANSPORT',
      amount: 500,
      method: 'CASH',
      createdAt: baseTs + 15000,
    },
  ];

  return { workers, attendance, payments, expenses };
}
