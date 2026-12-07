import React, { useEffect, useState } from 'react';
import { Clock, X } from 'lucide-react';
import type { AttendanceRecord, Worker } from '../types/ledger';
import { formatDisplayDate, formatINR, toWholeRupees } from '../utils/accounting';

interface OvertimeModalProps {
  isOpen: boolean;
  worker: Worker | null;
  record: AttendanceRecord | null;
  onClose: () => void;
  onSave: (workerId: string, date: string, extraAmount: number) => void;
}

const PRESETS = [0, 100, 200, 300, 500];

export const OvertimeModal: React.FC<OvertimeModalProps> = ({
  isOpen,
  worker,
  record,
  onClose,
  onSave,
}) => {
  const [extraInput, setExtraInput] = useState('0');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!isOpen || !record) return;
    setExtraInput(String(toWholeRupees(record.extraAmount ?? 0)));
    setError('');
  }, [isOpen, record]);

  if (!isOpen || !worker || !record) return null;

  const baseWage =
    record.status === 'FULL'
      ? record.wageSnapshot
      : record.status === 'HALF'
      ? Math.round(record.wageSnapshot / 2)
      : 0;

  const parsedExtra = toWholeRupees(Number(extraInput));
  const previewTotal = baseWage + parsedExtra;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const numeric = Number(extraInput);
    if (extraInput.trim() === '' || !Number.isFinite(numeric) || numeric < 0) {
      setError('Enter 0 or a positive whole rupee amount for overtime.');
      return;
    }
    onSave(worker.id, record.date, toWholeRupees(numeric));
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/50 backdrop-blur-md p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="ot-modal-title"
    >
      <div className="w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl glass-modal p-6 pb-safe">
        <div className="w-10 h-1.5 bg-slate-300/80 rounded-full mx-auto mb-4 sm:hidden" />

        <div className="flex items-start justify-between gap-3 mb-4">
          <div>
            <h2 id="ot-modal-title" className="text-lg font-extrabold text-slate-950 flex items-center gap-2">
              <Clock className="w-5 h-5 text-blue-600" />
              Overtime / Extra Pay
            </h2>
            <p className="text-sm text-slate-600 mt-0.5">
              {worker.name} · {formatDisplayDate(record.date)}
            </p>
          </div>
          <button
            type="button"
            aria-label="Close overtime modal"
            onClick={onClose}
            className="min-h-[44px] min-w-[44px] -mt-2 -mr-2 flex items-center justify-center rounded-xl text-slate-500 hover:bg-white/60"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="ot-amount-input" className="block text-xs font-bold text-slate-700 mb-1.5">
              Extra / Overtime Amount (₹)
            </label>
            <div className="relative">
              <span className="absolute left-4 top-1/2 -translate-y-1/2 font-num text-xl font-bold text-slate-500">
                +₹
              </span>
              <input
                id="ot-amount-input"
                type="number"
                inputMode="numeric"
                min={0}
                step={1}
                value={extraInput}
                onChange={(e) => {
                  setExtraInput(e.target.value);
                  setError('');
                }}
                className="w-full min-h-[52px] rounded-2xl border-2 border-slate-300/90 bg-white/90 pl-12 pr-4 text-2xl font-num font-bold text-slate-950 focus:border-blue-600 focus:outline-none"
                autoFocus
              />
            </div>

            <div className="flex flex-wrap gap-2 mt-3">
              {PRESETS.map((amt) => (
                <button
                  key={amt}
                  type="button"
                  onClick={() => {
                    setExtraInput(String(amt));
                    setError('');
                  }}
                  className={`min-h-[40px] px-3.5 rounded-xl text-xs font-extrabold transition whitespace-nowrap glass-btn ${
                    parsedExtra === amt
                      ? 'glass-btn-blue text-white'
                      : 'glass-btn-light text-slate-800'
                  }`}
                >
                  {amt === 0 ? 'No OT (₹0)' : `+₹${amt}`}
                </button>
              ))}
            </div>
          </div>

          <div className="rounded-2xl glass-card px-4 py-3 flex items-center justify-between text-sm">
            <span className="text-slate-600 font-medium">
              {record.status === 'FULL' ? 'Full Day' : 'Half Day'} ({formatINR(baseWage)}) + OT ({formatINR(parsedExtra)})
            </span>
            <span className="font-num font-bold text-slate-950">{formatINR(previewTotal)}</span>
          </div>

          {error && (
            <p className="text-sm font-semibold text-red-700" role="alert">
              {error}
            </p>
          )}

          <button
            type="submit"
            className="w-full min-h-[50px] rounded-2xl glass-btn glass-btn-blue text-white font-extrabold text-sm"
          >
            Save Day Total · {formatINR(previewTotal)}
          </button>
        </form>
      </div>
    </div>
  );
};
