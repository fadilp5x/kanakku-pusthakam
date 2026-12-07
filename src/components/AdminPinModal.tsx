import React, { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { Delete, Loader2, Lock, ShieldCheck, X } from 'lucide-react';
import { useLanguage } from '../i18n/LanguageContext';
import { playFeedback } from '../utils/feedback';
import {
  claimAdminPinOnServer,
  fetchServerConfigStatus,
  verifyAdminPinOnServer,
} from '../services/telegramBackup';

interface AdminPinModalProps {
  onUnlocked: (token: string) => void;
  onClose: () => void;
}

export const AdminPinModal: React.FC<AdminPinModalProps> = ({ onUnlocked, onClose }) => {
  const { t } = useLanguage();
  const [pin, setPin] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [checkingConfig, setCheckingConfig] = useState(true);
  const [needsInitialClaim, setNeedsInitialClaim] = useState(false);

  useEffect(() => {
    let active = true;
    void fetchServerConfigStatus().then((cfg) => {
      if (!active) return;
      setNeedsInitialClaim(!cfg.adminPinConfigured && !cfg.adminPinClaimed);
      setCheckingConfig(false);
    });
    return () => {
      active = false;
    };
  }, []);

  const handleDigit = (d: string) => {
    if (pin.length >= 8 || loading) return;
    playFeedback('tap');
    setError(null);
    setPin((prev) => prev + d);
  };

  const handleBackspace = () => {
    if (!pin || loading) return;
    playFeedback('tap');
    setError(null);
    setPin((prev) => prev.slice(0, -1));
  };

  const handleSubmit = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (pin.length < 4 || loading) {
      setError('Enter 4 to 8 digits.');
      return;
    }

    setLoading(true);
    setError(null);

    const res = needsInitialClaim
      ? await claimAdminPinOnServer(pin)
      : await verifyAdminPinOnServer(pin);

    setLoading(false);

    if (res.ok && res.token) {
      playFeedback('paid');
      onUnlocked(res.token);
      return;
    }

    if ('needsSetup' in res && res.needsSetup) {
      setNeedsInitialClaim(true);
    }

    playFeedback('absent');
    setPin('');
    setError(res.error || 'Incorrect Admin PIN.');
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/55 backdrop-blur-md p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="admin-pin-title"
      onClick={onClose}
    >
      <motion.div
        initial={{ y: 40, opacity: 0, scale: 0.96 }}
        animate={{ y: 0, opacity: 1, scale: 1 }}
        exit={{ y: 40, opacity: 0, scale: 0.96 }}
        transition={{ type: 'spring', stiffness: 360, damping: 30 }}
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-sm rounded-t-3xl sm:rounded-3xl glass-modal p-6 pb-safe text-slate-950"
      >
        <div className="flex items-start justify-between gap-3 mb-4">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl glass-btn-blue text-white flex items-center justify-center shrink-0">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <h2 id="admin-pin-title" className="text-lg font-extrabold tracking-tight text-slate-950">
                {t('adminPinTitle')}
              </h2>
              <p className="text-xs text-slate-600 mt-0.5 leading-snug">
                {checkingConfig
                  ? 'Checking Admin security...'
                  : needsInitialClaim
                  ? t('adminPinSetupDesc')
                  : t('adminPinDesc')}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('close')}
            className="w-10 h-10 rounded-xl glass-btn-light text-slate-600 flex items-center justify-center shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)}>
          {/* Visual PIN Dots */}
          <div className="flex items-center justify-center gap-2.5 my-5 min-h-[36px]">
            {Array.from({ length: Math.max(4, pin.length) }).map((_, i) => (
              <div
                key={i}
                className={`w-4 h-4 rounded-full transition-all duration-150 ${
                  i < pin.length
                    ? 'bg-blue-600 scale-110 shadow-sm shadow-blue-500/40'
                    : 'bg-slate-300/80 border border-white'
                }`}
              />
            ))}
          </div>

          {error && (
            <div className="mb-4 rounded-2xl bg-red-50/90 border border-red-200 px-3.5 py-2.5 text-xs font-bold text-red-700 text-center">
              {error}
            </div>
          )}

          {/* Tactile Liquid Glass Numeric Keypad */}
          <div className="grid grid-cols-3 gap-2.5 mb-4">
            {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((digit) => (
              <button
                key={digit}
                type="button"
                onClick={() => handleDigit(digit)}
                className="min-h-[52px] rounded-2xl glass-btn glass-btn-light text-slate-900 font-num text-xl font-extrabold flex items-center justify-center"
              >
                {digit}
              </button>
            ))}
            <button
              type="button"
              onClick={() => setPin('')}
              className="min-h-[52px] rounded-2xl glass-btn glass-btn-light text-slate-600 text-xs font-extrabold flex items-center justify-center"
            >
              CLR
            </button>
            <button
              type="button"
              onClick={() => handleDigit('0')}
              className="min-h-[52px] rounded-2xl glass-btn glass-btn-light text-slate-900 font-num text-xl font-extrabold flex items-center justify-center"
            >
              0
            </button>
            <button
              type="button"
              onClick={handleBackspace}
              aria-label="Backspace"
              className="min-h-[52px] rounded-2xl glass-btn glass-btn-light text-slate-700 flex items-center justify-center"
            >
              <Delete className="w-5 h-5" />
            </button>
          </div>

          <button
            type="submit"
            disabled={pin.length < 4 || loading || checkingConfig}
            className="w-full min-h-[52px] rounded-2xl glass-btn glass-btn-blue text-white text-sm font-extrabold flex items-center justify-center gap-2 disabled:opacity-50"
          >
            {loading ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Lock className="w-4 h-4" />
            )}
            {needsInitialClaim ? t('setAdminPin') : t('unlockAdmin')}
          </button>
        </form>
      </motion.div>
    </motion.div>
  );
};
