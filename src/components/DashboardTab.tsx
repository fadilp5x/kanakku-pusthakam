import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  Coffee,
  HardHat,
  IndianRupee,
  Package,
  Plus,
  Receipt,
  Trash2,
  Truck,
  Users,
  Wallet,
  Wrench,
} from 'lucide-react';
import type {
  AttendanceRecord,
  ExpenseCategory,
  ExpenseRecord,
  PaymentRecord,
  SiteTotals,
  Worker,
  WorkerSummary,
} from '../types/ledger';
import {
  buildDailySiteLog,
  formatINR,
  formatMonthLabel,
  formatShortSheetDate,
  shiftYearMonth,
} from '../utils/accounting';
import { ConfirmDialog } from './ConfirmDialog';
import { playFeedback } from '../utils/feedback';
import { useLanguage } from '../i18n/LanguageContext';

interface DashboardTabProps {
  topBar?: React.ReactNode;
  readOnly?: boolean;
  selectedMonth: string;
  todayDate: string;
  totals: SiteTotals;
  workers: Worker[];
  attendance: AttendanceRecord[];
  payments: PaymentRecord[];
  expenses: ExpenseRecord[];
  summaries: Map<string, WorkerSummary>;
  onChangeMonth: (yearMonth: string) => void;
  onOpenPayModal: (worker: Worker) => void;
  onOpenPassbook: (worker: Worker) => void;
  onOpenAddExpense: (date?: string) => void;
  onDeleteExpense: (expenseId: string) => void;
}

const CATEGORY_ICON_CONFIG: Record<
  ExpenseCategory,
  {
    icon: React.ComponentType<{ className?: string }>;
    bg: string;
    fg: string;
  }
> = {
  TEA_FOOD: { icon: Coffee, bg: 'bg-rose-100/90', fg: 'text-rose-600' },
  MATERIAL: { icon: Package, bg: 'bg-amber-100/90', fg: 'text-amber-700' },
  TRANSPORT: { icon: Truck, bg: 'bg-teal-100/90', fg: 'text-teal-700' },
  TOOLS: { icon: Wrench, bg: 'bg-indigo-100/90', fg: 'text-indigo-700' },
  OTHER: { icon: Receipt, bg: 'bg-slate-200/80', fg: 'text-slate-700' },
};

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

export const DashboardTab: React.FC<DashboardTabProps> = ({
  topBar,
  readOnly = false,
  selectedMonth,
  todayDate,
  totals,
  workers,
  attendance,
  payments,
  expenses,
  summaries,
  onChangeMonth,
  onOpenPayModal,
  onOpenPassbook,
  onOpenAddExpense,
  onDeleteExpense,
}) => {
  const { t } = useLanguage();
  const [sectionView, setSectionView] = useState<'DAILY_LOG' | 'UNPAID'>('DAILY_LOG');
  const [pendingDeleteExpense, setPendingDeleteExpense] = useState<ExpenseRecord | null>(null);

  const nonZeroWorkers = useMemo(() => {
    return workers
      .map((w) => ({
        worker: w,
        summary: summaries.get(w.id)!,
      }))
      .filter((item) => item.summary && item.summary.balance !== 0)
      .sort((a, b) => b.summary.balance - a.summary.balance);
  }, [workers, summaries]);

  const dueCount = useMemo(
    () => nonZeroWorkers.filter((item) => item.summary.balance > 0).length,
    [nonZeroWorkers]
  );

  const dailyLog = useMemo(
    () => buildDailySiteLog(attendance, payments, expenses, todayDate),
    [attendance, payments, expenses, todayDate]
  );

  return (
    <>
      <section aria-label="Financial Command Center and Daily Site Log" className="pb-6">
        {/* Liquid Glass Royal Blue Curved Header */}
        <div className="glass-header text-white rounded-b-[32px] pt-safe pb-16 px-4 sm:px-6">
          <div className="max-w-5xl mx-auto">
            {topBar}

            <div className="flex items-center justify-between gap-3">
              <h1 className="text-2xl font-extrabold tracking-tight text-white">
                {t('dashboard')}
              </h1>

              {!readOnly && (
                <button
                  type="button"
                  onClick={() => {
                    playFeedback('tap');
                    onOpenAddExpense(todayDate);
                  }}
                  className="min-h-[42px] px-4 rounded-2xl glass-btn glass-btn-light text-blue-700 font-extrabold text-xs sm:text-sm inline-flex items-center gap-1.5 whitespace-nowrap"
                >
                  <Plus className="w-4 h-4 stroke-[2.8]" />
                  {t('addExpense')}
                </button>
              )}
            </div>

            {/* Compact Liquid Glass Month Switcher */}
            <div className="mt-3 inline-flex items-center gap-1 glass-btn-light rounded-2xl p-1">
              <button
                type="button"
                aria-label="Previous month"
                onClick={() => {
                  playFeedback('tap');
                  onChangeMonth(shiftYearMonth(selectedMonth, -1));
                }}
                className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-xl text-slate-800 hover:bg-white/60 active:scale-95 transition"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <span className="px-2 text-xs font-extrabold text-slate-900 whitespace-nowrap">
                {formatMonthLabel(selectedMonth)}
              </span>
              <button
                type="button"
                aria-label="Next month"
                onClick={() => {
                  playFeedback('tap');
                  onChangeMonth(shiftYearMonth(selectedMonth, 1));
                }}
                className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-xl text-slate-800 hover:bg-white/60 active:scale-95 transition"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>

        {/* Main Content Container */}
        <div className="max-w-5xl mx-auto px-3.5 sm:px-6 space-y-4">
          {/* Overlapping Liquid Glass Red & Green KPI Curved Rectangles */}
          <div className="relative z-10 -mt-11 grid grid-cols-2 gap-3">
            {/* Red Glass Card: Pending Due */}
            <button
              type="button"
              onClick={() => {
                playFeedback('tap');
                setSectionView('UNPAID');
              }}
              className="relative text-left rounded-3xl glass-btn glass-btn-red text-white p-4"
            >
              <div className="flex items-center justify-between gap-1.5">
                <span className="w-8 h-8 rounded-xl bg-white/20 flex items-center justify-center shrink-0">
                  <AlertCircle className="w-4 h-4 text-white" />
                </span>
                <span className="rounded-xl bg-white/95 px-2.5 py-0.5 text-[11px] font-extrabold text-red-700 whitespace-nowrap">
                  {t('pendingDue')}
                </span>
              </div>
              <div className="font-num text-2xl sm:text-3xl font-extrabold text-white mt-3 leading-none tracking-tight truncate">
                {formatINR(totals.totalPendingWages)}
              </div>
              <div className="text-[11px] font-semibold text-red-100 mt-1.5">
                {dueCount} {t('workersCount')}
              </div>
            </button>

            {/* Green Glass Card: Paid Total */}
            <div className="relative rounded-3xl glass-btn-green text-white p-4">
              <div className="flex items-center justify-between gap-1.5">
                <span className="w-8 h-8 rounded-xl bg-white/20 flex items-center justify-center shrink-0">
                  <Wallet className="w-4 h-4 text-white" />
                </span>
                <span className="rounded-xl bg-white/95 px-2.5 py-0.5 text-[11px] font-extrabold text-emerald-800 whitespace-nowrap">
                  {t('paidTotal')}
                </span>
              </div>
              <div className="font-num text-2xl sm:text-3xl font-extrabold text-white mt-3 leading-none tracking-tight truncate">
                {formatINR(totals.paidThisMonth)}
              </div>
              <div className="text-[11px] font-semibold text-emerald-100 mt-1.5">
                {formatMonthLabel(selectedMonth)}
              </div>
            </div>
          </div>

          {/* 3-Item Liquid Glass Stat Strip */}
          <div className="grid grid-cols-3 gap-2.5">
            <div
              aria-label={`Present today ${totals.presentTodayCount} of ${totals.activeWorkerCount}`}
              className="rounded-2xl glass-btn-blue text-white px-3 py-2.5 flex items-center justify-between gap-1"
            >
              <span className="font-num text-base font-extrabold leading-none">
                {totals.presentTodayCount}/{totals.activeWorkerCount}
              </span>
              <Users className="w-4 h-4 text-blue-100 shrink-0" />
            </div>

            <div
              aria-label={`Advances out ${formatINR(totals.totalAdvancesOut)}`}
              className="rounded-2xl glass-btn-dark text-white px-3 py-2.5 flex items-center justify-between gap-1"
            >
              <span className="font-num text-sm sm:text-base font-extrabold leading-none truncate">
                {formatINR(totals.totalAdvancesOut)}
              </span>
              <ArrowUpRight className="w-4 h-4 text-sky-300 shrink-0" />
            </div>

            <button
              type="button"
              disabled={readOnly}
              onClick={() => {
                if (readOnly) return;
                playFeedback('tap');
                onOpenAddExpense(todayDate);
              }}
              aria-label={`Site expenses this month ${formatINR(totals.expensesThisMonth)}`}
              className="rounded-2xl glass-btn glass-btn-amber text-white px-3 py-2.5 flex items-center justify-between gap-1"
            >
              <span className="font-num text-sm sm:text-base font-extrabold leading-none truncate">
                {formatINR(totals.expensesThisMonth)}
              </span>
              <Receipt className="w-4 h-4 text-amber-100 shrink-0" />
            </button>
          </div>

          {/* Liquid Glass Segmented Switcher */}
          <div
            role="tablist"
            aria-label="Dashboard view"
            className="grid grid-cols-2 gap-1.5 p-1.5 glass-card rounded-2xl"
          >
            <button
              type="button"
              role="tab"
              aria-selected={sectionView === 'DAILY_LOG'}
              onClick={() => {
                playFeedback('tap');
                setSectionView('DAILY_LOG');
              }}
              className={`min-h-[42px] rounded-xl text-xs sm:text-sm font-extrabold transition whitespace-nowrap ${
                sectionView === 'DAILY_LOG'
                  ? 'glass-btn-blue text-white'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {t('dailyLog')} ({dailyLog.length})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={sectionView === 'UNPAID'}
              onClick={() => {
                playFeedback('tap');
                setSectionView('UNPAID');
              }}
              className={`min-h-[42px] rounded-xl text-xs sm:text-sm font-extrabold transition whitespace-nowrap ${
                sectionView === 'UNPAID'
                  ? 'glass-btn-blue text-white'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {t('unpaidDues')} ({nonZeroWorkers.length})
            </button>
          </div>

          {/* Section A: Scroll-Down Liquid Glass Daily Site Log */}
          {sectionView === 'DAILY_LOG' ? (
            <div aria-label="Daily site log timeline" className="space-y-4">
              {dailyLog.map((day) => {
                const isTodayCard = day.date === todayDate;
                const shortSubDate = day.subDate.replace(/^[A-Za-z]+,\s*/, '').replace(/\s+\d{4}$/, '');

                return (
                  <div key={day.date} className="space-y-1.5">
                    {!isTodayCard && (
                      <div className="px-1 flex items-center justify-between">
                        <h2 className="text-sm font-extrabold text-slate-700">
                          {day.heading === 'Yesterday' ? `${t('yesterday')} · ${shortSubDate}` : day.subDate}
                        </h2>
                        {!readOnly && (
                          <button
                            type="button"
                            aria-label={`Add expense for ${day.subDate}`}
                            onClick={() => {
                              playFeedback('tap');
                              onOpenAddExpense(day.date);
                            }}
                            className="w-8 h-8 rounded-xl glass-btn glass-btn-light text-blue-700 flex items-center justify-center"
                          >
                            <Plus className="w-4 h-4 stroke-[2.5]" />
                          </button>
                        )}
                      </div>
                    )}

                    <article className="rounded-3xl glass-card overflow-hidden">
                      {isTodayCard && (
                        <div className="px-4 py-2.5 bg-blue-500/10 border-b border-white/60 flex items-center justify-between gap-2">
                          <h2 className="text-sm font-extrabold text-slate-900">
                            {t('today')} · {shortSubDate}
                          </h2>
                          {!readOnly && (
                            <button
                              type="button"
                              aria-label={`Add expense for ${day.subDate}`}
                              onClick={() => {
                                playFeedback('tap');
                                onOpenAddExpense(day.date);
                              }}
                              className="w-8 h-8 rounded-xl glass-btn glass-btn-blue text-white flex items-center justify-center"
                            >
                              <Plus className="w-4 h-4 stroke-[2.8]" />
                            </button>
                          )}
                        </div>
                      )}

                      <div className="divide-y divide-slate-200/50">
                        {/* Workers Worked + Wages Bill + Worker Payouts */}
                        <div className="px-4 py-3 flex items-center justify-between gap-2">
                          <div className="flex items-center gap-3 min-w-0">
                            <span className="w-9 h-9 rounded-2xl bg-blue-500/15 text-blue-700 flex items-center justify-center shrink-0">
                              <HardHat className="w-4 h-4" />
                            </span>
                            <div className="min-w-0">
                              <div className="text-sm font-extrabold text-slate-950 leading-tight">
                                {day.workersWorkedCount} {t('worked')}
                              </div>
                              <div className="text-[11px] font-bold text-slate-500 mt-0.5 font-num flex items-center gap-1">
                                <span className="text-emerald-700">{day.fullDayCount}F</span>
                                {day.halfDayCount > 0 && (
                                  <>
                                    <span>·</span>
                                    <span className="text-amber-600">{day.halfDayCount}H</span>
                                  </>
                                )}
                                {day.absentCount > 0 && (
                                  <>
                                    <span>·</span>
                                    <span className="text-red-600">{day.absentCount}A</span>
                                  </>
                                )}
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0">
                            <span
                              title="Total Wages Earned"
                              className="rounded-xl glass-btn-light px-2.5 py-1 font-num text-xs sm:text-sm font-extrabold text-slate-950 whitespace-nowrap"
                            >
                              {formatINR(day.wagesEarnedTotal)}
                            </span>
                            {day.workerPaymentsTotal > 0 && (
                              <span
                                title="Paid to Workers"
                                className="rounded-xl glass-btn-green px-2.5 py-1 font-num text-xs font-extrabold text-white whitespace-nowrap"
                              >
                                {formatINR(day.workerPaymentsTotal)} {t('paid')}
                              </span>
                            )}
                          </div>
                        </div>

                        {/* Additional Expense Rows */}
                        {day.expenses.map((exp) => {
                          const cfg = CATEGORY_ICON_CONFIG[exp.category] ?? CATEGORY_ICON_CONFIG.OTHER;
                          const Icon = cfg.icon;
                          return (
                            <div
                              key={exp.id}
                              className="px-4 py-2.5 flex items-center justify-between gap-2"
                            >
                              <div className="flex items-center gap-3 min-w-0">
                                <span
                                  className={`w-9 h-9 rounded-2xl ${cfg.bg} ${cfg.fg} flex items-center justify-center shrink-0`}
                                >
                                  <Icon className="w-4 h-4" />
                                </span>
                                <div className="min-w-0">
                                  <div className="text-sm font-bold text-slate-950 truncate leading-tight">
                                    {exp.title}
                                  </div>
                                  <div className="text-[11px] font-semibold text-slate-500 mt-0.5 flex items-center gap-1.5">
                                    <span
                                      className={
                                        exp.method === 'UPI'
                                          ? 'text-blue-700 font-bold'
                                          : 'text-emerald-700 font-bold'
                                      }
                                    >
                                      {exp.method}
                                    </span>
                                    {exp.note && (
                                      <span className="truncate max-w-[120px] text-slate-400">
                                        {exp.note}
                                      </span>
                                    )}
                                  </div>
                                </div>
                              </div>

                              <div className="flex items-center gap-1 shrink-0">
                                <span className="rounded-xl glass-btn-light px-2.5 py-1 font-num text-xs sm:text-sm font-extrabold text-slate-950 whitespace-nowrap">
                                  {formatINR(exp.amount)}
                                </span>
                                {!readOnly && (
                                  <button
                                    type="button"
                                    aria-label={`Delete expense ${exp.title}`}
                                    onClick={() => setPendingDeleteExpense(exp)}
                                    className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-xl text-slate-400 hover:text-red-600 hover:bg-red-50 transition"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                )}
                              </div>
                            </div>
                          );
                        })}

                        {/* Day Total Footer Bar */}
                        <div className="px-4 py-2.5 bg-blue-500/8 flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 text-xs font-bold text-slate-600">
                            <span className="text-slate-900 font-extrabold">{t('totalOut')}</span>
                            <span className="text-slate-400">·</span>
                            <span className="font-num">{t('cost')} {formatINR(day.totalDayCost)}</span>
                          </div>
                          <span className="rounded-xl glass-btn-green px-3 py-1 font-num text-sm font-extrabold text-white whitespace-nowrap">
                            {formatINR(day.totalCashOut)}
                          </span>
                        </div>
                      </div>
                    </article>
                  </div>
                );
              })}
            </div>
          ) : (
            /* Section B: Unpaid Worker Balances & Advances */
            <div className="rounded-3xl glass-card overflow-hidden">
              {nonZeroWorkers.length === 0 ? (
                <div className="p-8 text-center">
                  <p className="text-base font-extrabold text-emerald-700">{t('allDuesCleared')}</p>
                  <p className="text-xs text-slate-600 mt-1">₹0 pending balance</p>
                </div>
              ) : (
                <ul className="divide-y divide-slate-200/50">
                  {nonZeroWorkers.map(({ worker, summary }) => {
                    const isDue = summary.balance > 0;
                    return (
                      <li
                        key={worker.id}
                        className="px-4 py-3.5 flex items-center justify-between gap-2.5 hover:bg-white/40 transition-colors"
                      >
                        <button
                          type="button"
                          onClick={() => {
                            playFeedback('tap');
                            onOpenPassbook(worker);
                          }}
                          className="flex items-center gap-3 min-w-0 text-left group"
                        >
                          <div className="w-10 h-10 rounded-2xl bg-blue-500/15 border border-white/80 text-blue-800 font-extrabold text-xs flex items-center justify-center shrink-0">
                            {getInitials(worker.name)}
                          </div>
                          <div className="min-w-0">
                            <div className="text-sm sm:text-base font-extrabold text-slate-950 truncate group-hover:text-blue-700">
                              {worker.name}
                            </div>
                            <div className="text-xs text-slate-600 font-medium flex items-center gap-1.5 whitespace-nowrap">
                              <span className="truncate max-w-[95px]">{worker.role}</span>
                              <span aria-hidden="true">·</span>
                              <span className="font-num font-bold text-slate-800">
                                {summary.totalDaysWorked}d
                              </span>
                            </div>
                          </div>
                        </button>

                        <div className="flex items-center gap-2 shrink-0">
                          <span
                            className={`rounded-2xl px-2.5 py-1.5 font-num text-xs sm:text-sm font-extrabold text-white whitespace-nowrap ${
                              isDue ? 'glass-btn-red' : 'glass-btn-blue'
                            }`}
                          >
                            {isDue
                              ? formatINR(summary.balance)
                              : `${formatINR(Math.abs(summary.balance))} ${t('adv')}`}
                          </span>

                          {!readOnly && (
                            <button
                              type="button"
                              aria-label={`Pay or settle ${worker.name}`}
                              onClick={() => {
                                playFeedback('tap');
                                onOpenPayModal(worker);
                              }}
                              className="min-h-[42px] px-3 rounded-2xl glass-btn glass-btn-green text-white font-extrabold text-xs flex items-center gap-1 whitespace-nowrap"
                            >
                              <IndianRupee className="w-3.5 h-3.5 stroke-[2.5]" />
                              {t('pay')}
                            </button>
                          )}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          )}
        </div>
      </section>

      <ConfirmDialog
        isOpen={!!pendingDeleteExpense}
        title="Delete Expense?"
        description={
          pendingDeleteExpense
            ? `Remove "${pendingDeleteExpense.title}" (${formatINR(
                pendingDeleteExpense.amount
              )}) on ${formatShortSheetDate(pendingDeleteExpense.date)}?`
            : ''
        }
        confirmLabel="Delete"
        destructive
        onCancel={() => setPendingDeleteExpense(null)}
        onConfirm={() => {
          if (pendingDeleteExpense) {
            onDeleteExpense(pendingDeleteExpense.id);
          }
          setPendingDeleteExpense(null);
        }}
      />
    </>
  );
};
