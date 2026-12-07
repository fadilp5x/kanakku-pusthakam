import type { BackupPayload, LedgerState, SiteSettings } from '../types/ledger';
import { createSampleLedgerState } from '../utils/sampleData';
import { getLocalDateString, parseBackupPayload } from '../utils/accounting';

const STORAGE_KEYS = {
  LEDGER: 'sitekhata_ledger_v1',
  SETTINGS: 'sitekhata_settings_v1',
  INITIALIZED: 'sitekhata_initialized_v1',
  SAMPLE_ACTIVE: 'sitekhata_is_sample_v1',
} as const;

export const DEFAULT_SITE_SETTINGS: SiteSettings = {
  pinEnabled: false,
  pinCode: '',
  siteName: 'Kanakpustakam',
};

export interface StorageAdapter {
  loadLedger(): { state: LedgerState; isSampleData: boolean };
  saveLedger(state: LedgerState, isSampleData?: boolean): void;
  loadSettings(): SiteSettings;
  saveSettings(settings: SiteSettings): void;
  clearToFresh(): LedgerState;
  exportBackupJSON(state: LedgerState): string;
  parseBackupJSON(rawJson: string): LedgerState;
}

class LocalStorageAdapter implements StorageAdapter {
  loadLedger(): { state: LedgerState; isSampleData: boolean } {
    try {
      const initialized = localStorage.getItem(STORAGE_KEYS.INITIALIZED);
      const raw = localStorage.getItem(STORAGE_KEYS.LEDGER);

      if (!initialized || !raw) {
        const sample = createSampleLedgerState(getLocalDateString());
        localStorage.setItem(STORAGE_KEYS.LEDGER, JSON.stringify(sample));
        localStorage.setItem(STORAGE_KEYS.INITIALIZED, 'true');
        localStorage.setItem(STORAGE_KEYS.SAMPLE_ACTIVE, 'true');
        return { state: sample, isSampleData: true };
      }

      const parsed = JSON.parse(raw) as LedgerState;
      const isSampleData = localStorage.getItem(STORAGE_KEYS.SAMPLE_ACTIVE) === 'true';
      if (
        parsed &&
        Array.isArray(parsed.workers) &&
        Array.isArray(parsed.attendance) &&
        Array.isArray(parsed.payments)
      ) {
        return {
          state: {
            workers: parsed.workers,
            attendance: parsed.attendance,
            payments: parsed.payments,
            expenses: Array.isArray(parsed.expenses) ? parsed.expenses : [],
          },
          isSampleData,
        };
      }
    } catch {
      // Fallback to fresh sample if localStorage is corrupted
    }

    const fallback = createSampleLedgerState(getLocalDateString());
    this.saveLedger(fallback, true);
    return { state: fallback, isSampleData: true };
  }

  saveLedger(state: LedgerState, isSampleData?: boolean): void {
    try {
      localStorage.setItem(STORAGE_KEYS.LEDGER, JSON.stringify(state));
      localStorage.setItem(STORAGE_KEYS.INITIALIZED, 'true');
      if (typeof isSampleData === 'boolean') {
        localStorage.setItem(STORAGE_KEYS.SAMPLE_ACTIVE, isSampleData ? 'true' : 'false');
      }
    } catch (error) {
      console.error('Failed to persist local ledger:', error);
    }
  }

  loadSettings(): SiteSettings {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.SETTINGS);
      if (!raw) return { ...DEFAULT_SITE_SETTINGS };
      const parsed = JSON.parse(raw) as Partial<SiteSettings>;
      const pinCode =
        typeof parsed.pinCode === 'string' && /^[0-9]{4}$/.test(parsed.pinCode)
          ? parsed.pinCode
          : '';
      return {
        pinEnabled: Boolean(parsed.pinEnabled) && pinCode.length === 4,
        pinCode,
        siteName:
          typeof parsed.siteName === 'string' && parsed.siteName.trim().length > 0
            ? parsed.siteName.trim().slice(0, 80)
            : DEFAULT_SITE_SETTINGS.siteName,
      };
    } catch {
      return { ...DEFAULT_SITE_SETTINGS };
    }
  }

  saveSettings(settings: SiteSettings): void {
    try {
      localStorage.setItem(STORAGE_KEYS.SETTINGS, JSON.stringify(settings));
    } catch (error) {
      console.error('Failed to persist site settings:', error);
    }
  }

  clearToFresh(): LedgerState {
    const empty: LedgerState = { workers: [], attendance: [], payments: [], expenses: [] };
    this.saveLedger(empty, false);
    return empty;
  }

  exportBackupJSON(state: LedgerState): string {
    const payload: BackupPayload = {
      version: 2,
      exportedAt: new Date().toISOString(),
      app: 'SiteKhata',
      data: state,
    };
    return JSON.stringify(payload, null, 2);
  }

  parseBackupJSON(rawJson: string): LedgerState {
    return parseBackupPayload(rawJson);
  }
}

export const storageService: StorageAdapter = new LocalStorageAdapter();
