import React, { useMemo } from 'react';
import { ChevronLeft, ChevronRight, Download, Users } from 'lucide-react';
import type { AttendanceRecord, ExpenseRecord, PaymentRecord, Worker } from '../types/ledger';
import {
  formatINR,
  formatMonthLabel,
  formatShortSheetDate,
  generateExcelSafeCSV,
  getDatesInMonthDescending,
  getSheetWorkersForMonth,
  getYearMonth,
  shiftYearMonth,
} from '../utils/accounting';
import { playFeedback } from '../utils/feedback';
import { useLanguage } from '../i18n/LanguageContext';

interface SheetTabProps {
  topBar?: React.ReactNode;
  readOnly?: boolean;
  selectedMonth: string;
  todayDate: string;
  workers: Worker[];
  attendance: AttendanceRecord[];
  payments: PaymentRecord[];
  expenses: ExpenseRecord[];
  onChangeMonth: (yearMonth: string) => void;
  onSelectCell: (worker: Worker, date: string) => void;
  onOpenPassbook: (worker: Worker) => void;
  onExportSuccess: (message: string) => void;
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

export const SheetTab: React.FC<SheetTabProps> = ({
  topBar,
  readOnly = false,
  selectedMonth,
  todayDate,
  workers,
  attendance,
  payments,
  expenses,
  onChangeMonth,
  onSelectCell,
  onOpenPassbook,
  onExportSuccess,
}) => {
  const { t } = useLanguage();

  const sheetWorkers = useMemo(
    () => getSheetWorkersForMonth(workers, attendance, payments, selectedMonth),
    [workers, attendance, payments, selectedMonth]
  );

  const dates = useMemo(() => {
    const currentMonth = getYearMonth(todayDate);
    const maxDate = selectedMonth === currentMonth ? todayDate : undefined;
    const baseDates = getDatesInMonthDescending(selectedMonth, maxDate);
    const dateSet = new Set(baseDates);
    for (const r of attendance) {
      if (r.date.startsWith(selectedMonth)) dateSet.add(r.date);
    }
    for (const p of payments) {
      if (p.date.startsWith(selectedMonth)) dateSet.add(p.date);
    }
    return Array.from(dateSet).sort((a, b) => (a < b ? 1 : -1));
  }, [selectedMonth, todayDate, attendance, payments]);

  const attLookup = useMemo(() => {
    const map = new Map<string, AttendanceRecord>();
    for (const r of attendance) {
      if (r.date.startsWith(selectedMonth)) {
        map.set(`${r.workerId}_${r.date}`, r);
      }
    }
    return map;
  }, [attendance, selectedMonth]);

  const payLookup = useMemo(() => {
    const map = new Map<string, number>();
    for (const p of payments) {
      if (p.date.startsWith(selectedMonth)) {
        const key = `${p.workerId}_${p.date}`;
        map.set(key, (map.get(key) ?? 0) + p.amount);
      }
    }
    return map;
  }, [payments, selectedMonth]);

  const handleExportCSV = () => {
    const csvContent = generateExcelSafeCSV(workers, attendance, payments, selectedMonth, expenses);
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `Kanakpustakam_${selectedMonth}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    playFeedback('save');
    onExportSuccess(`Exported Kanakpustakam_${selectedMonth}.csv for Excel`);
  };

  return (
    <section aria-label="Monthly Attendance Sheet Matrix" className="pb-6">
      {/* Liquid Glass Royal Blue Curved Header */}
      <div className="glass-header text-white rounded-b-[32px] pt-safe pb-5 px-4 sm:px-6">
        <div className="max-w-5xl mx-auto">
          {topBar}

          <div className="flex items-center justify-between gap-2.5">
            {/* Compact Liquid Glass Month Switcher */}
            <div className="inline-flex items-center gap-0.5 glass-btn-light rounded-2xl p-1">
              <button
                type="button"
                aria-label="Previous sheet month"
                onClick={() => {
                  playFeedback('tap');
                  onChangeMonth(shiftYearMonth(selectedMonth, -1));
                }}
                className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl text-slate-800 hover:bg-white/70 active:scale-95 transition"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <span className="px-2 text-xs sm:text-sm font-extrabold text-slate-950 whitespace-nowrap">
                {formatMonthLabel(selectedMonth)}
              </span>
              <button
                type="button"
                aria-label="Next sheet month"
                onClick={() => {
                  playFeedback('tap');
                  onChangeMonth(shiftYearMonth(selectedMonth, 1));
                }}
                className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl text-slate-800 hover:bg-white/70 active:scale-95 transition"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            {/* Liquid Glass Green Export Excel CTA */}
            <button
              type="button"
              aria-label="Export Excel (.csv)"
              onClick={handleExportCSV}
              className="min-h-[44px] px-4 rounded-2xl glass-btn glass-btn-green text-white font-extrabold text-xs sm:text-sm inline-flex items-center gap-2 whitespace-nowrap"
            >
              <Download className="w-4 h-4 shrink-0" />
              <span>{t('excel')}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Sheet Body */}
      <div className="max-w-5xl mx-auto px-3.5 sm:px-6 mt-4 space-y-3">
        {/* Intuitive Emoji & Color Legend */}
        <div className="flex items-center justify-between gap-2 flex-wrap px-1">
          <div className="flex items-center gap-x-3 gap-y-1.5 flex-wrap text-xs font-bold text-slate-700">
            <span className="inline-flex items-center gap-1">
              <span aria-hidden="true">✅</span>
              <span>{t('full')}</span>
            </span>
            <span className="inline-flex items-center gap-1">
              <span aria-hidden="true">🌗</span>
              <span>{t('half')}</span>
            </span>
            <span className="inline-flex items-center gap-1">
              <span aria-hidden="true">❌</span>
              <span>{t('absent')}</span>
            </span>
            <span className="inline-flex items-center gap-1">
              <span aria-hidden="true">💰</span>
              <span>{t('adv')}</span>
            </span>
            <span className="inline-flex items-center gap-1 text-emerald-700">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-600" />
              <span>{t('paid')}</span>
            </span>
            <span className="inline-flex items-center gap-1 text-amber-700">
              <span className="w-2.5 h-2.5 rounded-full bg-amber-500" />
              <span>Due</span>
            </span>
          </div>

          {sheetWorkers.length > 0 && (
            <span className="inline-flex items-center gap-1 rounded-xl glass-card px-2.5 py-1 text-[11px] font-extrabold text-slate-700 font-num">
              <Users className="w-3.5 h-3.5 text-blue-600" />
              {sheetWorkers.length}
            </span>
          )}
        </div>

        {/* Excel-Style Scrollable Matrix inside Liquid Glass Container */}
        {sheetWorkers.length === 0 ? (
          <div className="rounded-3xl glass-card p-8 text-center text-sm font-semibold text-slate-600">
            {t('noWorkersYet')} ({formatMonthLabel(selectedMonth)})
          </div>
        ) : (
          <div className="rounded-3xl glass-card overflow-hidden">
            <div className="overflow-auto max-h-[calc(100vh-16.5rem)]">
              <table className="border-collapse w-max min-w-full text-xs">
                <thead>
                  <tr>
                    <th
                      scope="col"
                      className="sticky top-0 left-0 z-30 bg-slate-50/95 backdrop-blur-md border-b border-r border-slate-200/80 px-3 py-3 text-left font-extrabold text-slate-700 min-w-[92px]"
                    >
                      Date
                    </th>
                    {sheetWorkers.map((worker) => (
                      <th
                        key={worker.id}
                        scope="col"
                        className="sticky top-0 z-20 bg-slate-50/95 backdrop-blur-md border-b border-r border-slate-200/60 px-2 py-2.5 text-center min-w-[82px] max-w-[104px]"
                      >
                        <button
                          type="button"
                          onClick={() => {
                            playFeedback('tap');
                            onOpenPassbook(worker);
                          }}
                          className="w-full flex flex-col items-center gap-1 group focus-visible:outline-none"
                        >
                          <span
                            className={`w-8 h-8 rounded-xl font-extrabold text-[11px] flex items-center justify-center shrink-0 ${
                              worker.isActive
                                ? 'bg-blue-500/15 text-blue-800 border border-white'
                                : 'bg-slate-200 text-slate-600'
                            }`}
                          >
                            {getInitials(worker.name)}
                          </span>
                          <span className="font-extrabold text-slate-900 truncate max-w-[78px] group-hover:text-blue-700 transition-colors">
                            {worker.name.split(' ')[0]}
                          </span>
                        </button>
                      </th>
                    ))}
                  </tr>
                </thead>

                <tbody className="divide-y divide-slate-200/50">
                  {dates.map((date) => {
                    const isTodayRow = date === todayDate;
                    return (
                      <tr key={date} className="hover:bg-white/40">
                        <th
                          scope="row"
                          className={`sticky left-0 z-10 border-r border-slate-200/80 px-3 py-2 text-left font-extrabold whitespace-nowrap backdrop-blur-md ${
                            isTodayRow
                              ? 'bg-blue-50/95 text-blue-950'
                              : 'bg-white/90 text-slate-800'
                          }`}
                        >
                          <div className="text-xs tracking-normal">{formatShortSheetDate(date)}</div>
                          {isTodayRow && (
                            <span className="inline-block mt-0.5 rounded-md bg-blue-600 px-1.5 py-0.5 text-[9px] font-extrabold text-white leading-none">
                              {t('today')}
                            </span>
                          )}
                        </th>

                        {sheetWorkers.map((worker) => {
                          const key = `${worker.id}_${date}`;
                          const rec = attLookup.get(key) ?? null;
                          const paid = payLookup.get(key) ?? 0;

                          const isWorked = rec && (rec.status === 'FULL' || rec.status === 'HALF');
                          const isAbsent = rec && rec.status === 'ABSENT';
                          const statusEmoji =
                            rec?.status === 'FULL'
                              ? '✅'
                              : rec?.status === 'HALF'
                              ? '🌗'
                              : rec?.status === 'ABSENT'
                              ? '❌'
                              : '';

                          let cellContent: React.ReactNode = (
                            <span className="text-slate-300 font-bold">—</span>
                          );

                          if (isWorked && paid > 0) {
                            cellContent = (
                              <span className="inline-flex flex-col items-center justify-center gap-0.5 w-full rounded-xl glass-btn-green px-1.5 py-1.5 text-white">
                                <span className="inline-flex items-center gap-0.5">
                                  <span
                                    aria-hidden="true"
                                    className="w-5 h-5 rounded-full bg-white/95 flex items-center justify-center text-[12px] leading-none shadow-2xs"
                                  >
                                    {statusEmoji}
                                  </span>
                                  {rec.extraAmount > 0 && (
                                    <span aria-hidden="true" className="text-[11px] leading-none">
                                      ⏰
                                    </span>
                                  )}
                                </span>
                                <span className="text-[10px] font-extrabold text-emerald-50 leading-none">
                                  {t('paid')}
                                </span>
                              </span>
                            );
                          } else if (isWorked) {
                            cellContent = (
                              <span className="inline-flex flex-col items-center justify-center gap-0.5 w-full rounded-xl glass-btn-amber px-1.5 py-1.5 text-white">
                                <span className="inline-flex items-center gap-0.5">
                                  <span
                                    aria-hidden="true"
                                    className="w-5 h-5 rounded-full bg-white/95 flex items-center justify-center text-[12px] leading-none shadow-2xs"
                                  >
                                    {statusEmoji}
                                  </span>
                                  {rec.extraAmount > 0 && (
                                    <span aria-hidden="true" className="text-[11px] leading-none">
                                      ⏰
                                    </span>
                                  )}
                                </span>
                                <span className="text-[10px] font-extrabold text-amber-50 leading-none">
                                  Due
                                </span>
                              </span>
                            );
                          } else if (isAbsent && paid > 0) {
                            cellContent = (
                              <span className="inline-flex flex-col items-center justify-center gap-0.5 w-full rounded-xl glass-btn-red px-1.5 py-1.5 text-white">
                                <span
                                  aria-hidden="true"
                                  className="w-5 h-5 rounded-full bg-white/95 flex items-center justify-center text-[11px] leading-none shadow-2xs"
                                >
                                  ❌
                                </span>
                                <span className="font-num text-[10px] font-extrabold text-red-50 leading-none">
                                  {formatINR(paid)}
                                </span>
                              </span>
                            );
                          } else if (isAbsent) {
                            cellContent = (
                              <span className="inline-flex items-center justify-center w-full rounded-xl glass-btn-red px-2 py-2 text-white">
                                <span
                                  aria-hidden="true"
                                  className="w-6 h-6 rounded-full bg-white/95 flex items-center justify-center text-[12px] leading-none shadow-2xs"
                                >
                                  ❌
                                </span>
                              </span>
                            );
                          } else if (paid > 0) {
                            cellContent = (
                              <span className="inline-flex flex-col items-center justify-center gap-0.5 w-full rounded-xl glass-btn-blue px-1.5 py-1.5 text-white">
                                <span
                                  aria-hidden="true"
                                  className="w-5 h-5 rounded-full bg-white/95 flex items-center justify-center text-[12px] leading-none shadow-2xs"
                                >
                                  💰
                                </span>
                                <span className="font-num text-[10px] font-extrabold leading-none">
                                  {formatINR(paid)}
                                </span>
                              </span>
                            );
                          }

                          return (
                            <td
                              key={key}
                              className="border-r border-slate-200/40 p-1 text-center align-middle"
                            >
                              <button
                                type="button"
                                aria-label={
                                  readOnly
                                    ? `View ${worker.name} passbook`
                                    : `Edit ${worker.name} on ${date}`
                                }
                                onClick={() => {
                                  playFeedback('tap');
                                  if (readOnly) {
                                    onOpenPassbook(worker);
                                  } else {
                                    onSelectCell(worker, date);
                                  }
                                }}
                                className="w-full min-h-[48px] flex items-center justify-center rounded-xl hover:bg-white/60 active:scale-95 transition focus-visible:outline-2 focus-visible:outline-blue-700"
                              >
                                {cellContent}
                              </button>
                            </td>
                          );
                        })}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </section>
  );
};
