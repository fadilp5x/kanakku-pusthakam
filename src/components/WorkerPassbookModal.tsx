import React, { useMemo, useState } from 'react';
import { Check, Copy, IndianRupee, Share2, Trash2, X } from 'lucide-react';
import type { AttendanceRecord, PaymentRecord, Worker } from '../types/ledger';
import {
  buildWorkerPassbook,
  calculateWorkerSummary,
  formatINR,
  formatShortSheetDate,
  generateWhatsAppSummary,
} from '../utils/accounting';
import { ConfirmDialog } from './ConfirmDialog';

interface WorkerPassbookModalProps {
  worker: Worker | null;
  attendance: AttendanceRecord[];
  payments: PaymentRecord[];
  siteName: string;
  readOnly?: boolean;
  onClose: () => void;
  onQuickPay: (worker: Worker) => void;
  onDeletePayment: (paymentId: string) => void;
}

export const WorkerPassbookModal: React.FC<WorkerPassbookModalProps> = ({
  worker,
  attendance,
  payments,
  siteName,
  readOnly = false,
  onClose,
  onQuickPay,
  onDeletePayment,
}) => {
  const [copied, setCopied] = useState(false);
  const [pendingDeletePayment, setPendingDeletePayment] = useState<{
    id: string;
    amount: number;
    date: string;
  } | null>(null);

  const summary = useMemo(() => {
    if (!worker) return null;
    return calculateWorkerSummary(worker.id, attendance, payments);
  }, [worker, attendance, payments]);

  const entries = useMemo(() => {
    if (!worker) return [];
    return buildWorkerPassbook(worker.id, attendance, payments, 'DESC');
  }, [worker, attendance, payments]);

  if (!worker || !summary) return null;

  const whatsappText = generateWhatsAppSummary(worker, summary, entries, siteName);

  const handleCopySummary = async () => {
    try {
      await navigator.clipboard.writeText(whatsappText);
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    } catch {
      // Fallback copy via temporary textarea
      const ta = document.createElement('textarea');
      ta.value = whatsappText;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    }
  };

  const handleShareSummary = async () => {
    if (typeof navigator !== 'undefined' && navigator.share) {
      try {
        await navigator.share({
          title: `${worker.name} — Passbook`,
          text: whatsappText,
        });
        return;
      } catch {
        // User cancelled or share unsupported; fall back to copy
      }
    }
    await handleCopySummary();
  };

  return (
    <>
      <div
        className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/50 backdrop-blur-md p-0 sm:p-4"
        role="dialog"
        aria-modal="true"
        aria-labelledby="passbook-title"
      >
        <div className="w-full sm:max-w-2xl rounded-t-3xl sm:rounded-3xl glass-modal flex flex-col max-h-[92vh]">
          {/* Header */}
          <div className="px-5 pt-4 pb-4 border-b border-slate-200/70 shrink-0">
            <div className="w-10 h-1.5 bg-slate-300/80 rounded-full mx-auto mb-3 sm:hidden" />
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <h2 id="passbook-title" className="text-xl font-extrabold text-slate-950 truncate">
                    {worker.name}
                  </h2>
                  {!worker.isActive && (
                    <span className="text-xs font-bold text-slate-600">· Inactive</span>
                  )}
                </div>
                <p className="text-sm text-slate-600 mt-0.5">
                  {worker.role} · <span className="font-num font-semibold">{formatINR(worker.dailyWage)}/day</span>
                </p>
              </div>
              <button
                type="button"
                aria-label="Close passbook"
                onClick={onClose}
                className="min-h-[44px] min-w-[44px] -mt-1 -mr-2 flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Balance Summary Strip */}
            <div className="grid grid-cols-3 gap-2.5 mt-4">
              <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
                <div className="text-xs font-semibold text-slate-600">Total Earned</div>
                <div className="font-num text-base font-bold text-slate-950 mt-0.5">
                  {formatINR(summary.totalEarned)}
                </div>
                <div className="text-[11px] text-slate-500 mt-0.5">
                  {summary.totalDaysWorked}d worked
                </div>
              </div>
              <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
                <div className="text-xs font-semibold text-slate-600">Total Paid</div>
                <div className="font-num text-base font-bold text-emerald-700 mt-0.5">
                  {formatINR(summary.totalPaid)}
                </div>
                <div className="text-[11px] text-slate-500 mt-0.5">
                  {(() => {
                    const count = payments.filter((p) => p.workerId === worker.id).length;
                    return `${count} ${count === 1 ? 'payout' : 'payouts'}`;
                  })()}
                </div>
              </div>
              <div
                className={`rounded-xl border p-3 ${
                  summary.balance > 0
                    ? 'bg-red-50 border-red-200'
                    : summary.balance < 0
                    ? 'bg-blue-50 border-blue-200'
                    : 'bg-emerald-50 border-emerald-200'
                }`}
              >
                <div className="text-xs font-semibold text-slate-700">
                  {summary.balance > 0
                    ? 'Pending Due'
                    : summary.balance < 0
                    ? 'Advance Given'
                    : 'Status'}
                </div>
                <div
                  className={`font-num text-base font-extrabold mt-0.5 ${
                    summary.balance > 0
                      ? 'text-red-700'
                      : summary.balance < 0
                      ? 'text-blue-700'
                      : 'text-emerald-700'
                  }`}
                >
                  {summary.balance === 0 ? 'Settled' : formatINR(Math.abs(summary.balance))}
                </div>
                <div className="text-[11px] text-slate-600 mt-0.5">
                  {summary.balance > 0 ? 'To pay' : summary.balance < 0 ? 'Recoverable' : '₹0 due'}
                </div>
              </div>
            </div>

            {/* Action Bar */}
            <div className={`grid ${readOnly ? 'grid-cols-2' : 'grid-cols-3'} gap-2 mt-3.5`}>
              {!readOnly && (
                <button
                  type="button"
                  onClick={() => onQuickPay(worker)}
                  className="min-h-[44px] px-2 rounded-2xl glass-btn glass-btn-green text-white font-extrabold text-xs sm:text-sm flex items-center justify-center gap-1 whitespace-nowrap"
                >
                  <IndianRupee className="w-3.5 h-3.5 shrink-0" />
                  Pay / Settle
                </button>
              )}
              <button
                type="button"
                aria-label="Copy summary for WhatsApp"
                onClick={() => void handleCopySummary()}
                className="min-h-[44px] px-2 rounded-2xl glass-btn glass-btn-light text-slate-900 font-bold text-xs sm:text-sm flex items-center justify-center gap-1 whitespace-nowrap"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-emerald-700 shrink-0" /> : <Copy className="w-3.5 h-3.5 shrink-0" />}
                {copied ? 'Copied!' : 'Copy WA'}
              </button>
              <button
                type="button"
                onClick={() => void handleShareSummary()}
                className="min-h-[44px] px-2 rounded-2xl glass-btn glass-btn-light text-slate-900 font-bold text-xs sm:text-sm flex items-center justify-center gap-1 whitespace-nowrap"
              >
                <Share2 className="w-3.5 h-3.5 shrink-0" />
                Share
              </button>
            </div>
          </div>

          {/* Ledger Table */}
          <div className="flex-1 overflow-y-auto px-3 sm:px-5 py-3 pb-safe">
            {entries.length === 0 ? (
              <div className="py-12 text-center text-sm text-slate-500">
                No attendance or payment entries recorded yet for {worker.name}.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 text-[11px] font-bold text-slate-500">
                      <th className="py-2 pr-1.5">Date</th>
                      <th className="py-2 px-1.5">Entry</th>
                      <th className="py-2 px-1.5 text-right">Earned</th>
                      <th className="py-2 px-1.5 text-right">Paid</th>
                      <th className="py-2 pl-1.5 text-right">Balance</th>
                      <th className="py-2 pl-0.5 w-8">
                        <span className="sr-only">Action</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-[11px] sm:text-sm">
                    {entries.map((entry) => {
                      const shortDate = formatShortSheetDate(entry.date).slice(4); // e.g. "03 Dec"
                      return (
                        <tr key={entry.id} className="hover:bg-slate-50/70">
                          <td className="py-2.5 pr-1.5 font-semibold text-slate-800 whitespace-nowrap">
                            {shortDate}
                          </td>
                          <td className="py-2.5 px-1.5 max-w-[104px] sm:max-w-none">
                            {entry.kind === 'ATTENDANCE' ? (
                              <div>
                                <div className="flex items-center gap-1 flex-wrap">
                                  <span
                                    className={`font-bold ${
                                      entry.attendanceStatus === 'FULL'
                                        ? 'text-emerald-700'
                                        : entry.attendanceStatus === 'HALF'
                                        ? 'text-amber-700'
                                        : 'text-red-700'
                                    }`}
                                  >
                                    {entry.attendanceStatus === 'FULL'
                                      ? 'Full'
                                      : entry.attendanceStatus === 'HALF'
                                      ? 'Half'
                                      : 'Absent'}
                                  </span>
                                  {entry.extraAmount && entry.extraAmount > 0 ? (
                                    <span className="font-num text-[10px] font-bold text-orange-700">
                                      +OT {formatINR(entry.extraAmount)}
                                    </span>
                                  ) : null}
                                </div>
                                {entry.attendanceStatus !== 'ABSENT' && entry.wageSnapshot ? (
                                  <div className="text-[10px] text-slate-500 font-num">
                                    @{formatINR(entry.wageSnapshot)}
                                  </div>
                                ) : null}
                              </div>
                            ) : (
                              <div>
                                <span className="font-bold text-blue-800">
                                  {entry.paymentMethod === 'UPI' ? 'UPI' : 'Cash'}
                                </span>
                                {entry.paymentNote && (
                                  <div className="text-[10px] text-slate-500 truncate max-w-[96px] sm:max-w-[160px]">
                                    {entry.paymentNote}
                                  </div>
                                )}
                              </div>
                            )}
                          </td>
                          <td className="py-2.5 px-1.5 text-right font-num font-semibold text-slate-900 whitespace-nowrap">
                            {entry.earned > 0 ? formatINR(entry.earned) : '—'}
                          </td>
                          <td className="py-2.5 px-1.5 text-right font-num font-bold text-emerald-700 whitespace-nowrap">
                            {entry.paid > 0 ? formatINR(entry.paid) : '—'}
                          </td>
                          <td className="py-2.5 pl-1.5 text-right font-num whitespace-nowrap">
                            <div
                              className={`font-bold leading-tight ${
                                entry.runningBalance > 0
                                  ? 'text-red-700'
                                  : entry.runningBalance < 0
                                  ? 'text-blue-700'
                                  : 'text-emerald-700'
                              }`}
                            >
                              {entry.runningBalance === 0
                                ? '₹0'
                                : formatINR(Math.abs(entry.runningBalance))}
                            </div>
                            <div
                              className={`text-[10px] font-sans font-bold leading-tight ${
                                entry.runningBalance > 0
                                  ? 'text-red-600'
                                  : entry.runningBalance < 0
                                  ? 'text-blue-600'
                                  : 'text-emerald-600'
                              }`}
                            >
                              {entry.runningBalance > 0
                                ? 'Due'
                                : entry.runningBalance < 0
                                ? 'Adv'
                                : 'Settled'}
                            </div>
                          </td>
                          <td className="py-1.5 pl-0.5 text-right">
                            {!readOnly && entry.kind === 'PAYMENT' && entry.paymentId && (
                              <button
                                type="button"
                                aria-label={`Delete ${formatINR(entry.paid)} payment on ${entry.date}`}
                                onClick={() =>
                                  setPendingDeletePayment({
                                    id: entry.paymentId!,
                                    amount: entry.paid,
                                    date: entry.date,
                                  })
                                }
                                className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center rounded-lg text-slate-400 hover:text-red-700 hover:bg-red-50 transition"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      </div>

      <ConfirmDialog
        isOpen={!!pendingDeletePayment}
        title="Delete Payment Entry?"
        description={
          pendingDeletePayment
            ? `Remove the ${formatINR(pendingDeletePayment.amount)} payment recorded on ${formatShortSheetDate(
                pendingDeletePayment.date
              )} for ${worker.name}? Their balance will recalculate immediately.`
            : ''
        }
        confirmLabel="Delete Payment"
        destructive
        onCancel={() => setPendingDeletePayment(null)}
        onConfirm={() => {
          if (pendingDeletePayment) {
            onDeletePayment(pendingDeletePayment.id);
          }
          setPendingDeletePayment(null);
        }}
      />
    </>
  );
};
