import React, { useEffect, useState } from 'react';
import { Banknote, Smartphone, X } from 'lucide-react';
import type { PaymentMethod, Worker, WorkerSummary } from '../types/ledger';
import { formatDisplayDate, formatINR, toWholeRupees } from '../utils/accounting';

interface QuickPayModalProps {
  isOpen: boolean;
  worker: Worker | null;
  summary: WorkerSummary | null;
  date: string;
  todayEarned: number;
  defaultToFullDue?: boolean;
  onClose: () => void;
  onSubmit: (payload: {
    workerId: string;
    date: string;
    amount: number;
    method: PaymentMethod;
    note?: string;
  }) => void;
}

export const QuickPayModal: React.FC<QuickPayModalProps> = ({
  isOpen,
  worker,
  summary,
  date,
  todayEarned,
  defaultToFullDue = false,
  onClose,
  onSubmit,
}) => {
  const [amountInput, setAmountInput] = useState('');
  const [method, setMethod] = useState<PaymentMethod>('CASH');
  const [payDate, setPayDate] = useState(date);
  const [note, setNote] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!isOpen || !worker || !summary) return;
    setPayDate(date);
    setMethod('CASH');
    setNote('');
    setError('');

    const suggested = defaultToFullDue
      ? summary.balance > 0
        ? summary.balance
        : worker.dailyWage
      : todayEarned > 0
      ? todayEarned
      : summary.balance > 0
      ? summary.balance
      : worker.dailyWage;

    setAmountInput(suggested > 0 ? String(toWholeRupees(suggested)) : '');
  }, [isOpen, worker, summary, date, todayEarned, defaultToFullDue]);

  if (!isOpen || !worker || !summary) return null;

  const parsedAmount = toWholeRupees(Number(amountInput));
  const quickOptions: Array<{ label: string; amount: number }> = [];
  if (todayEarned > 0) {
    quickOptions.push({ label: `Today (${formatINR(todayEarned)})`, amount: todayEarned });
  }
  if (summary.balance > 0 && summary.balance !== todayEarned) {
    quickOptions.push({ label: `Full Due (${formatINR(summary.balance)})`, amount: summary.balance });
  }
  if (worker.dailyWage > 0 && worker.dailyWage !== todayEarned && worker.dailyWage !== summary.balance) {
    quickOptions.push({ label: `1 Day (${formatINR(worker.dailyWage)})`, amount: worker.dailyWage });
  }

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const numeric = Number(amountInput);
    if (!amountInput.trim() || !Number.isFinite(numeric) || Math.round(numeric) <= 0) {
      setError('Enter a valid positive whole rupee amount.');
      return;
    }
    const cleanAmount = toWholeRupees(numeric);
    onSubmit({
      workerId: worker.id,
      date: payDate,
      amount: cleanAmount,
      method,
      note: note.trim() || undefined,
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/50 backdrop-blur-md p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="quick-pay-title"
    >
      <div className="w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl glass-modal p-6 pb-safe max-h-[92vh] overflow-y-auto">
        <div className="w-10 h-1.5 bg-slate-300/80 rounded-full mx-auto mb-4 sm:hidden" />

        <div className="flex items-start justify-between gap-3 mb-4">
          <div>
            <h2 id="quick-pay-title" className="text-lg font-extrabold text-slate-950">
              Record Payment
            </h2>
            <p className="text-sm text-slate-600 mt-0.5">
              {worker.name} · {worker.role}
            </p>
          </div>
          <button
            type="button"
            aria-label="Close payment modal"
            onClick={onClose}
            className="min-h-[44px] min-w-[44px] -mt-2 -mr-2 flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Current Balance Context Strip */}
        <div className="rounded-xl bg-slate-50 border border-slate-200 px-4 py-3 mb-5 flex items-center justify-between">
          <span className="text-xs font-semibold text-slate-600">Current Balance</span>
          <span
            className={`font-num text-sm font-bold ${
              summary.balance > 0
                ? 'text-red-700'
                : summary.balance < 0
                ? 'text-blue-700'
                : 'text-emerald-700'
            }`}
          >
            {summary.balance > 0
              ? `${formatINR(summary.balance)} Due`
              : summary.balance < 0
              ? `${formatINR(Math.abs(summary.balance))} Adv`
              : 'Settled'}
          </span>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label
              htmlFor="pay-amount-input"
              className="block text-xs font-bold text-slate-700 mb-1.5"
            >
              Amount Paid (₹ Whole Rupees)
            </label>
            <div className="relative">
              <span className="absolute left-4 top-1/2 -translate-y-1/2 font-num text-xl font-bold text-slate-500">
                ₹
              </span>
              <input
                id="pay-amount-input"
                type="number"
                inputMode="numeric"
                min={1}
                step={1}
                value={amountInput}
                onChange={(e) => {
                  setAmountInput(e.target.value);
                  setError('');
                }}
                placeholder="1000"
                className="w-full min-h-[54px] rounded-xl border-2 border-slate-300 bg-white pl-10 pr-4 text-2xl font-num font-bold text-slate-950 focus:border-slate-950 focus:outline-none"
                autoFocus
              />
            </div>

            {quickOptions.length > 0 && (
              <div className="flex flex-wrap gap-2 mt-2.5">
                {quickOptions.map((opt) => (
                  <button
                    key={opt.label}
                    type="button"
                    onClick={() => {
                      setAmountInput(String(opt.amount));
                      setError('');
                    }}
                    className={`min-h-[38px] px-3 rounded-lg text-xs font-bold border transition whitespace-nowrap ${
                      parsedAmount === opt.amount
                        ? 'bg-slate-900 text-white border-slate-900'
                        : 'bg-white text-slate-800 border-slate-300 hover:bg-slate-100'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Payment Method Toggle */}
          <div>
            <span className="block text-xs font-bold text-slate-700 mb-1.5">Payment Mode</span>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setMethod('CASH')}
                aria-pressed={method === 'CASH'}
                className={`min-h-[48px] rounded-xl border-2 font-bold text-sm flex items-center justify-center gap-2 transition ${
                  method === 'CASH'
                    ? 'bg-emerald-700 text-white border-emerald-700'
                    : 'bg-white text-slate-800 border-slate-300 hover:bg-slate-50'
                }`}
              >
                <Banknote className="w-4 h-4" />
                Cash
              </button>
              <button
                type="button"
                onClick={() => setMethod('UPI')}
                aria-pressed={method === 'UPI'}
                className={`min-h-[48px] rounded-xl border-2 font-bold text-sm flex items-center justify-center gap-2 transition ${
                  method === 'UPI'
                    ? 'bg-blue-700 text-white border-blue-700'
                    : 'bg-white text-slate-800 border-slate-300 hover:bg-slate-50'
                }`}
              >
                <Smartphone className="w-4 h-4" />
                UPI
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="pay-date-input"
                className="block text-xs font-bold text-slate-700 mb-1.5"
              >
                Payment Date
              </label>
              <input
                id="pay-date-input"
                type="date"
                value={payDate}
                onChange={(e) => setPayDate(e.target.value)}
                className="w-full min-h-[46px] rounded-xl border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-900 focus:border-slate-950 focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="pay-note-input"
                className="block text-xs font-bold text-slate-700 mb-1.5"
              >
                Note (Optional)
              </label>
              <input
                id="pay-note-input"
                type="text"
                maxLength={140}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Advance / Weekly settle"
                className="w-full min-h-[46px] rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-slate-950 focus:outline-none"
              />
            </div>
          </div>

          {error && (
            <p className="text-sm font-semibold text-red-700" role="alert">
              {error}
            </p>
          )}

          <button
            type="submit"
            className="w-full min-h-[52px] rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-base active:scale-[0.99] transition shadow-xs"
          >
            {parsedAmount > 0
              ? `Save ${method} Payment · ${formatINR(parsedAmount)}`
              : `Save ${method} Payment`}
          </button>

          <p className="text-xs text-slate-500 text-center">
            Logging for {formatDisplayDate(payDate)}
          </p>
        </form>
      </div>
    </div>
  );
};
