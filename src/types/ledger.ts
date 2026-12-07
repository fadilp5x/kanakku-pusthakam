export type MarkedAttendanceStatus = 'FULL' | 'HALF' | 'ABSENT';
export type AttendanceStatus = 'UNMARKED' | MarkedAttendanceStatus;
export type PaymentMethod = 'CASH' | 'UPI';
export type ExpenseCategory = 'MATERIAL' | 'TRANSPORT' | 'TEA_FOOD' | 'TOOLS' | 'OTHER';

export interface Worker {
  id: string;
  name: string;
  role: string;
  dailyWage: number;
  isActive: boolean;
  createdAt: string;
}

export interface AttendanceRecord {
  id: string;
  workerId: string;
  date: string; // YYYY-MM-DD (local timezone)
  status: MarkedAttendanceStatus;
  wageSnapshot: number;
  extraAmount: number;
  earnedAmount: number;
}

export interface PaymentRecord {
  id: string;
  workerId: string;
  date: string; // YYYY-MM-DD (local timezone)
  amount: number;
  method: PaymentMethod;
  note?: string;
  createdAt: number;
}

export interface ExpenseRecord {
  id: string;
  date: string; // YYYY-MM-DD (local timezone)
  title: string;
  category: ExpenseCategory;
  amount: number; // positive whole integer INR
  method: PaymentMethod;
  note?: string;
  createdAt: number;
}

export interface LedgerState {
  workers: Worker[];
  attendance: AttendanceRecord[];
  payments: PaymentRecord[];
  expenses: ExpenseRecord[];
}

export interface SiteSettings {
  pinEnabled: boolean;
  pinCode: string; // 4-digit string when enabled
  siteName: string;
}

export type BalanceStatus = 'DUE' | 'SETTLED' | 'ADVANCE';

export interface WorkerSummary {
  workerId: string;
  totalEarned: number;
  totalPaid: number;
  balance: number; // totalEarned - totalPaid (>0 Due, 0 Settled, <0 Advance)
  status: BalanceStatus;
  fullDays: number;
  halfDays: number;
  absentDays: number;
  totalDaysWorked: number; // fullDays + halfDays * 0.5
  totalExtra: number;
}

export interface SiteTotals {
  totalPendingWages: number; // sum of Math.max(0, balance) across ALL workers
  totalAdvancesOut: number; // sum of Math.abs(Math.min(0, balance)) across ALL workers
  paidThisMonth: number;
  expensesThisMonth: number;
  presentTodayCount: number;
  activeWorkerCount: number;
  unmarkedTodayCount: number;
  todayWageBill: number;
  todayExpensesTotal: number;
}

export interface DailyLogEntry {
  date: string; // YYYY-MM-DD
  heading: string; // "Today" | "Yesterday" | formatted date
  subDate: string; // e.g., "Thu, 3 Dec 2026"
  workersWorkedCount: number; // workers with FULL or HALF on this date
  fullDayCount: number;
  halfDayCount: number;
  absentCount: number;
  wagesEarnedTotal: number; // sum of attendance.earnedAmount on this date
  workerPaymentsTotal: number; // sum of payments.amount paid to workers on this date
  workerPaymentsCount: number;
  expenses: ExpenseRecord[];
  expensesTotal: number; // sum of expenses.amount on this date
  totalCashOut: number; // workerPaymentsTotal + expensesTotal
  totalDayCost: number; // wagesEarnedTotal + expensesTotal
}

export interface PassbookEntry {
  id: string;
  date: string;
  kind: 'ATTENDANCE' | 'PAYMENT';
  attendanceStatus?: MarkedAttendanceStatus;
  wageSnapshot?: number;
  extraAmount?: number;
  earned: number;
  paid: number;
  paymentMethod?: PaymentMethod;
  paymentNote?: string;
  paymentId?: string;
  runningBalance: number;
  sortKey: number;
}

export interface BackupPayload {
  version: number;
  exportedAt: string;
  app: 'SiteKhata';
  data: LedgerState;
}
