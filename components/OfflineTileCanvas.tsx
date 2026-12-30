import React, { useEffect, useRef, useState } from 'react';
import {
  CustomMapOverlayRecord,
  OfflineTileLayer,
  getOfflineTileBlob,
  latLonToWorldPx,
  makeTileKey,
} from '../services/offlineMapStore';

interface OfflineTileCanvasProps {
  view: { zoom: number; center: { lat: number; lon: number } };
  mapSize: { width: number; height: number };
  showSeamark: boolean;
  customOverlays: CustomMapOverlayRecord[];
  cacheVersion: number;
  isEs: boolean;
  onOpenOfflineManager: () => void;
}

type DecodedTile = ImageBitmap | HTMLImageElement;

function decodeBlobToImage(blob: Blob): Promise<DecodedTile> {
  if (typeof createImageBitmap === 'function') {
    return createImageBitmap(blob).catch(() => loadBlobAsImageElement(blob));
  }
  return loadBlobAsImageElement(blob);
}

function loadBlobAsImageElement(blob: Blob): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = (err) => {
      URL.revokeObjectURL(url);
      reject(err);
    };
    img.src = url;
  });
}

function getDrawableSize(img: DecodedTile): { w: number; h: number } {
  if ('naturalWidth' in img) {
    return { w: img.naturalWidth || img.width || 256, h: img.naturalHeight || img.height || 256 };
  }
  return { w: img.width || 256, h: img.height || 256 };
}

const OfflineTileCanvas: React.FC<OfflineTileCanvasProps> = ({
  view,
  mapSize,
  showSeamark,
  customOverlays,
  cacheVersion,
  isEs,
  onOpenOfflineManager,
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const tileCacheRef = useRef<Map<string, DecodedTile | null>>(new Map());
  const overlayCacheRef = useRef<Map<string, DecodedTile>>(new Map());
  const inflightRef = useRef<Set<string>>(new Set());
  const [drawTick, setDrawTick] = useState(0);
  const [renderedTileCount, setRenderedTileCount] = useState(0);
  const [renderedOverlayCount, setRenderedOverlayCount] = useState(0);

  // Clear negative/stale cached entries whenever regions or overlays change
  useEffect(() => {
    tileCacheRef.current.forEach((bmp) => {
      if (bmp && 'close' in bmp && typeof bmp.close === 'function') {
        try {
          bmp.close();
        } catch {
          // ignore
        }
      }
    });
    tileCacheRef.current.clear();
    inflightRef.current.clear();
    setDrawTick((t) => t + 1);
  }, [cacheVersion]);

  // Decode visible custom overlays into memory cache
  useEffect(() => {
    let cancelled = false;
    const activeIds = new Set(customOverlays.map((o) => o.id));
    overlayCacheRef.current.forEach((bmp, id) => {
      if (!activeIds.has(id)) {
        if ('close' in bmp && typeof bmp.close === 'function') {
          try {
            bmp.close();
          } catch {
            // ignore
          }
        }
        overlayCacheRef.current.delete(id);
      }
    });

    const loadMissing = async () => {
      let changed = false;
      for (const overlay of customOverlays) {
        if (!overlay.visible || overlayCacheRef.current.has(overlay.id)) continue;
        try {
          const decoded = await decodeBlobToImage(overlay.blob);
          if (cancelled) {
            if ('close' in decoded && typeof decoded.close === 'function') {
              decoded.close();
            }
            return;
          }
          overlayCacheRef.current.set(overlay.id, decoded);
          changed = true;
        } catch {
          // skip unreadable image
        }
      }
      if (changed && !cancelled) {
        setDrawTick((t) => t + 1);
      }
    };

    void loadMissing();
    return () => {
      cancelled = true;
    };
  }, [customOverlays]);

  // Cleanup ImageBitmaps on unmount
  useEffect(() => {
    return () => {
      tileCacheRef.current.forEach((bmp) => {
        if (bmp && 'close' in bmp && typeof bmp.close === 'function') {
          try {
            bmp.close();
          } catch {
            // ignore
          }
        }
      });
      overlayCacheRef.current.forEach((bmp) => {
        if ('close' in bmp && typeof bmp.close === 'function') {
          try {
            bmp.close();
          } catch {
            // ignore
          }
        }
      });
      tileCacheRef.current.clear();
      overlayCacheRef.current.clear();
    };
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || mapSize.width <= 0 || mapSize.height <= 0) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const targetW = Math.round(mapSize.width * dpr);
    const targetH = Math.round(mapSize.height * dpr);
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.save();
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, mapSize.width, mapSize.height);

    const centerWorld = latLonToWorldPx(view.center.lat, view.center.lon, view.zoom);
    const tileZ = Math.max(5, Math.min(15, Math.round(view.zoom)));
    const tileScale = Math.pow(2, view.zoom - tileZ);
    const tilePixelSize = 256 * tileScale;
    const maxTileIdx = Math.pow(2, tileZ) - 1;

    const worldLeft = centerWorld.x - mapSize.width / 2;
    const worldTop = centerWorld.y - mapSize.height / 2;
    const worldRight = centerWorld.x + mapSize.width / 2;
    const worldBottom = centerWorld.y + mapSize.height / 2;

    const minX = Math.max(0, Math.floor(worldLeft / tilePixelSize));
    const maxX = Math.min(maxTileIdx, Math.floor(worldRight / tilePixelSize));
    const minY = Math.max(0, Math.floor(worldTop / tilePixelSize));
    const maxY = Math.min(maxTileIdx, Math.floor(worldBottom / tilePixelSize));

    let cachedTilesDrawn = 0;

    const requestTileLoad = (layer: OfflineTileLayer, z: number, x: number, y: number) => {
      const key = makeTileKey(layer, z, x, y);
      if (tileCacheRef.current.has(key) || inflightRef.current.has(key)) return;
      inflightRef.current.add(key);
      void getOfflineTileBlob(layer, z, x, y)
        .then(async (blob) => {
          if (!blob) {
            tileCacheRef.current.set(key, null);
            return;
          }
          const decoded = await decodeBlobToImage(blob);
          if (tileCacheRef.current.size > 400) {
            const oldestKey = tileCacheRef.current.keys().next().value;
            if (oldestKey) {
              const old = tileCacheRef.current.get(oldestKey);
              if (old && 'close' in old && typeof old.close === 'function') {
                try {
                  old.close();
                } catch {
                  // ignore
                }
              }
              tileCacheRef.current.delete(oldestKey);
            }
          }
          tileCacheRef.current.set(key, decoded);
          setDrawTick((t) => t + 1);
        })
        .catch(() => {
          tileCacheRef.current.set(key, null);
        })
        .finally(() => {
          inflightRef.current.delete(key);
        });
    };

    const drawLayer = (layer: OfflineTileLayer, countTowardsStatus: boolean) => {
      for (let x = minX; x <= maxX; x++) {
        for (let y = minY; y <= maxY; y++) {
          const dx = x * tilePixelSize - centerWorld.x + mapSize.width / 2;
          const dy = y * tilePixelSize - centerWorld.y + mapSize.height / 2;

          const exactKey = makeTileKey(layer, tileZ, x, y);
          const exactImg = tileCacheRef.current.get(exactKey);

          if (exactImg) {
            ctx.drawImage(exactImg, dx, dy, tilePixelSize + 0.5, tilePixelSize + 0.5);
            if (countTowardsStatus) cachedTilesDrawn += 1;
            continue;
          }

          if (!tileCacheRef.current.has(exactKey)) {
            requestTileLoad(layer, tileZ, x, y);
          }

          // Parent-tile fallback so zooming IN past downloaded zoom levels stays readable
          let drewFallback = false;
          for (let parentZ = tileZ - 1; parentZ >= Math.max(5, tileZ - 4); parentZ--) {
            const factor = Math.pow(2, tileZ - parentZ);
            const px = Math.floor(x / factor);
            const py = Math.floor(y / factor);
            const parentKey = makeTileKey(layer, parentZ, px, py);
            const parentImg = tileCacheRef.current.get(parentKey);
            if (parentImg) {
              const { w, h } = getDrawableSize(parentImg);
              const subX = (x - px * factor) * (w / factor);
              const subY = (y - py * factor) * (h / factor);
              ctx.drawImage(
                parentImg,
                subX,
                subY,
                w / factor,
                h / factor,
                dx,
                dy,
                tilePixelSize + 0.5,
                tilePixelSize + 0.5
              );
              if (countTowardsStatus) cachedTilesDrawn += 1;
              drewFallback = true;
              break;
            }
            if (!tileCacheRef.current.has(parentKey)) {
              requestTileLoad(layer, parentZ, px, py);
            }
          }

          if (drewFallback) continue;

          // Child-tile fallback so zooming OUT 1–2 levels below a saved region's minZoom still displays cached tiles
          for (let childDelta = 1; childDelta <= 2; childDelta++) {
            const childZ = tileZ + childDelta;
            if (childZ > 15) break;
            const factor = Math.pow(2, childDelta);
            const subTileSize = tilePixelSize / factor;
            let drewAnyChild = false;
            for (let cxOffset = 0; cxOffset < factor; cxOffset++) {
              for (let cyOffset = 0; cyOffset < factor; cyOffset++) {
                const cx = x * factor + cxOffset;
                const cy = y * factor + cyOffset;
                const childKey = makeTileKey(layer, childZ, cx, cy);
                const childImg = tileCacheRef.current.get(childKey);
                if (childImg) {
                  ctx.drawImage(
                    childImg,
                    dx + cxOffset * subTileSize,
                    dy + cyOffset * subTileSize,
                    subTileSize + 0.5,
                    subTileSize + 0.5
                  );
                  drewAnyChild = true;
                } else if (!tileCacheRef.current.has(childKey)) {
                  requestTileLoad(layer, childZ, cx, cy);
                }
              }
            }
            if (drewAnyChild) {
              if (countTowardsStatus) cachedTilesDrawn += 1;
              break;
            }
          }
        }
      }
    };

    // 1. Draw cached offline base tiles crisply
    ctx.save();
    ctx.globalAlpha = 1;
    drawLayer('osm', true);
    ctx.restore();

    // 2. Draw custom imported georeferenced map images
    let overlaysDrawn = 0;
    for (const overlay of customOverlays) {
      if (!overlay.visible) continue;
      const img = overlayCacheRef.current.get(overlay.id);
      if (!img) continue;

      const nw = latLonToWorldPx(overlay.bounds.north, overlay.bounds.west, view.zoom);
      const se = latLonToWorldPx(overlay.bounds.south, overlay.bounds.east, view.zoom);
      const left = nw.x - centerWorld.x + mapSize.width / 2;
      const top = nw.y - centerWorld.y + mapSize.height / 2;
      const width = se.x - nw.x;
      const height = se.y - nw.y;

      if (
        width > 2 &&
        height > 2 &&
        left + width >= 0 &&
        left <= mapSize.width &&
        top + height >= 0 &&
        top <= mapSize.height
      ) {
        ctx.save();
        ctx.globalAlpha = overlay.opacity;
        ctx.drawImage(img, left, top, width, height);
        ctx.restore();
        overlaysDrawn += 1;
      }
    }

    // 3. Draw cached OpenSeaMap nautical seamarks on top
    if (showSeamark) {
      drawLayer('openseamap', false);
    }

    ctx.restore();
    setRenderedTileCount(cachedTilesDrawn);
    setRenderedOverlayCount(overlaysDrawn);
  }, [view.center.lat, view.center.lon, view.zoom, mapSize.width, mapSize.height, showSeamark, customOverlays, drawTick]);

  const hasOfflineImagery = renderedTileCount > 0 || renderedOverlayCount > 0;

  return (
    <>
      <canvas
        ref={canvasRef}
        className="absolute inset-0 w-full h-full pointer-events-none"
      />
      {/* Attribution / Empty-Region Offline Prompt */}
      <div className="absolute bottom-14 left-3 z-20 flex items-center gap-2 pointer-events-auto">
        {hasOfflineImagery ? (
          <span className="px-2 py-0.5 rounded bg-white/90 dark:bg-navy-950/85 border border-slate-300 dark:border-navy-700 text-[10px] text-slate-700 dark:text-slate-300 shadow-xs">
            {renderedTileCount > 0 ? '© Esri · OpenSeaMap' : ''}
            {renderedTileCount > 0 && renderedOverlayCount > 0 ? ' · ' : ''}
            {renderedOverlayCount > 0
              ? isEs
                ? `${renderedOverlayCount} carta(s) local(es)`
                : `${renderedOverlayCount} local chart${renderedOverlayCount > 1 ? 's' : ''}`
              : ''}
          </span>
        ) : (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onOpenOfflineManager();
            }}
            className="px-2.5 py-1.5 rounded-lg bg-white/95 hover:bg-slate-50 dark:bg-navy-950/90 dark:hover:bg-navy-900 border border-cyan-500/50 text-[11px] font-semibold text-cyan-800 dark:text-cyan-200 shadow-lg flex items-center gap-1.5 transition-colors"
          >
            <i className="fas fa-cloud-download-alt text-cyan-600 dark:text-cyan-400"></i>
            <span>
              {isEs
                ? 'Sin mapas offline en esta zona — Descargar o Importar'
                : 'No offline map cached here — Download or Import'}
            </span>
          </button>
        )}
      </div>
    </>
  );
};

export default OfflineTileCanvas;
