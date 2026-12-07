import React, { useMemo } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertCircle,
  Calendar,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Contrast,
  IndianRupee,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { playFeedback } from '../utils/feedback';
import { useLanguage } from '../i18n/LanguageContext';
import type {
  AttendanceRecord,
  AttendanceStatus,
  PaymentRecord,
  Worker,
  WorkerSummary,
} from '../types/ledger';
import {
  formatDisplayDate,
  formatINR,
  getPaidOnDate,
  shiftLocalDate,
} from '../utils/accounting';

interface TodayTabProps {
  topBar?: React.ReactNode;
  readOnly?: boolean;
  selectedDate: string;
  todayDate: string;
  workers: Worker[];
  attendance: AttendanceRecord[];
  payments: PaymentRecord[];
  summaries: Map<string, WorkerSummary>;
  presentCount: number;
  activeCount: number;
  unmarkedCount: number;
  dayWageBill: number;
  onChangeDate: (date: string) => void;
  onMarkAttendance: (worker: Worker, date: string, status: AttendanceStatus) => void;
  onOpenOvertime: (worker: Worker, record: AttendanceRecord) => void;
  onQuickMarkPaid: (worker: Worker, date: string, amount: number) => void;
  onOpenQuickPay: (worker: Worker, date: string, todayEarned: number) => void;
  onOpenPassbook: (worker: Worker) => void;
  onOpenAddWorker: () => void;
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

export const TodayTab: React.FC<TodayTabProps> = ({
  topBar,
  readOnly = false,
  selectedDate,
  todayDate,
  workers,
  attendance,
  payments,
  summaries,
  presentCount,
  activeCount,
  unmarkedCount,
  dayWageBill,
  onChangeDate,
  onMarkAttendance,
  onOpenOvertime,
  onQuickMarkPaid,
  onOpenQuickPay,
  onOpenPassbook,
  onOpenAddWorker,
}) => {
  const { t } = useLanguage();
  const activeWorkers = useMemo(() => workers.filter((w) => w.isActive), [workers]);

  const attendanceByWorker = useMemo(() => {
    const map = new Map<string, AttendanceRecord>();
    for (const r of attendance) {
      if (r.date === selectedDate) {
        map.set(r.workerId, r);
      }
    }
    return map;
  }, [attendance, selectedDate]);

  const isToday = selectedDate === todayDate;
  const compactDateLabel = formatDisplayDate(selectedDate).replace(/\s+\d{4}$/, '');

  return (
    <section aria-label="Daily Attendance and Quick Pay" className="pb-6">
      {/* Liquid Glass Royal Blue Curved Header */}
      <div className="glass-header text-white rounded-b-[32px] pt-safe pb-5 px-4 sm:px-6">
        <div className="max-w-5xl mx-auto">
          {topBar}

          {/* Date Switcher Row */}
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              aria-label="Previous day"
              onClick={() => {
                playFeedback('tap');
                onChangeDate(shiftLocalDate(selectedDate, -1));
              }}
              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-2xl glass-surface-blue text-white active:scale-95 transition shrink-0"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>

            <div className="flex items-center justify-center gap-2 min-w-0 flex-1">
              <label className="relative min-h-[44px] px-3.5 rounded-2xl hover:bg-white/15 flex items-center gap-2 cursor-pointer transition">
                <Calendar className="w-4 h-4 text-blue-100 shrink-0" />
                <span className="text-lg font-extrabold text-white tracking-tight whitespace-nowrap">
                  {compactDateLabel}
                </span>
                <input
                  type="date"
                  aria-label="Choose attendance date"
                  value={selectedDate}
                  onChange={(e) => {
                    if (e.target.value) {
                      playFeedback('tap');
                      onChangeDate(e.target.value);
                    }
                  }}
                  className="absolute inset-0 opacity-0 cursor-pointer w-full h-full"
                />
              </label>

              {!isToday && (
                <button
                  type="button"
                  onClick={() => {
                    playFeedback('tap');
                    onChangeDate(todayDate);
                  }}
                  className="min-h-[34px] px-3 rounded-xl glass-btn glass-btn-light text-blue-700 text-xs font-extrabold whitespace-nowrap shrink-0"
                >
                  {t('today')}
                </button>
              )}
            </div>

            <button
              type="button"
              aria-label="Next day"
              onClick={() => {
                playFeedback('tap');
                onChangeDate(shiftLocalDate(selectedDate, 1));
              }}
              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-2xl glass-surface-blue text-white active:scale-95 transition shrink-0"
            >
              <ChevronRight className="w-5 h-5" />
            </button>
          </div>

          {/* Highlighted Liquid Glass Summary Strip */}
          <div className="mt-4 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <div className="inline-flex items-center gap-2 rounded-2xl glass-surface-blue px-3.5 py-2">
                <Users className="w-4 h-4 text-blue-100 shrink-0" />
                <span className="font-num text-base font-extrabold text-white leading-none">
                  {presentCount}
                  <span className="text-blue-200 font-semibold">/{activeCount}</span>
                </span>
              </div>

              {unmarkedCount > 0 && (
                <div className="inline-flex items-center gap-1 rounded-2xl glass-btn-amber text-white px-2.5 py-2 text-xs font-extrabold leading-none">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  <span className="font-num">{unmarkedCount}</span>
                </div>
              )}
            </div>

            <div
              aria-label={`Day wage bill ${formatINR(dayWageBill)}`}
              className="inline-flex items-center rounded-2xl glass-btn-green px-4 py-2"
            >
              <span className="font-num text-lg font-extrabold text-white leading-none tracking-tight">
                {formatINR(dayWageBill)}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Active Workers List */}
      <div className="max-w-5xl mx-auto px-3.5 sm:px-6 mt-4">
        {activeWorkers.length === 0 ? (
          <div className="rounded-3xl glass-card p-8 text-center">
            <h2 className="text-base font-extrabold text-slate-950">{t('noActiveWorkers')}</h2>
            <p className="text-xs font-medium text-slate-600 mt-1 mb-5">
              Add your workers to mark attendance and wages.
            </p>
            {!readOnly && (
              <button
                type="button"
                onClick={onOpenAddWorker}
                className="min-h-[48px] px-5 rounded-2xl glass-btn glass-btn-blue text-white font-extrabold text-sm inline-flex items-center gap-2"
              >
                <UserPlus className="w-4 h-4" />
                {t('addWorker')}
              </button>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
            {activeWorkers.map((worker) => {
              const record = attendanceByWorker.get(worker.id) ?? null;
              const status: AttendanceStatus = record ? record.status : 'UNMARKED';
              const summary = summaries.get(worker.id);
              const balance = summary?.balance ?? 0;
              const paidToday = getPaidOnDate(worker.id, selectedDate, payments);
              const todayEarned = record?.earnedAmount ?? 0;

              const isMarked = status !== 'UNMARKED';
              const isWorked = status === 'FULL' || status === 'HALF';
              const hasOT = Boolean(record && record.extraAmount > 0);
              const showExpandedDrawer = readOnly ? paidToday > 0 : isMarked || paidToday > 0;

              const handleTapStatus = (target: 'FULL' | 'HALF' | 'ABSENT') => {
                if (readOnly) return;
                const nextStatus: AttendanceStatus = status === target ? 'UNMARKED' : target;
                onMarkAttendance(worker, selectedDate, nextStatus);
              };

              return (
                <article
                  key={worker.id}
                  className={`rounded-3xl glass-card p-4 transition-all duration-200 ${
                    status === 'UNMARKED' && !readOnly
                      ? 'ring-2 ring-amber-400/50'
                      : ''
                  }`}
                >
                  {/* Row 1: Avatar + Worker Name + Liquid Glass Balance */}
                  <div className="flex items-center justify-between gap-3">
                    <button
                      type="button"
                      onClick={() => {
                        playFeedback('tap');
                        onOpenPassbook(worker);
                      }}
                      className="flex items-center gap-3 min-w-0 text-left group focus-visible:outline-none"
                    >
                      <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-blue-500/20 to-sky-400/25 border border-white/80 text-blue-800 font-extrabold text-sm flex items-center justify-center shrink-0 shadow-xs">
                        {getInitials(worker.name)}
                      </div>
                      <div className="min-w-0">
                        <h3 className="text-base font-extrabold text-slate-950 truncate group-hover:text-blue-700 transition-colors leading-tight">
                          {worker.name}
                        </h3>
                        <p className="text-xs font-medium text-slate-600 mt-0.5 flex items-center gap-1.5 whitespace-nowrap">
                          <span className="truncate max-w-[110px]">{worker.role}</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-num font-bold text-slate-800">
                            {formatINR(record?.wageSnapshot ?? worker.dailyWage)}
                          </span>
                        </p>
                      </div>
                    </button>

                    <motion.button
                      key={`${worker.id}_bal_${balance}`}
                      initial={{ scale: 0.9 }}
                      animate={{ scale: 1 }}
                      transition={{ type: 'spring', stiffness: 460, damping: 24 }}
                      type="button"
                      onClick={() => {
                        playFeedback('tap');
                        onOpenPassbook(worker);
                      }}
                      className={`rounded-2xl px-3.5 py-1.5 font-num text-sm font-extrabold text-white whitespace-nowrap shrink-0 glass-btn ${
                        balance > 0
                          ? 'glass-btn-red'
                          : balance < 0
                          ? 'glass-btn-blue'
                          : 'glass-btn-green'
                      }`}
                    >
                      {balance > 0
                        ? formatINR(balance)
                        : balance < 0
                        ? `${formatINR(Math.abs(balance))} ${t('adv')}`
                        : t('paid')}
                    </motion.button>
                  </div>

                  {/* Row 2: Dynamic Morphing Liquid Glass Icon-First Attendance Bar */}
                  <div className="mt-3.5 flex items-center gap-2">
                    {/* FULL: Green Tick */}
                    <button
                      type="button"
                      disabled={readOnly}
                      aria-label={`Mark ${worker.name} Full Day`}
                      aria-pressed={status === 'FULL'}
                      onClick={() => handleTapStatus('FULL')}
                      className={`min-h-[48px] rounded-2xl font-extrabold text-sm flex items-center justify-center overflow-hidden transition-all duration-300 ease-out whitespace-nowrap glass-btn ${
                        status === 'FULL'
                          ? 'flex-1 px-4 glass-btn-green text-white'
                          : isMarked
                          ? 'w-12 shrink-0 bg-emerald-50/70 text-emerald-700 border border-emerald-200/90'
                          : 'flex-1 bg-emerald-50/70 text-emerald-700 border border-emerald-200/90'
                      } ${readOnly ? 'cursor-default opacity-90' : ''}`}
                    >
                      <Check className="w-5 h-5 shrink-0 stroke-[2.8]" />
                      <AnimatePresence initial={false}>
                        {status === 'FULL' && (
                          <motion.span
                            key="full-lbl"
                            initial={{ opacity: 0, width: 0, marginLeft: 0 }}
                            animate={{ opacity: 1, width: 'auto', marginLeft: 6 }}
                            exit={{ opacity: 0, width: 0, marginLeft: 0 }}
                            transition={{ duration: 0.22, ease: 'easeOut' }}
                            className="overflow-hidden inline-block"
                          >
                            {t('full')}
                          </motion.span>
                        )}
                      </AnimatePresence>
                    </button>

                    {/* HALF: Amber Half-Circle */}
                    <button
                      type="button"
                      disabled={readOnly}
                      aria-label={`Mark ${worker.name} Half Day`}
                      aria-pressed={status === 'HALF'}
                      onClick={() => handleTapStatus('HALF')}
                      className={`min-h-[48px] rounded-2xl font-extrabold text-sm flex items-center justify-center overflow-hidden transition-all duration-300 ease-out whitespace-nowrap glass-btn ${
                        status === 'HALF'
                          ? 'flex-1 px-4 glass-btn-amber text-white'
                          : isMarked
                          ? 'w-12 shrink-0 bg-amber-50/75 text-amber-700 border border-amber-200/90'
                          : 'flex-1 bg-amber-50/75 text-amber-700 border border-amber-200/90'
                      } ${readOnly ? 'cursor-default opacity-90' : ''}`}
                    >
                      <Contrast className="w-5 h-5 shrink-0 stroke-[2.3]" />
                      <AnimatePresence initial={false}>
                        {status === 'HALF' && (
                          <motion.span
                            key="half-lbl"
                            initial={{ opacity: 0, width: 0, marginLeft: 0 }}
                            animate={{ opacity: 1, width: 'auto', marginLeft: 6 }}
                            exit={{ opacity: 0, width: 0, marginLeft: 0 }}
                            transition={{ duration: 0.22, ease: 'easeOut' }}
                            className="overflow-hidden inline-block"
                          >
                            {t('half')}
                          </motion.span>
                        )}
                      </AnimatePresence>
                    </button>

                    {/* ABSENT: Red Cross */}
                    <button
                      type="button"
                      disabled={readOnly}
                      aria-label={`Mark ${worker.name} Absent`}
                      aria-pressed={status === 'ABSENT'}
                      onClick={() => handleTapStatus('ABSENT')}
                      className={`min-h-[48px] rounded-2xl font-extrabold text-sm flex items-center justify-center overflow-hidden transition-all duration-300 ease-out whitespace-nowrap glass-btn ${
                        status === 'ABSENT'
                          ? 'flex-1 px-4 glass-btn-red text-white'
                          : isMarked
                          ? 'w-12 shrink-0 bg-red-50/80 text-red-600 border border-red-200/90'
                          : 'flex-1 bg-red-50/80 text-red-600 border border-red-200/90'
                      } ${readOnly ? 'cursor-default opacity-90' : ''}`}
                    >
                      <X className="w-5 h-5 shrink-0 stroke-[2.8]" />
                      <AnimatePresence initial={false}>
                        {status === 'ABSENT' && (
                          <motion.span
                            key="absent-lbl"
                            initial={{ opacity: 0, width: 0, marginLeft: 0 }}
                            animate={{ opacity: 1, width: 'auto', marginLeft: 6 }}
                            exit={{ opacity: 0, width: 0, marginLeft: 0 }}
                            transition={{ duration: 0.22, ease: 'easeOut' }}
                            className="overflow-hidden inline-block"
                          >
                            {t('absent')}
                          </motion.span>
                        )}
                      </AnimatePresence>
                    </button>

                    {/* OT: Compact icon-only when 0, expands to show +OT amount when set */}
                    <AnimatePresence initial={false}>
                      {record && isWorked && (!readOnly || hasOT) && (
                        <motion.button
                          key="ot-btn"
                          type="button"
                          disabled={readOnly}
                          initial={{ opacity: 0, scale: 0.85, width: 0 }}
                          animate={{ opacity: 1, scale: 1, width: hasOT ? 'auto' : 48 }}
                          exit={{ opacity: 0, scale: 0.85, width: 0 }}
                          transition={{ duration: 0.22, ease: 'easeOut' }}
                          aria-label={`Add overtime for ${worker.name}`}
                          onClick={() => !readOnly && onOpenOvertime(worker, record)}
                          className={`min-h-[48px] rounded-2xl font-num text-xs font-extrabold flex items-center justify-center overflow-hidden shrink-0 whitespace-nowrap glass-btn ${
                            hasOT
                              ? 'px-3 glass-btn-blue text-white gap-1'
                              : 'glass-btn-light text-slate-700'
                          }`}
                        >
                          <Clock className="w-4 h-4 shrink-0 stroke-[2.3]" />
                          {hasOT && <span>+{record.extraAmount}</span>}
                        </motion.button>
                      )}
                    </AnimatePresence>
                  </div>

                  {/* Row 3: Dynamic Expandable Liquid Glass Paid Tick Drawer */}
                  <AnimatePresence initial={false}>
                    {showExpandedDrawer && (
                      <motion.div
                        key="paid-drawer"
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: 'auto' }}
                        exit={{ opacity: 0, height: 0 }}
                        transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
                        className="overflow-hidden"
                      >
                        <div className="mt-3 pt-3 border-t border-slate-200/60 flex items-center gap-2">
                          {paidToday > 0 ? (
                            <button
                              type="button"
                              aria-label={`Paid ${formatINR(paidToday)} to ${worker.name}`}
                              onClick={() => {
                                playFeedback('tap');
                                onOpenPassbook(worker);
                              }}
                              className="flex-1 min-h-[44px] px-3.5 rounded-2xl glass-btn glass-btn-green text-white font-extrabold text-sm flex items-center justify-between gap-2"
                            >
                              <span className="inline-flex items-center gap-2">
                                <span className="w-5 h-5 rounded-full bg-white text-emerald-700 flex items-center justify-center shrink-0">
                                  <Check className="w-3.5 h-3.5 stroke-[3.2]" />
                                </span>
                                <span>{t('paid')}</span>
                              </span>
                              <span className="font-num text-sm font-extrabold">
                                {formatINR(paidToday)}
                              </span>
                            </button>
                          ) : !readOnly && todayEarned > 0 ? (
                            <button
                              type="button"
                              aria-label={`Mark ${worker.name} Paid ${formatINR(todayEarned)}`}
                              onClick={() => onQuickMarkPaid(worker, selectedDate, todayEarned)}
                              className="flex-1 min-h-[44px] px-3.5 rounded-2xl glass-btn glass-btn-light text-emerald-800 border border-emerald-300/80 font-extrabold text-sm flex items-center justify-between gap-2"
                            >
                              <span className="inline-flex items-center gap-2">
                                <span className="w-5 h-5 rounded-full border-2 border-emerald-500 bg-white flex items-center justify-center shrink-0" />
                                <span>{t('markPaid')}</span>
                              </span>
                              <span className="font-num text-sm font-extrabold text-emerald-700">
                                {formatINR(todayEarned)}
                              </span>
                            </button>
                          ) : !readOnly ? (
                            <button
                              type="button"
                              aria-label={`Pay advance to ${worker.name}`}
                              onClick={() => onOpenQuickPay(worker, selectedDate, 0)}
                              className="flex-1 min-h-[44px] px-3.5 rounded-2xl glass-btn glass-btn-light text-blue-800 font-extrabold text-xs sm:text-sm flex items-center justify-center gap-1.5"
                            >
                              <IndianRupee className="w-4 h-4 stroke-[2.5]" />
                              <span>{t('payAdvance')}</span>
                            </button>
                          ) : null}

                          {/* Custom Amount / UPI Pay Modal Button */}
                          {!readOnly && (todayEarned > 0 || paidToday > 0) && (
                            <button
                              type="button"
                              aria-label={`Custom payment for ${worker.name}`}
                              onClick={() => onOpenQuickPay(worker, selectedDate, todayEarned)}
                              className="min-h-[44px] min-w-[46px] px-3 rounded-2xl glass-btn glass-btn-dark text-white font-extrabold text-sm flex items-center justify-center shrink-0"
                            >
                              <IndianRupee className="w-4 h-4 stroke-[2.5]" />
                            </button>
                          )}
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
};
