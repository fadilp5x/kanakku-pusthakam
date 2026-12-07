import React, { useEffect, useState } from 'react';
import { IndianRupee, Trash2, X } from 'lucide-react';
import type { AttendanceRecord, AttendanceStatus, PaymentRecord, Worker } from '../types/ledger';
import { formatDisplayDate, formatINR, toWholeRupees } from '../utils/accounting';

interface SheetCellModalProps {
  isOpen: boolean;
  worker: Worker | null;
  date: string;
  record: AttendanceRecord | null;
  dayPayments: PaymentRecord[];
  onClose: () => void;
  onSetAttendance: (worker: Worker, date: string, status: AttendanceStatus, extraAmount?: number) => void;
  onOpenPayModal: (worker: Worker, date: string, todayEarned: number) => void;
  onDeletePayment: (paymentId: string) => void;
  onOpenPassbook: (worker: Worker) => void;
}

export const SheetCellModal: React.FC<SheetCellModalProps> = ({
  isOpen,
  worker,
  date,
  record,
  dayPayments,
  onClose,
  onSetAttendance,
  onOpenPayModal,
  onDeletePayment,
  onOpenPassbook,
}) => {
  const [otInput, setOtInput] = useState('0');

  useEffect(() => {
    if (!isOpen) return;
    setOtInput(String(toWholeRupees(record?.extraAmount ?? 0)));
  }, [isOpen, record]);

  if (!isOpen || !worker) return null;

  const currentStatus: AttendanceStatus = record ? record.status : 'UNMARKED';
  const totalPaidDay = dayPayments.reduce((sum, p) => sum + p.amount, 0);

  const handleStatusPick = (status: AttendanceStatus) => {
    const extra = status === 'FULL' || status === 'HALF' ? toWholeRupees(Number(otInput)) : 0;
    onSetAttendance(worker, date, status, extra);
  };

  const handleSaveOt = () => {
    if (currentStatus === 'FULL' || currentStatus === 'HALF') {
      onSetAttendance(worker, date, currentStatus, toWholeRupees(Number(otInput)));
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/50 backdrop-blur-md p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="sheet-cell-title"
    >
      <div className="w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl glass-modal p-6 pb-safe max-h-[92vh] overflow-y-auto">
        <div className="w-10 h-1.5 bg-slate-300/80 rounded-full mx-auto mb-4 sm:hidden" />

        <div className="flex items-start justify-between gap-3 mb-4">
          <div>
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenPassbook(worker);
              }}
              className="text-left group"
            >
              <h2 id="sheet-cell-title" className="text-lg font-extrabold text-slate-950 group-hover:underline">
                {worker.name}
              </h2>
            </button>
            <p className="text-sm text-slate-600 mt-0.5">
              {formatDisplayDate(date)} · Rate{' '}
              <span className="font-num font-semibold">
                {formatINR(record?.wageSnapshot ?? worker.dailyWage)}
              </span>
            </p>
          </div>
          <button
            type="button"
            aria-label="Close cell editor"
            onClick={onClose}
            className="min-h-[44px] min-w-[44px] -mt-2 -mr-2 flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* 4-State Attendance Picker */}
        <div className="mb-5">
          <span className="block text-xs font-bold text-slate-700 mb-2">Attendance Status</span>
          <div className="grid grid-cols-4 gap-2">
            {(
              [
                { value: 'FULL', label: 'Full', activeClass: 'bg-emerald-700 text-white border-emerald-700' },
                { value: 'HALF', label: 'Half', activeClass: 'bg-amber-600 text-white border-amber-600' },
                { value: 'ABSENT', label: 'Absent', activeClass: 'bg-red-700 text-white border-red-700' },
                { value: 'UNMARKED', label: 'Clear', activeClass: 'bg-slate-200 text-slate-900 border-slate-400' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => handleStatusPick(opt.value)}
                aria-pressed={currentStatus === opt.value}
                className={`min-h-[46px] rounded-xl border-2 text-xs sm:text-sm font-bold transition ${
                  currentStatus === opt.value
                    ? opt.activeClass
                    : 'bg-white text-slate-800 border-slate-300 hover:bg-slate-50'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* Overtime Input (only when FULL or HALF) */}
        {(currentStatus === 'FULL' || currentStatus === 'HALF') && (
          <div className="mb-5 rounded-xl bg-slate-50 border border-slate-200 p-3.5">
            <label htmlFor="sheet-ot-input" className="block text-xs font-bold text-slate-700 mb-1.5">
              Overtime / Extra Pay (+OT ₹)
            </label>
            <div className="flex items-center gap-2">
              <input
                id="sheet-ot-input"
                type="number"
                inputMode="numeric"
                min={0}
                step={1}
                value={otInput}
                onChange={(e) => setOtInput(e.target.value)}
                className="flex-1 min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 font-num font-bold text-slate-950"
              />
              <button
                type="button"
                onClick={handleSaveOt}
                className="min-h-[44px] px-4 rounded-xl bg-slate-900 text-white font-bold text-xs whitespace-nowrap hover:bg-slate-800"
              >
                Apply OT
              </button>
            </div>
            <div className="mt-2 text-xs text-slate-600 flex items-center justify-between">
              <span>Day Earned Total</span>
              <span className="font-num font-bold text-slate-950">
                {formatINR(record?.earnedAmount ?? 0)}
              </span>
            </div>
          </div>
        )}

        {/* Payments Logged on This Date */}
        <div className="border-t border-slate-200 pt-4">
          <div className="flex items-center justify-between mb-3">
            <div>
              <span className="text-xs font-bold text-slate-700">Payments on This Date</span>
              <div className="font-num text-sm font-bold text-emerald-700">
                {totalPaidDay > 0 ? `${formatINR(totalPaidDay)} Paid` : 'No payment logged'}
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenPayModal(worker, date, record?.earnedAmount ?? 0);
              }}
              className="min-h-[44px] px-4 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs flex items-center gap-1.5 whitespace-nowrap"
            >
              <IndianRupee className="w-3.5 h-3.5" />
              Add Payment
            </button>
          </div>

          {dayPayments.length > 0 && (
            <ul className="space-y-2">
              {dayPayments.map((p) => (
                <li
                  key={p.id}
                  className="rounded-xl bg-slate-50 border border-slate-200 px-3 py-2.5 flex items-center justify-between gap-2"
                >
                  <div>
                    <div className="font-num text-sm font-bold text-slate-950">
                      {formatINR(p.amount)}{' '}
                      <span className="font-sans text-xs font-semibold text-blue-800">
                        · {p.method}
                      </span>
                    </div>
                    {p.note && <div className="text-xs text-slate-600">{p.note}</div>}
                  </div>
                  <button
                    type="button"
                    aria-label={`Delete payment ${formatINR(p.amount)}`}
                    onClick={() => onDeletePayment(p.id)}
                    className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-slate-500 hover:text-red-700 hover:bg-red-50"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
};
