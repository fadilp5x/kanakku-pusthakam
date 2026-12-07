import React, { useEffect, useState } from 'react';
import { Calendar, IndianRupee, Receipt, X } from 'lucide-react';
import type { ExpenseCategory, PaymentMethod } from '../types/ledger';
import { formatDisplayDate, toWholeRupees } from '../utils/accounting';

interface ExpenseModalProps {
  isOpen: boolean;
  defaultDate: string;
  onClose: () => void;
  onSubmit: (payload: {
    date: string;
    title: string;
    category: ExpenseCategory;
    amount: number;
    method: PaymentMethod;
    note?: string;
  }) => void;
}

const QUICK_ITEMS: Array<{ label: string; category: ExpenseCategory }> = [
  { label: 'Tea & Snacks', category: 'TEA_FOOD' },
  { label: 'Cement', category: 'MATERIAL' },
  { label: 'Sand / Metal', category: 'MATERIAL' },
  { label: 'Auto / Transport', category: 'TRANSPORT' },
  { label: 'Hardware / Tools', category: 'TOOLS' },
];

const CATEGORIES: Array<{ key: ExpenseCategory; label: string }> = [
  { key: 'MATERIAL', label: 'Material' },
  { key: 'TRANSPORT', label: 'Transport' },
  { key: 'TEA_FOOD', label: 'Tea / Food' },
  { key: 'TOOLS', label: 'Tools' },
  { key: 'OTHER', label: 'Other' },
];

export const ExpenseModal: React.FC<ExpenseModalProps> = ({
  isOpen,
  defaultDate,
  onClose,
  onSubmit,
}) => {
  const [date, setDate] = useState(defaultDate);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<ExpenseCategory>('MATERIAL');
  const [amountInput, setAmountInput] = useState('');
  const [method, setMethod] = useState<PaymentMethod>('CASH');
  const [note, setNote] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    setDate(defaultDate);
    setTitle('');
    setCategory('MATERIAL');
    setAmountInput('');
    setMethod('CASH');
    setNote('');
    setError('');
  }, [isOpen, defaultDate]);

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = title.trim();
    if (!cleanTitle) {
      setError('Enter what the expense was for (e.g., Cement, Tea, Auto).');
      return;
    }
    const cleanAmount = toWholeRupees(Number(amountInput));
    if (cleanAmount <= 0) {
      setError('Enter a valid whole rupee amount greater than ₹0.');
      return;
    }

    onSubmit({
      date,
      title: cleanTitle,
      category,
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
      aria-labelledby="expense-modal-title"
    >
      <div className="w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl glass-modal p-6 pb-safe max-h-[92vh] overflow-y-auto">
        <div className="w-10 h-1.5 bg-slate-300/80 rounded-full mx-auto mb-4 sm:hidden" />

        <div className="flex items-start justify-between gap-3 mb-4">
          <div>
            <h2
              id="expense-modal-title"
              className="text-xl font-extrabold text-slate-950 flex items-center gap-2"
            >
              <Receipt className="w-5 h-5 text-blue-700 shrink-0" />
              Add Site Expense
            </h2>
            <p className="text-xs font-medium text-slate-600 mt-0.5">
              Logged under {formatDisplayDate(date)} · Separate from worker wages
            </p>
          </div>
          <button
            type="button"
            aria-label="Close expense modal"
            onClick={onClose}
            className="min-h-[44px] min-w-[44px] -mt-2 -mr-2 flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Quick Presets */}
          <div>
            <span className="block text-xs font-bold text-slate-700 mb-1.5">Quick Fill</span>
            <div className="flex flex-wrap gap-1.5">
              {QUICK_ITEMS.map((item) => (
                <button
                  key={item.label}
                  type="button"
                  onClick={() => {
                    setTitle(item.label);
                    setCategory(item.category);
                    setError('');
                  }}
                  className="min-h-[36px] px-3 rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 text-xs font-bold text-slate-800 active:scale-95 transition"
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>

          {/* Expense Title */}
          <div>
            <label htmlFor="expense-title-input" className="block text-xs font-bold text-slate-700 mb-1.5">
              Expense Item / Description
            </label>
            <input
              id="expense-title-input"
              type="text"
              maxLength={80}
              value={title}
              onChange={(e) => {
                setTitle(e.target.value);
                setError('');
              }}
              placeholder="e.g., Cement 10 bags, Tea & snacks, Auto"
              className="w-full min-h-[48px] rounded-xl border-2 border-slate-300 bg-white px-3.5 text-sm font-semibold text-slate-950 focus:border-slate-950 focus:outline-none"
            />
          </div>

          {/* Amount + Date */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="expense-amount-input" className="block text-xs font-bold text-slate-700 mb-1.5">
                Amount (₹)
              </label>
              <div className="relative">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500">
                  <IndianRupee className="w-4 h-4" />
                </span>
                <input
                  id="expense-amount-input"
                  type="number"
                  inputMode="numeric"
                  min={1}
                  step={1}
                  value={amountInput}
                  onChange={(e) => {
                    setAmountInput(e.target.value);
                    setError('');
                  }}
                  placeholder="0"
                  className="w-full min-h-[50px] rounded-xl border-2 border-slate-300 bg-white pl-9 pr-3 font-num text-xl font-extrabold text-slate-950 focus:border-slate-950 focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label htmlFor="expense-date-input" className="block text-xs font-bold text-slate-700 mb-1.5">
                Date
              </label>
              <div className="relative">
                <Calendar className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="expense-date-input"
                  type="date"
                  value={date}
                  onChange={(e) => {
                    if (e.target.value) setDate(e.target.value);
                  }}
                  className="w-full min-h-[50px] rounded-xl border-2 border-slate-300 bg-white pl-9 pr-2 text-xs font-bold text-slate-950 focus:border-slate-950 focus:outline-none"
                />
              </div>
            </div>
          </div>

          {/* Category */}
          <div>
            <span className="block text-xs font-bold text-slate-700 mb-1.5">Category</span>
            <div className="grid grid-cols-3 gap-1.5">
              {CATEGORIES.map((cat) => (
                <button
                  key={cat.key}
                  type="button"
                  aria-pressed={category === cat.key}
                  onClick={() => setCategory(cat.key)}
                  className={`min-h-[40px] rounded-xl border-2 text-xs font-bold transition ${
                    category === cat.key
                      ? 'bg-slate-950 text-white border-slate-950'
                      : 'bg-white text-slate-800 border-slate-300 hover:bg-slate-50'
                  }`}
                >
                  {cat.label}
                </button>
              ))}
            </div>
          </div>

          {/* Payment Method */}
          <div>
            <span className="block text-xs font-bold text-slate-700 mb-1.5">Paid By</span>
            <div className="grid grid-cols-2 gap-2.5">
              {(['CASH', 'UPI'] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  aria-pressed={method === m}
                  onClick={() => setMethod(m)}
                  className={`min-h-[44px] rounded-xl border-2 font-bold text-sm transition ${
                    method === m
                      ? m === 'CASH'
                        ? 'bg-emerald-700 text-white border-emerald-700'
                        : 'bg-blue-700 text-white border-blue-700'
                      : 'bg-white text-slate-800 border-slate-300 hover:bg-slate-50'
                  }`}
                >
                  {m === 'CASH' ? 'Cash' : 'UPI'}
                </button>
              ))}
            </div>
          </div>

          {/* Optional Note */}
          <div>
            <label htmlFor="expense-note-input" className="block text-xs font-bold text-slate-700 mb-1.5">
              Shop / Bill Note (Optional)
            </label>
            <input
              id="expense-note-input"
              type="text"
              maxLength={140}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="e.g., Bill #42, Shree Traders"
              className="w-full min-h-[44px] rounded-xl border border-slate-300 bg-white px-3.5 text-sm text-slate-950 focus:border-slate-950 focus:outline-none"
            />
          </div>

          {error && (
            <p className="text-xs font-bold text-red-700 bg-red-50 border border-red-200 rounded-xl px-3 py-2" role="alert">
              {error}
            </p>
          )}

          <button
            type="submit"
            className="w-full min-h-[52px] rounded-xl bg-blue-700 hover:bg-blue-800 text-white font-extrabold text-base active:scale-[0.99] transition shadow-xs"
          >
            Save Expense
          </button>
        </form>
      </div>
    </div>
  );
};
