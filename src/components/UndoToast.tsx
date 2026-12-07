import React from 'react';
import { RotateCcw, X } from 'lucide-react';

export interface UndoToastState {
  id: number;
  message: string;
  canUndo: boolean;
}

interface UndoToastProps {
  toast: UndoToastState | null;
  onUndo: () => void;
  onDismiss: () => void;
}

export const UndoToast: React.FC<UndoToastProps> = ({ toast, onUndo, onDismiss }) => {
  if (!toast) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed left-4 right-4 bottom-[calc(5.25rem+env(safe-area-inset-bottom))] z-50 flex justify-center pointer-events-none"
    >
      <div className="pointer-events-auto w-full max-w-md rounded-2xl glass-btn-dark text-white px-4 py-3 flex items-center justify-between gap-3">
        <p className="text-sm font-medium leading-snug text-slate-100 truncate">
          {toast.message}
        </p>
        <div className="flex items-center gap-1 shrink-0">
          {toast.canUndo && (
            <button
              type="button"
              onClick={onUndo}
              className="min-h-[40px] px-3.5 rounded-xl glass-btn glass-btn-blue text-white font-extrabold text-sm flex items-center gap-1.5 whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Undo
            </button>
          )}
          <button
            type="button"
            aria-label="Dismiss notification"
            onClick={onDismiss}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-300 hover:text-white hover:bg-white/10 transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
};
