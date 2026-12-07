import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import type {
  AttendanceRecord,
  ExpenseRecord,
  LedgerState,
  PaymentRecord,
  SiteSettings,
  Worker,
} from '../types/ledger';
import { computeEarnedAmount, sanitizeExpenseCategory, toWholeRupees } from '../utils/accounting';
import { db, handleFirestoreError, OperationType } from './firebase';

const MAX_BATCH_OPS = 420;

function sanitizeWorkerForCreate(uid: string, w: Worker) {
  return {
    ownerId: uid,
    id: w.id,
    name: w.name.trim().slice(0, 80),
    role: w.role.trim().slice(0, 50),
    dailyWage: toWholeRupees(w.dailyWage),
    isActive: Boolean(w.isActive),
    createdAt: w.createdAt,
    serverCreatedAt: serverTimestamp(),
    serverUpdatedAt: serverTimestamp(),
  };
}

function sanitizeAttendanceForCreate(uid: string, a: AttendanceRecord) {
  const wageSnapshot = toWholeRupees(a.wageSnapshot);
  const extraAmount = a.status === 'ABSENT' ? 0 : toWholeRupees(a.extraAmount ?? 0);
  const earnedAmount = computeEarnedAmount(a.status, wageSnapshot, extraAmount);
  return {
    ownerId: uid,
    id: a.id,
    workerId: a.workerId,
    date: a.date,
    status: a.status,
    wageSnapshot,
    extraAmount,
    earnedAmount,
    serverCreatedAt: serverTimestamp(),
    serverUpdatedAt: serverTimestamp(),
  };
}

function sanitizePaymentForCreate(uid: string, p: PaymentRecord) {
  const trimmedNote = p.note?.trim().slice(0, 140);
  return {
    ownerId: uid,
    id: p.id,
    workerId: p.workerId,
    date: p.date,
    amount: toWholeRupees(p.amount),
    method: p.method === 'UPI' ? 'UPI' : 'CASH',
    ...(trimmedNote ? { note: trimmedNote } : {}),
    createdAt: Math.max(1, Math.round(p.createdAt || Date.now())),
    serverCreatedAt: serverTimestamp(),
  };
}

function sanitizeExpenseForCreate(uid: string, e: ExpenseRecord) {
  const trimmedNote = e.note?.trim().slice(0, 140);
  return {
    ownerId: uid,
    id: e.id,
    date: e.date,
    title: e.title.trim().slice(0, 80),
    category: sanitizeExpenseCategory(e.category),
    amount: toWholeRupees(e.amount),
    method: e.method === 'UPI' ? 'UPI' : 'CASH',
    ...(trimmedNote ? { note: trimmedNote } : {}),
    createdAt: Math.max(1, Math.round(e.createdAt || Date.now())),
    serverCreatedAt: serverTimestamp(),
  };
}

/**
 * Ensures /sites/{uid} exists. If it does not exist yet on first Google sign-in,
 * atomically uploads the local ledger so zero records are lost.
 * Returns true if cloud already existed (client should pull cloud), false if local was uploaded.
 */
export async function bootstrapCloudSite(
  uid: string,
  localState: LedgerState,
  localSettings: SiteSettings,
  ownerProfile?: { email?: string | null; displayName?: string | null }
): Promise<boolean> {
  const sitePath = `sites/${uid}`;
  const siteRef = doc(db, 'sites', uid);

  let siteSnap;
  try {
    siteSnap = await getDoc(siteRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, sitePath);
  }

  if (siteSnap.exists()) {
    return true;
  }

  // First-time cloud initialization: create parent site + all workers + attendance + payments in safe batches
  try {
    const firstBatch = writeBatch(db);
    firstBatch.set(siteRef, {
      ownerId: uid,
      siteName: localSettings.siteName.trim().slice(0, 80) || 'Kanakpustakam',
      pinEnabled: Boolean(localSettings.pinEnabled) && localSettings.pinCode.length === 4,
      pinCode: localSettings.pinEnabled ? localSettings.pinCode : '',
      ownerEmail: (ownerProfile?.email ?? '').trim().slice(0, 160),
      ownerName: (ownerProfile?.displayName ?? '').trim().slice(0, 80),
      workerCount: Math.min(500, localState.workers.length),
      activeWorkerCount: Math.min(500, localState.workers.filter((w) => w.isActive).length),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    // Workers MUST be committed first (or in the first batch alongside site) so attendance/payments pass existsAfter(worker)
    let ops = 1;
    const workerChunks: Worker[][] = [];
    for (let i = 0; i < localState.workers.length; i += MAX_BATCH_OPS) {
      workerChunks.push(localState.workers.slice(i, i + MAX_BATCH_OPS));
    }

    if (workerChunks.length > 0 && workerChunks[0].length + ops <= MAX_BATCH_OPS) {
      for (const w of workerChunks[0]) {
        firstBatch.set(doc(db, 'sites', uid, 'workers', w.id), sanitizeWorkerForCreate(uid, w));
        ops += 1;
      }
      workerChunks.shift();
    }
    await firstBatch.commit();

    for (const chunk of workerChunks) {
      const b = writeBatch(db);
      for (const w of chunk) {
        b.set(doc(db, 'sites', uid, 'workers', w.id), sanitizeWorkerForCreate(uid, w));
      }
      await b.commit();
    }

    // Now upload attendance & payments in batches
    const secondaryOps: Array<() => { ref: ReturnType<typeof doc>; data: Record<string, unknown> }> = [];
    for (const a of localState.attendance) {
      secondaryOps.push(() => ({
        ref: doc(db, 'sites', uid, 'attendance', a.id),
        data: sanitizeAttendanceForCreate(uid, a),
      }));
    }
    for (const p of localState.payments) {
      if (toWholeRupees(p.amount) <= 0) continue;
      secondaryOps.push(() => ({
        ref: doc(db, 'sites', uid, 'payments', p.id),
        data: sanitizePaymentForCreate(uid, p),
      }));
    }
    for (const e of localState.expenses) {
      if (toWholeRupees(e.amount) <= 0 || !e.title.trim()) continue;
      secondaryOps.push(() => ({
        ref: doc(db, 'sites', uid, 'expenses', e.id),
        data: sanitizeExpenseForCreate(uid, e),
      }));
    }

    for (let i = 0; i < secondaryOps.length; i += MAX_BATCH_OPS) {
      const slice = secondaryOps.slice(i, i + MAX_BATCH_OPS);
      const b = writeBatch(db);
      for (const item of slice) {
        const { ref, data } = item();
        b.set(ref, data);
      }
      await b.commit();
    }

    return false;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, sitePath);
  }
}

export interface CloudListenersCallbacks {
  onWorkers: (workers: Worker[]) => void;
  onAttendance: (attendance: AttendanceRecord[]) => void;
  onPayments: (payments: PaymentRecord[]) => void;
  onExpenses: (expenses: ExpenseRecord[]) => void;
  onSettings: (settings: SiteSettings) => void;
  onSyncError: (message: string) => void;
}

/**
 * Attaches real-time onSnapshot listeners for the authenticated owner's site.
 * Every collection query explicitly filters by ownerId == uid to match hardened rules.
 */
export function subscribeToSiteCloud(uid: string, callbacks: CloudListenersCallbacks): Unsubscribe {
  const unsubs: Unsubscribe[] = [];

  const sitePath = `sites/${uid}`;
  unsubs.push(
    onSnapshot(
      doc(db, 'sites', uid),
      (snap) => {
        if (!snap.exists()) return;
        const d = snap.data();
        const pinCode = typeof d.pinCode === 'string' && /^[0-9]{4}$/.test(d.pinCode) ? d.pinCode : '';
        callbacks.onSettings({
          siteName: typeof d.siteName === 'string' && d.siteName ? d.siteName : 'Kanakpustakam',
          pinEnabled: Boolean(d.pinEnabled) && pinCode.length === 4,
          pinCode,
        });
      },
      (error) => {
        callbacks.onSyncError(error.message);
        handleFirestoreError(error, OperationType.GET, sitePath);
      }
    )
  );

  const workersPath = `sites/${uid}/workers`;
  const workersQ = query(collection(db, 'sites', uid, 'workers'), where('ownerId', '==', uid));
  unsubs.push(
    onSnapshot(
      workersQ,
      (snap) => {
        const workers: Worker[] = snap.docs.map((d) => {
          const data = d.data();
          return {
            id: String(data.id ?? d.id),
            name: String(data.name ?? ''),
            role: String(data.role ?? ''),
            dailyWage: toWholeRupees(Number(data.dailyWage)),
            isActive: Boolean(data.isActive),
            createdAt: String(data.createdAt ?? ''),
          };
        });
        workers.sort((a, b) => a.name.localeCompare(b.name));
        callbacks.onWorkers(workers);
      },
      (error) => {
        callbacks.onSyncError(error.message);
        handleFirestoreError(error, OperationType.LIST, workersPath);
      }
    )
  );

  const attendancePath = `sites/${uid}/attendance`;
  const attendanceQ = query(collection(db, 'sites', uid, 'attendance'), where('ownerId', '==', uid));
  unsubs.push(
    onSnapshot(
      attendanceQ,
      (snap) => {
        const attendance: AttendanceRecord[] = snap.docs.map((d) => {
          const data = d.data();
          return {
            id: String(data.id ?? d.id),
            workerId: String(data.workerId ?? ''),
            date: String(data.date ?? ''),
            status: data.status === 'HALF' ? 'HALF' : data.status === 'ABSENT' ? 'ABSENT' : 'FULL',
            wageSnapshot: toWholeRupees(Number(data.wageSnapshot)),
            extraAmount: toWholeRupees(Number(data.extraAmount ?? 0)),
            earnedAmount: toWholeRupees(Number(data.earnedAmount)),
          };
        });
        callbacks.onAttendance(attendance);
      },
      (error) => {
        callbacks.onSyncError(error.message);
        handleFirestoreError(error, OperationType.LIST, attendancePath);
      }
    )
  );

  const paymentsPath = `sites/${uid}/payments`;
  const paymentsQ = query(collection(db, 'sites', uid, 'payments'), where('ownerId', '==', uid));
  unsubs.push(
    onSnapshot(
      paymentsQ,
      (snap) => {
        const payments: PaymentRecord[] = snap.docs.map((d) => {
          const data = d.data();
          const note = typeof data.note === 'string' && data.note.trim() ? data.note : undefined;
          return {
            id: String(data.id ?? d.id),
            workerId: String(data.workerId ?? ''),
            date: String(data.date ?? ''),
            amount: toWholeRupees(Number(data.amount)),
            method: data.method === 'UPI' ? 'UPI' : 'CASH',
            ...(note ? { note } : {}),
            createdAt: Number(data.createdAt ?? Date.now()),
          };
        });
        callbacks.onPayments(payments);
      },
      (error) => {
        callbacks.onSyncError(error.message);
        handleFirestoreError(error, OperationType.LIST, paymentsPath);
      }
    )
  );

  const expensesPath = `sites/${uid}/expenses`;
  const expensesQ = query(collection(db, 'sites', uid, 'expenses'), where('ownerId', '==', uid));
  unsubs.push(
    onSnapshot(
      expensesQ,
      (snap) => {
        const expenses: ExpenseRecord[] = snap.docs.map((d) => {
          const data = d.data();
          const note = typeof data.note === 'string' && data.note.trim() ? data.note : undefined;
          return {
            id: String(data.id ?? d.id),
            date: String(data.date ?? ''),
            title: String(data.title ?? ''),
            category: sanitizeExpenseCategory(data.category),
            amount: toWholeRupees(Number(data.amount)),
            method: data.method === 'UPI' ? 'UPI' : 'CASH',
            ...(note ? { note } : {}),
            createdAt: Number(data.createdAt ?? Date.now()),
          };
        });
        callbacks.onExpenses(expenses);
      },
      (error) => {
        callbacks.onSyncError(error.message);
        handleFirestoreError(error, OperationType.LIST, expensesPath);
      }
    )
  );

  return () => {
    for (const unsub of unsubs) {
      unsub();
    }
  };
}

export async function cloudCreateWorker(uid: string, worker: Worker): Promise<void> {
  const path = `sites/${uid}/workers/${worker.id}`;
  try {
    await setDoc(doc(db, 'sites', uid, 'workers', worker.id), sanitizeWorkerForCreate(uid, worker));
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function cloudUpdateWorkerProfile(
  uid: string,
  workerId: string,
  updates: { name: string; role: string; dailyWage: number }
): Promise<void> {
  const path = `sites/${uid}/workers/${workerId}`;
  try {
    await updateDoc(doc(db, 'sites', uid, 'workers', workerId), {
      name: updates.name.trim().slice(0, 80),
      role: updates.role.trim().slice(0, 50),
      dailyWage: toWholeRupees(updates.dailyWage),
      serverUpdatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function cloudSetWorkerActive(
  uid: string,
  workerId: string,
  isActive: boolean
): Promise<void> {
  const path = `sites/${uid}/workers/${workerId}`;
  try {
    await updateDoc(doc(db, 'sites', uid, 'workers', workerId), {
      isActive: Boolean(isActive),
      serverUpdatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

/**
 * Permanently deletes a worker and all of their attendance and payment documents in Firestore.
 * Deletes child attendance/payment records first, then the worker doc, in safe batched chunks.
 */
export async function cloudDeleteWorkerPermanently(
  uid: string,
  workerId: string,
  attendanceIds: string[],
  paymentIds: string[]
): Promise<void> {
  const path = `sites/${uid}/workers/${workerId}`;
  try {
    const deleteRefs = [
      ...attendanceIds.map((id) => doc(db, 'sites', uid, 'attendance', id)),
      ...paymentIds.map((id) => doc(db, 'sites', uid, 'payments', id)),
      doc(db, 'sites', uid, 'workers', workerId),
    ];

    for (let i = 0; i < deleteRefs.length; i += MAX_BATCH_OPS) {
      const b = writeBatch(db);
      for (const ref of deleteRefs.slice(i, i + MAX_BATCH_OPS)) {
        b.delete(ref);
      }
      await b.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function cloudUpsertAttendance(
  uid: string,
  record: AttendanceRecord,
  existedBefore: boolean
): Promise<void> {
  const path = `sites/${uid}/attendance/${record.id}`;
  const ref = doc(db, 'sites', uid, 'attendance', record.id);
  const safeExtra = record.status === 'ABSENT' ? 0 : toWholeRupees(record.extraAmount ?? 0);
  const safeEarned = computeEarnedAmount(record.status, record.wageSnapshot, safeExtra);

  try {
    if (existedBefore) {
      await updateDoc(ref, {
        status: record.status,
        extraAmount: safeExtra,
        earnedAmount: safeEarned,
        serverUpdatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, sanitizeAttendanceForCreate(uid, { ...record, extraAmount: safeExtra, earnedAmount: safeEarned }));
    }
  } catch (error) {
    handleFirestoreError(error, existedBefore ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function cloudDeleteAttendance(uid: string, recordId: string): Promise<void> {
  const path = `sites/${uid}/attendance/${recordId}`;
  try {
    await deleteDoc(doc(db, 'sites', uid, 'attendance', recordId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function cloudAddPayment(uid: string, payment: PaymentRecord): Promise<void> {
  const path = `sites/${uid}/payments/${payment.id}`;
  try {
    await setDoc(doc(db, 'sites', uid, 'payments', payment.id), sanitizePaymentForCreate(uid, payment));
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function cloudDeletePayment(uid: string, paymentId: string): Promise<void> {
  const path = `sites/${uid}/payments/${paymentId}`;
  try {
    await deleteDoc(doc(db, 'sites', uid, 'payments', paymentId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function cloudAddExpense(uid: string, expense: ExpenseRecord): Promise<void> {
  const path = `sites/${uid}/expenses/${expense.id}`;
  try {
    await setDoc(doc(db, 'sites', uid, 'expenses', expense.id), sanitizeExpenseForCreate(uid, expense));
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function cloudDeleteExpense(uid: string, expenseId: string): Promise<void> {
  const path = `sites/${uid}/expenses/${expenseId}`;
  try {
    await deleteDoc(doc(db, 'sites', uid, 'expenses', expenseId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function cloudUpdateSettings(uid: string, settings: SiteSettings): Promise<void> {
  const path = `sites/${uid}`;
  try {
    await updateDoc(doc(db, 'sites', uid), {
      siteName: settings.siteName.trim().slice(0, 80) || 'Kanakpustakam',
      pinEnabled: Boolean(settings.pinEnabled) && settings.pinCode.length === 4,
      pinCode: settings.pinEnabled ? settings.pinCode : '',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function cloudSyncOwnerProfile(
  uid: string,
  profile: {
    ownerEmail: string;
    ownerName: string;
    workerCount: number;
    activeWorkerCount: number;
  }
): Promise<void> {
  const path = `sites/${uid}`;
  try {
    await updateDoc(doc(db, 'sites', uid), {
      ownerEmail: profile.ownerEmail.trim().slice(0, 160),
      ownerName: profile.ownerName.trim().slice(0, 80),
      workerCount: Math.max(0, Math.min(500, Math.round(profile.workerCount))),
      activeWorkerCount: Math.max(0, Math.min(500, Math.round(profile.activeWorkerCount))),
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Non-fatal metadata sync
  }
}

export interface AdminUserSiteSummary {
  ownerId: string;
  siteName: string;
  ownerEmail: string;
  ownerName: string;
  workerCount: number;
  activeWorkerCount: number;
  updatedAtMs: number;
}

/**
 * Admin-only: Lists all user site workspaces from Firestore (enforced by isAdmin() rule).
 */
export async function cloudListAllSites(): Promise<AdminUserSiteSummary[]> {
  const path = 'sites';
  try {
    const snap = await getDocs(query(collection(db, 'sites'), limit(100)));
    const items: AdminUserSiteSummary[] = snap.docs.map((d) => {
      const data = d.data();
      const updated = data.updatedAt as { toMillis?: () => number } | undefined;
      return {
        ownerId: String(data.ownerId ?? d.id),
        siteName: typeof data.siteName === 'string' && data.siteName ? data.siteName : 'Kanakpustakam',
        ownerEmail: typeof data.ownerEmail === 'string' ? data.ownerEmail : '',
        ownerName: typeof data.ownerName === 'string' ? data.ownerName : '',
        workerCount: typeof data.workerCount === 'number' ? data.workerCount : 0,
        activeWorkerCount: typeof data.activeWorkerCount === 'number' ? data.activeWorkerCount : 0,
        updatedAtMs: typeof updated?.toMillis === 'function' ? updated.toMillis() : 0,
      };
    });
    items.sort((a, b) => b.updatedAtMs - a.updatedAtMs);
    return items;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

/**
 * Admin-only: Fetches a target user's complete live ledger (workers, attendance, payments, expenses)
 * so the Admin can inspect the user's exact full view in read-only mirror mode.
 */
export async function cloudFetchSiteLedger(siteOwnerUid: string): Promise<LedgerState> {
  const basePath = `sites/${siteOwnerUid}`;
  try {
    const [wSnap, aSnap, pSnap, eSnap] = await Promise.all([
      getDocs(query(collection(db, 'sites', siteOwnerUid, 'workers'), limit(500))),
      getDocs(query(collection(db, 'sites', siteOwnerUid, 'attendance'), limit(5000))),
      getDocs(query(collection(db, 'sites', siteOwnerUid, 'payments'), limit(5000))),
      getDocs(query(collection(db, 'sites', siteOwnerUid, 'expenses'), limit(5000))),
    ]);

    const workers: Worker[] = wSnap.docs
      .map((d) => {
        const data = d.data();
        return {
          id: String(data.id ?? d.id),
          name: String(data.name ?? ''),
          role: String(data.role ?? ''),
          dailyWage: toWholeRupees(Number(data.dailyWage)),
          isActive: Boolean(data.isActive),
          createdAt: String(data.createdAt ?? ''),
        };
      })
      .sort((a, b) => a.name.localeCompare(b.name));

    const attendance: AttendanceRecord[] = aSnap.docs.map((d) => {
      const data = d.data();
      return {
        id: String(data.id ?? d.id),
        workerId: String(data.workerId ?? ''),
        date: String(data.date ?? ''),
        status: data.status === 'HALF' ? 'HALF' : data.status === 'ABSENT' ? 'ABSENT' : 'FULL',
        wageSnapshot: toWholeRupees(Number(data.wageSnapshot)),
        extraAmount: toWholeRupees(Number(data.extraAmount ?? 0)),
        earnedAmount: toWholeRupees(Number(data.earnedAmount)),
      };
    });

    const payments: PaymentRecord[] = pSnap.docs.map((d) => {
      const data = d.data();
      const note = typeof data.note === 'string' && data.note.trim() ? data.note : undefined;
      return {
        id: String(data.id ?? d.id),
        workerId: String(data.workerId ?? ''),
        date: String(data.date ?? ''),
        amount: toWholeRupees(Number(data.amount)),
        method: data.method === 'UPI' ? 'UPI' : 'CASH',
        ...(note ? { note } : {}),
        createdAt: Number(data.createdAt ?? Date.now()),
      };
    });

    const expenses: ExpenseRecord[] = eSnap.docs.map((d) => {
      const data = d.data();
      const note = typeof data.note === 'string' && data.note.trim() ? data.note : undefined;
      return {
        id: String(data.id ?? d.id),
        date: String(data.date ?? ''),
        title: String(data.title ?? ''),
        category: sanitizeExpenseCategory(data.category),
        amount: toWholeRupees(Number(data.amount)),
        method: data.method === 'UPI' ? 'UPI' : 'CASH',
        ...(note ? { note } : {}),
        createdAt: Number(data.createdAt ?? Date.now()),
      };
    });

    return { workers, attendance, payments, expenses };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, basePath);
  }
}

/**
 * Replaces the owner's entire cloud ledger cleanly (used for JSON Backup Restore and Clear Sample Data).
 * Deletes stale docs and writes all target docs in safe batched chunks respecting Firestore rules.
 */
export async function cloudReplaceAllRecords(uid: string, targetState: LedgerState): Promise<void> {
  const basePath = `sites/${uid}`;
  try {
    // 1. Fetch current IDs in cloud for this owner
    const [wSnap, aSnap, pSnap, eSnap] = await Promise.all([
      getDocs(query(collection(db, 'sites', uid, 'workers'), where('ownerId', '==', uid))),
      getDocs(query(collection(db, 'sites', uid, 'attendance'), where('ownerId', '==', uid))),
      getDocs(query(collection(db, 'sites', uid, 'payments'), where('ownerId', '==', uid))),
      getDocs(query(collection(db, 'sites', uid, 'expenses'), where('ownerId', '==', uid))),
    ]);

    // 2. Delete existing attendance, payments, expenses first, then workers
    const deleteRefs = [
      ...aSnap.docs.map((d) => d.ref),
      ...pSnap.docs.map((d) => d.ref),
      ...eSnap.docs.map((d) => d.ref),
      ...wSnap.docs.map((d) => d.ref),
    ];

    for (let i = 0; i < deleteRefs.length; i += MAX_BATCH_OPS) {
      const b = writeBatch(db);
      for (const ref of deleteRefs.slice(i, i + MAX_BATCH_OPS)) {
        b.delete(ref);
      }
      await b.commit();
    }

    // 3. Write workers first so attendance/payments pass existsAfter(worker)
    for (let i = 0; i < targetState.workers.length; i += MAX_BATCH_OPS) {
      const b = writeBatch(db);
      for (const w of targetState.workers.slice(i, i + MAX_BATCH_OPS)) {
        b.set(doc(db, 'sites', uid, 'workers', w.id), sanitizeWorkerForCreate(uid, w));
      }
      await b.commit();
    }

    // 4. Write attendance, payments & expenses
    const createOps: Array<{ ref: ReturnType<typeof doc>; data: Record<string, unknown> }> = [
      ...targetState.attendance.map((a) => ({
        ref: doc(db, 'sites', uid, 'attendance', a.id),
        data: sanitizeAttendanceForCreate(uid, a),
      })),
      ...targetState.payments
        .filter((p) => toWholeRupees(p.amount) > 0)
        .map((p) => ({
          ref: doc(db, 'sites', uid, 'payments', p.id),
          data: sanitizePaymentForCreate(uid, p),
        })),
      ...targetState.expenses
        .filter((e) => toWholeRupees(e.amount) > 0 && e.title.trim().length > 0)
        .map((e) => ({
          ref: doc(db, 'sites', uid, 'expenses', e.id),
          data: sanitizeExpenseForCreate(uid, e),
        })),
    ];

    for (let i = 0; i < createOps.length; i += MAX_BATCH_OPS) {
      const b = writeBatch(db);
      for (const op of createOps.slice(i, i + MAX_BATCH_OPS)) {
        b.set(op.ref, op.data);
      }
      await b.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, basePath);
  }
}
