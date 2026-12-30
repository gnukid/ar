import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BAJA_OFFLINE_PRESETS,
  CustomMapOverlayRecord,
  DownloadProgress,
  GeoBounds,
  OfflineRegionRecord,
  PresetOfflineRegion,
  buildGoogleMapsHandoffUrl,
  deleteCustomMapOverlay,
  deleteOfflineRegion,
  downloadOfflineRegion,
  estimateRegionDownload,
  formatBytes,
  getAllCustomMapOverlays,
  getAllOfflineRegions,
  saveCustomMapOverlay,
  updateCustomMapOverlay,
} from '../services/offlineMapStore';

interface OfflineMapsModalProps {
  isEs: boolean;
  isOnline: boolean;
  ownShip: { lat: number; lon: number };
  currentViewBounds: GeoBounds;
  currentZoom: number;
  activeWaypoint?: { name: string; lat: number; lon: number } | null;
  onClose: () => void;
  onJumpToBounds: (bounds: GeoBounds, zoomRange?: { minZoom?: number; maxZoom?: number }) => void;
  onOfflineDataChanged: () => void;
}

type ModalTab = 'regions' | 'import' | 'gmaps';

const OfflineMapsModal: React.FC<OfflineMapsModalProps> = ({
  isEs,
  isOnline,
  ownShip,
  currentViewBounds,
  currentZoom,
  activeWaypoint,
  onClose,
  onJumpToBounds,
  onOfflineDataChanged,
}) => {
  const [activeTab, setActiveTab] = useState<ModalTab>('regions');
  const [regions, setRegions] = useState<OfflineRegionRecord[]>([]);
  const [overlays, setOverlays] = useState<CustomMapOverlayRecord[]>([]);
  const [includeSeamark, setIncludeSeamark] = useState(true);
  const [customRegionName, setCustomRegionName] = useState('');
  const [highDetailCurrent, setHighDetailCurrent] = useState(false);

  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [progress, setProgress] = useState<DownloadProgress | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);

  // Custom image import form state
  const [overlayName, setOverlayName] = useState('');
  const [overlayFile, setOverlayFile] = useState<File | null>(null);
  const [overlayNorth, setOverlayNorth] = useState(currentViewBounds.north.toFixed(4));
  const [overlaySouth, setOverlaySouth] = useState(currentViewBounds.south.toFixed(4));
  const [overlayWest, setOverlayWest] = useState(currentViewBounds.west.toFixed(4));
  const [overlayEast, setOverlayEast] = useState(currentViewBounds.east.toFixed(4));
  const [overlayOpacity, setOverlayOpacity] = useState(0.85);
  const [isSavingOverlay, setIsSavingOverlay] = useState(false);

  const loadStored = async () => {
    const [storedRegions, storedOverlays] = await Promise.all([
      getAllOfflineRegions(),
      getAllCustomMapOverlays(),
    ]);
    setRegions(storedRegions);
    setOverlays(storedOverlays);
  };

  useEffect(() => {
    void loadStored();
    return () => {
      abortControllerRef.current?.abort();
    };
  }, []);

  const currentMinZoom = Math.max(8, Math.min(13, Math.round(currentZoom) - 1));
  const currentMaxZoom = Math.max(
    currentMinZoom,
    Math.min(14, Math.round(currentZoom) + (highDetailCurrent ? 2 : 1))
  );

  const currentEstimate = useMemo(
    () => estimateRegionDownload(currentViewBounds, currentMinZoom, currentMaxZoom, includeSeamark),
    [currentViewBounds, currentMinZoom, currentMaxZoom, includeSeamark]
  );

  const totalStoredBytes = useMemo(() => {
    const regionBytes = regions.reduce((sum, r) => sum + r.sizeBytes, 0);
    const overlayBytes = overlays.reduce((sum, o) => sum + o.sizeBytes, 0);
    return regionBytes + overlayBytes;
  }, [regions, overlays]);

  const savedRegionMap = useMemo(() => {
    const map = new Map<string, OfflineRegionRecord>();
    for (const r of regions) map.set(r.id, r);
    return map;
  }, [regions]);

  const handleStartDownload = async (params: {
    id: string;
    name: string;
    bounds: GeoBounds;
    minZoom: number;
    maxZoom: number;
  }) => {
    if (!isOnline) {
      setErrorMessage(
        isEs
          ? 'Necesitas conexión Wi-Fi o datos para descargar un nuevo paquete offline.'
          : 'Connect to Wi-Fi or cellular data to download a new offline map region.'
      );
      return;
    }

    setErrorMessage(null);
    setStatusMessage(null);
    setDownloadingId(params.id);
    const controller = new AbortController();
    abortControllerRef.current = controller;

    try {
      const saved = await downloadOfflineRegion({
        ...params,
        includeSeamark,
        signal: controller.signal,
        onProgress: (p) => setProgress(p),
      });
      await loadStored();
      onOfflineDataChanged();
      setStatusMessage(
        isEs
          ? `Región "${saved.name}" guardada (${saved.tileCount} mosaicos · ${formatBytes(saved.sizeBytes)}). Ya puedes usar Carta Offline sin Wi-Fi.`
          : `Saved "${saved.name}" (${saved.tileCount} tiles · ${formatBytes(saved.sizeBytes)}). Ready for field use in Offline Chart.`
      );
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        setStatusMessage(isEs ? 'Descarga cancelada.' : 'Download cancelled.');
      } else {
        setErrorMessage(
          err instanceof Error
            ? err.message
            : isEs
              ? 'No se pudo completar la descarga.'
              : 'Could not complete offline region download.'
        );
      }
    } finally {
      setDownloadingId(null);
      setProgress(null);
      abortControllerRef.current = null;
    }
  };

  const handleCancelDownload = () => {
    abortControllerRef.current?.abort();
  };

  const handleDeleteRegion = async (id: string) => {
    await deleteOfflineRegion(id);
    await loadStored();
    onOfflineDataChanged();
  };

  const handlePresetDownload = (preset: PresetOfflineRegion) => {
    void handleStartDownload({
      id: preset.id,
      name: isEs ? preset.nameEs : preset.nameEn,
      bounds: preset.bounds,
      minZoom: preset.minZoom,
      maxZoom: preset.maxZoom,
    });
  };

  const handleDownloadCurrentView = () => {
    const label =
      customRegionName.trim() ||
      (isEs
        ? `Vista Actual (${currentViewBounds.south.toFixed(2)}°N)`
        : `Current View (${currentViewBounds.south.toFixed(2)}°N)`);
    void handleStartDownload({
      id: `custom-${Date.now()}`,
      name: label,
      bounds: currentViewBounds,
      minZoom: currentMinZoom,
      maxZoom: currentMaxZoom,
    });
  };

  const handleFillBoundsFromView = () => {
    setOverlayNorth(currentViewBounds.north.toFixed(4));
    setOverlaySouth(currentViewBounds.south.toFixed(4));
    setOverlayWest(currentViewBounds.west.toFixed(4));
    setOverlayEast(currentViewBounds.east.toFixed(4));
  };

  const handleImportOverlay = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setStatusMessage(null);
    if (!overlayFile) {
      setErrorMessage(
        isEs ? 'Selecciona un archivo de imagen PNG, JPG o WebP.' : 'Please choose a PNG, JPG, or WebP map image.'
      );
      return;
    }
    const bounds: GeoBounds = {
      north: Number(overlayNorth),
      south: Number(overlaySouth),
      west: Number(overlayWest),
      east: Number(overlayEast),
    };
    setIsSavingOverlay(true);
    try {
      const saved = await saveCustomMapOverlay({
        name: overlayName.trim() || overlayFile.name.replace(/\.[^.]+$/, ''),
        file: overlayFile,
        bounds,
        opacity: overlayOpacity,
      });
      await loadStored();
      onOfflineDataChanged();
      setOverlayName('');
      setOverlayFile(null);
      setStatusMessage(
        isEs
          ? `Carta local "${saved.name}" guardada (${formatBytes(saved.sizeBytes)}).`
          : `Saved local map "${saved.name}" (${formatBytes(saved.sizeBytes)}) for offline viewing.`
      );
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : isEs
            ? 'Error al guardar la imagen de mapa.'
            : 'Could not import map image.'
      );
    } finally {
      setIsSavingOverlay(false);
    }
  };

  const handleToggleOverlay = async (overlay: CustomMapOverlayRecord) => {
    await updateCustomMapOverlay(overlay.id, { visible: !overlay.visible });
    await loadStored();
    onOfflineDataChanged();
  };

  const handleOpacityChange = async (overlay: CustomMapOverlayRecord, nextOpacity: number) => {
    await updateCustomMapOverlay(overlay.id, { opacity: nextOpacity });
    await loadStored();
    onOfflineDataChanged();
  };

  const handleDeleteOverlay = async (id: string) => {
    await deleteCustomMapOverlay(id);
    await loadStored();
    onOfflineDataChanged();
  };

  const pct =
    progress && progress.total > 0
      ? Math.min(100, Math.round((progress.completed / progress.total) * 100))
      : 0;

  const customRegionsOnly = regions.filter(
    (r) => !BAJA_OFFLINE_PRESETS.some((p) => p.id === r.id)
  );

  return (
    <div
      onClick={onClose}
      className="fixed top-12 right-0 bottom-0 left-14 sm:left-16 bg-slate-900/50 dark:bg-navy-950/80 backdrop-blur-sm flex items-center justify-center z-50 p-2 sm:p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-white dark:bg-navy-900 border border-slate-200 dark:border-navy-700 rounded-xl shadow-2xl w-full max-w-2xl max-h-full overflow-hidden flex flex-col text-slate-900 dark:text-slate-100"
      >
        {/* Header */}
        <header className="px-5 py-4 bg-slate-50 dark:bg-navy-950 border-b border-slate-200 dark:border-navy-800 flex items-center justify-between gap-3 shrink-0">
          <div>
            <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <i className="fas fa-map-marked-alt text-cyan-600 dark:text-cyan-400"></i>
              <span>{isEs ? 'Mapas Offline y Regiones de Campo' : 'Offline Regional Maps & Charts'}</span>
            </h2>
            <p className="text-[11px] text-slate-600 dark:text-slate-400 mt-0.5">
              {isEs
                ? `${regions.length} región(es) · ${overlays.length} imagen(es) · ${formatBytes(totalStoredBytes)} guardados en este dispositivo`
                : `${regions.length} region${regions.length === 1 ? '' : 's'} · ${overlays.length} custom image${overlays.length === 1 ? '' : 's'} · ${formatBytes(totalStoredBytes)} cached on device`}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white text-2xl leading-none px-1"
            aria-label={isEs ? 'Cerrar' : 'Close'}
          >
            &times;
          </button>
        </header>

        {/* Tabs */}
        <div className="px-5 py-2.5 bg-slate-50/70 dark:bg-navy-950/70 border-b border-slate-200 dark:border-navy-800 flex flex-wrap gap-2 shrink-0 text-xs">
          <button
            type="button"
            onClick={() => setActiveTab('regions')}
            className={`px-3 py-1.5 rounded-lg font-semibold flex items-center gap-1.5 transition-colors ${
              activeTab === 'regions'
                ? 'bg-cyan-600 text-white'
                : 'bg-white dark:bg-navy-900 border border-slate-300 dark:border-navy-800 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-navy-800'
            }`}
          >
            <i className="fas fa-cloud-download-alt"></i>
            <span>{isEs ? 'Descargar Regiones' : 'Download Regions'}</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('import')}
            className={`px-3 py-1.5 rounded-lg font-semibold flex items-center gap-1.5 transition-colors ${
              activeTab === 'import'
                ? 'bg-cyan-600 text-white'
                : 'bg-white dark:bg-navy-900 border border-slate-300 dark:border-navy-800 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-navy-800'
            }`}
          >
            <i className="fas fa-image"></i>
            <span>{isEs ? 'Importar Imagen de Mapa' : 'Import Map Image'}</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('gmaps')}
            className={`px-3 py-1.5 rounded-lg font-semibold flex items-center gap-1.5 transition-colors ${
              activeTab === 'gmaps'
                ? 'bg-cyan-600 text-white'
                : 'bg-white dark:bg-navy-900 border border-slate-300 dark:border-navy-800 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-navy-800'
            }`}
          >
            <i className="fas fa-external-link-alt"></i>
            <span>{isEs ? 'App Google Maps' : 'Google Maps App'}</span>
          </button>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto space-y-4 text-xs">
          {/* Active Download Progress Bar */}
          {downloadingId && progress && (
            <div className="p-3.5 rounded-xl bg-cyan-50 dark:bg-cyan-950/50 border border-cyan-300 dark:border-cyan-500/50 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-cyan-900 dark:text-cyan-200 flex items-center gap-2">
                  <i className="fas fa-spinner fa-spin"></i>
                  {isEs
                    ? `Descargando mosaicos offline (${progress.completed}/${progress.total})...`
                    : `Downloading offline tiles (${progress.completed}/${progress.total})...`}
                </span>
                <button
                  type="button"
                  onClick={handleCancelDownload}
                  className="px-2.5 py-1 rounded bg-red-600 hover:bg-red-500 dark:bg-red-900/70 dark:hover:bg-red-800 text-white dark:text-red-100 text-[11px] font-semibold"
                >
                  {isEs ? 'Cancelar' : 'Cancel'}
                </button>
              </div>
              <div className="w-full h-2 rounded-full bg-slate-200 dark:bg-navy-900 overflow-hidden">
                <div
                  className="h-full bg-cyan-600 dark:bg-cyan-400 transition-all duration-150"
                  style={{ width: `${pct}%` }}
                />
              </div>
              <div className="flex justify-between text-[11px] text-slate-700 dark:text-slate-300 font-mono">
                <span>{pct}%</span>
                <span>{formatBytes(progress.bytes)}</span>
              </div>
            </div>
          )}

          {statusMessage && (
            <div className="p-3 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-300 dark:border-emerald-500/40 text-emerald-900 dark:text-emerald-200 flex items-center justify-between gap-2">
              <span>{statusMessage}</span>
              <button
                type="button"
                onClick={() => setStatusMessage(null)}
                className="text-emerald-700 dark:text-emerald-300 hover:text-emerald-950 dark:hover:text-white"
              >
                &times;
              </button>
            </div>
          )}

          {errorMessage && (
            <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/60 border border-red-300 dark:border-red-500/40 text-red-900 dark:text-red-200 flex items-center justify-between gap-2">
              <span>{errorMessage}</span>
              <button
                type="button"
                onClick={() => setErrorMessage(null)}
                className="text-red-700 dark:text-red-300 hover:text-red-950 dark:hover:text-white"
              >
                &times;
              </button>
            </div>
          )}

          {activeTab === 'regions' && (
            <div className="space-y-4">
              {/* Seamark toggle */}
              <label className="flex items-start gap-2.5 p-3 rounded-lg bg-slate-50 dark:bg-navy-950 border border-slate-200 dark:border-navy-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={includeSeamark}
                  onChange={(e) => setIncludeSeamark(e.target.checked)}
                  className="mt-0.5 rounded border-slate-400 dark:border-navy-700 bg-white dark:bg-navy-900 text-cyan-600 dark:text-cyan-500 focus:ring-cyan-500"
                />
                <span>
                  <strong className="text-slate-900 dark:text-white block">
                    {isEs
                      ? 'Incluir marcas náuticas OpenSeaMap (boyas, faros y fondeaderos)'
                      : 'Include OpenSeaMap nautical marks (buoys, lighthouses & anchorages)'}
                  </strong>
                  <span className="text-[11px] text-slate-600 dark:text-slate-400">
                    {isEs
                      ? 'Descarga la capa náutica además del mapa base de costas y caminos OpenStreetMap.'
                      : 'Caches nautical markers on top of OpenStreetMap coastlines and roads for offline marine & land trips.'}
                  </span>
                </span>
              </label>

              {/* Download Current Map View */}
              <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-navy-950 border border-cyan-300 dark:border-cyan-500/35 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="font-bold text-slate-900 dark:text-white">
                      {isEs ? 'Descargar Vista Actual del Mapa' : 'Download Current Map View'}
                    </h3>
                    <p className="text-[11px] text-slate-600 dark:text-slate-400 font-mono">
                      N {currentViewBounds.north.toFixed(3)} · S {currentViewBounds.south.toFixed(3)} · W{' '}
                      {currentViewBounds.west.toFixed(3)} · E {currentViewBounds.east.toFixed(3)}
                    </p>
                  </div>
                  <span className="text-[11px] text-cyan-700 dark:text-cyan-300 font-mono">
                    Z{currentMinZoom}–Z{currentMaxZoom} · ~{currentEstimate.tileCount}{' '}
                    {isEs ? 'mosaicos' : 'tiles'} (~{currentEstimate.estimatedMB} MB)
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="text"
                    value={customRegionName}
                    onChange={(e) => setCustomRegionName(e.target.value)}
                    placeholder={isEs ? 'Nombre opcional (ej. Bahía Concepción)' : 'Optional region name (e.g. Bahía Concepción)'}
                    className="flex-1 min-w-0 w-full sm:w-auto bg-white dark:bg-navy-900 border border-slate-300 dark:border-navy-700 rounded-lg px-3 py-1.5 text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-slate-500 focus:outline-none focus:border-cyan-500"
                  />
                  <label className="flex items-center gap-1.5 text-[11px] text-slate-700 dark:text-slate-300 cursor-pointer px-2">
                    <input
                      type="checkbox"
                      checked={highDetailCurrent}
                      onChange={(e) => setHighDetailCurrent(e.target.checked)}
                      className="rounded border-slate-400 dark:border-navy-700 bg-white dark:bg-navy-900 text-cyan-600 dark:text-cyan-500"
                    />
                    {isEs ? 'Más zoom' : 'Extra zoom'}
                  </label>
                  <button
                    type="button"
                    disabled={Boolean(downloadingId) || !isOnline}
                    onClick={handleDownloadCurrentView}
                    className="px-3.5 py-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 disabled:opacity-50 font-bold text-white flex items-center gap-1.5"
                  >
                    <i className="fas fa-download"></i>
                    <span>{isEs ? 'Descargar Área' : 'Download View'}</span>
                  </button>
                </div>
              </div>

              {/* Baja California Sur Preset Regions */}
              <div className="space-y-2">
                <h3 className="text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400">
                  {isEs ? 'Regiones Predefinidas de Baja California Sur' : 'Baja California Sur Preset Regions'}
                </h3>
                <div className="space-y-2">
                  {BAJA_OFFLINE_PRESETS.map((preset) => {
                    const saved = savedRegionMap.get(preset.id);
                    const est = estimateRegionDownload(
                      preset.bounds,
                      preset.minZoom,
                      preset.maxZoom,
                      includeSeamark
                    );
                    return (
                      <div
                        key={preset.id}
                        className="p-3 rounded-xl bg-slate-50 dark:bg-navy-950 border border-slate-200 dark:border-navy-800 flex flex-wrap items-center justify-between gap-3"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-bold text-slate-900 dark:text-white">
                              {isEs ? preset.nameEs : preset.nameEn}
                            </span>
                            {saved && (
                              <span className="px-1.5 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950 border border-emerald-300 dark:border-emerald-500/40 text-emerald-800 dark:text-emerald-300 text-[10px] font-semibold">
                                {isEs ? 'Guardado' : 'Cached'} · {formatBytes(saved.sizeBytes)}
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] text-slate-600 dark:text-slate-400 mt-0.5">
                            {isEs ? preset.subtitleEs : preset.subtitleEn}
                          </p>
                          <p className="text-[10px] text-slate-500 font-mono mt-0.5">
                            Z{preset.minZoom}–Z{preset.maxZoom} · ~{est.tileCount}{' '}
                            {isEs ? 'mosaicos' : 'tiles'} (~{est.estimatedMB} MB)
                          </p>
                        </div>

                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              onJumpToBounds(preset.bounds, {
                                minZoom: saved?.minZoom ?? preset.minZoom,
                                maxZoom: saved?.maxZoom ?? preset.maxZoom,
                              });
                              onClose();
                            }}
                            className="px-2.5 py-1.5 rounded-lg bg-white hover:bg-slate-100 dark:bg-navy-800 dark:hover:bg-navy-700 border border-slate-300 dark:border-navy-700 text-slate-800 dark:text-slate-200 font-semibold"
                            title={isEs ? 'Centrar mapa en esta región' : 'Jump map to region'}
                          >
                            <i className="fas fa-crosshairs"></i>
                          </button>
                          {saved && (
                            <button
                              type="button"
                              disabled={Boolean(downloadingId)}
                              onClick={() => void handleDeleteRegion(saved.id)}
                              className="px-2.5 py-1.5 rounded-lg bg-red-50 hover:bg-red-100 dark:bg-red-950/70 dark:hover:bg-red-900 border border-red-300 dark:border-red-800/60 text-red-700 dark:text-red-200 font-semibold"
                              title={isEs ? 'Eliminar caché' : 'Delete cached tiles'}
                            >
                              <i className="fas fa-trash-alt"></i>
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={Boolean(downloadingId) || !isOnline}
                            onClick={() => handlePresetDownload(preset)}
                            className="px-3 py-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 disabled:opacity-50 text-white font-bold flex items-center gap-1.5"
                          >
                            <i className="fas fa-cloud-download-alt"></i>
                            <span>
                              {saved
                                ? isEs
                                  ? 'Actualizar'
                                  : 'Refresh'
                                : isEs
                                  ? 'Descargar'
                                  : 'Download'}
                            </span>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Saved Custom Regions */}
              {customRegionsOnly.length > 0 && (
                <div className="space-y-2">
                  <h3 className="text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400">
                    {isEs ? 'Tus Regiones Personalizadas Guardadas' : 'Your Saved Custom Regions'}
                  </h3>
                  {customRegionsOnly.map((r) => (
                    <div
                      key={r.id}
                      className="p-3 rounded-xl bg-slate-50 dark:bg-navy-950 border border-slate-200 dark:border-navy-800 flex items-center justify-between gap-2"
                    >
                      <div>
                        <p className="font-bold text-slate-900 dark:text-white">{r.name}</p>
                        <p className="text-[10px] text-slate-600 dark:text-slate-400 font-mono">
                          {r.tileCount} {isEs ? 'mosaicos' : 'tiles'} · {formatBytes(r.sizeBytes)} · Z
                          {r.minZoom}–Z{r.maxZoom}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            onJumpToBounds(r.bounds, { minZoom: r.minZoom, maxZoom: r.maxZoom });
                            onClose();
                          }}
                          className="px-2.5 py-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white font-semibold"
                        >
                          {isEs ? 'Ver' : 'View'}
                        </button>
                        <button
                          type="button"
                          disabled={Boolean(downloadingId) || !isOnline}
                          onClick={() =>
                            void handleStartDownload({
                              id: r.id,
                              name: r.name,
                              bounds: r.bounds,
                              minZoom: r.minZoom,
                              maxZoom: r.maxZoom,
                            })
                          }
                          className="px-2.5 py-1.5 rounded-lg bg-white hover:bg-slate-100 dark:bg-navy-800 dark:hover:bg-navy-700 border border-slate-300 dark:border-navy-700 text-slate-800 dark:text-slate-200 disabled:opacity-50"
                          title={isEs ? 'Volver a descargar mosaicos' : 'Re-download cached tiles'}
                        >
                          <i className="fas fa-sync-alt"></i>
                        </button>
                        <button
                          type="button"
                          disabled={Boolean(downloadingId)}
                          onClick={() => void handleDeleteRegion(r.id)}
                          className="px-2.5 py-1.5 rounded-lg bg-red-50 hover:bg-red-100 dark:bg-red-950/70 dark:hover:bg-red-900 border border-red-300 dark:border-red-800/60 text-red-700 dark:text-red-200"
                          title={isEs ? 'Eliminar región' : 'Delete region'}
                        >
                          <i className="fas fa-trash-alt"></i>
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {activeTab === 'import' && (
            <div className="space-y-4">
              <form
                onSubmit={handleImportOverlay}
                className="p-4 rounded-xl bg-slate-50 dark:bg-navy-950 border border-slate-200 dark:border-navy-800 space-y-3"
              >
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <h3 className="font-bold text-slate-900 dark:text-white">
                    {isEs
                      ? 'Cargar Imagen de Carta o Mapa Local (PNG / JPG / WebP)'
                      : 'Import Local Map or Chart Image (PNG / JPG / WebP)'}
                  </h3>
                  <button
                    type="button"
                    onClick={handleFillBoundsFromView}
                    className="text-[11px] text-cyan-700 hover:text-cyan-800 dark:text-cyan-400 dark:hover:text-cyan-300 underline"
                  >
                    {isEs ? 'Usar límites de vista actual' : 'Use current map view bounds'}
                  </button>
                </div>
                <p className="text-[11px] text-slate-600 dark:text-slate-400">
                  {isEs
                    ? 'Importa una captura de carta náutica, mapa topográfico o plano de caleta desde tu dispositivo y asígnale sus coordenadas Norte/Sur/Oeste/Este para ver tu GPS en vivo sobre la imagen sin señal.'
                    : 'Load a nautical chart, topo sheet, or bay map image from your device and set its North/South/West/East coordinates so your live GPS position plots directly on top offline.'}
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-slate-700 dark:text-slate-300 font-semibold mb-1">
                      {isEs ? 'Nombre de la Carta' : 'Chart / Map Name'}
                    </label>
                    <input
                      type="text"
                      value={overlayName}
                      onChange={(e) => setOverlayName(e.target.value)}
                      placeholder={isEs ? 'Ej. Fondeadero Isla Partida' : 'e.g. Isla Partida Anchorage'}
                      className="w-full bg-white dark:bg-navy-900 border border-slate-300 dark:border-navy-700 rounded-lg px-3 py-1.5 text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-slate-500 focus:outline-none focus:border-cyan-500"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-700 dark:text-slate-300 font-semibold mb-1">
                      {isEs ? 'Archivo de Imagen (máx. 15 MB) *' : 'Image File (max 15 MB) *'}
                    </label>
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      onChange={(e) => setOverlayFile(e.target.files?.[0] ?? null)}
                      className="w-full text-[11px] text-slate-700 dark:text-slate-300 file:mr-2 file:py-1 file:px-2.5 file:rounded-md file:border-0 file:bg-cyan-600 file:text-white file:font-semibold hover:file:bg-cyan-500"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  <div>
                    <label className="block text-[10px] text-slate-600 dark:text-slate-400 mb-0.5">
                      {isEs ? 'Norte (Lat)' : 'North Lat'}
                    </label>
                    <input
                      type="number"
                      step="0.0001"
                      value={overlayNorth}
                      onChange={(e) => setOverlayNorth(e.target.value)}
                      className="w-full bg-white dark:bg-navy-900 border border-slate-300 dark:border-navy-700 rounded px-2 py-1 text-slate-900 dark:text-white font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] text-slate-600 dark:text-slate-400 mb-0.5">
                      {isEs ? 'Sur (Lat)' : 'South Lat'}
                    </label>
                    <input
                      type="number"
                      step="0.0001"
                      value={overlaySouth}
                      onChange={(e) => setOverlaySouth(e.target.value)}
                      className="w-full bg-white dark:bg-navy-900 border border-slate-300 dark:border-navy-700 rounded px-2 py-1 text-slate-900 dark:text-white font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] text-slate-600 dark:text-slate-400 mb-0.5">
                      {isEs ? 'Oeste (Lon)' : 'West Lon'}
                    </label>
                    <input
                      type="number"
                      step="0.0001"
                      value={overlayWest}
                      onChange={(e) => setOverlayWest(e.target.value)}
                      className="w-full bg-white dark:bg-navy-900 border border-slate-300 dark:border-navy-700 rounded px-2 py-1 text-slate-900 dark:text-white font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] text-slate-600 dark:text-slate-400 mb-0.5">
                      {isEs ? 'Este (Lon)' : 'East Lon'}
                    </label>
                    <input
                      type="number"
                      step="0.0001"
                      value={overlayEast}
                      onChange={(e) => setOverlayEast(e.target.value)}
                      className="w-full bg-white dark:bg-navy-900 border border-slate-300 dark:border-navy-700 rounded px-2 py-1 text-slate-900 dark:text-white font-mono"
                    />
                  </div>
                </div>

                <div className="flex items-center justify-between gap-3 pt-1">
                  <label className="flex items-center gap-2 text-[11px] text-slate-700 dark:text-slate-300">
                    <span>{isEs ? 'Opacidad:' : 'Opacity:'}</span>
                    <input
                      type="range"
                      min={0.2}
                      max={1}
                      step={0.05}
                      value={overlayOpacity}
                      onChange={(e) => setOverlayOpacity(Number(e.target.value))}
                      className="w-24 accent-cyan-600 dark:accent-cyan-500"
                    />
                    <span className="font-mono">{Math.round(overlayOpacity * 100)}%</span>
                  </label>
                  <button
                    type="submit"
                    disabled={isSavingOverlay}
                    className="px-4 py-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 disabled:opacity-50 font-bold text-white"
                  >
                    {isSavingOverlay
                      ? isEs
                        ? 'Guardando...'
                        : 'Saving...'
                      : isEs
                        ? 'Guardar Carta Offline'
                        : 'Save Offline Chart'}
                  </button>
                </div>
              </form>

              {/* Saved Local Chart Images */}
              <div className="space-y-2">
                <h3 className="text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400">
                  {isEs ? 'Cartas e Imágenes Guardadas' : 'Saved Local Map Images'}
                </h3>
                {overlays.length === 0 ? (
                  <p className="text-[11px] text-slate-500 p-3 rounded-lg bg-slate-50 dark:bg-navy-950 border border-slate-200 dark:border-navy-800">
                    {isEs
                      ? 'Aún no has importado ninguna imagen de mapa local.'
                      : 'No local map images imported yet.'}
                  </p>
                ) : (
                  overlays.map((ov) => (
                    <div
                      key={ov.id}
                      className="p-3 rounded-xl bg-slate-50 dark:bg-navy-950 border border-slate-200 dark:border-navy-800 flex flex-wrap items-center justify-between gap-3"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="font-bold text-slate-900 dark:text-white">{ov.name}</p>
                        <p className="text-[10px] text-slate-600 dark:text-slate-400 font-mono">
                          {formatBytes(ov.sizeBytes)} · N {ov.bounds.north.toFixed(3)} / S{' '}
                          {ov.bounds.south.toFixed(3)} · W {ov.bounds.west.toFixed(3)} / E{' '}
                          {ov.bounds.east.toFixed(3)}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <input
                          type="range"
                          min={0.2}
                          max={1}
                          step={0.05}
                          value={ov.opacity}
                          onChange={(e) => void handleOpacityChange(ov, Number(e.target.value))}
                          className="w-16 accent-cyan-600 dark:accent-cyan-500"
                          title={isEs ? 'Opacidad' : 'Opacity'}
                        />
                        <button
                          type="button"
                          onClick={() => void handleToggleOverlay(ov)}
                          className={`px-2.5 py-1 rounded text-[11px] font-semibold border ${
                            ov.visible
                              ? 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-300 dark:border-emerald-500/40 text-emerald-800 dark:text-emerald-300'
                              : 'bg-white dark:bg-navy-900 border-slate-300 dark:border-navy-700 text-slate-600 dark:text-slate-400'
                          }`}
                        >
                          {ov.visible ? (isEs ? 'Visible' : 'Shown') : isEs ? 'Oculta' : 'Hidden'}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            onJumpToBounds(ov.bounds);
                            onClose();
                          }}
                          className="px-2.5 py-1 rounded bg-white hover:bg-slate-100 dark:bg-navy-800 dark:hover:bg-navy-700 border border-slate-300 dark:border-navy-700 text-slate-800 dark:text-slate-200 font-semibold"
                        >
                          <i className="fas fa-crosshairs"></i>
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDeleteOverlay(ov.id)}
                          className="px-2.5 py-1 rounded bg-red-50 hover:bg-red-100 dark:bg-red-950/70 dark:hover:bg-red-900 border border-red-300 dark:border-red-800/60 text-red-700 dark:text-red-200"
                        >
                          <i className="fas fa-trash-alt"></i>
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {activeTab === 'gmaps' && (
            <div className="space-y-4">
              <div className="p-4 rounded-xl bg-cyan-50 dark:bg-cyan-950/35 border border-cyan-300 dark:border-cyan-500/35 space-y-2">
                <h3 className="font-bold text-cyan-900 dark:text-cyan-200">
                  {isEs
                    ? 'Cómo usar tus Mapas Offline de la App Google Maps junto con AuraNav'
                    : 'Using Your Downloaded Google Maps App Offline Regions with AuraNav'}
                </h3>
                <p className="text-slate-700 dark:text-slate-300 leading-relaxed">
                  {isEs
                    ? 'Por seguridad de iOS/Android y términos de Google, los mapas offline descargados dentro de la app de Google Maps solo pueden abrirse dentro de esa app. Usa los accesos directos de abajo para enviar tu posición GPS exacta o tu punto de ruta directo a Google Maps (funciona sin Wi-Fi si ya descargaste la región en Google Maps).'
                    : 'Because iOS/Android isolate Google Maps offline downloads inside the Google Maps app, web apps cannot read those files directly. Tap any handoff link below to jump straight to your exact GPS fix or waypoint inside the native Google Maps app — where your downloaded offline Google region works with zero signal.'}
                </p>
              </div>

              <div className="space-y-2">
                <a
                  href={buildGoogleMapsHandoffUrl(ownShip.lat, ownShip.lon)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center justify-between gap-3 p-3.5 rounded-xl bg-slate-50 hover:bg-slate-100 dark:bg-navy-950 dark:hover:bg-navy-800 border border-slate-200 dark:border-navy-800 transition-colors"
                >
                  <div>
                    <p className="font-bold text-slate-900 dark:text-white">
                      <i className="fas fa-location-arrow text-cyan-600 dark:text-cyan-400 mr-2"></i>
                      {isEs ? 'Abrir Posición GPS Actual en Google Maps' : 'Open Current GPS Position in Google Maps'}
                    </p>
                    <p className="text-[11px] text-slate-600 dark:text-slate-400 font-mono mt-0.5">
                      {ownShip.lat.toFixed(5)}, {ownShip.lon.toFixed(5)}
                    </p>
                  </div>
                  <i className="fas fa-external-link-alt text-cyan-600 dark:text-cyan-400"></i>
                </a>

                {activeWaypoint && (
                  <a
                    href={buildGoogleMapsHandoffUrl(activeWaypoint.lat, activeWaypoint.lon)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center justify-between gap-3 p-3.5 rounded-xl bg-slate-50 hover:bg-slate-100 dark:bg-navy-950 dark:hover:bg-navy-800 border border-slate-200 dark:border-navy-800 transition-colors"
                  >
                    <div>
                      <p className="font-bold text-slate-900 dark:text-white">
                        <i className="fas fa-route text-fuchsia-600 dark:text-fuchsia-400 mr-2"></i>
                        {isEs
                          ? `Abrir Punto de Ruta: ${activeWaypoint.name}`
                          : `Open Active Waypoint: ${activeWaypoint.name}`}
                      </p>
                      <p className="text-[11px] text-slate-600 dark:text-slate-400 font-mono mt-0.5">
                        {activeWaypoint.lat.toFixed(5)}, {activeWaypoint.lon.toFixed(5)}
                      </p>
                    </div>
                    <i className="fas fa-external-link-alt text-fuchsia-600 dark:text-fuchsia-400"></i>
                  </a>
                )}

                <a
                  href={buildGoogleMapsHandoffUrl(
                    (currentViewBounds.north + currentViewBounds.south) / 2,
                    (currentViewBounds.east + currentViewBounds.west) / 2
                  )}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center justify-between gap-3 p-3.5 rounded-xl bg-slate-50 hover:bg-slate-100 dark:bg-navy-950 dark:hover:bg-navy-800 border border-slate-200 dark:border-navy-800 transition-colors"
                >
                  <div>
                    <p className="font-bold text-slate-900 dark:text-white">
                      <i className="fas fa-crosshairs text-amber-600 dark:text-amber-400 mr-2"></i>
                      {isEs ? 'Abrir Centro del Mapa Actual en Google Maps' : 'Open Current Map Center in Google Maps'}
                    </p>
                    <p className="text-[11px] text-slate-600 dark:text-slate-400 font-mono mt-0.5">
                      {((currentViewBounds.north + currentViewBounds.south) / 2).toFixed(5)},{' '}
                      {((currentViewBounds.east + currentViewBounds.west) / 2).toFixed(5)}
                    </p>
                  </div>
                  <i className="fas fa-external-link-alt text-amber-600 dark:text-amber-400"></i>
                </a>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <footer className="px-5 py-3 bg-slate-50 dark:bg-navy-950 border-t border-slate-200 dark:border-navy-800 flex items-center justify-between gap-2 text-[11px] text-slate-600 dark:text-slate-400 shrink-0">
          <span>
            {isEs
              ? 'Mosaicos: © Esri · OpenSeaMap (guardados localmente en tu navegador)'
              : 'Map tiles: © Esri · OpenSeaMap (stored locally on your device)'}
          </span>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-xs font-bold text-white"
          >
            {isEs ? 'Listo' : 'Done'}
          </button>
        </footer>
      </div>
    </div>
  );
};

export default OfflineMapsModal;
