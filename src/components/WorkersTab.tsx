import React, { useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Cloud,
  CloudCheck,
  Download,
  HardDrive,
  Loader2,
  Lock,
  LogOut,
  Pencil,
  RefreshCw,
  RotateCcw,
  Search,
  Send,
  Shield,
  Trash2,
  Unlock,
  Upload,
  UserCheck,
  UserMinus,
  UserPlus,
  X,
} from 'lucide-react';
import type { SiteSettings, Worker, WorkerSummary } from '../types/ledger';
import type { TelegramBackupStatus } from '../services/telegramBackup';
import { formatINR } from '../utils/accounting';
import { ConfirmDialog } from './ConfirmDialog';
import { PWAInstallButton } from './PWAInstallButton';
import { useLanguage } from '../i18n/LanguageContext';
import { playFeedback } from '../utils/feedback';

interface CloudUserInfo {
  uid: string;
  label: string;
}

interface WorkersTabProps {
  topBar?: React.ReactNode;
  readOnly?: boolean;
  workers: Worker[];
  summaries: Map<string, WorkerSummary>;
  settings: SiteSettings;
  isSampleData: boolean;
  cloudUser: CloudUserInfo | null;
  cloudSyncing: boolean;
  cloudError: string | null;
  telegramStatus?: TelegramBackupStatus;
  onSendTelegramNow?: () => void;
  onAddWorker: () => void;
  onEditWorker: (worker: Worker) => void;
  onToggleActiveWorker: (worker: Worker, nextActive: boolean) => void;
  onDeleteWorkerPermanently: (worker: Worker) => void;
  onOpenPassbook: (worker: Worker) => void;
  onExportBackupJSON: () => void;
  onRestoreBackupJSON: (rawJson: string) => void;
  onClearSampleData: () => void;
  onUpdateSettings: (next: SiteSettings) => void;
  onLockNow: () => void;
  onSignInCredentials: (username: string, passcode: string) => void;
  onSignInCloud: () => void;
  onSignOutCloud: () => void;
  onForceCloudSync: () => void;
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

export const WorkersTab: React.FC<WorkersTabProps> = ({
  topBar,
  readOnly = false,
  workers,
  summaries,
  settings,
  isSampleData,
  cloudUser,
  cloudSyncing,
  cloudError,
  telegramStatus,
  onSendTelegramNow,
  onAddWorker,
  onEditWorker,
  onToggleActiveWorker,
  onDeleteWorkerPermanently,
  onOpenPassbook,
  onExportBackupJSON,
  onRestoreBackupJSON,
  onClearSampleData,
  onUpdateSettings,
  onLockNow,
  onSignInCredentials,
  onSignInCloud,
  onSignOutCloud,
  onForceCloudSync,
}) => {
  const { t } = useLanguage();
  const [search, setSearch] = useState('');
  const [filterMode, setFilterMode] = useState<'ACTIVE' | 'INACTIVE'>('ACTIVE');

  // Confirmation dialogs
  const [confirmDeactivate, setConfirmDeactivate] = useState<{
    worker: Worker;
    balance: number;
  } | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<{
    worker: Worker;
    balance: number;
  } | null>(null);
  const [confirmClearSample, setConfirmClearSample] = useState(false);
  const [pendingRestoreJson, setPendingRestoreJson] = useState<string | null>(null);
  const [backupError, setBackupError] = useState('');

  // PIN setup state
  const [showPinForm, setShowPinForm] = useState(false);
  const [pinDraft, setPinDraft] = useState('');
  const [pinConfirmDraft, setPinConfirmDraft] = useState('');
  const [pinError, setPinError] = useState('');

  // Simple Username + Passcode Cloud Backup state
  const [showSiteCredForm, setShowSiteCredForm] = useState(false);
  const [cloudUsername, setCloudUsername] = useState('');
  const [cloudPasscode, setCloudPasscode] = useState('');
  const [credError, setCredError] = useState('');

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const activeCount = useMemo(() => workers.filter((w) => w.isActive).length, [workers]);
  const inactiveCount = useMemo(() => workers.filter((w) => !w.isActive).length, [workers]);

  const filteredWorkers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return workers
      .filter((w) => (filterMode === 'ACTIVE' ? w.isActive : !w.isActive))
      .filter(
        (w) =>
          !q ||
          w.name.toLowerCase().includes(q) ||
          w.role.toLowerCase().includes(q)
      )
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [workers, filterMode, search]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setBackupError('');

    const reader = new FileReader();
    reader.onload = () => {
      const content = typeof reader.result === 'string' ? reader.result : '';
      if (!content) {
        setBackupError('Selected file is empty.');
        return;
      }
      setPendingRestoreJson(content);
    };
    reader.onerror = () => {
      setBackupError('Could not read the selected backup file.');
    };
    reader.readAsText(file);
  };

  const handleSavePin = (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^[0-9]{4}$/.test(pinDraft)) {
      setPinError('Enter 4 digits (0–9).');
      return;
    }
    if (pinDraft !== pinConfirmDraft) {
      setPinError('PINs do not match.');
      return;
    }
    onUpdateSettings({
      ...settings,
      pinEnabled: true,
      pinCode: pinDraft,
    });
    setShowPinForm(false);
    setPinDraft('');
    setPinConfirmDraft('');
    setPinError('');
  };

  return (
    <>
      <section aria-label="Workers Roster, Cloud Sync, and Backup" className="pb-6">
        {/* Liquid Glass Royal Blue Curved Header */}
        <div className="glass-header text-white rounded-b-[32px] pt-safe pb-5 px-4 sm:px-6">
          <div className="max-w-5xl mx-auto">
            {topBar}

            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <h1 className="text-2xl font-extrabold tracking-tight text-white">
                  {t('workers')}
                </h1>
                <span className="rounded-xl glass-surface-blue px-2.5 py-1 font-num text-xs font-extrabold text-white">
                  {activeCount}
                </span>
              </div>

              {!readOnly && (
                <button
                  type="button"
                  aria-label="Add New Worker"
                  onClick={() => {
                    playFeedback('tap');
                    onAddWorker();
                  }}
                  className="min-h-[42px] px-4 rounded-2xl glass-btn glass-btn-light text-blue-700 font-extrabold text-xs sm:text-sm inline-flex items-center gap-1.5 whitespace-nowrap"
                >
                  <UserPlus className="w-4 h-4 stroke-[2.5]" />
                  <span>{t('newWorker')}</span>
                </button>
              )}
            </div>

            {/* Integrated Frosted Search Bar */}
            <div className="relative mt-3.5">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                aria-label="Search workers by name or role"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search worker..."
                className="w-full min-h-[46px] rounded-2xl bg-white/90 backdrop-blur-md border border-white/80 pl-10 pr-10 text-sm font-semibold text-slate-950 placeholder:text-slate-400 shadow-xs focus:outline-none focus:ring-2 focus:ring-white/70"
              />
              {search && (
                <button
                  type="button"
                  aria-label="Clear search"
                  onClick={() => setSearch('')}
                  className="absolute right-1.5 top-1/2 -translate-y-1/2 min-h-[36px] min-w-[36px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Main Content */}
        <div className="max-w-5xl mx-auto px-3.5 sm:px-6 mt-4 space-y-4">
          {/* Active / Inactive Liquid Glass Toggle */}
          <div
            role="tablist"
            aria-label="Worker status filter"
            className="grid grid-cols-2 gap-1.5 p-1.5 glass-card rounded-2xl"
          >
            <button
              type="button"
              role="tab"
              aria-selected={filterMode === 'ACTIVE'}
              onClick={() => {
                playFeedback('tap');
                setFilterMode('ACTIVE');
              }}
              className={`min-h-[42px] rounded-xl text-xs sm:text-sm font-extrabold transition whitespace-nowrap ${
                filterMode === 'ACTIVE'
                  ? 'glass-btn-blue text-white'
                  : 'text-slate-600 hover:text-slate-950'
              }`}
            >
              {t('activeWorkers')} ({activeCount})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={filterMode === 'INACTIVE'}
              onClick={() => {
                playFeedback('tap');
                setFilterMode('INACTIVE');
              }}
              className={`min-h-[42px] rounded-xl text-xs sm:text-sm font-extrabold transition whitespace-nowrap ${
                filterMode === 'INACTIVE'
                  ? 'glass-btn-blue text-white'
                  : 'text-slate-600 hover:text-slate-950'
              }`}
            >
              {t('inactiveWorkers')} ({inactiveCount})
            </button>
          </div>

          {/* Worker Roster Grid */}
          {filteredWorkers.length === 0 ? (
            <div className="rounded-3xl glass-card p-7 text-center text-sm font-semibold text-slate-600">
              {search
                ? `No match for "${search}".`
                : filterMode === 'ACTIVE'
                ? t('noActiveWorkers')
                : 'No inactive workers.'}
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
              {filteredWorkers.map((worker) => {
                const summary = summaries.get(worker.id);
                const balance = summary?.balance ?? 0;

                return (
                  <article
                    key={worker.id}
                    className="rounded-3xl glass-card p-4 flex flex-col justify-between gap-3"
                  >
                    <div className="flex items-center justify-between gap-3">
                      <button
                        type="button"
                        onClick={() => {
                          playFeedback('tap');
                          onOpenPassbook(worker);
                        }}
                        className="flex items-center gap-3 min-w-0 text-left group focus-visible:outline-none"
                      >
                        <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-blue-500/20 to-sky-400/25 border border-white/80 text-blue-800 font-extrabold text-sm flex items-center justify-center shrink-0">
                          {getInitials(worker.name)}
                        </div>
                        <div className="min-w-0">
                          <h3 className="text-base font-extrabold text-slate-950 truncate group-hover:text-blue-700 transition-colors leading-tight">
                            {worker.name}
                          </h3>
                          <p className="text-xs font-medium text-slate-600 mt-0.5 flex items-center gap-1.5 whitespace-nowrap">
                            <span className="truncate max-w-[110px]">{worker.role}</span>
                            <span aria-hidden="true">·</span>
                            <span className="font-num font-bold text-slate-800">
                              {formatINR(worker.dailyWage)}/d
                            </span>
                          </p>
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          playFeedback('tap');
                          onOpenPassbook(worker);
                        }}
                        className={`rounded-2xl px-3 py-1.5 font-num text-xs sm:text-sm font-extrabold text-white whitespace-nowrap shrink-0 glass-btn ${
                          balance > 0
                            ? 'glass-btn-red'
                            : balance < 0
                            ? 'glass-btn-blue'
                            : 'glass-btn-green'
                        }`}
                      >
                        {balance > 0
                          ? formatINR(balance)
                          : balance < 0
                          ? `${formatINR(Math.abs(balance))} ${t('adv')}`
                          : t('paid')}
                      </button>
                    </div>

                    {readOnly ? (
                      <div className="pt-2.5 border-t border-slate-200/50">
                        <button
                          type="button"
                          onClick={() => {
                            playFeedback('tap');
                            onOpenPassbook(worker);
                          }}
                          className="w-full min-h-[42px] rounded-2xl glass-btn glass-btn-light text-blue-800 font-extrabold text-xs sm:text-sm flex items-center justify-center gap-1.5"
                        >
                          <BookOpen className="w-4 h-4" />
                          {t('passbook')}
                        </button>
                      </div>
                    ) : (
                      <div className="flex items-center gap-2 pt-2.5 border-t border-slate-200/50">
                        <button
                          type="button"
                          aria-label={`Edit ${worker.name}`}
                          onClick={() => {
                            playFeedback('tap');
                            onEditWorker(worker);
                          }}
                          className="flex-1 min-h-[42px] rounded-2xl glass-btn glass-btn-light text-slate-800 hover:text-blue-700 font-extrabold text-xs sm:text-sm flex items-center justify-center gap-1.5 whitespace-nowrap"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                          {t('edit')}
                        </button>

                        {worker.isActive ? (
                          <button
                            type="button"
                            aria-label={`Deactivate ${worker.name}`}
                            onClick={() => setConfirmDeactivate({ worker, balance })}
                            className="flex-1 min-h-[42px] rounded-2xl bg-amber-50/90 hover:bg-amber-100 border border-amber-200/80 text-amber-800 font-extrabold text-xs sm:text-sm flex items-center justify-center gap-1.5 transition whitespace-nowrap"
                          >
                            <UserMinus className="w-3.5 h-3.5" />
                            Deactivate
                          </button>
                        ) : (
                          <button
                            type="button"
                            aria-label={`Reactivate ${worker.name}`}
                            onClick={() => onToggleActiveWorker(worker, true)}
                            className="flex-1 min-h-[42px] rounded-2xl glass-btn glass-btn-green text-white font-extrabold text-xs sm:text-sm flex items-center justify-center gap-1.5 whitespace-nowrap"
                          >
                            <UserCheck className="w-3.5 h-3.5" />
                            Reactivate
                          </button>
                        )}

                        <button
                          type="button"
                          aria-label={`Delete ${worker.name} permanently`}
                          onClick={() => setConfirmDelete({ worker, balance })}
                          className="min-h-[42px] min-w-[44px] px-3 rounded-2xl bg-red-50/90 hover:bg-red-600 border border-red-200/80 text-red-600 hover:text-white font-extrabold text-xs flex items-center justify-center transition shrink-0"
                          title={t('deletePermanently')}
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}

          {/* Settings Cards (Hidden in Admin Read-Only Mirror Mode) */}
          {!readOnly && (
            <>
              {/* Telegram Instant Excel Auto-Backup Card */}
              {telegramStatus && onSendTelegramNow && (
                <div className="rounded-3xl glass-card p-4 space-y-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className={`w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 text-white ${
                          telegramStatus.state === 'sent'
                            ? 'glass-btn-green'
                            : 'glass-btn-blue'
                        }`}
                      >
                        {telegramStatus.state === 'sending' ? (
                          <Loader2 className="w-5 h-5 animate-spin" />
                        ) : (
                          <Send className="w-5 h-5" />
                        )}
                      </span>
                      <div className="min-w-0">
                        <h2 className="text-sm sm:text-base font-extrabold text-slate-950 leading-tight">
                          {t('telegramBackupTitle')}
                        </h2>
                        <p className="text-xs font-medium text-slate-600 truncate mt-0.5">
                          {telegramStatus.state === 'sent' && telegramStatus.lastSentAt
                            ? `${t('telegramSent')} · ${new Date(telegramStatus.lastSentAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`
                            : telegramStatus.state === 'sending'
                            ? t('telegramSending')
                            : telegramStatus.lastError || t('telegramNotSetup')}
                        </p>
                      </div>
                    </div>

                    <span
                      className={`rounded-xl px-2.5 py-1 text-[11px] font-extrabold whitespace-nowrap shrink-0 ${
                        telegramStatus.state === 'sent'
                          ? 'glass-btn-green text-white'
                          : telegramStatus.state === 'sending'
                          ? 'glass-btn-blue text-white'
                          : 'bg-slate-200/80 text-slate-700'
                      }`}
                    >
                      {telegramStatus.state === 'sent'
                        ? 'Synced'
                        : telegramStatus.state === 'sending'
                        ? 'Sending'
                        : telegramStatus.state === 'unconfigured'
                        ? 'Setup'
                        : 'Auto'}
                    </span>
                  </div>

                  <p className="text-[11px] font-medium text-slate-600 leading-relaxed bg-white/55 border border-white/80 rounded-2xl px-3 py-2">
                    Sends a formatted <span className="font-bold text-slate-900">.xlsx</span> workbook to your Telegram channel automatically after every save. Add{' '}
                    <code className="font-mono font-bold text-blue-700">TELEGRAM_BOT_TOKEN</code> &amp;{' '}
                    <code className="font-mono font-bold text-blue-700">TELEGRAM_CHAT_ID</code> in Settings → Secrets.
                  </p>

                  <button
                    type="button"
                    disabled={telegramStatus.state === 'sending'}
                    onClick={() => {
                      playFeedback('tap');
                      onSendTelegramNow();
                    }}
                    className="w-full min-h-[46px] rounded-2xl glass-btn glass-btn-blue text-white font-extrabold text-xs sm:text-sm flex items-center justify-center gap-2 disabled:opacity-60"
                  >
                    <Send className="w-4 h-4" />
                    {t('sendExcelNow')}
                  </button>
                </div>
              )}

              {/* Permanent Firebase Cloud Backup Card */}
              <div className="rounded-3xl glass-card p-4 space-y-3.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className={`w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 text-white ${
                        cloudUser ? 'glass-btn-green' : 'glass-btn-blue'
                      }`}
                    >
                      {cloudUser ? (
                        <CloudCheck className="w-5 h-5" />
                      ) : (
                        <Cloud className="w-5 h-5" />
                      )}
                    </span>
                    <div className="min-w-0">
                      <h2 className="text-sm sm:text-base font-extrabold text-slate-950 leading-tight">
                        {t('cloudBackup')}
                      </h2>
                      <p className="text-xs font-medium text-slate-600 truncate mt-0.5">
                        {cloudUser ? cloudUser.label : 'Auto-save to Firebase Cloud'}
                      </p>
                    </div>
                  </div>

                  <span
                    className={`rounded-xl px-2.5 py-1 text-[11px] font-extrabold whitespace-nowrap shrink-0 ${
                      cloudUser
                        ? 'glass-btn-green text-white'
                        : 'bg-slate-200/80 text-slate-700'
                    }`}
                  >
                    {cloudUser ? t('activeWorkers') : 'Off'}
                  </span>
                </div>

                {(cloudError || credError) && (
                  <p
                    className="text-xs font-bold text-red-700 bg-red-50/90 border border-red-200 rounded-2xl px-3 py-2"
                    role="alert"
                  >
                    {credError || cloudError}
                  </p>
                )}

                {cloudUser ? (
                  <div className="grid grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      disabled={cloudSyncing}
                      onClick={onForceCloudSync}
                      className="min-h-[44px] rounded-2xl glass-btn glass-btn-blue text-white font-extrabold text-xs sm:text-sm flex items-center justify-center gap-1.5 disabled:opacity-60 whitespace-nowrap"
                    >
                      <RefreshCw className={`w-4 h-4 ${cloudSyncing ? 'animate-spin' : ''}`} />
                      {cloudSyncing ? 'Syncing...' : 'Sync Now'}
                    </button>
                    <button
                      type="button"
                      onClick={onSignOutCloud}
                      className="min-h-[44px] rounded-2xl glass-btn glass-btn-light text-slate-800 font-extrabold text-xs sm:text-sm flex items-center justify-center gap-1.5 whitespace-nowrap"
                    >
                      <LogOut className="w-4 h-4" />
                      {t('signOut')}
                    </button>
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    <button
                      type="button"
                      disabled={cloudSyncing}
                      onClick={onSignInCloud}
                      className="w-full min-h-[48px] rounded-2xl glass-btn glass-btn-blue text-white font-extrabold text-sm flex items-center justify-center gap-2 disabled:opacity-60"
                    >
                      <Cloud className="w-4 h-4" />
                      {cloudSyncing ? 'Connecting...' : t('signInWithGoogle')}
                    </button>

                    <button
                      type="button"
                      onClick={() => setShowSiteCredForm((v) => !v)}
                      className="w-full min-h-[40px] rounded-2xl glass-btn glass-btn-light text-slate-700 font-bold text-xs flex items-center justify-center"
                    >
                      {showSiteCredForm ? 'Hide Username & Passcode' : 'Or use Site Username & Passcode'}
                    </button>

                    {showSiteCredForm && (
                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          const u = cloudUsername.trim();
                          const p = cloudPasscode.trim();
                          if (u.length < 2) {
                            setCredError('Enter a username (min 2 characters).');
                            return;
                          }
                          if (p.length < 4) {
                            setCredError('Enter a passcode (min 4 digits).');
                            return;
                          }
                          setCredError('');
                          onSignInCredentials(u, p);
                        }}
                        className="space-y-2.5 rounded-2xl bg-white/60 border border-white/90 p-3"
                      >
                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <label
                              htmlFor="cloud-username-input"
                              className="block text-[11px] font-bold text-slate-600 mb-1"
                            >
                              Username
                            </label>
                            <input
                              id="cloud-username-input"
                              type="text"
                              autoCapitalize="none"
                              autoCorrect="off"
                              value={cloudUsername}
                              onChange={(e) => {
                                setCloudUsername(e.target.value);
                                setCredError('');
                              }}
                              placeholder="Site ID"
                              className="w-full min-h-[42px] rounded-xl border border-slate-300 bg-white px-3 text-sm font-bold text-slate-950 focus:border-blue-600 focus:outline-none"
                            />
                          </div>
                          <div>
                            <label
                              htmlFor="cloud-passcode-input"
                              className="block text-[11px] font-bold text-slate-600 mb-1"
                            >
                              Passcode
                            </label>
                            <input
                              id="cloud-passcode-input"
                              type="password"
                              inputMode="numeric"
                              value={cloudPasscode}
                              onChange={(e) => {
                                setCloudPasscode(e.target.value);
                                setCredError('');
                              }}
                              placeholder="4+ digits"
                              className="w-full min-h-[42px] rounded-xl border border-slate-300 bg-white px-3 font-num text-sm font-bold text-slate-950 focus:border-blue-600 focus:outline-none"
                            />
                          </div>
                        </div>
                        <button
                          type="submit"
                          disabled={cloudSyncing}
                          className="w-full min-h-[44px] rounded-2xl glass-btn glass-btn-dark text-white font-extrabold text-xs sm:text-sm flex items-center justify-center gap-2 disabled:opacity-60"
                        >
                          <Cloud className="w-4 h-4" />
                          {cloudSyncing ? 'Connecting...' : 'Sign In With Passcode'}
                        </button>
                      </form>
                    )}
                  </div>
                )}
              </div>

              {/* PIN Lock & App Install */}
              <div className="rounded-3xl glass-card p-4 space-y-3.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <span className="w-10 h-10 rounded-2xl bg-blue-500/15 text-blue-700 flex items-center justify-center shrink-0">
                      <Shield className="w-5 h-5" />
                    </span>
                    <div>
                      <h2 className="text-sm sm:text-base font-extrabold text-slate-950 leading-tight">
                        {t('appPinLock')}
                      </h2>
                      <p className="text-xs font-medium text-slate-600 mt-0.5">
                        {settings.pinEnabled ? '4-digit PIN active' : 'Optional 4-digit lock'}
                      </p>
                    </div>
                  </div>
                </div>

                {!showPinForm ? (
                  <div className="flex flex-wrap gap-2">
                    {settings.pinEnabled ? (
                      <>
                        <button
                          type="button"
                          onClick={onLockNow}
                          className="flex-1 min-h-[44px] rounded-2xl glass-btn glass-btn-blue text-white font-extrabold text-xs sm:text-sm flex items-center justify-center gap-1.5 whitespace-nowrap"
                        >
                          <Lock className="w-4 h-4" />
                          Lock Now
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setShowPinForm(true);
                            setPinDraft('');
                            setPinConfirmDraft('');
                            setPinError('');
                          }}
                          className="flex-1 min-h-[44px] rounded-2xl glass-btn glass-btn-light text-slate-900 font-extrabold text-xs sm:text-sm whitespace-nowrap"
                        >
                          Change PIN
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateSettings({
                              ...settings,
                              pinEnabled: false,
                              pinCode: '',
                            })
                          }
                          className="w-full min-h-[42px] rounded-2xl bg-red-50/90 border border-red-200 text-red-700 font-extrabold text-xs sm:text-sm flex items-center justify-center gap-1.5"
                        >
                          <Unlock className="w-4 h-4" />
                          Disable PIN
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          setShowPinForm(true);
                          setPinDraft('');
                          setPinConfirmDraft('');
                          setPinError('');
                        }}
                        className="w-full min-h-[44px] rounded-2xl glass-btn glass-btn-light text-slate-900 hover:text-blue-700 font-extrabold text-xs sm:text-sm flex items-center justify-center gap-2"
                      >
                        <Lock className="w-4 h-4" />
                        Enable 4-Digit PIN
                      </button>
                    )}
                  </div>
                ) : (
                  <form
                    onSubmit={handleSavePin}
                    className="space-y-3 rounded-2xl bg-white/60 border border-white/90 p-3.5"
                  >
                    <div className="grid grid-cols-2 gap-2.5">
                      <div>
                        <label
                          htmlFor="pin-new-input"
                          className="block text-[11px] font-bold text-slate-600 mb-1"
                        >
                          New PIN
                        </label>
                        <input
                          id="pin-new-input"
                          type="password"
                          inputMode="numeric"
                          maxLength={4}
                          value={pinDraft}
                          onChange={(e) => {
                            setPinDraft(e.target.value.replace(/\D/g, '').slice(0, 4));
                            setPinError('');
                          }}
                          placeholder="••••"
                          className="w-full min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 text-center font-num text-lg tracking-widest font-extrabold focus:border-blue-600 focus:outline-none"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor="pin-confirm-input"
                          className="block text-[11px] font-bold text-slate-600 mb-1"
                        >
                          Confirm PIN
                        </label>
                        <input
                          id="pin-confirm-input"
                          type="password"
                          inputMode="numeric"
                          maxLength={4}
                          value={pinConfirmDraft}
                          onChange={(e) => {
                            setPinConfirmDraft(e.target.value.replace(/\D/g, '').slice(0, 4));
                            setPinError('');
                          }}
                          placeholder="••••"
                          className="w-full min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 text-center font-num text-lg tracking-widest font-extrabold focus:border-blue-600 focus:outline-none"
                        />
                      </div>
                    </div>
                    {pinError && (
                      <p className="text-xs font-bold text-red-700" role="alert">
                        {pinError}
                      </p>
                    )}
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setShowPinForm(false)}
                        className="min-h-[42px] rounded-xl glass-btn glass-btn-light text-slate-700 font-bold text-xs"
                      >
                        {t('cancel')}
                      </button>
                      <button
                        type="submit"
                        className="min-h-[42px] rounded-xl glass-btn glass-btn-blue text-white font-extrabold text-xs"
                      >
                        {t('save')}
                      </button>
                    </div>
                  </form>
                )}

                <div className="pt-2 border-t border-slate-200/50">
                  <PWAInstallButton />
                </div>
              </div>

              {/* Offline File Backup & Reset */}
              <div className="rounded-3xl glass-card p-4 space-y-3">
                <div className="flex items-center gap-2.5">
                  <span className="w-10 h-10 rounded-2xl bg-slate-200/70 text-slate-700 flex items-center justify-center shrink-0">
                    <HardDrive className="w-5 h-5" />
                  </span>
                  <div>
                    <h2 className="text-sm sm:text-base font-extrabold text-slate-950 leading-tight">
                      {t('backupRestore')}
                    </h2>
                    <p className="text-xs font-medium text-slate-600 mt-0.5">
                      Save or restore local archive (.json)
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={onExportBackupJSON}
                    className="min-h-[44px] rounded-2xl glass-btn glass-btn-light text-slate-900 hover:text-blue-700 font-extrabold text-xs sm:text-sm flex items-center justify-center gap-1.5 whitespace-nowrap"
                  >
                    <Download className="w-4 h-4 shrink-0" />
                    {t('exportJson')}
                  </button>

                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="min-h-[44px] rounded-2xl glass-btn glass-btn-light text-slate-900 hover:text-blue-700 font-extrabold text-xs sm:text-sm flex items-center justify-center gap-1.5 whitespace-nowrap"
                  >
                    <Upload className="w-4 h-4 shrink-0" />
                    {t('restoreJson')}
                  </button>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="application/json,.json"
                    onChange={handleFileChange}
                    className="hidden"
                    aria-label="Restore JSON backup file"
                  />
                </div>

                {backupError && (
                  <p className="text-xs font-bold text-red-700" role="alert">
                    {backupError}
                  </p>
                )}

                <button
                  type="button"
                  onClick={() => setConfirmClearSample(true)}
                  className="w-full min-h-[44px] rounded-2xl bg-red-50/90 hover:bg-red-100 border border-red-200/80 text-red-700 font-extrabold text-xs sm:text-sm flex items-center justify-center gap-2 transition"
                >
                  {isSampleData ? (
                    <>
                      <RotateCcw className="w-4 h-4 shrink-0" />
                      {t('clearSampleData')}
                    </>
                  ) : (
                    <>
                      <Trash2 className="w-4 h-4 shrink-0" />
                      Reset All Records
                    </>
                  )}
                </button>
              </div>
            </>
          )}
        </div>
      </section>

      {/* Deactivate Worker Confirmation */}
      <ConfirmDialog
        isOpen={!!confirmDeactivate}
        title={
          confirmDeactivate
            ? `Deactivate ${confirmDeactivate.worker.name}?`
            : 'Deactivate Worker?'
        }
        description="Hidden from Today tab. All past attendance and payments stay preserved in Sheet and Passbook."
        warningText={
          confirmDeactivate && confirmDeactivate.balance > 0
            ? `Warning: ${confirmDeactivate.worker.name} still has ${formatINR(
                confirmDeactivate.balance
              )} Pending Due.`
            : confirmDeactivate && confirmDeactivate.balance < 0
            ? `Warning: ${confirmDeactivate.worker.name} has ${formatINR(
                Math.abs(confirmDeactivate.balance)
              )} Advance balance.`
            : undefined
        }
        confirmLabel="Deactivate"
        destructive
        onCancel={() => setConfirmDeactivate(null)}
        onConfirm={() => {
          if (confirmDeactivate) {
            onToggleActiveWorker(confirmDeactivate.worker, false);
          }
          setConfirmDeactivate(null);
        }}
      />

      {/* Permanent Delete Worker Confirmation */}
      <ConfirmDialog
        isOpen={!!confirmDelete}
        title={
          confirmDelete
            ? `Delete ${confirmDelete.worker.name} Permanently?`
            : 'Delete Worker Permanently?'
        }
        description="Completely removes this worker and all of their attendance and payment records from every calculation, Dashboard total, and Sheet."
        warningText={
          confirmDelete && confirmDelete.balance > 0
            ? `Their ${formatINR(
                confirmDelete.balance
              )} Pending Due and all past entries will be permanently erased from totals.`
            : confirmDelete && confirmDelete.balance < 0
            ? `Their ${formatINR(
                Math.abs(confirmDelete.balance)
              )} Advance balance and all past entries will be permanently erased from totals.`
            : 'This cannot be undone. All attendance and payment history for this worker will be removed.'
        }
        confirmLabel={t('deletePermanently')}
        destructive
        onCancel={() => setConfirmDelete(null)}
        onConfirm={() => {
          if (confirmDelete) {
            onDeleteWorkerPermanently(confirmDelete.worker);
          }
          setConfirmDelete(null);
        }}
      />

      {/* Clear Sample Data Confirmation */}
      <ConfirmDialog
        isOpen={confirmClearSample}
        title="Clear All Records & Start Fresh?"
        description="Removes all workers, attendance, payments, and expenses so you can start fresh."
        warningText={
          cloudUser
            ? 'Cloud backup is active. This will also clear your synced cloud ledger.'
            : 'Export a JSON backup first if you want a copy.'
        }
        confirmLabel="Yes, Start Fresh"
        destructive
        onCancel={() => setConfirmClearSample(false)}
        onConfirm={() => {
          onClearSampleData();
          setConfirmClearSample(false);
        }}
      />

      {/* Restore Backup Confirmation */}
      <ConfirmDialog
        isOpen={!!pendingRestoreJson}
        title="Restore From Backup?"
        description="Replaces current workers, attendance, payments, and expenses with the backup file."
        warningText={
          cloudUser
            ? 'Firebase Cloud Backup will also update with the restored ledger.'
            : undefined
        }
        confirmLabel="Restore"
        onCancel={() => setPendingRestoreJson(null)}
        onConfirm={() => {
          if (pendingRestoreJson) {
            try {
              onRestoreBackupJSON(pendingRestoreJson);
              setBackupError('');
            } catch (err) {
              setBackupError(
                err instanceof Error ? err.message : 'Failed to parse backup file.'
              );
            }
          }
          setPendingRestoreJson(null);
        }}
      />
    </>
  );
};
