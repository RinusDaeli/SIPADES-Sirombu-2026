import { Aset } from '../types';

const IDB_NAME = 'sipades_sirombu_db';
const IDB_VERSION = 1;
const IDB_STORE_ASETS = 'asets_store';

/**
 * Open or initialize IndexedDB for robust large asset storage
 */
function openIDB(): Promise<IDBDatabase | null> {
  return new Promise((resolve) => {
    if (typeof window === 'undefined' || !window.indexedDB) {
      resolve(null);
      return;
    }
    try {
      const request = indexedDB.open(IDB_NAME, IDB_VERSION);
      request.onerror = () => resolve(null);
      request.onsuccess = () => resolve(request.result);
      request.onupgradeneeded = (event: any) => {
        const db = event.target.result as IDBDatabase;
        if (!db.objectStoreNames.contains(IDB_STORE_ASETS)) {
          db.createObjectStore(IDB_STORE_ASETS, { keyPath: 'id' });
        }
      };
    } catch {
      resolve(null);
    }
  });
}

/**
 * Save complete assets to IndexedDB (unlimited quota, supports large images)
 */
export async function saveAsetsToIndexedDB(asets: Aset[]): Promise<boolean> {
  try {
    const db = await openIDB();
    if (!db) return false;

    return new Promise((resolve) => {
      const tx = db.transaction(IDB_STORE_ASETS, 'readwrite');
      const store = tx.objectStore(IDB_STORE_ASETS);
      const req = store.getAll();

      req.onsuccess = () => {
        const existing: Aset[] = req.result || [];
        const incomingMap = new Map<string, Aset>(asets.map((a) => [a.id, a]));

        // If existing store holds more assets (e.g. 308 items vs 200 partial items), preserve all of them!
        if (existing.length > asets.length) {
          existing.forEach((item) => {
            if (item && item.id && !incomingMap.has(item.id) && item.status !== 'terhapus') {
              incomingMap.set(item.id, item);
            }
          });
        }

        store.clear();
        for (const item of incomingMap.values()) {
          store.put(item);
        }
      };

      tx.oncomplete = () => {
        db.close();
        resolve(true);
      };
      tx.onerror = () => {
        db.close();
        resolve(false);
      };
    });
  } catch (err) {
    console.warn('[IDB] Failed to save asets to IndexedDB:', err);
    return false;
  }
}

/**
 * Load complete assets from IndexedDB
 */
export async function loadAsetsFromIndexedDB(): Promise<Aset[] | null> {
  try {
    const db = await openIDB();
    if (!db) return null;

    return new Promise((resolve) => {
      const tx = db.transaction(IDB_STORE_ASETS, 'readonly');
      const store = tx.objectStore(IDB_STORE_ASETS);
      const request = store.getAll();

      request.onsuccess = () => {
        db.close();
        const results = request.result as Aset[];
        if (Array.isArray(results) && results.length > 0) {
          resolve(results);
        } else {
          resolve(null);
        }
      };
      request.onerror = () => {
        db.close();
        resolve(null);
      };
    });
  } catch {
    return null;
  }
}

/**
 * Strip heavy base64 photos from asets array for safe localStorage storage
 */
export function createLightweightAsets(asets: Aset[]): Aset[] {
  return asets.map((a) => {
    // Keep all lightweight URL paths (/uploads/...) and small thumbnails (< 25KB); only strip heavy base64 images
    const lightFotos = Array.isArray(a.fotoAset)
      ? a.fotoAset.filter((p) => typeof p === 'string' && p.length > 0 && (p.startsWith('/uploads/') || p.startsWith('http') || p.length < 25000))
      : [];
    const lightBast =
      typeof a.fotoBast === 'string' && a.fotoBast.length > 0 && (a.fotoBast.startsWith('/uploads/') || a.fotoBast.startsWith('http') || a.fotoBast.length < 25000)
        ? a.fotoBast
        : undefined;
    const lightRiwayat = Array.isArray(a.riwayatPerubahanStatus)
      ? a.riwayatPerubahanStatus.map((r) => ({
          ...r,
          fotoKeputusanMusdes:
            typeof r.fotoKeputusanMusdes === 'string' &&
            r.fotoKeputusanMusdes.length > 0 &&
            (r.fotoKeputusanMusdes.startsWith('/uploads/') ||
              r.fotoKeputusanMusdes.startsWith('http') ||
              r.fotoKeputusanMusdes.length < 25000)
              ? r.fotoKeputusanMusdes
              : '',
          fotoTerkiniAset:
            typeof r.fotoTerkiniAset === 'string' &&
            r.fotoTerkiniAset.length > 0 &&
            (r.fotoTerkiniAset.startsWith('/uploads/') ||
              r.fotoTerkiniAset.startsWith('http') ||
              r.fotoTerkiniAset.length < 25000)
              ? r.fotoTerkiniAset
              : '',
        }))
      : undefined;
    return {
      ...a,
      fotoAset: lightFotos,
      fotoBast: lightBast,
      ...(lightRiwayat ? { riwayatPerubahanStatus: lightRiwayat } : {}),
    };
  });
}

/**
 * Safe localStorage setter that handles QuotaExceededError gracefully without crashing
 */
export function safeLocalStorageSetItem(key: string, value: string): boolean {
  if (typeof window === 'undefined' || !window.localStorage) return false;

  try {
    // If saving assets array, ensure heavy base64 images (> 20KB) are stripped
    if (key.includes('aset')) {
      try {
        const parsed = JSON.parse(value);
        if (Array.isArray(parsed)) {
          const lightweight = createLightweightAsets(parsed);
          localStorage.setItem(key, JSON.stringify(lightweight));
          return true;
        }
      } catch {}
    }

    localStorage.setItem(key, value);
    return true;
  } catch (err: any) {
    console.warn(`[SafeStorage] localStorage quota reached for key "${key}". Applying quota relief.`);

    try {
      // Purge obsolete heavy keys
      localStorage.removeItem('sipad_asets_v6');
      localStorage.removeItem('sipad_asets_v5');
      localStorage.removeItem('sipad_asets_v4');
      localStorage.removeItem('sipad_asets_v3');
      localStorage.removeItem('sipad_asets_v2');
      localStorage.removeItem('sipad_asets_v1');
      localStorage.removeItem('sipad_desas_v6');
      localStorage.removeItem('sipades_temp');

      // Try saving lightweight version
      if (key.includes('aset')) {
        const parsed = JSON.parse(value);
        if (Array.isArray(parsed)) {
          const lightweight = createLightweightAsets(parsed);
          localStorage.setItem(key, JSON.stringify(lightweight));
          return true;
        }
      }

      localStorage.setItem(key, value);
      return true;
    } catch {
      // Final safeguard: silently do not throw to protect React UI and data entry session
      console.warn(`[SafeStorage] Suppressed QuotaExceededError for "${key}". Data is retained in memory and server.`);
      return false;
    }
  }
}

