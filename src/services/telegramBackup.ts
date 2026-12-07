import type { LedgerState } from '../types/ledger';
import { getLocalDateString } from '../utils/accounting';

export interface ServerConfigStatus {
  telegramConfigured: boolean;
  adminPinConfigured: boolean;
  adminPinClaimed: boolean;
}

export interface TelegramBackupResult {
  ok: boolean;
  configured: boolean;
  filename?: string;
  sentAt?: string;
  message?: string;
  error?: string;
}

export interface TelegramBackupStatus {
  state: 'idle' | 'sending' | 'sent' | 'unconfigured' | 'error';
  lastSentAt: string | null;
  lastAction: string | null;
  lastError: string | null;
}

interface QueuedBackupJob {
  ledger: LedgerState;
  siteName: string;
  triggerAction: string;
  ownerEmail?: string | null;
}

type StatusListener = (status: TelegramBackupStatus) => void;

class TelegramBackupDispatcher {
  private isSending = false;
  private pendingJob: QueuedBackupJob | null = null;
  private listeners = new Set<StatusListener>();
  private status: TelegramBackupStatus = {
    state: 'idle',
    lastSentAt: null,
    lastAction: null,
    lastError: null,
  };

  getStatus(): TelegramBackupStatus {
    return this.status;
  }

  subscribe(listener: StatusListener): () => void {
    this.listeners.add(listener);
    listener(this.status);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private emit(next: Partial<TelegramBackupStatus>) {
    this.status = { ...this.status, ...next };
    for (const listener of this.listeners) {
      listener(this.status);
    }
  }

  /**
   * Immediately sends the latest ledger snapshot to /api/telegram/backup.
   * If a previous upload is currently in flight, coalesces to the freshest snapshot
   * so rapid taps never race or freeze the UI while guaranteeing the newest state arrives.
   */
  enqueueImmediate(job: QueuedBackupJob): void {
    if (this.isSending) {
      this.pendingJob = job;
      return;
    }
    void this.runJob(job);
  }

  async sendNow(job: QueuedBackupJob): Promise<TelegramBackupResult> {
    return this.runJob(job);
  }

  private async runJob(job: QueuedBackupJob): Promise<TelegramBackupResult> {
    this.isSending = true;
    this.emit({ state: 'sending', lastAction: job.triggerAction, lastError: null });

    let result: TelegramBackupResult = { ok: false, configured: false };
    try {
      const response = await fetch('/api/telegram/backup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ledger: job.ledger,
          siteName: job.siteName,
          triggerAction: job.triggerAction,
          ownerEmail: job.ownerEmail || undefined,
          todayDate: getLocalDateString(),
        }),
      });
      const data = (await response.json().catch(() => ({}))) as TelegramBackupResult;
      result = data;

      if (data.ok) {
        this.emit({
          state: 'sent',
          lastSentAt: data.sentAt || new Date().toISOString(),
          lastAction: job.triggerAction,
          lastError: null,
        });
      } else if (data.configured === false) {
        this.emit({
          state: 'unconfigured',
          lastError: data.message || 'Telegram secrets not configured yet.',
        });
      } else {
        this.emit({
          state: 'error',
          lastError: data.error || 'Telegram upload failed.',
        });
      }
    } catch {
      result = { ok: false, configured: true, error: 'Offline or server unreachable.' };
      this.emit({
        state: 'error',
        lastError: 'Offline — will upload on next save.',
      });
    } finally {
      this.isSending = false;
      if (this.pendingJob) {
        const nextJob = this.pendingJob;
        this.pendingJob = null;
        void this.runJob(nextJob);
      }
    }
    return result;
  }
}

export const telegramBackupService = new TelegramBackupDispatcher();

export async function fetchServerConfigStatus(): Promise<ServerConfigStatus> {
  try {
    const res = await fetch('/api/config/status');
    if (!res.ok) {
      return { telegramConfigured: false, adminPinConfigured: false, adminPinClaimed: false };
    }
    return (await res.json()) as ServerConfigStatus;
  } catch {
    return { telegramConfigured: false, adminPinConfigured: false, adminPinClaimed: false };
  }
}

export async function verifyAdminPinOnServer(
  pin: string
): Promise<{ ok: boolean; token?: string; error?: string; needsSetup?: boolean }> {
  try {
    const res = await fetch('/api/admin/verify-pin', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ pin }),
    });
    return (await res.json()) as { ok: boolean; token?: string; error?: string; needsSetup?: boolean };
  } catch {
    return { ok: false, error: 'Unable to reach server to verify Admin PIN.' };
  }
}

export async function claimAdminPinOnServer(
  pin: string
): Promise<{ ok: boolean; token?: string; error?: string }> {
  try {
    const res = await fetch('/api/admin/claim-pin', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ pin }),
    });
    return (await res.json()) as { ok: boolean; token?: string; error?: string };
  } catch {
    return { ok: false, error: 'Unable to reach server to set Admin PIN.' };
  }
}
