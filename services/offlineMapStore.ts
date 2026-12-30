export interface GeoBounds {
  north: number;
  south: number;
  east: number;
  west: number;
}

export type OfflineTileLayer = 'osm' | 'openseamap';

export interface OfflineRegionRecord {
  id: string;
  name: string;
  bounds: GeoBounds;
  minZoom: number;
  maxZoom: number;
  includeSeamark: boolean;
  tileCount: number;
  sizeBytes: number;
  createdAt: number;
}

export interface CustomMapOverlayRecord {
  id: string;
  name: string;
  bounds: GeoBounds;
  opacity: number;
  visible: boolean;
  mimeType: string;
  sizeBytes: number;
  blob: Blob;
  createdAt: number;
}

export interface PresetOfflineRegion {
  id: string;
  nameEn: string;
  nameEs: string;
  subtitleEn: string;
  subtitleEs: string;
  bounds: GeoBounds;
  minZoom: number;
  maxZoom: number;
}

export interface DownloadProgress {
  completed: number;
  total: number;
  failed: number;
  bytes: number;
}

interface StoredTileRecord {
  key: string;
  layer: OfflineTileLayer;
  z: number;
  x: number;
  y: number;
  regionId: string;
  blob: Blob;
  sizeBytes: number;
  savedAt: number;
}

const DB_NAME = 'auranav_offline_maps_db';
const DB_VERSION = 1;
const TILES_STORE = 'tiles';
const REGIONS_STORE = 'regions';
const OVERLAYS_STORE = 'custom_overlays';

const MAX_MERCATOR_LAT = 85.05112878;
export const MAX_TILES_PER_DOWNLOAD = 240;
export const MAX_CUSTOM_OVERLAY_BYTES = 15 * 1024 * 1024; // 15 MB

export const BAJA_OFFLINE_PRESETS: PresetOfflineRegion[] = [
  {
    id: 'la-paz-espiritu-santo',
    nameEn: 'La Paz & Isla Espíritu Santo',
    nameEs: 'La Paz e Isla Espíritu Santo',
    subtitleEn: 'La Paz Bay, Balandra, Pichilingue & Espíritu Santo Archipelago',
    subtitleEs: 'Bahía de La Paz, Balandra, Pichilingue y Archipiélago Espíritu Santo',
    bounds: { north: 24.62, south: 24.08, west: -110.55, east: -110.12 },
    minZoom: 10,
    maxZoom: 13,
  },
  {
    id: 'bahia-magdalena',
    nameEn: 'Bahía Magdalena & Puerto San Carlos',
    nameEs: 'Bahía Magdalena y Puerto San Carlos',
    subtitleEn: 'Gray whale calving lagoons, mangroves & Pacific entry',
    subtitleEs: 'Lagunas de ballena gris, manglares y entrada del Pacífico',
    bounds: { north: 25.02, south: 24.42, west: -112.32, east: -111.82 },
    minZoom: 9,
    maxZoom: 12,
  },
  {
    id: 'loreto-marine-park',
    nameEn: 'Loreto National Marine Park',
    nameEs: 'Parque Nacional Bahía de Loreto',
    subtitleEn: 'Loreto, Isla Coronado, Carmen, Danzante & Puerto Escondido',
    subtitleEs: 'Loreto, Isla Coronado, Carmen, Danzante y Puerto Escondido',
    bounds: { north: 26.22, south: 25.72, west: -111.44, east: -110.98 },
    minZoom: 10,
    maxZoom: 13,
  },
  {
    id: 'cabo-pulmo-east-cape',
    nameEn: 'Cabo Pulmo & East Cape',
    nameEs: 'Cabo Pulmo y Cabo del Este',
    subtitleEn: 'Cabo Pulmo Reef National Park, Los Frailes & La Ribera',
    subtitleEs: 'Parque Nacional Cabo Pulmo, Los Frailes y La Ribera',
    bounds: { north: 23.62, south: 23.30, west: -109.60, east: -109.32 },
    minZoom: 10,
    maxZoom: 13,
  },
  {
    id: 'los-cabos-corridor',
    nameEn: 'Los Cabos & San José Corridor',
    nameEs: 'Corredor Los Cabos y San José',
    subtitleEn: 'Cabo San Lucas Arch, Marina, Chileno Bay & San José del Cabo',
    subtitleEs: 'El Arco, Marina Cabo San Lucas, Bahía Chileno y San José',
    bounds: { north: 23.12, south: 22.82, west: -110.02, east: -109.60 },
    minZoom: 10,
    maxZoom: 13,
  },
];

// --- WEB MERCATOR MATH (EPSG:3857) ---

export function clampLat(lat: number): number {
  return Math.max(-MAX_MERCATOR_LAT, Math.min(MAX_MERCATOR_LAT, lat));
}

export function latLonToWorldPx(lat: number, lon: number, zoom: number): { x: number; y: number } {
  const worldSize = 256 * Math.pow(2, zoom);
  const clamped = clampLat(lat);
  const sinLat = Math.sin((clamped * Math.PI) / 180);
  const x = ((lon + 180) / 360) * worldSize;
  const y = (0.5 - Math.log((1 + sinLat) / (1 - sinLat)) / (4 * Math.PI)) * worldSize;
  return { x, y };
}

export function worldPxToLatLon(x: number, y: number, zoom: number): { lat: number; lon: number } {
  const worldSize = 256 * Math.pow(2, zoom);
  const lon = (x / worldSize) * 360 - 180;
  const n = Math.PI - (2 * Math.PI * y) / worldSize;
  const lat = (180 / Math.PI) * Math.atan(0.5 * (Math.exp(n) - Math.exp(-n)));
  return { lat: clampLat(lat), lon };
}

export function latLonToTileXY(lat: number, lon: number, z: number): { x: number; y: number } {
  const n = Math.pow(2, z);
  const clamped = clampLat(lat);
  const latRad = (clamped * Math.PI) / 180;
  const x = Math.floor(((lon + 180) / 360) * n);
  const y = Math.floor(
    ((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2) * n
  );
  return {
    x: Math.max(0, Math.min(n - 1, x)),
    y: Math.max(0, Math.min(n - 1, y)),
  };
}

export function makeTileKey(layer: OfflineTileLayer, z: number, x: number, y: number): string {
  return `${layer}/${z}/${x}/${y}`;
}

export function getTileUrl(layer: OfflineTileLayer, z: number, x: number, y: number): string {
  if (layer === 'openseamap') {
    return `https://tiles.openseamap.org/seamark/${z}/${x}/${y}.png`;
  }
  return `https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/${z}/${y}/${x}`;
}

function getTileCandidateUrls(layer: OfflineTileLayer, z: number, x: number, y: number): string[] {
  if (layer === 'openseamap') {
    return [`https://tiles.openseamap.org/seamark/${z}/${x}/${y}.png`];
  }
  const otmSub = ['a', 'b', 'c'][Math.abs(x + y) % 3];
  return [
    `https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/${z}/${y}/${x}`,
    `https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/${z}/${y}/${x}`,
    `https://${otmSub}.tile.opentopomap.org/${z}/${x}/${y}.png`,
  ];
}

export function computeFitZoomForBounds(
  bounds: GeoBounds,
  viewportWidth: number,
  viewportHeight: number,
  zoomRange?: { minZoom?: number; maxZoom?: number }
): number {
  const w = Math.max(256, viewportWidth || 640);
  const h = Math.max(256, viewportHeight || 480);

  // Measure normalized Web Mercator span at zoom 0 (worldSize = 256px)
  const nw = latLonToWorldPx(bounds.north, bounds.west, 0);
  const se = latLonToWorldPx(bounds.south, bounds.east, 0);
  const spanX = Math.max(1e-6, Math.abs(se.x - nw.x));
  const spanY = Math.max(1e-6, Math.abs(se.y - nw.y));

  // Leave a slight breathing margin so the downloaded region fills the viewport cleanly
  const fitZoomX = Math.log2((w * 0.94) / spanX);
  const fitZoomY = Math.log2((h * 0.94) / spanY);
  let targetZoom = Math.round(Math.min(fitZoomX, fitZoomY));

  if (typeof zoomRange?.minZoom === 'number') {
    targetZoom = Math.max(zoomRange.minZoom, targetZoom);
  }
  if (typeof zoomRange?.maxZoom === 'number') {
    targetZoom = Math.min(zoomRange.maxZoom, targetZoom);
  }
  return Math.max(5, Math.min(16, targetZoom));
}

export function computeTileCoordsForBounds(
  bounds: GeoBounds,
  minZoom: number,
  maxZoom: number
): Array<{ z: number; x: number; y: number }> {
  const coords: Array<{ z: number; x: number; y: number }> = [];
  const zMin = Math.max(5, Math.min(15, Math.floor(minZoom)));
  const zMax = Math.max(zMin, Math.min(15, Math.floor(maxZoom)));

  for (let z = zMin; z <= zMax; z++) {
    const nw = latLonToTileXY(bounds.north, bounds.west, z);
    const se = latLonToTileXY(bounds.south, bounds.east, z);
    const minX = Math.min(nw.x, se.x);
    const maxX = Math.max(nw.x, se.x);
    const minY = Math.min(nw.y, se.y);
    const maxY = Math.max(nw.y, se.y);

    for (let x = minX; x <= maxX; x++) {
      for (let y = minY; y <= maxY; y++) {
        coords.push({ z, x, y });
        if (coords.length >= MAX_TILES_PER_DOWNLOAD) {
          return coords;
        }
      }
    }
  }
  return coords;
}

export function estimateRegionDownload(
  bounds: GeoBounds,
  minZoom: number,
  maxZoom: number,
  includeSeamark: boolean
): { tileCount: number; estimatedMB: number; capped: boolean } {
  const raw = computeTileCoordsForBounds(bounds, minZoom, maxZoom);
  const capped = raw.length >= MAX_TILES_PER_DOWNLOAD;
  const multiplier = includeSeamark ? 2 : 1;
  const tileCount = raw.length * multiplier;
  // Average OSM tile ~22 KB, OpenSeaMap seamark tile ~4 KB
  const estimatedBytes = raw.length * (includeSeamark ? 26000 : 22000);
  return {
    tileCount,
    estimatedMB: Math.max(0.1, Math.round((estimatedBytes / (1024 * 1024)) * 10) / 10),
    capped,
  };
}

export function buildGoogleMapsHandoffUrl(lat: number, lon: number): string {
  return `https://www.google.com/maps/search/?api=1&query=${lat.toFixed(6)},${lon.toFixed(6)}`;
}

// --- INDEXEDDB INFRASTRUCTURE ---

function openMapsDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB is unavailable in this browser.'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(TILES_STORE)) {
        const tileStore = db.createObjectStore(TILES_STORE, { keyPath: 'key' });
        tileStore.createIndex('by_region', 'regionId', { unique: false });
      }
      if (!db.objectStoreNames.contains(REGIONS_STORE)) {
        db.createObjectStore(REGIONS_STORE, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(OVERLAYS_STORE)) {
        db.createObjectStore(OVERLAYS_STORE, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Failed to open offline maps database.'));
  });
}

async function runTx<T>(
  storeName: string,
  mode: IDBTransactionMode,
  fn: (store: IDBObjectStore) => IDBRequest<T>
): Promise<T> {
  const db = await openMapsDb();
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

// --- TILE STORAGE & REGION DOWNLOAD ---

export async function getOfflineTileBlob(
  layer: OfflineTileLayer,
  z: number,
  x: number,
  y: number
): Promise<Blob | null> {
  try {
    const record = await runTx<StoredTileRecord | undefined>(TILES_STORE, 'readonly', (store) =>
      store.get(makeTileKey(layer, z, x, y))
    );
    return record?.blob ?? null;
  } catch {
    return null;
  }
}

export async function getAllOfflineRegions(): Promise<OfflineRegionRecord[]> {
  try {
    const rows = await runTx<OfflineRegionRecord[]>(REGIONS_STORE, 'readonly', (store) =>
      store.getAll()
    );
    return rows.sort((a, b) => b.createdAt - a.createdAt);
  } catch {
    return [];
  }
}

export async function deleteOfflineRegion(regionId: string): Promise<void> {
  const db = await openMapsDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction([TILES_STORE, REGIONS_STORE], 'readwrite');
    const tileStore = tx.objectStore(TILES_STORE);
    const regionStore = tx.objectStore(REGIONS_STORE);
    const index = tileStore.index('by_region');
    const cursorReq = index.openCursor(IDBKeyRange.only(regionId));
    cursorReq.onsuccess = () => {
      const cursor = cursorReq.result;
      if (cursor) {
        cursor.delete();
        cursor.continue();
      }
    };
    regionStore.delete(regionId);
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error);
    };
  });
}

export async function downloadOfflineRegion(params: {
  id: string;
  name: string;
  bounds: GeoBounds;
  minZoom: number;
  maxZoom: number;
  includeSeamark: boolean;
  signal?: AbortSignal;
  onProgress?: (progress: DownloadProgress) => void;
}): Promise<OfflineRegionRecord> {
  const { id, name, bounds, minZoom, maxZoom, includeSeamark, signal, onProgress } = params;
  const baseCoords = computeTileCoordsForBounds(bounds, minZoom, maxZoom);

  const tasks: Array<{ layer: OfflineTileLayer; z: number; x: number; y: number }> = [];
  for (const c of baseCoords) {
    tasks.push({ layer: 'osm', ...c });
    if (includeSeamark) {
      tasks.push({ layer: 'openseamap', ...c });
    }
  }

  let completed = 0;
  let failed = 0;
  let totalBytes = 0;
  let savedTiles = 0;
  let savedBaseTiles = 0;
  const total = tasks.length;
  onProgress?.({ completed, total, failed, bytes: totalBytes });

  const CONCURRENCY = 4;
  let nextIdx = 0;

  const fetchValidTileBlob = async (
    layer: OfflineTileLayer,
    z: number,
    x: number,
    y: number
  ): Promise<Blob | null> => {
    const urls = getTileCandidateUrls(layer, z, x, y);
    for (const url of urls) {
      if (signal?.aborted) return null;
      try {
        const res = await fetch(url, { mode: 'cors', signal });
        if (!res.ok) continue;
        if (res.headers.get('x-blocked')) continue;
        const contentType = (res.headers.get('content-type') || '').toLowerCase();
        if (contentType && !contentType.startsWith('image/')) continue;
        const blob = await res.blob();
        if (blob.size > 0) {
          return blob;
        }
      } catch (err) {
        if (signal?.aborted) throw err;
      }
    }
    return null;
  };

  const worker = async () => {
    while (nextIdx < tasks.length) {
      if (signal?.aborted) return;
      const task = tasks[nextIdx++];
      try {
        const blob = await fetchValidTileBlob(task.layer, task.z, task.x, task.y);
        if (!blob) {
          failed += 1;
        } else {
          const record: StoredTileRecord = {
            key: makeTileKey(task.layer, task.z, task.x, task.y),
            layer: task.layer,
            z: task.z,
            x: task.x,
            y: task.y,
            regionId: id,
            blob,
            sizeBytes: blob.size,
            savedAt: Date.now(),
          };
          await runTx(TILES_STORE, 'readwrite', (store) => store.put(record));
          totalBytes += blob.size;
          savedTiles += 1;
          if (task.layer === 'osm') {
            savedBaseTiles += 1;
          }
        }
      } catch (err) {
        if (signal?.aborted) return;
        failed += 1;
        void err;
      } finally {
        completed += 1;
        onProgress?.({ completed, total, failed, bytes: totalBytes });
      }
    }
  };

  await Promise.all(Array.from({ length: Math.min(CONCURRENCY, tasks.length) }, () => worker()));

  if (signal?.aborted) {
    throw new DOMException('Download cancelled', 'AbortError');
  }

  if (savedBaseTiles === 0) {
    throw new Error(
      'Base map tiles could not be downloaded from the tile server. Check your internet connection and try again.'
    );
  }

  const regionRecord: OfflineRegionRecord = {
    id,
    name: name.trim().slice(0, 120) || 'Offline Region',
    bounds,
    minZoom,
    maxZoom,
    includeSeamark,
    tileCount: savedTiles,
    sizeBytes: totalBytes,
    createdAt: Date.now(),
  };

  await runTx(REGIONS_STORE, 'readwrite', (store) => store.put(regionRecord));
  return regionRecord;
}

// --- CUSTOM GEOREFERENCED MAP IMAGE OVERLAYS ---

export async function getAllCustomMapOverlays(): Promise<CustomMapOverlayRecord[]> {
  try {
    const rows = await runTx<CustomMapOverlayRecord[]>(OVERLAYS_STORE, 'readonly', (store) =>
      store.getAll()
    );
    return rows.sort((a, b) => b.createdAt - a.createdAt);
  } catch {
    return [];
  }
}

export async function saveCustomMapOverlay(params: {
  name: string;
  file: File;
  bounds: GeoBounds;
  opacity?: number;
}): Promise<CustomMapOverlayRecord> {
  const { name, file, bounds, opacity = 0.85 } = params;
  const allowedTypes = new Set(['image/png', 'image/jpeg', 'image/webp']);
  if (!allowedTypes.has(file.type)) {
    throw new Error('Unsupported image format. Please choose a PNG, JPG, or WebP map image.');
  }
  if (file.size <= 0 || file.size > MAX_CUSTOM_OVERLAY_BYTES) {
    throw new Error('Map image must be smaller than 15 MB.');
  }
  if (
    !Number.isFinite(bounds.north) ||
    !Number.isFinite(bounds.south) ||
    !Number.isFinite(bounds.east) ||
    !Number.isFinite(bounds.west) ||
    bounds.south >= bounds.north ||
    bounds.west >= bounds.east ||
    bounds.south < -85 ||
    bounds.north > 85 ||
    bounds.west < -180 ||
    bounds.east > 180
  ) {
    throw new Error('Invalid geographic bounds. Ensure North > South and East > West.');
  }

  const record: CustomMapOverlayRecord = {
    id: `overlay-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    name: name.trim().slice(0, 100) || file.name.slice(0, 100),
    bounds,
    opacity: Math.max(0.1, Math.min(1, opacity)),
    visible: true,
    mimeType: file.type,
    sizeBytes: file.size,
    blob: file,
    createdAt: Date.now(),
  };

  await runTx(OVERLAYS_STORE, 'readwrite', (store) => store.put(record));
  return record;
}

export async function updateCustomMapOverlay(
  id: string,
  patch: Partial<Pick<CustomMapOverlayRecord, 'visible' | 'opacity' | 'name'>>
): Promise<void> {
  const existing = await runTx<CustomMapOverlayRecord | undefined>(
    OVERLAYS_STORE,
    'readonly',
    (store) => store.get(id)
  );
  if (!existing) return;
  await runTx(OVERLAYS_STORE, 'readwrite', (store) =>
    store.put({
      ...existing,
      ...patch,
    })
  );
}

export async function deleteCustomMapOverlay(id: string): Promise<void> {
  await runTx(OVERLAYS_STORE, 'readwrite', (store) => store.delete(id));
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
