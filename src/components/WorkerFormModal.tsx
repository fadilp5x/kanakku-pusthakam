import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import type { Worker } from '../types/ledger';
import { toWholeRupees } from '../utils/accounting';

interface WorkerFormModalProps {
  isOpen: boolean;
  editingWorker: Worker | null;
  onClose: () => void;
  onSubmit: (data: { name: string; role: string; dailyWage: number }) => void;
}

const COMMON_ROLES = ['Mason', 'Helper', 'Painter', 'Bar Bender', 'Carpenter', 'Electrician', 'Plumber'];

export const WorkerFormModal: React.FC<WorkerFormModalProps> = ({
  isOpen,
  editingWorker,
  onClose,
  onSubmit,
}) => {
  const [name, setName] = useState('');
  const [role, setRole] = useState('');
  const [dailyWageInput, setDailyWageInput] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    if (editingWorker) {
      setName(editingWorker.name);
      setRole(editingWorker.role);
      setDailyWageInput(String(editingWorker.dailyWage));
    } else {
      setName('');
      setRole('Helper');
      setDailyWageInput('800');
    }
    setError('');
  }, [isOpen, editingWorker]);

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = name.trim();
    const trimmedRole = role.trim();
    const wageNum = Number(dailyWageInput);

    if (!trimmedName) {
      setError('Please enter the worker name.');
      return;
    }
    if (!trimmedRole) {
      setError('Please enter or select a role.');
      return;
    }
    if (!dailyWageInput.trim() || !Number.isFinite(wageNum) || Math.round(wageNum) <= 0) {
      setError('Daily wage must be a positive whole rupee amount.');
      return;
    }

    onSubmit({
      name: trimmedName.slice(0, 80),
      role: trimmedRole.slice(0, 50),
      dailyWage: toWholeRupees(wageNum),
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/50 backdrop-blur-md p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="worker-form-title"
    >
      <div className="w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl glass-modal p-6 pb-safe max-h-[92vh] overflow-y-auto">
        <div className="w-10 h-1.5 bg-slate-300/80 rounded-full mx-auto mb-4 sm:hidden" />

        <div className="flex items-start justify-between gap-3 mb-5">
          <div>
            <h2 id="worker-form-title" className="text-lg font-extrabold text-slate-950">
              {editingWorker ? 'Edit Worker Details' : 'Add New Worker'}
            </h2>
            {editingWorker && (
              <p className="text-xs text-slate-600 mt-1">
                Changing daily wage only applies to future attendance. Past records stay locked.
              </p>
            )}
          </div>
          <button
            type="button"
            aria-label="Close worker form"
            onClick={onClose}
            className="min-h-[44px] min-w-[44px] -mt-2 -mr-2 flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="worker-name-input" className="block text-xs font-bold text-slate-700 mb-1.5">
              Worker Name
            </label>
            <input
              id="worker-name-input"
              type="text"
              maxLength={80}
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                setError('');
              }}
              placeholder="e.g. Raju M."
              className="w-full min-h-[48px] rounded-xl border-2 border-slate-300 bg-white px-3.5 text-base font-semibold text-slate-950 focus:border-slate-950 focus:outline-none"
              autoFocus
            />
          </div>

          <div>
            <label htmlFor="worker-role-input" className="block text-xs font-bold text-slate-700 mb-1.5">
              Role / Trade
            </label>
            <input
              id="worker-role-input"
              type="text"
              maxLength={50}
              value={role}
              onChange={(e) => {
                setRole(e.target.value);
                setError('');
              }}
              placeholder="e.g. Mason, Helper, Painter"
              className="w-full min-h-[48px] rounded-xl border-2 border-slate-300 bg-white px-3.5 text-base font-medium text-slate-950 focus:border-slate-950 focus:outline-none"
            />
            <div className="flex flex-wrap gap-1.5 mt-2">
              {COMMON_ROLES.map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setRole(r)}
                  className={`min-h-[34px] px-2.5 rounded-lg text-xs font-semibold border transition whitespace-nowrap ${
                    role === r
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  {r}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label htmlFor="worker-wage-input" className="block text-xs font-bold text-slate-700 mb-1.5">
              Daily Wage (₹ / day)
            </label>
            <div className="relative">
              <span className="absolute left-4 top-1/2 -translate-y-1/2 font-num text-lg font-bold text-slate-500">
                ₹
              </span>
              <input
                id="worker-wage-input"
                type="number"
                inputMode="numeric"
                min={1}
                step={1}
                value={dailyWageInput}
                onChange={(e) => {
                  setDailyWageInput(e.target.value);
                  setError('');
                }}
                placeholder="1000"
                className="w-full min-h-[50px] rounded-xl border-2 border-slate-300 bg-white pl-10 pr-4 text-xl font-num font-bold text-slate-950 focus:border-slate-950 focus:outline-none"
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
            className="w-full min-h-[52px] rounded-xl bg-slate-950 hover:bg-slate-800 text-white font-bold text-base active:scale-[0.99] transition"
          >
            {editingWorker ? 'Save Changes' : 'Add Worker to Site'}
          </button>
        </form>
      </div>
    </div>
  );
};
