import React, { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Cloud,
  LogOut,
  Send,
  ShieldCheck,
  Volume2,
  VolumeX,
  X,
  CheckCircle2,
  AlertCircle,
  Loader2,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import { KanakpustakamLogo } from './KanakpustakamLogo';
import { useLanguage } from '../i18n/LanguageContext';
import { playFeedback } from '../utils/feedback';
import type { TelegramBackupStatus } from '../services/telegramBackup';

interface TopBrandBarProps {
  authUser: User | null;
  authLoading: boolean;
  soundEnabled: boolean;
  telegramStatus: TelegramBackupStatus;
  onToggleSound: () => void;
  onSignInGoogle: () => void;
  onSignOut: () => void;
  onOpenAdmin: () => void;
  onSendTelegramNow: () => void;
  isAdminUnlocked: boolean;
}

const GoogleGIcon: React.FC<{ className?: string }> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
    <path
      fill="#4285F4"
      d="M23.49 12.27c0-.79-.07-1.55-.2-2.27H12v4.3h6.44a5.5 5.5 0 0 1-2.39 3.61v3h3.87c2.26-2.08 3.57-5.15 3.57-8.64Z"
    />
    <path
      fill="#34A853"
      d="M12 24c3.24 0 5.95-1.07 7.93-2.91l-3.87-3c-1.07.72-2.45 1.15-4.06 1.15-3.12 0-5.77-2.11-6.72-4.95H1.28v3.1A12 12 0 0 0 12 24Z"
    />
    <path
      fill="#FBBC05"
      d="M5.28 14.29A7.2 7.2 0 0 1 4.9 12c0-.8.14-1.57.38-2.29v-3.1H1.28A12 12 0 0 0 0 12c0 1.94.46 3.77 1.28 5.39l4-3.1Z"
    />
    <path
      fill="#EA4335"
      d="M12 4.76c1.76 0 3.34.61 4.59 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.28 6.61l4 3.1C6.23 6.87 8.88 4.76 12 4.76Z"
    />
  </svg>
);

export const TopBrandBar: React.FC<TopBrandBarProps> = ({
  authUser,
  authLoading,
  soundEnabled,
  telegramStatus,
  onToggleSound,
  onSignInGoogle,
  onSignOut,
  onOpenAdmin,
  onSendTelegramNow,
  isAdminUnlocked,
}) => {
  const { lang, toggleLang, t } = useLanguage();
  const [accountOpen, setAccountOpen] = useState(false);

  const initials = (authUser?.displayName || authUser?.email || 'U')
    .trim()
    .slice(0, 2)
    .toUpperCase();

  return (
    <>
      <div className="flex items-center justify-between gap-1.5 sm:gap-2 pb-3 mb-3 border-b border-white/20">
        {/* Left: Kanakpustakam Brand Mark */}
        <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
          <div className="rounded-xl p-0.5 glass-surface-blue shrink-0">
            <KanakpustakamLogo size={30} />
          </div>
          <div className="leading-tight min-w-0">
            <div className="text-[13px] sm:text-base font-extrabold tracking-tight text-white truncate">
              {t('appName')}
            </div>
            <div className="text-[9.5px] sm:text-[10px] font-bold text-blue-100/95 truncate">
              {t('appNameSub')}
            </div>
          </div>
        </div>

        {/* Right: Language Toggle, Sound, Admin Shield, Google Login / Account */}
        <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
          {/* Malayalam / English Toggle */}
          <button
            type="button"
            onClick={() => {
              playFeedback('tap');
              toggleLang();
            }}
            aria-label={lang === 'en' ? 'Switch to Malayalam' : 'Switch to English'}
            className="h-8 sm:h-9 px-2 sm:px-2.5 rounded-xl glass-surface-blue text-white text-[11px] sm:text-xs font-extrabold flex items-center justify-center active:scale-95 transition whitespace-nowrap shrink-0"
          >
            {lang === 'en' ? 'മല' : 'EN'}
          </button>

          {/* Sound Toggle */}
          <button
            type="button"
            onClick={onToggleSound}
            aria-label={soundEnabled ? 'Mute tap sounds' : 'Enable tap sounds'}
            aria-pressed={soundEnabled}
            className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl glass-surface-blue text-white flex items-center justify-center active:scale-95 transition shrink-0"
          >
            {soundEnabled ? <Volume2 className="w-3.5 h-3.5 sm:w-4 sm:h-4" /> : <VolumeX className="w-3.5 h-3.5 sm:w-4 sm:h-4 opacity-70" />}
          </button>

          {/* Admin Shield Button */}
          <button
            type="button"
            onClick={() => {
              playFeedback('tap');
              onOpenAdmin();
            }}
            aria-label={t('adminOverview')}
            title={t('adminOverview')}
            className={`w-8 h-8 sm:w-9 sm:h-9 rounded-xl flex items-center justify-center active:scale-95 transition shrink-0 ${
              isAdminUnlocked
                ? 'glass-btn-amber text-white'
                : 'glass-surface-blue text-white'
            }`}
          >
            <ShieldCheck className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
          </button>

          {/* Top-Bar Google Sign-In Popup Button (when signed out) OR User Avatar (when signed in) */}
          {!authUser ? (
            <button
              type="button"
              disabled={authLoading}
              onClick={() => {
                playFeedback('tap');
                onSignInGoogle();
              }}
              className="h-8 sm:h-9 px-2 sm:px-2.5 rounded-xl glass-btn glass-btn-light text-slate-900 font-extrabold text-[11px] sm:text-xs flex items-center gap-1 sm:gap-1.5 whitespace-nowrap shrink-0 disabled:opacity-60"
            >
              {authLoading ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin text-blue-700" />
              ) : (
                <GoogleGIcon className="w-3.5 h-3.5 shrink-0" />
              )}
              <span>{t('signInGoogle')}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                playFeedback('tap');
                setAccountOpen(true);
              }}
              aria-label="Open account menu"
              className="h-8 sm:h-9 px-2 rounded-xl glass-btn glass-btn-light text-blue-800 font-extrabold text-xs flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              {authUser.photoURL ? (
                <img
                  src={authUser.photoURL}
                  alt={authUser.displayName || 'User'}
                  referrerPolicy="no-referrer"
                  className="w-5 h-5 rounded-full object-cover"
                />
              ) : (
                <span className="w-5 h-5 rounded-full bg-blue-600 text-white text-[10px] font-extrabold flex items-center justify-center">
                  {initials}
                </span>
              )}
              <Cloud className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
            </button>
          )}
        </div>
      </div>

      {/* Liquid Glass Account & Sync Modal Sheet */}
      <AnimatePresence>
        {accountOpen && authUser && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/45 backdrop-blur-sm p-0 sm:p-4"
            onClick={() => setAccountOpen(false)}
          >
            <motion.div
              initial={{ y: 40, opacity: 0, scale: 0.96 }}
              animate={{ y: 0, opacity: 1, scale: 1 }}
              exit={{ y: 40, opacity: 0, scale: 0.96 }}
              transition={{ type: 'spring', stiffness: 380, damping: 30 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full sm:max-w-sm rounded-t-3xl sm:rounded-3xl glass-modal p-5 pb-safe text-slate-900"
            >
              <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-3 min-w-0">
                  {authUser.photoURL ? (
                    <img
                      src={authUser.photoURL}
                      alt={authUser.displayName || 'Account'}
                      referrerPolicy="no-referrer"
                      className="w-11 h-11 rounded-2xl object-cover border border-white shadow-sm shrink-0"
                    />
                  ) : (
                    <div className="w-11 h-11 rounded-2xl glass-btn-blue text-white font-extrabold flex items-center justify-center shrink-0">
                      {initials}
                    </div>
                  )}
                  <div className="min-w-0">
                    <div className="text-sm font-extrabold text-slate-950 truncate">
                      {authUser.displayName || t('cloudSynced')}
                    </div>
                    <div className="text-xs text-slate-600 truncate">
                      {authUser.email}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setAccountOpen(false)}
                  aria-label={t('close')}
                  className="w-10 h-10 rounded-xl glass-btn-light text-slate-600 flex items-center justify-center shrink-0"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Telegram Auto-Backup Card */}
              <div className="rounded-2xl glass-card p-3.5 mb-3">
                <div className="flex items-center justify-between gap-2 mb-2">
                  <span className="text-xs font-extrabold text-slate-900 flex items-center gap-1.5">
                    <Send className="w-3.5 h-3.5 text-blue-600" />
                    {t('telegramAutoBackup')}
                  </span>
                  {telegramStatus.state === 'sending' && (
                    <Loader2 className="w-4 h-4 animate-spin text-blue-600" />
                  )}
                  {telegramStatus.state === 'sent' && (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                  )}
                  {(telegramStatus.state === 'unconfigured' || telegramStatus.state === 'error') && (
                    <AlertCircle className="w-4 h-4 text-amber-600" />
                  )}
                </div>
                <p className="text-xs text-slate-600 mb-3">
                  {telegramStatus.state === 'sent' && telegramStatus.lastSentAt
                    ? `${t('telegramSent')} · ${new Date(telegramStatus.lastSentAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`
                    : telegramStatus.state === 'sending'
                    ? t('telegramSending')
                    : telegramStatus.lastError || t('telegramNotSetup')}
                </p>
                <button
                  type="button"
                  disabled={telegramStatus.state === 'sending'}
                  onClick={() => {
                    playFeedback('tap');
                    onSendTelegramNow();
                  }}
                  className="w-full min-h-[44px] rounded-xl glass-btn glass-btn-blue text-white text-xs font-extrabold flex items-center justify-center gap-2 disabled:opacity-60"
                >
                  <Send className="w-3.5 h-3.5" />
                  {t('sendExcelNow')}
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    playFeedback('tap');
                    setAccountOpen(false);
                    onOpenAdmin();
                  }}
                  className="min-h-[46px] rounded-2xl glass-btn glass-btn-dark text-white text-xs font-extrabold flex items-center justify-center gap-1.5"
                >
                  <ShieldCheck className="w-4 h-4 text-amber-300" />
                  {t('adminOverview')}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    playFeedback('tap');
                    setAccountOpen(false);
                    onSignOut();
                  }}
                  className="min-h-[46px] rounded-2xl glass-btn glass-btn-light text-red-700 text-xs font-extrabold flex items-center justify-center gap-1.5"
                >
                  <LogOut className="w-4 h-4" />
                  {t('signOut')}
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
};
