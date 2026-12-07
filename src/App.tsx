import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowLeft,
  ClipboardCheck,
  Eye,
  LayoutDashboard,
  Lock,
  Table2,
  Users,
} from 'lucide-react';
import type {
  AttendanceStatus,
  ExpenseCategory,
  LedgerState,
  PaymentMethod,
  SiteSettings,
  Worker,
} from './types/ledger';
import {
  calculateAllWorkerSummaries,
  calculateSiteTotals,
  createExpenseRecord,
  createPaymentRecord,
  deleteWorkerPermanently,
  formatINR,
  getLocalDateString,
  getYearMonth,
  makeAttendanceId,
  setWorkerActiveState,
  updateAttendanceExtra,
  updateWorkerProfile,
  upsertAttendance,
} from './utils/accounting';
import { storageService } from './services/storage';
import {
  auth,
  getAccountDisplayLabel,
  signInWithGoogle,
  signInWithSiteCredentials,
  signOutUser,
} from './services/firebase';
import {
  bootstrapCloudSite,
  cloudAddExpense,
  cloudAddPayment,
  cloudCreateWorker,
  cloudDeleteAttendance,
  cloudDeleteExpense,
  cloudDeletePayment,
  cloudDeleteWorkerPermanently,
  cloudFetchSiteLedger,
  cloudReplaceAllRecords,
  cloudSetWorkerActive,
  cloudSyncOwnerProfile,
  cloudUpdateSettings,
  cloudUpdateWorkerProfile,
  cloudUpsertAttendance,
  subscribeToSiteCloud,
  type AdminUserSiteSummary,
} from './services/firebaseSync';
import {
  telegramBackupService,
  type TelegramBackupStatus,
} from './services/telegramBackup';
import { TodayTab } from './components/TodayTab';
import { DashboardTab } from './components/DashboardTab';
import { SheetTab } from './components/SheetTab';
import { WorkersTab } from './components/WorkersTab';
import { QuickPayModal } from './components/QuickPayModal';
import { OvertimeModal } from './components/OvertimeModal';
import { ExpenseModal } from './components/ExpenseModal';
import { WorkerFormModal } from './components/WorkerFormModal';
import { WorkerPassbookModal } from './components/WorkerPassbookModal';
import { SheetCellModal } from './components/SheetCellModal';
import { UndoToast, type UndoToastState } from './components/UndoToast';
import { PinLockScreen } from './components/PinLockScreen';
import { OfflineIndicator } from './components/OfflineIndicator';
import { SplashLoader } from './components/SplashLoader';
import { TopBrandBar } from './components/TopBrandBar';
import { AdminPinModal } from './components/AdminPinModal';
import { AdminOverview } from './components/AdminOverview';
import { isSoundEnabled, playFeedback, setSoundEnabled } from './utils/feedback';
import { useLanguage } from './i18n/LanguageContext';

type TabKey = 'today' | 'dashboard' | 'sheet' | 'workers';

interface UndoPayload {
  previousState: LedgerState;
  cloudRevert: (uid: string) => Promise<void>;
}

function makeUniqueId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now()}_${rand}`;
}

export default function App() {
  const { t } = useLanguage();

  // Initial load from localStorage (instant, zero latency, offline-first)
  const initialLoad = useMemo(() => storageService.loadLedger(), []);
  const initialSettings = useMemo(() => storageService.loadSettings(), []);

  const [ledger, setLedger] = useState<LedgerState>(initialLoad.state);
  const [isSampleData, setIsSampleData] = useState<boolean>(initialLoad.isSampleData);
  const [settings, setSettings] = useState<SiteSettings>(initialSettings);
  const [isLocked, setIsLocked] = useState<boolean>(
    initialSettings.pinEnabled && initialSettings.pinCode.length === 4
  );

  // 3-second fluid opening loader state & sound preference
  const [showSplash, setShowSplash] = useState<boolean>(() => {
    if (typeof window !== 'undefined' && window.location.search.includes('autostart=1')) {
      return false;
    }
    return true;
  });
  const [soundOn, setSoundOn] = useState<boolean>(() => isSoundEnabled());

  const handleToggleSound = useCallback(() => {
    setSoundOn((prev) => {
      const next = !prev;
      setSoundEnabled(next);
      if (next) {
        playFeedback('tap');
      }
      return next;
    });
  }, []);

  // Navigation & local date state (strictly local timezone, never UTC)
  const [activeTab, setActiveTab] = useState<TabKey>('today');
  const [todayDate] = useState<string>(() => getLocalDateString());
  const [selectedDate, setSelectedDate] = useState<string>(() => getLocalDateString());
  const [selectedMonth, setSelectedMonth] = useState<string>(() =>
    getYearMonth(getLocalDateString())
  );

  // Modals state
  const [quickPayTarget, setQuickPayTarget] = useState<{
    workerId: string;
    date: string;
    todayEarned: number;
    defaultToFullDue: boolean;
  } | null>(null);
  const [overtimeTarget, setOvertimeTarget] = useState<{
    workerId: string;
    date: string;
  } | null>(null);
  const [passbookWorkerId, setPassbookWorkerId] = useState<string | null>(null);
  const [workerFormState, setWorkerFormState] = useState<{
    isOpen: boolean;
    editingWorker: Worker | null;
  }>({ isOpen: false, editingWorker: null });
  const [sheetCellTarget, setSheetCellTarget] = useState<{
    workerId: string;
    date: string;
  } | null>(null);
  const [expenseModalDate, setExpenseModalDate] = useState<string | null>(null);

  // Admin Overview & Full Account Mirror Mode (PIN token stays in React memory ONLY)
  const [adminToken, setAdminToken] = useState<string | null>(null);
  const [showAdminPinModal, setShowAdminPinModal] = useState<boolean>(false);
  const [adminMirroredSite, setAdminMirroredSite] = useState<AdminUserSiteSummary | null>(null);
  const [adminMirroredLedger, setAdminMirroredLedger] = useState<LedgerState | null>(null);
  const [adminMirroredSiteName, setAdminMirroredSiteName] = useState<string>('');
  const [loadingAdminSiteId, setLoadingAdminSiteId] = useState<string | null>(null);

  // Telegram Instant Excel Backup state
  const [telegramStatus, setTelegramStatus] = useState<TelegramBackupStatus>(() =>
    telegramBackupService.getStatus()
  );

  useEffect(() => {
    return telegramBackupService.subscribe(setTelegramStatus);
  }, []);

  // 5-Second Undo Toast
  const [toast, setToast] = useState<UndoToastState | null>(null);
  const undoRef = useRef<UndoPayload | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  // Firebase Auth & Instant Cloud Sync state
  const [cloudUser, setCloudUser] = useState<User | null>(null);
  const [cloudSyncing, setCloudSyncing] = useState(false);
  const [cloudError, setCloudError] = useState<string | null>(null);
  const ledgerRef = useRef(ledger);
  ledgerRef.current = ledger;
  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  const cloudUserRef = useRef(cloudUser);
  cloudUserRef.current = cloudUser;

  // Immediate Telegram Excel backup dispatcher on every save action
  const triggerTelegramBackup = useCallback((nextLedger: LedgerState, triggerAction: string) => {
    telegramBackupService.enqueueImmediate({
      ledger: nextLedger,
      siteName: settingsRef.current.siteName,
      triggerAction,
      ownerEmail: cloudUserRef.current?.email ?? undefined,
    });
  }, []);

  // Persist local state whenever ledger changes
  useEffect(() => {
    storageService.saveLedger(ledger, isSampleData);
  }, [ledger, isSampleData]);

  useEffect(() => {
    storageService.saveSettings(settings);
  }, [settings]);

  // Keep Firestore owner metadata & worker counts fresh for Admin Overview
  useEffect(() => {
    if (!cloudUser) return;
    const timer = window.setTimeout(() => {
      const activeWorkers = ledger.workers.filter((w) => w.isActive).length;
      void cloudSyncOwnerProfile(cloudUser.uid, {
        ownerEmail: cloudUser.email || '',
        ownerName: cloudUser.displayName || '',
        workerCount: ledger.workers.length,
        activeWorkerCount: activeWorkers,
      }).catch(() => {
        // Non-critical metadata refresh
      });
    }, 800);
    return () => window.clearTimeout(timer);
  }, [cloudUser, ledger.workers, settings.siteName]);

  // Helper to show a 5-second toast (with optional exact snapshot Undo)
  const showToast = useCallback((message: string, undoPayload?: UndoPayload) => {
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
      toastTimerRef.current = null;
    }

    undoRef.current = undoPayload ?? null;
    setToast({
      id: Date.now(),
      message,
      canUndo: Boolean(undoPayload),
    });

    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
      undoRef.current = null;
      toastTimerRef.current = null;
    }, 5000);
  }, []);

  const dismissToast = useCallback(() => {
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
      toastTimerRef.current = null;
    }
    setToast(null);
    undoRef.current = null;
  }, []);

  const handleUndo = useCallback(() => {
    const payload = undoRef.current;
    if (!payload) return;
    dismissToast();
    playFeedback('delete');

    setLedger(payload.previousState);
    triggerTelegramBackup(payload.previousState, 'Undo Action');

    if (cloudUser) {
      void payload.cloudRevert(cloudUser.uid).catch((err) => {
        setCloudError(err instanceof Error ? err.message : 'Cloud undo sync failed.');
      });
    }
  }, [cloudUser, dismissToast, triggerTelegramBackup]);

  // Firebase Auth & real-time Cloud Sync lifecycle
  useEffect(() => {
    let unsubCloud: (() => void) | null = null;
    let cancelled = false;

    const unsubAuth = onAuthStateChanged(auth, (user) => {
      if (unsubCloud) {
        unsubCloud();
        unsubCloud = null;
      }

      setCloudUser(user);
      setCloudError(null);

      if (!user) {
        setCloudSyncing(false);
        return;
      }

      const initCloud = async () => {
        setCloudSyncing(true);
        try {
          await bootstrapCloudSite(user.uid, ledgerRef.current, settingsRef.current, {
            email: user.email || '',
            displayName: user.displayName || '',
          });
          if (cancelled) return;

          unsubCloud = subscribeToSiteCloud(user.uid, {
            onWorkers: (workers) => {
              setLedger((prev) => ({ ...prev, workers }));
              setIsSampleData(false);
            },
            onAttendance: (attendance) => {
              setLedger((prev) => ({ ...prev, attendance }));
            },
            onPayments: (payments) => {
              setLedger((prev) => ({ ...prev, payments }));
            },
            onExpenses: (expenses) => {
              setLedger((prev) => ({ ...prev, expenses }));
            },
            onSettings: (cloudSettings) => {
              setSettings(cloudSettings);
            },
            onSyncError: (msg) => {
              setCloudError(msg);
            },
          });
        } catch (err) {
          if (!cancelled) {
            setCloudError(
              err instanceof Error ? err.message : 'Failed to connect Firebase cloud backup.'
            );
          }
        } finally {
          if (!cancelled) {
            setCloudSyncing(false);
          }
        }
      };

      void initCloud();
    });

    return () => {
      cancelled = true;
      unsubAuth();
      if (unsubCloud) unsubCloud();
    };
  }, []);

  // Determine whether we are mirroring another user's account in Admin mode
  const isMirroring = Boolean(adminToken && adminMirroredSite && adminMirroredLedger);
  const isAdminDirectoryOpen = Boolean(adminToken && !adminMirroredSite);

  const displayedLedger = isMirroring && adminMirroredLedger ? adminMirroredLedger : ledger;
  const displayedSiteName = isMirroring
    ? adminMirroredSiteName || adminMirroredSite?.siteName || 'Mirrored Site'
    : settings.siteName;

  // Derived accounting computations (pure functions — zero stored balances)
  const summaries = useMemo(
    () =>
      calculateAllWorkerSummaries(
        displayedLedger.workers,
        displayedLedger.attendance,
        displayedLedger.payments
      ),
    [displayedLedger.workers, displayedLedger.attendance, displayedLedger.payments]
  );

  const dashboardTotals = useMemo(
    () =>
      calculateSiteTotals(
        displayedLedger.workers,
        displayedLedger.attendance,
        displayedLedger.payments,
        selectedMonth,
        todayDate,
        displayedLedger.expenses
      ),
    [
      displayedLedger.workers,
      displayedLedger.attendance,
      displayedLedger.payments,
      displayedLedger.expenses,
      selectedMonth,
      todayDate,
    ]
  );

  const selectedDayTotals = useMemo(
    () =>
      calculateSiteTotals(
        displayedLedger.workers,
        displayedLedger.attendance,
        displayedLedger.payments,
        getYearMonth(selectedDate),
        selectedDate,
        displayedLedger.expenses
      ),
    [
      displayedLedger.workers,
      displayedLedger.attendance,
      displayedLedger.payments,
      displayedLedger.expenses,
      selectedDate,
    ]
  );

  // --- Core Actions (every save triggers immediate Telegram .xlsx backup) ---

  const handleMarkAttendance = useCallback(
    (worker: Worker, date: string, status: AttendanceStatus, extraOverride?: number) => {
      const previousState = ledgerRef.current;
      const existingRecord = previousState.attendance.find(
        (r) => r.workerId === worker.id && r.date === date
      );

      const nextAttendance = upsertAttendance(
        previousState.attendance,
        worker,
        date,
        status,
        extraOverride
      );
      const nextState: LedgerState = {
        ...previousState,
        attendance: nextAttendance,
      };
      setLedger(nextState);

      const recordId = makeAttendanceId(worker.id, date);
      const nextRecord = nextAttendance.find((r) => r.id === recordId);

      if (cloudUser) {
        const uid = cloudUser.uid;
        if (nextRecord) {
          void cloudUpsertAttendance(uid, nextRecord, Boolean(existingRecord)).catch((err) =>
            setCloudError(err instanceof Error ? err.message : 'Cloud sync failed')
          );
        } else if (existingRecord) {
          void cloudDeleteAttendance(uid, recordId).catch((err) =>
            setCloudError(err instanceof Error ? err.message : 'Cloud sync failed')
          );
        }
      }

      const statusLabel =
        status === 'FULL'
          ? 'Full Day'
          : status === 'HALF'
          ? 'Half Day'
          : status === 'ABSENT'
          ? 'Absent'
          : 'Unmarked';

      triggerTelegramBackup(nextState, `Attendance: ${worker.name} (${statusLabel})`);

      playFeedback(
        status === 'FULL'
          ? 'full'
          : status === 'HALF'
          ? 'half'
          : status === 'ABSENT'
          ? 'absent'
          : 'tap'
      );

      showToast(`${worker.name}: ${statusLabel}`, {
        previousState,
        cloudRevert: async (uid) => {
          if (existingRecord) {
            await cloudUpsertAttendance(uid, existingRecord, Boolean(nextRecord));
          } else if (nextRecord) {
            await cloudDeleteAttendance(uid, recordId);
          }
        },
      });
    },
    [cloudUser, showToast, triggerTelegramBackup]
  );

  const handleSaveOvertime = useCallback(
    (workerId: string, date: string, extraAmount: number) => {
      const previousState = ledgerRef.current;
      const worker = previousState.workers.find((w) => w.id === workerId);
      const existingRecord = previousState.attendance.find(
        (r) => r.workerId === workerId && r.date === date
      );
      if (!worker || !existingRecord) return;

      const nextAttendance = updateAttendanceExtra(
        previousState.attendance,
        workerId,
        date,
        extraAmount
      );
      const nextRecord = nextAttendance.find((r) => r.id === existingRecord.id)!;
      const nextState: LedgerState = {
        ...previousState,
        attendance: nextAttendance,
      };
      setLedger(nextState);

      if (cloudUser) {
        void cloudUpsertAttendance(cloudUser.uid, nextRecord, true).catch((err) =>
          setCloudError(err instanceof Error ? err.message : 'Cloud sync failed')
        );
      }

      triggerTelegramBackup(nextState, `Overtime: ${worker.name} (+₹${extraAmount})`);
      playFeedback('save');

      showToast(
        extraAmount > 0
          ? `${worker.name}: Added +OT ${formatINR(extraAmount)}`
          : `${worker.name}: Cleared overtime`,
        {
          previousState,
          cloudRevert: async (uid) => {
            await cloudUpsertAttendance(uid, existingRecord, true);
          },
        }
      );
    },
    [cloudUser, showToast, triggerTelegramBackup]
  );

  const handleAddPayment = useCallback(
    (payload: {
      workerId: string;
      date: string;
      amount: number;
      method: PaymentMethod;
      note?: string;
    }) => {
      const previousState = ledgerRef.current;
      const worker = previousState.workers.find((w) => w.id === payload.workerId);
      const payment = createPaymentRecord({
        id: makeUniqueId('pay'),
        workerId: payload.workerId,
        date: payload.date,
        amount: payload.amount,
        method: payload.method,
        note: payload.note,
      });
      if (!payment || !worker) return;

      const nextState: LedgerState = {
        ...previousState,
        payments: [...previousState.payments, payment],
      };
      setLedger(nextState);

      if (cloudUser) {
        void cloudAddPayment(cloudUser.uid, payment).catch((err) =>
          setCloudError(err instanceof Error ? err.message : 'Cloud payment sync failed')
        );
      }

      triggerTelegramBackup(nextState, `Paid ₹${payment.amount} to ${worker.name}`);
      playFeedback('paid');

      showToast(`Paid ${formatINR(payment.amount)} (${payment.method}) to ${worker.name}`, {
        previousState,
        cloudRevert: async (uid) => {
          await cloudDeletePayment(uid, payment.id);
        },
      });
    },
    [cloudUser, showToast, triggerTelegramBackup]
  );

  const handleDeletePayment = useCallback(
    (paymentId: string) => {
      const nextState: LedgerState = {
        ...ledgerRef.current,
        payments: ledgerRef.current.payments.filter((p) => p.id !== paymentId),
      };
      setLedger(nextState);

      if (cloudUser) {
        void cloudDeletePayment(cloudUser.uid, paymentId).catch((err) =>
          setCloudError(err instanceof Error ? err.message : 'Cloud delete sync failed')
        );
      }

      triggerTelegramBackup(nextState, 'Deleted Payment');
      playFeedback('delete');
      showToast('Payment entry deleted');
    },
    [cloudUser, showToast, triggerTelegramBackup]
  );

  const handleAddExpense = useCallback(
    (payload: {
      date: string;
      title: string;
      category: ExpenseCategory;
      amount: number;
      method: PaymentMethod;
      note?: string;
    }) => {
      const previousState = ledgerRef.current;
      const expense = createExpenseRecord({
        id: makeUniqueId('exp'),
        date: payload.date,
        title: payload.title,
        category: payload.category,
        amount: payload.amount,
        method: payload.method,
        note: payload.note,
      });
      if (!expense) return;

      const nextState: LedgerState = {
        ...previousState,
        expenses: [...previousState.expenses, expense],
      };
      setLedger(nextState);

      if (cloudUser) {
        void cloudAddExpense(cloudUser.uid, expense).catch((err) =>
          setCloudError(err instanceof Error ? err.message : 'Cloud expense sync failed')
        );
      }

      triggerTelegramBackup(nextState, `Expense: ${expense.title} (₹${expense.amount})`);
      playFeedback('save');

      showToast(`Expense logged: ${expense.title} (${formatINR(expense.amount)})`, {
        previousState,
        cloudRevert: async (uid) => {
          await cloudDeleteExpense(uid, expense.id);
        },
      });
    },
    [cloudUser, showToast, triggerTelegramBackup]
  );

  const handleDeleteExpense = useCallback(
    (expenseId: string) => {
      const nextState: LedgerState = {
        ...ledgerRef.current,
        expenses: ledgerRef.current.expenses.filter((e) => e.id !== expenseId),
      };
      setLedger(nextState);

      if (cloudUser) {
        void cloudDeleteExpense(cloudUser.uid, expenseId).catch((err) =>
          setCloudError(err instanceof Error ? err.message : 'Cloud expense delete failed')
        );
      }

      triggerTelegramBackup(nextState, 'Deleted Site Expense');
      playFeedback('delete');
      showToast('Site expense deleted');
    },
    [cloudUser, showToast, triggerTelegramBackup]
  );

  const handleSubmitWorkerForm = useCallback(
    (data: { name: string; role: string; dailyWage: number }) => {
      const editing = workerFormState.editingWorker;
      if (editing) {
        const nextState: LedgerState = {
          ...ledgerRef.current,
          workers: updateWorkerProfile(ledgerRef.current.workers, editing.id, data),
        };
        setLedger(nextState);
        if (cloudUser) {
          void cloudUpdateWorkerProfile(cloudUser.uid, editing.id, data).catch((err) =>
            setCloudError(err instanceof Error ? err.message : 'Cloud worker update failed')
          );
        }
        triggerTelegramBackup(nextState, `Updated Worker: ${data.name}`);
        playFeedback('save');
        showToast(`Updated ${data.name}`);
      } else {
        const newWorker: Worker = {
          id: makeUniqueId('w'),
          name: data.name,
          role: data.role,
          dailyWage: data.dailyWage,
          isActive: true,
          createdAt: getLocalDateString(),
        };
        const nextState: LedgerState = {
          ...ledgerRef.current,
          workers: [...ledgerRef.current.workers, newWorker],
        };
        setLedger(nextState);
        setIsSampleData(false);
        if (cloudUser) {
          void cloudCreateWorker(cloudUser.uid, newWorker).catch((err) =>
            setCloudError(err instanceof Error ? err.message : 'Cloud worker create failed')
          );
        }
        triggerTelegramBackup(nextState, `Added Worker: ${newWorker.name}`);
        playFeedback('save');
        showToast(`Added ${newWorker.name} (${formatINR(newWorker.dailyWage)}/day)`);
      }
    },
    [workerFormState.editingWorker, cloudUser, showToast, triggerTelegramBackup]
  );

  const handleToggleActiveWorker = useCallback(
    (worker: Worker, nextActive: boolean) => {
      const nextState: LedgerState = {
        ...ledgerRef.current,
        workers: setWorkerActiveState(ledgerRef.current.workers, worker.id, nextActive),
      };
      setLedger(nextState);
      if (cloudUser) {
        void cloudSetWorkerActive(cloudUser.uid, worker.id, nextActive).catch((err) =>
          setCloudError(err instanceof Error ? err.message : 'Cloud status update failed')
        );
      }
      triggerTelegramBackup(
        nextState,
        nextActive ? `Reactivated ${worker.name}` : `Deactivated ${worker.name}`
      );
      showToast(nextActive ? `Reactivated ${worker.name}` : `Deactivated ${worker.name}`);
    },
    [cloudUser, showToast, triggerTelegramBackup]
  );

  const handleDeleteWorkerPermanently = useCallback(
    (worker: Worker) => {
      const snapshot = ledgerRef.current;
      const attendanceIds = snapshot.attendance
        .filter((r) => r.workerId === worker.id)
        .map((r) => r.id);
      const paymentIds = snapshot.payments
        .filter((p) => p.workerId === worker.id)
        .map((p) => p.id);

      const nextState = deleteWorkerPermanently(snapshot, worker.id);
      setLedger(nextState);
      setIsSampleData(false);

      if (passbookWorkerId === worker.id) setPassbookWorkerId(null);
      if (quickPayTarget?.workerId === worker.id) setQuickPayTarget(null);
      if (overtimeTarget?.workerId === worker.id) setOvertimeTarget(null);
      if (sheetCellTarget?.workerId === worker.id) setSheetCellTarget(null);

      if (cloudUser) {
        void cloudDeleteWorkerPermanently(
          cloudUser.uid,
          worker.id,
          attendanceIds,
          paymentIds
        ).catch((err) =>
          setCloudError(err instanceof Error ? err.message : 'Cloud delete failed')
        );
      }

      triggerTelegramBackup(nextState, `Deleted Worker: ${worker.name}`);
      playFeedback('delete');
      showToast(`Deleted ${worker.name} permanently`);
    },
    [
      cloudUser,
      overtimeTarget,
      passbookWorkerId,
      quickPayTarget,
      sheetCellTarget,
      showToast,
      triggerTelegramBackup,
    ]
  );

  const handleExportBackupJSON = useCallback(() => {
    const json = storageService.exportBackupJSON(ledgerRef.current);
    const blob = new Blob([json], { type: 'application/json;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `Kanakpustakam_Backup_${getLocalDateString()}.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    showToast('Full JSON backup downloaded');
  }, [showToast]);

  const handleRestoreBackupJSON = useCallback(
    (rawJson: string) => {
      const restored = storageService.parseBackupJSON(rawJson);
      setLedger(restored);
      setIsSampleData(false);
      storageService.saveLedger(restored, false);

      if (cloudUser) {
        setCloudSyncing(true);
        void cloudReplaceAllRecords(cloudUser.uid, restored)
          .catch((err) =>
            setCloudError(err instanceof Error ? err.message : 'Cloud restore failed')
          )
          .finally(() => setCloudSyncing(false));
      }

      triggerTelegramBackup(restored, 'Restored JSON Backup');
      showToast(
        `Restored ${restored.workers.length} workers and ${restored.attendance.length} attendance records`
      );
    },
    [cloudUser, showToast, triggerTelegramBackup]
  );

  const handleClearSampleData = useCallback(() => {
    const empty = storageService.clearToFresh();
    setLedger(empty);
    setIsSampleData(false);

    if (cloudUser) {
      setCloudSyncing(true);
      void cloudReplaceAllRecords(cloudUser.uid, empty)
        .catch((err) =>
          setCloudError(err instanceof Error ? err.message : 'Cloud clear failed')
        )
        .finally(() => setCloudSyncing(false));
    }

    triggerTelegramBackup(empty, 'Reset All Records');
    showToast('Cleared all records — ready to start fresh');
  }, [cloudUser, showToast, triggerTelegramBackup]);

  const handleUpdateSettings = useCallback(
    (nextSettings: SiteSettings) => {
      setSettings(nextSettings);
      if (cloudUser) {
        void cloudUpdateSettings(cloudUser.uid, nextSettings).catch((err) =>
          setCloudError(err instanceof Error ? err.message : 'Cloud settings sync failed')
        );
      }
      showToast(
        nextSettings.pinEnabled ? '4-digit PIN lock enabled' : 'PIN lock disabled'
      );
    },
    [cloudUser, showToast]
  );

  const handleSignInCredentials = useCallback(
    async (username: string, passcode: string) => {
      setCloudError(null);
      setCloudSyncing(true);
      try {
        await signInWithSiteCredentials(username, passcode);
        showToast('Permanent Firebase Cloud Backup connected');
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Could not connect cloud backup.';
        setCloudError(msg);
      } finally {
        setCloudSyncing(false);
      }
    },
    [showToast]
  );

  const handleSignInCloud = useCallback(async () => {
    setCloudError(null);
    setCloudSyncing(true);
    try {
      await signInWithGoogle();
      showToast('Connected to Firebase Cloud Backup');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Google Sign-In failed.';
      if (!msg.includes('popup-closed-by-user')) {
        setCloudError(msg);
      }
    } finally {
      setCloudSyncing(false);
    }
  }, [showToast]);

  const handleSignOutCloud = useCallback(async () => {
    try {
      await signOutUser();
      setAdminMirroredSite(null);
      setAdminMirroredLedger(null);
      showToast('Signed out of cloud backup (local data kept)');
    } catch (err) {
      setCloudError(err instanceof Error ? err.message : 'Sign-out failed.');
    }
  }, [showToast]);

  const handleForceCloudSync = useCallback(async () => {
    if (!cloudUser) return;
    setCloudSyncing(true);
    setCloudError(null);
    try {
      await cloudReplaceAllRecords(cloudUser.uid, ledgerRef.current);
      showToast('All records verified and synced to Firebase Cloud');
    } catch (err) {
      setCloudError(err instanceof Error ? err.message : 'Sync failed.');
    } finally {
      setCloudSyncing(false);
    }
  }, [cloudUser, showToast]);

  const handleSendTelegramNow = useCallback(async () => {
    const result = await telegramBackupService.sendNow({
      ledger: ledgerRef.current,
      siteName: settingsRef.current.siteName,
      triggerAction: 'Manual Excel Backup',
      ownerEmail: cloudUserRef.current?.email ?? undefined,
    });
    if (result.ok) {
      playFeedback('paid');
      showToast(t('telegramSent'));
    } else {
      showToast(result.error || result.message || t('telegramNotSetup'));
    }
  }, [showToast, t]);

  // Admin Handlers
  const handleOpenAdmin = useCallback(() => {
    if (adminToken) {
      // Return to Admin directory if currently mirroring
      setAdminMirroredSite(null);
      setAdminMirroredLedger(null);
    } else {
      setShowAdminPinModal(true);
    }
  }, [adminToken]);

  const handleLockAdmin = useCallback(() => {
    setAdminToken(null);
    setAdminMirroredSite(null);
    setAdminMirroredLedger(null);
    setPassbookWorkerId(null);
    showToast('Admin Overview locked');
  }, [showToast]);

  const handleSelectAdminSite = useCallback(
    async (site: AdminUserSiteSummary) => {
      setLoadingAdminSiteId(site.ownerId);
      try {
        const fetchedLedger = await cloudFetchSiteLedger(site.ownerId);
        setAdminMirroredSite(site);
        setAdminMirroredLedger(fetchedLedger);
        setAdminMirroredSiteName(site.siteName);
        setActiveTab('today');
        window.scrollTo({ top: 0 });
      } catch (err) {
        showToast(
          err instanceof Error ? err.message : 'Failed to load user account details.'
        );
      } finally {
        setLoadingAdminSiteId(null);
      }
    },
    [showToast]
  );

  // Resolve modal entity references dynamically
  const quickPayWorker = quickPayTarget
    ? ledger.workers.find((w) => w.id === quickPayTarget.workerId) ?? null
    : null;
  const quickPaySummary = quickPayWorker ? summaries.get(quickPayWorker.id) ?? null : null;

  const overtimeWorker = overtimeTarget
    ? ledger.workers.find((w) => w.id === overtimeTarget.workerId) ?? null
    : null;
  const overtimeRecord = overtimeTarget
    ? ledger.attendance.find(
        (r) => r.workerId === overtimeTarget.workerId && r.date === overtimeTarget.date
      ) ?? null
    : null;

  const passbookWorker = passbookWorkerId
    ? displayedLedger.workers.find((w) => w.id === passbookWorkerId) ?? null
    : null;

  const sheetCellWorker = sheetCellTarget
    ? ledger.workers.find((w) => w.id === sheetCellTarget.workerId) ?? null
    : null;
  const sheetCellRecord = sheetCellTarget
    ? ledger.attendance.find(
        (r) => r.workerId === sheetCellTarget.workerId && r.date === sheetCellTarget.date
      ) ?? null
    : null;
  const sheetCellPayments = useMemo(() => {
    if (!sheetCellTarget) return [];
    return ledger.payments.filter(
      (p) => p.workerId === sheetCellTarget.workerId && p.date === sheetCellTarget.date
    );
  }, [sheetCellTarget, ledger.payments]);

  // 4-Digit PIN Lock Gate
  if (isLocked && settings.pinEnabled && settings.pinCode.length === 4) {
    return (
      <PinLockScreen
        expectedPin={settings.pinCode}
        siteName={settings.siteName}
        onUnlock={() => setIsLocked(false)}
      />
    );
  }

  const navItems: Array<{
    key: TabKey;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    badgeCount?: number;
  }> = [
    {
      key: 'today',
      label: t('navToday'),
      icon: ClipboardCheck,
      badgeCount: dashboardTotals.unmarkedTodayCount,
    },
    { key: 'dashboard', label: t('navDashboard'), icon: LayoutDashboard },
    { key: 'sheet', label: t('navSheet'), icon: Table2 },
    { key: 'workers', label: t('navWorkers'), icon: Users },
  ];

  const sharedTopBar = (
    <TopBrandBar
      authUser={cloudUser}
      authLoading={cloudSyncing}
      soundEnabled={soundOn}
      telegramStatus={telegramStatus}
      onToggleSound={handleToggleSound}
      onSignInGoogle={() => void handleSignInCloud()}
      onSignOut={() => void handleSignOutCloud()}
      onOpenAdmin={handleOpenAdmin}
      onSendTelegramNow={() => void handleSendTelegramNow()}
      isAdminUnlocked={Boolean(adminToken)}
    />
  );

  return (
    <div className="min-h-screen text-slate-950 flex flex-col">
      {/* 3-Second Fluid Opening Loader */}
      <AnimatePresence>
        {showSplash && (
          <SplashLoader durationMs={3000} onComplete={() => setShowSplash(false)} />
        )}
      </AnimatePresence>

      <OfflineIndicator />

      {/* Admin Full Account Mirror Sticky Top Banner */}
      {isMirroring && adminMirroredSite && (
        <div className="sticky top-0 z-40 px-3 pt-2">
          <div className="max-w-5xl mx-auto rounded-2xl glass-btn-dark text-white px-3.5 py-2.5 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <button
                type="button"
                onClick={() => {
                  playFeedback('tap');
                  setAdminMirroredSite(null);
                  setAdminMirroredLedger(null);
                  setPassbookWorkerId(null);
                }}
                className="min-h-[34px] px-2.5 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-extrabold inline-flex items-center gap-1 shrink-0"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                {t('backToAdmin')}
              </button>
              <div className="min-w-0 leading-tight">
                <div className="text-xs font-extrabold truncate flex items-center gap-1">
                  <Eye className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                  <span className="truncate">
                    {adminMirroredSite.ownerName ||
                      adminMirroredSite.ownerEmail ||
                      adminMirroredSite.siteName}
                  </span>
                </div>
                <div className="text-[10px] font-semibold text-amber-200/90">
                  {t('readOnlyMode')}
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={handleLockAdmin}
              className="min-h-[34px] px-2.5 rounded-xl bg-red-500/80 hover:bg-red-500 text-white text-[11px] font-extrabold inline-flex items-center gap-1 shrink-0"
            >
              <Lock className="w-3 h-3" />
              {t('lockAdmin')}
            </button>
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <main className={`flex-1 w-full ${isAdminDirectoryOpen ? '' : 'mb-safe-nav'}`}>
        {isAdminDirectoryOpen ? (
          <AdminOverview
            authUser={cloudUser}
            onSignInGoogle={() => void handleSignInCloud()}
            onSelectSite={(site) => void handleSelectAdminSite(site)}
            onLockAdmin={handleLockAdmin}
            loadingSiteId={loadingAdminSiteId}
          />
        ) : (
          <motion.div
            key={`${activeTab}_${isMirroring ? adminMirroredSite?.ownerId : 'self'}`}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
          >
            {activeTab === 'today' && (
              <TodayTab
                topBar={sharedTopBar}
                readOnly={isMirroring}
                selectedDate={selectedDate}
                todayDate={todayDate}
                workers={displayedLedger.workers}
                attendance={displayedLedger.attendance}
                payments={displayedLedger.payments}
                summaries={summaries}
                presentCount={selectedDayTotals.presentTodayCount}
                activeCount={selectedDayTotals.activeWorkerCount}
                unmarkedCount={selectedDayTotals.unmarkedTodayCount}
                dayWageBill={selectedDayTotals.todayWageBill}
                onChangeDate={setSelectedDate}
                onMarkAttendance={(w, d, s) => handleMarkAttendance(w, d, s)}
                onOpenOvertime={(w, rec) => setOvertimeTarget({ workerId: w.id, date: rec.date })}
                onQuickMarkPaid={(w, d, amt) =>
                  handleAddPayment({
                    workerId: w.id,
                    date: d,
                    amount: amt,
                    method: 'CASH',
                  })
                }
                onOpenQuickPay={(w, d, earned) =>
                  setQuickPayTarget({
                    workerId: w.id,
                    date: d,
                    todayEarned: earned,
                    defaultToFullDue: false,
                  })
                }
                onOpenPassbook={(w) => setPassbookWorkerId(w.id)}
                onOpenAddWorker={() => {
                  setActiveTab('workers');
                  setWorkerFormState({ isOpen: true, editingWorker: null });
                }}
              />
            )}

            {activeTab === 'dashboard' && (
              <DashboardTab
                topBar={sharedTopBar}
                readOnly={isMirroring}
                selectedMonth={selectedMonth}
                todayDate={todayDate}
                totals={dashboardTotals}
                workers={displayedLedger.workers}
                attendance={displayedLedger.attendance}
                payments={displayedLedger.payments}
                expenses={displayedLedger.expenses}
                summaries={summaries}
                onChangeMonth={setSelectedMonth}
                onOpenPayModal={(w) =>
                  setQuickPayTarget({
                    workerId: w.id,
                    date: todayDate,
                    todayEarned: 0,
                    defaultToFullDue: true,
                  })
                }
                onOpenPassbook={(w) => setPassbookWorkerId(w.id)}
                onOpenAddExpense={(date) => setExpenseModalDate(date ?? todayDate)}
                onDeleteExpense={handleDeleteExpense}
              />
            )}

            {activeTab === 'sheet' && (
              <SheetTab
                topBar={sharedTopBar}
                readOnly={isMirroring}
                selectedMonth={selectedMonth}
                todayDate={todayDate}
                workers={displayedLedger.workers}
                attendance={displayedLedger.attendance}
                payments={displayedLedger.payments}
                expenses={displayedLedger.expenses}
                onChangeMonth={setSelectedMonth}
                onSelectCell={(w, date) => setSheetCellTarget({ workerId: w.id, date })}
                onOpenPassbook={(w) => setPassbookWorkerId(w.id)}
                onExportSuccess={(msg) => showToast(msg)}
              />
            )}

            {activeTab === 'workers' && (
              <WorkersTab
                topBar={sharedTopBar}
                readOnly={isMirroring}
                workers={displayedLedger.workers}
                summaries={summaries}
                settings={settings}
                isSampleData={isSampleData}
                cloudUser={
                  cloudUser
                    ? {
                        uid: cloudUser.uid,
                        label: getAccountDisplayLabel(cloudUser),
                      }
                    : null
                }
                cloudSyncing={cloudSyncing}
                cloudError={cloudError}
                telegramStatus={telegramStatus}
                onSendTelegramNow={() => void handleSendTelegramNow()}
                onAddWorker={() => setWorkerFormState({ isOpen: true, editingWorker: null })}
                onEditWorker={(w) => setWorkerFormState({ isOpen: true, editingWorker: w })}
                onToggleActiveWorker={handleToggleActiveWorker}
                onDeleteWorkerPermanently={handleDeleteWorkerPermanently}
                onOpenPassbook={(w) => setPassbookWorkerId(w.id)}
                onExportBackupJSON={handleExportBackupJSON}
                onRestoreBackupJSON={handleRestoreBackupJSON}
                onClearSampleData={handleClearSampleData}
                onUpdateSettings={handleUpdateSettings}
                onLockNow={() => setIsLocked(true)}
                onSignInCredentials={(u, p) => void handleSignInCredentials(u, p)}
                onSignInCloud={() => void handleSignInCloud()}
                onSignOutCloud={() => void handleSignOutCloud()}
                onForceCloudSync={() => void handleForceCloudSync()}
              />
            )}
          </motion.div>
        )}
      </main>

      {/* 5-Second Liquid Glass Undo Toast */}
      <UndoToast toast={toast} onUndo={handleUndo} onDismiss={dismissToast} />

      {/* Floating Liquid Glass Bottom Navigation Dock */}
      {!isAdminDirectoryOpen && (
        <div className="fixed bottom-0 left-0 right-0 z-40 pointer-events-none px-3 pb-2 pb-safe">
          <nav
            aria-label="Main navigation"
            className="pointer-events-auto max-w-xl mx-auto rounded-3xl glass-dock px-1.5"
          >
            <div className="grid grid-cols-4 h-16">
              {navItems.map((item) => {
                const Icon = item.icon;
                const isActive = activeTab === item.key;
                return (
                  <button
                    key={item.key}
                    type="button"
                    aria-label={
                      item.badgeCount && item.badgeCount > 0
                        ? `${item.label}, ${item.badgeCount} unmarked`
                        : item.label
                    }
                    aria-current={isActive ? 'page' : undefined}
                    onClick={() => {
                      if (activeTab !== item.key) {
                        playFeedback('tap');
                        setActiveTab(item.key);
                        window.scrollTo({ top: 0 });
                      }
                    }}
                    className={`relative flex flex-col items-center justify-center gap-1 my-1.5 rounded-2xl min-h-[48px] transition-colors active:scale-95 ${
                      isActive ? 'text-blue-700' : 'text-slate-500 hover:text-slate-800'
                    }`}
                  >
                    {isActive && (
                      <motion.span
                        layoutId="activeNavGlassPill"
                        transition={{ type: 'spring', stiffness: 450, damping: 32 }}
                        className="absolute inset-0 rounded-2xl bg-blue-600/12 border border-blue-400/35 shadow-inner"
                      />
                    )}
                    <span className="relative z-10">
                      <Icon
                        className={`w-[22px] h-[22px] ${
                          isActive ? 'text-blue-700 stroke-[2.4]' : 'stroke-[2]'
                        }`}
                      />
                      {item.badgeCount && item.badgeCount > 0 ? (
                        <span
                          aria-hidden="true"
                          className="absolute -top-1.5 -right-2.5 min-w-[18px] h-[18px] px-1 rounded-full bg-red-600 text-white font-num text-[10px] font-extrabold flex items-center justify-center shadow-2xs"
                        >
                          {item.badgeCount}
                        </span>
                      ) : null}
                    </span>
                    <span
                      className={`relative z-10 text-[9.5px] sm:text-[11px] leading-none tracking-tight whitespace-nowrap px-0.5 max-w-full truncate ${
                        isActive ? 'font-extrabold text-blue-700' : 'font-semibold text-slate-600'
                      }`}
                    >
                      {item.label}
                    </span>
                  </button>
                );
              })}
            </div>
          </nav>
        </div>
      )}

      {/* Admin PIN Gate Modal */}
      <AnimatePresence>
        {showAdminPinModal && (
          <AdminPinModal
            onUnlocked={(token) => {
              setAdminToken(token);
              setShowAdminPinModal(false);
              setAdminMirroredSite(null);
              setAdminMirroredLedger(null);
              showToast('Admin Overview unlocked');
            }}
            onClose={() => setShowAdminPinModal(false)}
          />
        )}
      </AnimatePresence>

      {/* Modals */}
      <QuickPayModal
        isOpen={!!quickPayTarget && !isMirroring}
        worker={quickPayWorker}
        summary={quickPaySummary}
        date={quickPayTarget?.date ?? todayDate}
        todayEarned={quickPayTarget?.todayEarned ?? 0}
        defaultToFullDue={quickPayTarget?.defaultToFullDue ?? false}
        onClose={() => setQuickPayTarget(null)}
        onSubmit={handleAddPayment}
      />

      <OvertimeModal
        isOpen={!!overtimeTarget && !isMirroring}
        worker={overtimeWorker}
        record={overtimeRecord}
        onClose={() => setOvertimeTarget(null)}
        onSave={handleSaveOvertime}
      />

      <WorkerPassbookModal
        worker={passbookWorker}
        attendance={displayedLedger.attendance}
        payments={displayedLedger.payments}
        siteName={displayedSiteName}
        readOnly={isMirroring}
        onClose={() => setPassbookWorkerId(null)}
        onQuickPay={(w) => {
          if (isMirroring) return;
          setPassbookWorkerId(null);
          setQuickPayTarget({
            workerId: w.id,
            date: todayDate,
            todayEarned: 0,
            defaultToFullDue: true,
          });
        }}
        onDeletePayment={handleDeletePayment}
      />

      <WorkerFormModal
        isOpen={workerFormState.isOpen && !isMirroring}
        editingWorker={workerFormState.editingWorker}
        onClose={() => setWorkerFormState({ isOpen: false, editingWorker: null })}
        onSubmit={handleSubmitWorkerForm}
      />

      <SheetCellModal
        isOpen={!!sheetCellTarget && !isMirroring}
        worker={sheetCellWorker}
        date={sheetCellTarget?.date ?? todayDate}
        record={sheetCellRecord}
        dayPayments={sheetCellPayments}
        onClose={() => setSheetCellTarget(null)}
        onSetAttendance={handleMarkAttendance}
        onOpenPayModal={(w, date, earned) =>
          setQuickPayTarget({
            workerId: w.id,
            date,
            todayEarned: earned,
            defaultToFullDue: false,
          })
        }
        onDeletePayment={handleDeletePayment}
        onOpenPassbook={(w) => setPassbookWorkerId(w.id)}
      />

      <ExpenseModal
        isOpen={!!expenseModalDate && !isMirroring}
        defaultDate={expenseModalDate ?? todayDate}
        onClose={() => setExpenseModalDate(null)}
        onSubmit={handleAddExpense}
      />
    </div>
  );
}
