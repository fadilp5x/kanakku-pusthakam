import React, { useState } from 'react';
import { Delete, Lock, ShieldCheck } from 'lucide-react';

interface PinLockScreenProps {
  expectedPin: string;
  siteName: string;
  onUnlock: () => void;
}

export const PinLockScreen: React.FC<PinLockScreenProps> = ({
  expectedPin,
  siteName,
  onUnlock,
}) => {
  const [entered, setEntered] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const handleDigit = (digit: string) => {
    if (entered.length >= 4) return;
    const next = entered + digit;
    setEntered(next);
    setErrorMsg('');

    if (next.length === 4) {
      if (next === expectedPin) {
        onUnlock();
      } else {
        setErrorMsg('Incorrect PIN. Try again.');
        setTimeout(() => {
          setEntered('');
        }, 280);
      }
    }
  };

  const handleBackspace = () => {
    setEntered((prev) => prev.slice(0, -1));
    setErrorMsg('');
  };

  const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9'];

  return (
    <div className="min-h-screen flex flex-col items-center justify-center px-6 py-10">
      <div className="w-full max-w-xs rounded-3xl glass-modal p-6 flex flex-col items-center">
        <div className="w-14 h-14 rounded-2xl glass-btn-blue text-white flex items-center justify-center mb-4">
          <Lock className="w-7 h-7" />
        </div>
        <h1 className="text-xl font-extrabold tracking-tight text-slate-950 text-center">
          {siteName}
        </h1>
        <p className="text-sm text-slate-600 mt-1 text-center">
          Enter your 4-digit owner PIN to unlock
        </p>

        {/* PIN Dots */}
        <div
          className="flex items-center gap-4 my-6"
          aria-label={`${entered.length} of 4 PIN digits entered`}
        >
          {[0, 1, 2, 3].map((idx) => (
            <div
              key={idx}
              className={`w-4 h-4 rounded-full border-2 transition-all ${
                idx < entered.length
                  ? 'bg-blue-600 border-blue-600 scale-110'
                  : 'bg-white/80 border-slate-400'
              }`}
            />
          ))}
        </div>

        <div className="h-5 mb-4 text-center">
          {errorMsg ? (
            <p className="text-sm font-semibold text-red-700" role="alert">
              {errorMsg}
            </p>
          ) : (
            <p className="text-xs text-slate-500 flex items-center justify-center gap-1">
              <ShieldCheck className="w-3.5 h-3.5 text-blue-600" />
              Protected Site Ledger
            </p>
          )}
        </div>

        {/* Large Thumb-Friendly Liquid Glass Keypad */}
        <div className="grid grid-cols-3 gap-2.5 w-full">
          {keys.map((digit) => (
            <button
              key={digit}
              type="button"
              onClick={() => handleDigit(digit)}
              aria-label={`Digit ${digit}`}
              className="min-h-[58px] rounded-2xl glass-btn glass-btn-light text-2xl font-num font-extrabold text-slate-950"
            >
              {digit}
            </button>
          ))}
          <button
            type="button"
            onClick={() => {
              setEntered('');
              setErrorMsg('');
            }}
            className="min-h-[58px] rounded-2xl glass-btn glass-btn-light text-xs font-extrabold text-slate-700"
          >
            Clear
          </button>
          <button
            type="button"
            onClick={() => handleDigit('0')}
            aria-label="Digit 0"
            className="min-h-[58px] rounded-2xl glass-btn glass-btn-light text-2xl font-num font-extrabold text-slate-950"
          >
            0
          </button>
          <button
            type="button"
            onClick={handleBackspace}
            aria-label="Backspace"
            className="min-h-[58px] rounded-2xl glass-btn glass-btn-light flex items-center justify-center text-slate-800"
          >
            <Delete className="w-6 h-6" />
          </button>
        </div>
      </div>
    </div>
  );
};
