import type { AlertRecord, AppSettings } from '../types/security';

const LEGACY_SETTINGS_KEY = 'sentinel_ai_cam_settings_v1';
const SETTINGS_KEY = 'sentinel_ai_cam_settings_v2';
const FALLBACK_ALERTS_KEY = 'sentinel_ai_cam_alerts_fallback_v1';
const DB_NAME = 'sentinel_ai_cam_db';
const DB_VERSION = 1;
const ALERTS_STORE = 'alerts';
const MAX_STORED_ALERTS = 50;

export const DEFAULT_SETTINGS: AppSettings = {
  geminiApiKey: '',
  watchFor: 'handing over something',
  soundEnabled: true,
  voiceEnabled: true,
  sensitivity: 65,
  cooldownSeconds: 5,
  loiteringEnabled: false,
  loiteringSeconds: 8,
  velocityEnabled: false,
  detectionZone: {
    enabled: false,
    x: 0.15,
    y: 0.2,
    width: 0.7,
    height: 0.6,
  },
};

export function loadSettings(): AppSettings {
  try {
    const rawV2 = localStorage.getItem(SETTINGS_KEY);
    if (rawV2) {
      const parsed = JSON.parse(rawV2) as Partial<AppSettings>;
      return {
        ...DEFAULT_SETTINGS,
        ...parsed,
        detectionZone: {
          ...DEFAULT_SETTINGS.detectionZone,
          ...(parsed.detectionZone ?? {}),
        },
      };
    }

    // Migrate API key & preferences from v1 while keeping noisy movement rules off by default
    const rawV1 = localStorage.getItem(LEGACY_SETTINGS_KEY);
    if (rawV1) {
      const parsed = JSON.parse(rawV1) as Partial<AppSettings>;
      const migrated: AppSettings = {
        ...DEFAULT_SETTINGS,
        ...parsed,
        loiteringEnabled: false,
        velocityEnabled: false,
        detectionZone: {
          ...DEFAULT_SETTINGS.detectionZone,
          ...(parsed.detectionZone ?? {}),
        },
      };
      saveSettings(migrated);
      return migrated;
    }

    return DEFAULT_SETTINGS;
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function saveSettings(settings: AppSettings): void {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage quota errors cleanly
  }
}

function openAlertsDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(ALERTS_STORE)) {
        const store = db.createObjectStore(ALERTS_STORE, { keyPath: 'id' });
        store.createIndex('timestamp', 'timestamp', { unique: false });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Failed to open IndexedDB'));
  });
}

function readFallbackAlerts(): AlertRecord[] {
  try {
    const raw = localStorage.getItem(FALLBACK_ALERTS_KEY);
    return raw ? (JSON.parse(raw) as AlertRecord[]) : [];
  } catch {
    return [];
  }
}

function writeFallbackAlerts(alerts: AlertRecord[]): void {
  try {
    localStorage.setItem(
      FALLBACK_ALERTS_KEY,
      JSON.stringify(alerts.slice(0, MAX_STORED_ALERTS)),
    );
  } catch {
    // Ignore quota errors
  }
}

export async function loadAlerts(): Promise<AlertRecord[]> {
  try {
    const db = await openAlertsDb();
    return await new Promise<AlertRecord[]>((resolve, reject) => {
      const tx = db.transaction(ALERTS_STORE, 'readonly');
      const store = tx.objectStore(ALERTS_STORE);
      const req = store.getAll();
      req.onsuccess = () => {
        const items = (req.result as AlertRecord[]) ?? [];
        items.sort((a, b) => b.timestamp - a.timestamp);
        resolve(items);
      };
      req.onerror = () => reject(req.error);
    });
  } catch {
    return readFallbackAlerts().sort((a, b) => b.timestamp - a.timestamp);
  }
}

export async function saveAlert(record: AlertRecord): Promise<void> {
  try {
    const db = await openAlertsDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(ALERTS_STORE, 'readwrite');
      const store = tx.objectStore(ALERTS_STORE);
      store.put(record);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });

    const all = await loadAlerts();
    if (all.length > MAX_STORED_ALERTS) {
      const toDelete = all.slice(MAX_STORED_ALERTS);
      const txDel = db.transaction(ALERTS_STORE, 'readwrite');
      const storeDel = txDel.objectStore(ALERTS_STORE);
      for (const old of toDelete) {
        storeDel.delete(old.id);
      }
    }
  } catch {
    const existing = readFallbackAlerts();
    writeFallbackAlerts([record, ...existing]);
  }
}

export async function deleteAlertById(id: string): Promise<void> {
  try {
    const db = await openAlertsDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(ALERTS_STORE, 'readwrite');
      tx.objectStore(ALERTS_STORE).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    const existing = readFallbackAlerts().filter((item) => item.id !== id);
    writeFallbackAlerts(existing);
  }
}

export async function clearAllAlerts(): Promise<void> {
  try {
    const db = await openAlertsDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(ALERTS_STORE, 'readwrite');
      tx.objectStore(ALERTS_STORE).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    writeFallbackAlerts([]);
  }
}
