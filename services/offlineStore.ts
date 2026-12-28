import type { CitizenScienceObservation, LogEntry, TrackRecording } from '../types';

const DB_NAME = 'auranav_baja_field_db';
const DB_VERSION = 1;

const OBSERVATIONS_STORE = 'observations';
const PHOTOS_STORE = 'photos';
const TRACKS_STORE = 'tracks';
const LOGS_STORE = 'nav_logs';

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB is unavailable in this environment.'));
      return;
    }
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(OBSERVATIONS_STORE)) {
        db.createObjectStore(OBSERVATIONS_STORE, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(PHOTOS_STORE)) {
        db.createObjectStore(PHOTOS_STORE, { keyPath: 'key' });
      }
      if (!db.objectStoreNames.contains(TRACKS_STORE)) {
        db.createObjectStore(TRACKS_STORE, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(LOGS_STORE)) {
        db.createObjectStore(LOGS_STORE, { keyPath: 'timestamp' });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('Failed to open offline database.'));
  });
}

async function runTx<T>(
  storeName: string,
  mode: IDBTransactionMode,
  fn: (store: IDBObjectStore) => IDBRequest<T>
): Promise<T> {
  const db = await openDb();
  return new Promise<T>((resolve, reject) => {
    const tx = db.transaction(storeName, mode);
    const store = tx.objectStore(storeName);
    const req = fn(store);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
    tx.oncomplete = () => db.close();
    tx.onerror = () => {
      db.close();
      reject(tx.error);
    };
  });
}

// --- OBSERVATIONS (Offline-First Queue + Local Cache) ---

export async function getAllLocalObservations(): Promise<CitizenScienceObservation[]> {
  try {
    const rows = await runTx<CitizenScienceObservation[]>(OBSERVATIONS_STORE, 'readonly', (store) =>
      store.getAll()
    );
    return rows.sort((a, b) => (b.timestamp || '').localeCompare(a.timestamp || ''));
  } catch {
    return [];
  }
}

export async function saveLocalObservation(obs: CitizenScienceObservation): Promise<void> {
  await runTx(OBSERVATIONS_STORE, 'readwrite', (store) => store.put(obs));
}

export async function deleteLocalObservation(id: string): Promise<void> {
  await runTx(OBSERVATIONS_STORE, 'readwrite', (store) => store.delete(id));
}

// --- OFFLINE PHOTO BLOBS ---

export interface StoredPhotoBlob {
  key: string;
  fileName: string;
  mimeType: string;
  blob: Blob;
  createdAt: number;
}

export async function saveOfflinePhotoBlob(key: string, file: File): Promise<void> {
  const record: StoredPhotoBlob = {
    key,
    fileName: file.name,
    mimeType: file.type || 'image/jpeg',
    blob: file,
    createdAt: Date.now(),
  };
  await runTx(PHOTOS_STORE, 'readwrite', (store) => store.put(record));
}

export async function getOfflinePhotoBlob(key: string): Promise<StoredPhotoBlob | null> {
  try {
    const record = await runTx<StoredPhotoBlob | undefined>(PHOTOS_STORE, 'readonly', (store) =>
      store.get(key)
    );
    return record ?? null;
  } catch {
    return null;
  }
}

export async function deleteOfflinePhotoBlob(key: string): Promise<void> {
  try {
    await runTx(PHOTOS_STORE, 'readwrite', (store) => store.delete(key));
  } catch {
    // ignore cleanup error
  }
}

// --- EXPEDITION TRACK RECORDINGS ---

export async function getAllSavedTracks(): Promise<TrackRecording[]> {
  try {
    const tracks = await runTx<TrackRecording[]>(TRACKS_STORE, 'readonly', (store) => store.getAll());
    return tracks.sort((a, b) => b.startedAt - a.startedAt);
  } catch {
    return [];
  }
}

export async function saveTrackRecording(track: TrackRecording): Promise<void> {
  await runTx(TRACKS_STORE, 'readwrite', (store) => store.put(track));
}

export async function deleteTrackRecording(id: string): Promise<void> {
  await runTx(TRACKS_STORE, 'readwrite', (store) => store.delete(id));
}

// --- PERSISTENT NAVIGATION LOGBOOK ---

export async function getPersistedNavLogs(): Promise<LogEntry[]> {
  try {
    const entries = await runTx<LogEntry[]>(LOGS_STORE, 'readonly', (store) => store.getAll());
    return entries.sort((a, b) => a.timestamp - b.timestamp);
  } catch {
    return [];
  }
}

export async function saveNavLogEntry(entry: LogEntry): Promise<void> {
  try {
    await runTx(LOGS_STORE, 'readwrite', (store) => store.put(entry));
  } catch {
    // ignore storage errors
  }
}

export async function clearPersistedNavLogs(): Promise<void> {
  try {
    await runTx(LOGS_STORE, 'readwrite', (store) => store.clear());
  } catch {
    // ignore storage errors
  }
}
