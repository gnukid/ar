import React, { useContext, useState, useRef, useEffect, useMemo, useCallback } from 'react';
import DataPanel from './DataPanel';
import { NavigationContext } from '../App';
import MapLayers from './MapLayers';
import MarineGoogleMap, { GoogleMapTypeId } from './MarineGoogleMap';
import OfflineTileCanvas from './OfflineTileCanvas';
import OfflineMapsModal from './OfflineMapsModal';
import { AisTarget, Waypoint, WeatherData } from '../types';
import { BAJA_PROTECTED_AREAS, OBSERVATION_CATEGORIES } from '../data/bajaSurData';
import {
  CustomMapOverlayRecord,
  GeoBounds,
  buildGoogleMapsHandoffUrl,
  computeFitZoomForBounds,
  getAllCustomMapOverlays,
  getAllOfflineRegions,
  latLonToWorldPx,
  worldPxToLatLon,
} from '../services/offlineMapStore';
import { formatCoordinates, formatDistanceFromNm } from '../utils/unitFormat';

// --- HELPER FUNCTIONS ---
const haversineDistanceNM = (lat1: number, lon1: number, lat2: number, lon2: number) => {
  const R = 3440.065;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
};

const calculateBearing = (lat1: number, lon1: number, lat2: number, lon2: number) => {
  const φ1 = (lat1 * Math.PI) / 180;
  const φ2 = (lat2 * Math.PI) / 180;
  const λ1 = (lon1 * Math.PI) / 180;
  const λ2 = (lon2 * Math.PI) / 180;
  const y = Math.sin(λ2 - λ1) * Math.cos(φ2);
  const x = Math.cos(φ1) * Math.sin(φ2) - Math.sin(φ1) * Math.cos(φ2) * Math.cos(λ2 - λ1);
  const θ = Math.atan2(y, x);
  return ((θ * 180) / Math.PI + 360) % 360;
};

const ContextMenu: React.FC<{
  x: number;
  y: number;
  isEs: boolean;
  onAddWaypoint: () => void;
  onMarkPointHere: () => void;
  onLogSightingHere: () => void;
  onOpenScienceHere: () => void;
}> = ({ x, y, isEs, onAddWaypoint, onMarkPointHere, onLogSightingHere, onOpenScienceHere }) => (
  <div
    className="fixed z-50 bg-white dark:bg-navy-900 border border-slate-200 dark:border-navy-700 rounded-lg shadow-2xl overflow-hidden min-w-[215px]"
    style={{ top: Math.min(y, window.innerHeight - 175), left: Math.min(x, window.innerWidth - 225) }}
  >
    <button
      type="button"
      onClick={onMarkPointHere}
      className="block w-full text-left px-3.5 py-2.5 text-xs font-semibold text-slate-900 dark:text-white hover:bg-amber-500 hover:text-slate-950 transition-colors"
    >
      <i className="fas fa-pen-nib mr-2 text-amber-600 dark:text-amber-400"></i>
      {isEs ? 'Marcar Punto / Nota de Campo' : 'Mark Point / Field Note'}
    </button>
    <button
      type="button"
      onClick={onAddWaypoint}
      className="block w-full text-left px-3.5 py-2.5 text-xs font-semibold text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-navy-800 border-t border-slate-200 dark:border-navy-800 transition-colors"
    >
      <i className="fas fa-plus-circle mr-2 text-fuchsia-600 dark:text-fuchsia-400"></i>
      {isEs ? 'Agregar Punto de Ruta' : 'Add Waypoint Here'}
    </button>
    <button
      type="button"
      onClick={onLogSightingHere}
      className="block w-full text-left px-3.5 py-2.5 text-xs font-semibold text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-navy-800 border-t border-slate-200 dark:border-navy-800 transition-colors"
    >
      <i className="fas fa-binoculars mr-2 text-cyan-600 dark:text-cyan-400"></i>
      {isEs ? 'Avistamiento Rápido Aquí' : 'Quick-Mark Sighting Here'}
    </button>
    <button
      type="button"
      onClick={onOpenScienceHere}
      className="block w-full text-left px-3.5 py-2.5 text-xs font-semibold text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-navy-800 border-t border-slate-200 dark:border-navy-800 transition-colors"
    >
      <i className="fas fa-leaf mr-2 text-emerald-600 dark:text-emerald-400"></i>
      {isEs ? 'Flora y Fauna (Formulario)' : 'Flora & Fauna Quick-Fill'}
    </button>
  </div>
);

// --- SVG COMPONENTS ---
const OwnShipMarker: React.FC<{ x: number; y: number; heading: number; isLand: boolean }> =
  React.memo(({ x, y, heading, isLand }) => (
    <g transform={`translate(${x}, ${y}) rotate(${heading})`}>
      <path d="M0 -15 L 8 10 L 0 5 L -8 10 Z" fill={isLand ? '#f59e0b' : '#22d3ee'} />
    </g>
  ));

const AisTargetMarker: React.FC<{ target: AisTarget; x: number; y: number; isAlarm: boolean }> =
  React.memo(({ target, x, y, isAlarm }) => (
    <g transform={`translate(${x}, ${y})`}>
      <g transform={`rotate(${target.cog})`}>
        <path
          d="M0 -10 L 6 7 L 0 4 L -6 7 Z"
          fill="none"
          stroke={isAlarm ? '#ef4444' : '#2dd4bf'}
          strokeWidth="1.5"
        />
      </g>
    </g>
  ));

const WaypointMarker: React.FC<{ waypoint: Waypoint; x: number; y: number; index: number }> =
  React.memo(({ x, y, index }) => (
    <g transform={`translate(${x}, ${y})`}>
      <circle r="8" fill="#e879f9" fillOpacity="0.3" stroke="#e879f9" strokeWidth="1.5" />
      <text textAnchor="middle" dy="0.3em" fill="white" fontSize="10">
        {index + 1}
      </text>
    </g>
  ));

const MobMarker: React.FC<{ x: number; y: number }> = ({ x, y }) => (
  <g transform={`translate(${x}, ${y})`}>
    <circle r="16" fill="none" stroke="#ef4444" strokeWidth="3" />
    <circle r="6" fill="#ef4444" />
    <line x1="0" y1="-16" x2="0" y2="-8" stroke="#ef4444" strokeWidth="3" />
    <line x1="0" y1="8" x2="0" y2="16" stroke="#ef4444" strokeWidth="3" />
    <line x1="-16" y1="0" x2="-8" y2="0" stroke="#ef4444" strokeWidth="3" />
    <line x1="8" y1="0" x2="16" y2="0" stroke="#ef4444" strokeWidth="3" />
  </g>
);

const PinnedPointSvgMarker: React.FC<{ x: number; y: number }> = ({ x, y }) => (
  <g transform={`translate(${x}, ${y})`}>
    <circle r="10" fill="rgba(245, 158, 11, 0.25)" stroke="#f59e0b" strokeWidth="2" />
    <line x1="0" y1="0" x2="0" y2="-16" stroke="#f59e0b" strokeWidth="2.5" />
    <circle cx="0" cy="-22" r="9" fill="#f59e0b" stroke="#ffffff" strokeWidth="2" />
    <circle cx="0" cy="-22" r="3" fill="#0f172a" />
  </g>
);

// --- WEATHER OVERLAY COMPONENTS ---
const WindBarb: React.FC<{ x: number; y: number; speed: number; direction: number }> = ({
  x,
  y,
  speed,
  direction,
}) => {
  const barbLength = 20;
  const fullFeatherLength = 8;
  const halfFeatherLength = 4;

  let remainingSpeed = Math.round(speed / 5) * 5;
  const barbs = [];
  let currentPos = barbLength;

  while (remainingSpeed >= 50) {
    barbs.push(
      <path
        key={`pennant-${barbs.length}`}
        d={`M ${currentPos} 0 L ${currentPos - 5} ${fullFeatherLength} L ${currentPos} ${fullFeatherLength} Z`}
        fill="#0ea5e9"
      />
    );
    currentPos -= 7;
    remainingSpeed -= 50;
  }
  while (remainingSpeed >= 10) {
    barbs.push(
      <line
        key={`full-${barbs.length}`}
        x1={currentPos}
        y1="0"
        x2={currentPos - fullFeatherLength}
        y2={fullFeatherLength}
        stroke="#0ea5e9"
        strokeWidth="1.5"
      />
    );
    currentPos -= 4;
    remainingSpeed -= 10;
  }
  if (remainingSpeed >= 5) {
    barbs.push(
      <line
        key={`half-${barbs.length}`}
        x1={currentPos}
        y1="0"
        x2={currentPos - halfFeatherLength}
        y2={halfFeatherLength}
        stroke="#0ea5e9"
        strokeWidth="1.5"
      />
    );
  }

  return (
    <g transform={`translate(${x}, ${y}) rotate(${direction - 90})`} opacity="0.7">
      <line x1="0" y1="0" x2={barbLength} y2="0" stroke="#0ea5e9" strokeWidth="1.5" />
      {barbs}
      <circle cx="0" cy="0" r="2" fill="#0ea5e9" />
    </g>
  );
};

const CurrentArrow: React.FC<{ x: number; y: number; speed: number; direction: number }> = ({
  x,
  y,
  speed,
  direction,
}) => {
  const opacity = 0.3 + Math.min(speed / 2, 0.6);
  return (
    <g transform={`translate(${x}, ${y}) rotate(${direction - 90})`} opacity={opacity}>
      <path d="M0 -4 L15 0 L0 4 L0 2 L10 0 L0 -2 Z" fill="#7dd3fc" />
    </g>
  );
};

const WeatherOverlay: React.FC<{
  mapSize: { width: number; height: number };
  weather: WeatherData;
  showCurrent: boolean;
}> = React.memo(({ mapSize, weather, showCurrent }) => {
  const gridPoints = useMemo(() => {
    const points = [];
    const density = 200;
    for (let x = density / 2; x < mapSize.width; x += density) {
      for (let y = density / 2; y < mapSize.height; y += density) {
        points.push({ x, y });
      }
    }
    return points;
  }, [mapSize.width, mapSize.height]);

  return (
    <g className="pointer-events-none">
      {gridPoints.map((p, i) => (
        <WindBarb
          key={`wind-${i}`}
          x={p.x}
          y={p.y}
          speed={weather.windSpeed}
          direction={weather.windDirection}
        />
      ))}
      {showCurrent &&
        gridPoints.map((p, i) => (
          <CurrentArrow
            key={`curr-${i}`}
            x={p.x + 15}
            y={p.y + 15}
            speed={weather.currentSpeed}
            direction={weather.currentDirection}
          />
        ))}
    </g>
  );
});

const Dashboard: React.FC = () => {
  const navData = useContext(NavigationContext);
  const mapContainerRef = useRef<HTMLDivElement>(null);

  const [view, setView] = useState(() =>
    navData?.lastMapView
      ? {
          zoom: navData.lastMapView.zoom,
          center: { lat: navData.lastMapView.lat, lon: navData.lastMapView.lon },
        }
      : { zoom: 11, center: { lat: 24.32, lon: -110.32 } }
  );
  const [mapSize, setMapSize] = useState({ width: 0, height: 0 });
  const [isFollowing, setIsFollowing] = useState(true);
  const [contextMenu, setContextMenu] = useState<{
    x: number;
    y: number;
    lat: number;
    lon: number;
  } | null>(null);
  const [mapTypeId, setMapTypeId] = useState<GoogleMapTypeId>(
    () => navData?.lastMapView?.mapTypeId ?? 'hybrid'
  );
  const lastAppliedCloudViewRef = useRef<string>('');
  const lastWrittenViewSigRef = useRef<string>(
    navData?.lastMapView
      ? `${navData.lastMapView.lat.toFixed(3)},${navData.lastMapView.lon.toFixed(3)},${navData.lastMapView.zoom},${navData.lastMapView.mapTypeId ?? 'hybrid'}`
      : ''
  );
  const viewCenterRef = useRef(view.center);
  viewCenterRef.current = view.center;
  const prevIsLandRef = useRef<boolean>(navData?.operationMode === 'land');
  const [isMapOptionsOpen, setIsMapOptionsOpen] = useState(false);
  const [isOfflineModalOpen, setIsOfflineModalOpen] = useState(false);
  const [showOfflineSeamark, setShowOfflineSeamark] = useState(true);
  const [offlineCacheVersion, setOfflineCacheVersion] = useState(0);
  const [savedOfflineRegionsCount, setSavedOfflineRegionsCount] = useState(0);
  const [customOverlays, setCustomOverlays] = useState<CustomMapOverlayRecord[]>([]);
  const [pinnedPoint, setPinnedPoint] = useState<{ lat: number; lon: number } | null>(null);
  const [pinWaypointName, setPinWaypointName] = useState('');
  const [pinFieldNote, setPinFieldNote] = useState('');
  const [pinFeedback, setPinFeedback] = useState<string | null>(null);
  const offlineDragRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    startCenterWorldX: number;
    startCenterWorldY: number;
    zoom: number;
    moved: boolean;
  } | null>(null);
  const [isDataPanelOpen, setIsDataPanelOpen] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 768 : true
  );
  const [acknowledgedZoneIds, setAcknowledgedZoneIds] = useState<string[]>(() => {
    try {
      const saved = sessionStorage.getItem('auranav_dismissed_anp_zones');
      return saved ? (JSON.parse(saved) as string[]) : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    let cancelled = false;
    void Promise.all([getAllOfflineRegions(), getAllCustomMapOverlays()]).then(
      ([regions, overlays]) => {
        if (cancelled) return;
        setSavedOfflineRegionsCount(regions.length);
        setCustomOverlays(overlays);
      }
    );
    return () => {
      cancelled = true;
    };
  }, [offlineCacheVersion]);

  const dismissProtectedZone = useCallback((zoneId: string) => {
    setAcknowledgedZoneIds((prev) => {
      if (prev.includes(zoneId)) return prev;
      const next = [...prev, zoneId];
      try {
        sessionStorage.setItem('auranav_dismissed_anp_zones', JSON.stringify(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  }, []);

  useEffect(() => {
    const resizeObserver = new ResizeObserver((entries) => {
      if (entries.length > 0) {
        const { width, height } = entries[0].contentRect;
        setMapSize({ width, height });
      }
    });
    if (mapContainerRef.current) {
      resizeObserver.observe(mapContainerRef.current);
    }
    return () => resizeObserver.disconnect();
  }, []);

  if (!navData) {
    return (
      <div className="flex-grow flex items-center justify-center">
        <i className="fas fa-spinner fa-spin text-4xl"></i>
      </div>
    );
  }

  const {
    operationMode,
    gpsSource,
    setGpsSource,
    language,
    themeMode,
    isOnline,
    ownShip,
    aisTargets,
    activeRoute,
    mobWaypoint,
    anchorStatus,
    cancelMob,
    alarms,
    addWaypointAtCoord,
    addManualLogNote,
    visualOptions,
    setVisualOptions,
    weather,
    allSightings,
    activeProtectedZones,
    openQuickSighting,
    mapPickTarget,
    startMapPick,
    cancelMapPick,
    completeMapPick,
    openCitizenScienceAtCoord,
    activeTrack,
    startTrackRecording,
    stopTrackRecording,
    transects,
    lastMapView,
    setLastMapView,
    setActiveView,
    unitPreferences,
    syncOfflineRegionBookmarks,
  } = navData;

  const isEs = language === 'es';
  const isLand = operationMode === 'land';
  const isLight = themeMode === 'light';
  const isPointerMode = mapPickTarget !== null;

  // Apply cloud-reloaded map zoom & style whenever a new external lastMapView arrives
  useEffect(() => {
    if (!lastMapView) return;
    const sig = `${lastMapView.lat.toFixed(3)},${lastMapView.lon.toFixed(3)},${lastMapView.zoom},${lastMapView.mapTypeId ?? 'hybrid'}`;
    if (sig === lastWrittenViewSigRef.current || sig === lastAppliedCloudViewRef.current) return;
    lastAppliedCloudViewRef.current = sig;
    lastWrittenViewSigRef.current = sig;
    setView((prev) => ({
      zoom: lastMapView.zoom,
      center: isFollowing ? prev.center : { lat: lastMapView.lat, lon: lastMapView.lon },
    }));
    if (lastMapView.mapTypeId) {
      setMapTypeId(lastMapView.mapTypeId);
    }
  }, [lastMapView, isFollowing]);

  // Debounce-save last map view & map type without writing on live/simulated GPS follow ticks
  const trackedManualLat = isFollowing ? null : Number(view.center.lat.toFixed(3));
  const trackedManualLon = isFollowing ? null : Number(view.center.lon.toFixed(3));
  useEffect(() => {
    const lat = trackedManualLat ?? Number(viewCenterRef.current.lat.toFixed(3));
    const lon = trackedManualLon ?? Number(viewCenterRef.current.lon.toFixed(3));
    const sig = `${lat.toFixed(3)},${lon.toFixed(3)},${view.zoom},${mapTypeId}`;
    if (sig === lastWrittenViewSigRef.current) return;
    const timer = window.setTimeout(() => {
      lastWrittenViewSigRef.current = sig;
      setLastMapView({
        lat,
        lon,
        zoom: view.zoom,
        mapTypeId,
      });
    }, 1500);
    return () => window.clearTimeout(timer);
  }, [trackedManualLat, trackedManualLon, view.zoom, mapTypeId, setLastMapView]);

  useEffect(() => {
    if (mapPickTarget === 'quick_sighting' || mapPickTarget === 'citizen_science') {
      setPinnedPoint(null);
      setContextMenu(null);
      setIsMapOptionsOpen(false);
    }
  }, [mapPickTarget]);

  useEffect(() => {
    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.key !== 'Escape') return;
      if (mapPickTarget) {
        cancelMapPick();
      } else if (pinnedPoint) {
        setPinnedPoint(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mapPickTarget, pinnedPoint, cancelMapPick]);

  // Default map type gently only when switching Marine <-> Land (do not overwrite restored cloud mapTypeId)
  useEffect(() => {
    if (prevIsLandRef.current === isLand) return;
    prevIsLandRef.current = isLand;
    setMapTypeId(isLand ? 'terrain' : 'hybrid');
  }, [isLand]);

  useEffect(() => {
    if (isFollowing) {
      setView((v) => ({ ...v, center: { lat: ownShip.lat, lon: ownShip.lon } }));
    }
  }, [ownShip.lat, ownShip.lon, isFollowing]);

  const { latLonToScreen, screenToLatLon, metersToPixels } = useMemo(() => {
    if (mapSize.width === 0 || mapSize.height === 0) {
      return {
        latLonToScreen: () => ({ x: 0, y: 0 }),
        screenToLatLon: () => ({ lat: view.center.lat, lon: view.center.lon }),
        metersToPixels: () => 0,
      };
    }

    const centerWorld = latLonToWorldPx(view.center.lat, view.center.lon, view.zoom);
    const metersPerPixel =
      (156543.03392 * Math.cos((view.center.lat * Math.PI) / 180)) / Math.pow(2, view.zoom);

    const latLonToScreen = (lat: number, lon: number) => {
      const p = latLonToWorldPx(lat, lon, view.zoom);
      return {
        x: p.x - centerWorld.x + mapSize.width / 2,
        y: p.y - centerWorld.y + mapSize.height / 2,
      };
    };

    const screenToLatLon = (x: number, y: number) => {
      const wx = centerWorld.x + (x - mapSize.width / 2);
      const wy = centerWorld.y + (y - mapSize.height / 2);
      return worldPxToLatLon(wx, wy, view.zoom);
    };

    const metersToPixels = (meters: number) => (metersPerPixel > 0 ? meters / metersPerPixel : 0);

    return { latLonToScreen, screenToLatLon, metersToPixels };
  }, [view.zoom, view.center, mapSize]);

  const currentViewBounds = useMemo<GeoBounds>(() => {
    if (mapSize.width > 0 && mapSize.height > 0) {
      const nw = screenToLatLon(0, 0);
      const se = screenToLatLon(mapSize.width, mapSize.height);
      return {
        north: Math.max(nw.lat, se.lat),
        south: Math.min(nw.lat, se.lat),
        west: Math.min(nw.lon, se.lon),
        east: Math.max(nw.lon, se.lon),
      };
    }
    return {
      north: view.center.lat + 0.18,
      south: view.center.lat - 0.18,
      west: view.center.lon - 0.22,
      east: view.center.lon + 0.22,
    };
  }, [mapSize.width, mapSize.height, screenToLatLon, view.center.lat, view.center.lon]);

  const handleJumpToOfflineBounds = useCallback(
    (bounds: GeoBounds, zoomRange?: { minZoom?: number; maxZoom?: number }) => {
      const centerLat = (bounds.north + bounds.south) / 2;
      const centerLon = (bounds.east + bounds.west) / 2;
      const nextZoom = computeFitZoomForBounds(bounds, mapSize.width, mapSize.height, zoomRange);
      setIsFollowing(false);
      setVisualOptions((v) => ({ ...v, showMaps: false }));
      setOfflineCacheVersion((v) => v + 1);
      setView({ zoom: nextZoom, center: { lat: centerLat, lon: centerLon } });
    },
    [mapSize.width, mapSize.height, setVisualOptions]
  );

  const handleMapCenterChange = useCallback((nextCenter: { lat: number; lon: number }) => {
    setView((v) => {
      if (
        Math.abs(v.center.lat - nextCenter.lat) < 0.0002 &&
        Math.abs(v.center.lon - nextCenter.lon) < 0.0002
      ) {
        return v;
      }
      return { ...v, center: nextCenter };
    });
  }, []);

  const handleOfflinePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    const centerWorld = latLonToWorldPx(view.center.lat, view.center.lon, view.zoom);
    offlineDragRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      startCenterWorldX: centerWorld.x,
      startCenterWorldY: centerWorld.y,
      zoom: view.zoom,
      moved: false,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handleOfflinePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = offlineDragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    const dx = e.clientX - drag.startX;
    const dy = e.clientY - drag.startY;
    if (!drag.moved && Math.hypot(dx, dy) > 4) {
      drag.moved = true;
      setIsFollowing(false);
    }
    if (drag.moved) {
      const nextCenter = worldPxToLatLon(
        drag.startCenterWorldX - dx,
        drag.startCenterWorldY - dy,
        drag.zoom
      );
      setView((v) => ({ ...v, center: nextCenter }));
    }
  };

  const handleMapPointSelect = useCallback(
    (lat: number, lon: number) => {
      setContextMenu(null);
      setIsMapOptionsOpen(false);
      if (mapPickTarget === 'quick_sighting' || mapPickTarget === 'citizen_science') {
        completeMapPick(lat, lon);
        return;
      }
      setPinnedPoint({ lat, lon });
      setPinWaypointName('');
      setPinFieldNote('');
      setPinFeedback(null);
      completeMapPick(lat, lon);
    },
    [mapPickTarget, completeMapPick]
  );

  const handleOfflinePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = offlineDragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    offlineDragRef.current = null;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    if (!drag.moved && isPointerMode && mapContainerRef.current) {
      const rect = mapContainerRef.current.getBoundingClientRect();
      const { lat, lon } = screenToLatLon(e.clientX - rect.left, e.clientY - rect.top);
      handleMapPointSelect(lat, lon);
    }
  };

  const handleOfflineWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if (Math.abs(e.deltaY) < 4) return;
    setView((v) => ({
      ...v,
      zoom: Math.max(5, Math.min(18, v.zoom + (e.deltaY < 0 ? 1 : -1))),
    }));
  };

  const cpaAlarmTargetIds = useMemo(
    () => new Set(alarms.filter((a) => a.type === 'cpa' && !a.acknowledged).map((a) => a.targetId)),
    [alarms]
  );

  let mobInfo = null;
  if (mobWaypoint) {
    mobInfo = {
      range: haversineDistanceNM(ownShip.lat, ownShip.lon, mobWaypoint.lat, mobWaypoint.lon),
      bearing: calculateBearing(ownShip.lat, ownShip.lon, mobWaypoint.lat, mobWaypoint.lon),
    };
  }

  const handleContextMenu = (e: React.MouseEvent<HTMLDivElement>) => {
    if (visualOptions.showMaps) return;
    e.preventDefault();
    const rect = mapContainerRef.current!.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const { lat, lon } = screenToLatLon(x, y);
    setContextMenu({ x: e.clientX, y: e.clientY, lat, lon });
  };

  const handleRightClickGoogleMap = (x: number, y: number, lat: number, lon: number) => {
    setContextMenu({ x, y, lat, lon });
  };

  const handleAddWaypoint = () => {
    if (contextMenu) {
      addWaypointAtCoord(contextMenu.lat, contextMenu.lon);
    }
    setContextMenu(null);
  };

  const handleMarkPointAtMenu = () => {
    if (contextMenu) {
      setPinnedPoint({ lat: contextMenu.lat, lon: contextMenu.lon });
      setPinWaypointName('');
      setPinFieldNote('');
      setPinFeedback(null);
    }
    setContextMenu(null);
  };

  const handleLogSightingAtMenu = () => {
    if (contextMenu) {
      openQuickSighting({ lat: contextMenu.lat, lon: contextMenu.lon });
    }
    setContextMenu(null);
  };

  const handleOpenScienceAtMenu = () => {
    if (contextMenu) {
      openCitizenScienceAtCoord({ lat: contextMenu.lat, lon: contextMenu.lon });
    }
    setContextMenu(null);
  };

  const handlePinAddWaypoint = (e: React.FormEvent) => {
    e.preventDefault();
    if (!pinnedPoint) return;
    addWaypointAtCoord(pinnedPoint.lat, pinnedPoint.lon, pinWaypointName.trim() || undefined);
    setPinWaypointName('');
    setPinFeedback(isEs ? 'Punto de ruta agregado al trayecto.' : 'Waypoint added to active route.');
  };

  const handlePinAddFieldNote = (e: React.FormEvent) => {
    e.preventDefault();
    if (!pinnedPoint || !pinFieldNote.trim()) return;
    addManualLogNote(pinFieldNote.trim(), { lat: pinnedPoint.lat, lon: pinnedPoint.lon });
    setPinFieldNote('');
    setPinFeedback(
      isEs
        ? 'Nota de campo guardada en la Bitácora con este GPS.'
        : 'Field note saved to Expedition Log at this GPS.'
    );
  };

  const handleZoom = (direction: 'in' | 'out') => {
    setView((v) => ({
      ...v,
      zoom: Math.max(5, Math.min(18, v.zoom + (direction === 'in' ? 1 : -1))),
    }));
  };

  const handleMapZoomChange = (nextZoom: number) => {
    const clamped = Math.max(5, Math.min(18, nextZoom));
    setView((v) => (v.zoom === clamped ? v : { ...v, zoom: clamped }));
  };

  const ownShipPos = latLonToScreen(ownShip.lat, ownShip.lon);
  const fixAgeSec = Math.max(0, Math.round((Date.now() - ownShip.lastFixTimestamp) / 1000));

  return (
    <div className="flex-grow flex flex-col md:flex-row h-full overflow-hidden">
      <div
        className="flex-grow relative bg-slate-100 dark:bg-navy-950 min-h-[280px]"
        onContextMenu={handleContextMenu}
        onClick={() => {
          setContextMenu(null);
          setIsMapOptionsOpen(false);
        }}
      >
        <div ref={mapContainerRef} className="w-full h-full bg-white dark:bg-navy-950 overflow-hidden relative">
          {visualOptions.showMaps ? (
            <>
              <MarineGoogleMap
                operationMode={operationMode}
                language={language}
                ownShip={ownShip}
                aisTargets={aisTargets}
                activeRoute={activeRoute}
                mobWaypoint={mobWaypoint}
                anchorStatus={anchorStatus}
                cpaAlarmTargetIds={cpaAlarmTargetIds}
                sightings={allSightings}
                protectedAreas={BAJA_PROTECTED_AREAS}
                activeTrack={activeTrack}
                transects={transects}
                visualOptions={visualOptions}
                isFollowing={isFollowing}
                onUserPan={() => setIsFollowing(false)}
                zoom={view.zoom}
                onZoomChange={handleMapZoomChange}
                onCenterChange={handleMapCenterChange}
                mapTypeId={mapTypeId}
                onRightClickMap={handleRightClickGoogleMap}
                onMapClick={() => {
                  setContextMenu(null);
                  setIsMapOptionsOpen(false);
                }}
                isPointerMode={isPointerMode}
                pinnedPoint={pinnedPoint}
                onMapPointSelect={handleMapPointSelect}
              />
              {visualOptions.showWeatherOverlay && mapSize.width > 0 && (
                <svg
                  width={mapSize.width}
                  height={mapSize.height}
                  className="absolute inset-0 pointer-events-none z-10"
                >
                  <WeatherOverlay
                    mapSize={mapSize}
                    weather={weather}
                    showCurrent={operationMode === 'marine'}
                  />
                </svg>
              )}
            </>
          ) : (
            mapSize.width > 0 && (
              <div
                className={`w-full h-full relative select-none touch-none ${
                  isPointerMode ? 'cursor-crosshair' : 'cursor-grab active:cursor-grabbing'
                }`}
                onPointerDown={handleOfflinePointerDown}
                onPointerMove={handleOfflinePointerMove}
                onPointerUp={handleOfflinePointerUp}
                onPointerCancel={handleOfflinePointerUp}
                onWheel={handleOfflineWheel}
              >
                <OfflineTileCanvas
                  view={view}
                  mapSize={mapSize}
                  showSeamark={showOfflineSeamark}
                  customOverlays={customOverlays}
                  cacheVersion={offlineCacheVersion}
                  isEs={isEs}
                  onOpenOfflineManager={() => setIsOfflineModalOpen(true)}
                />
                <svg
                  width={mapSize.width}
                  height={mapSize.height}
                  className="relative z-10 pointer-events-none"
                >
                  <MapLayers view={view} mapSize={mapSize} latLonToScreen={latLonToScreen} />
                {visualOptions.showWeatherOverlay && (
                  <WeatherOverlay
                    mapSize={mapSize}
                    weather={weather}
                    showCurrent={operationMode === 'marine'}
                  />
                )}

                {/* CONANP Protected Area Circles on Offline Chart */}
                {visualOptions.showProtectedAreas &&
                  BAJA_PROTECTED_AREAS.map((zone) => {
                    const c = latLonToScreen(zone.lat, zone.lon);
                    const r = metersToPixels(zone.radiusMeters);
                    return (
                      <g key={zone.id}>
                        <circle
                          cx={c.x}
                          cy={c.y}
                          r={r}
                          fill="rgba(16, 185, 129, 0.1)"
                          stroke="#10b981"
                          strokeWidth="1.5"
                          strokeDasharray="6 4"
                        />
                        <text
                          x={c.x}
                          y={c.y}
                          textAnchor="middle"
                          fill={isLight ? '#047857' : '#6ee7b7'}
                          fontSize="10"
                          fontWeight="600"
                        >
                          {isEs ? zone.nameEs : zone.nameEn}
                        </text>
                      </g>
                    );
                  })}

                {/* Anchor Circle */}
                {anchorStatus.active && !isLand && (
                  <circle
                    cx={latLonToScreen(anchorStatus.lat, anchorStatus.lon).x}
                    cy={latLonToScreen(anchorStatus.lat, anchorStatus.lon).y}
                    r={metersToPixels(anchorStatus.radius)}
                    fill="rgba(14, 165, 233, 0.12)"
                    stroke="#0ea5e9"
                    strokeWidth="1.5"
                    strokeDasharray="4 4"
                  />
                )}

                {/* Breadcrumb Track */}
                {visualOptions.showTrack && activeTrack && activeTrack.points.length > 1 && (
                  <path
                    d={`M ${activeTrack.points
                      .map((p) => {
                        const pos = latLonToScreen(p.lat, p.lon);
                        return `${pos.x} ${pos.y}`;
                      })
                      .join(' L ')}`}
                    fill="none"
                    stroke="#38bdf8"
                    strokeWidth="2.5"
                  />
                )}

                {/* Survey Transects */}
                {visualOptions.showTransects &&
                  transects.map((tr) =>
                    tr.stations.length > 1 ? (
                      <path
                        key={tr.id}
                        d={`M ${tr.stations
                          .map((st) => {
                            const pos = latLonToScreen(st.lat, st.lon);
                            return `${pos.x} ${pos.y}`;
                          })
                          .join(' L ')}`}
                        fill="none"
                        stroke="#facc15"
                        strokeWidth="1.5"
                        strokeDasharray="4 3"
                      />
                    ) : null
                  )}

                {/* Route Polyline */}
                {activeRoute && activeRoute.waypoints.length > 1 && (
                  <path
                    d={`M ${activeRoute.waypoints
                      .map((wp) => {
                        const pos = latLonToScreen(wp.lat, wp.lon);
                        return `${pos.x} ${pos.y}`;
                      })
                      .join(' L ')}`}
                    fill="none"
                    stroke="#e879f9"
                    strokeWidth="2"
                    strokeOpacity="0.85"
                  />
                )}

                {activeRoute?.waypoints.map((wp, i) => (
                  <WaypointMarker
                    key={wp.id}
                    waypoint={wp}
                    x={latLonToScreen(wp.lat, wp.lon).x}
                    y={latLonToScreen(wp.lat, wp.lon).y}
                    index={i}
                  />
                ))}

                {/* Sightings Pins on Offline Chart */}
                {visualOptions.showSightings &&
                  allSightings
                    .filter((s) => s.lat !== null && s.lon !== null)
                    .map((s) => {
                      const pos = latLonToScreen(s.lat!, s.lon!);
                      const cat = OBSERVATION_CATEGORIES.find((c) => c.id === s.category);
                      return (
                        <g key={s.id} transform={`translate(${pos.x}, ${pos.y})`}>
                          <circle
                            r="6"
                            fill={cat?.color ?? '#22d3ee'}
                            stroke="#030712"
                            strokeWidth="1.5"
                          />
                        </g>
                      );
                    })}

                {/* AIS Targets */}
                {!isLand &&
                  aisTargets.map((target) => (
                    <AisTargetMarker
                      key={target.id}
                      target={target}
                      x={latLonToScreen(target.lat, target.lon).x}
                      y={latLonToScreen(target.lat, target.lon).y}
                      isAlarm={cpaAlarmTargetIds.has(target.id)}
                    />
                  ))}

                {mobWaypoint && !isLand && (
                  <MobMarker
                    x={latLonToScreen(mobWaypoint.lat, mobWaypoint.lon).x}
                    y={latLonToScreen(mobWaypoint.lat, mobWaypoint.lon).y}
                  />
                )}

                {pinnedPoint && (
                  <PinnedPointSvgMarker
                    x={latLonToScreen(pinnedPoint.lat, pinnedPoint.lon).x}
                    y={latLonToScreen(pinnedPoint.lat, pinnedPoint.lon).y}
                  />
                )}

                <OwnShipMarker
                  x={ownShipPos.x}
                  y={ownShipPos.y}
                  heading={ownShip.heading}
                  isLand={isLand}
                />
                </svg>
              </div>
            )
          )}
        </div>

        {/* Active Map Pointer / Coordinate Picker Banner */}
        {isPointerMode && (
          <div
            onClick={(e) => e.stopPropagation()}
            className="absolute top-3 left-1/2 -translate-x-1/2 z-30 max-w-[calc(100%-24px)] bg-white/95 dark:bg-navy-950/95 backdrop-blur-md border border-amber-400 dark:border-amber-400/70 rounded-lg shadow-2xl px-3 py-2 flex items-center gap-2.5 text-xs text-slate-900 dark:text-slate-100"
          >
            <i
              className={`fas shrink-0 ${
                mapPickTarget === 'quick_sighting'
                  ? 'fa-binoculars text-cyan-600 dark:text-cyan-400'
                  : mapPickTarget === 'citizen_science'
                    ? 'fa-leaf text-emerald-600 dark:text-emerald-400'
                    : 'fa-pen-nib text-amber-600 dark:text-amber-400'
              }`}
            ></i>
            <span className="font-semibold leading-snug">
              {mapPickTarget === 'quick_sighting'
                ? isEs
                  ? 'Toca el mapa para asignar GPS al Avistamiento Rápido'
                  : 'Click or tap the map to set GPS for Quick-Mark Sighting'
                : mapPickTarget === 'citizen_science'
                  ? isEs
                    ? 'Toca el mapa para asignar GPS al formulario de Flora y Fauna'
                    : 'Click or tap the map to set GPS for Flora & Fauna form'
                  : isEs
                    ? 'Toca cualquier punto del mapa para fijar un marcador'
                    : 'Click or tap anywhere on the map to drop a point'}
            </span>
            <button
              type="button"
              onClick={cancelMapPick}
              className="px-2 py-1 rounded bg-slate-100 hover:bg-slate-200 dark:bg-navy-800 dark:hover:bg-navy-700 border border-slate-300 dark:border-navy-700 text-[11px] font-semibold text-slate-700 dark:text-slate-200 shrink-0"
            >
              {isEs ? 'Cancelar' : 'Cancel'}
            </button>
          </div>
        )}

        {/* Top-Left: Compact GPS Fix HUD & Active Protected Area Alert */}
        <div className="absolute top-2.5 sm:top-3 left-2.5 sm:left-3 z-20 flex flex-col gap-2 max-w-[calc(100%-108px)] sm:max-w-[320px] pointer-events-none">
          <div className="pointer-events-auto bg-white/95 dark:bg-navy-950/90 backdrop-blur-md border border-slate-300 dark:border-navy-700 rounded-lg px-2.5 sm:px-3 py-1.5 sm:py-2 text-[11px] sm:text-xs shadow-lg">
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono text-cyan-800 dark:text-cyan-300 font-semibold tabular-nums">
                {formatCoordinates(ownShip.lat, ownShip.lon, unitPreferences.coordFormat)}
              </span>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setGpsSource((prev) => (prev === 'live' ? 'simulation' : 'live'));
                }}
                className={`px-2 py-0.5 rounded text-[10px] font-semibold uppercase tracking-wide border transition-colors ${
                  gpsSource === 'live'
                    ? 'bg-emerald-50 dark:bg-emerald-950/90 border-emerald-400 dark:border-emerald-500/60 text-emerald-800 dark:text-emerald-300'
                    : 'bg-amber-50 dark:bg-navy-900 border-amber-300 dark:border-navy-700 text-amber-800 dark:text-amber-300'
                }`}
                title="Switch between Live Device GPS and Demo Simulation"
              >
                {gpsSource === 'live'
                  ? isEs
                    ? 'GPS Real'
                    : 'Live GPS'
                  : isEs
                    ? 'Simulación'
                    : 'Demo Sim'}
              </button>
            </div>
            <p className="text-[11px] text-slate-600 dark:text-slate-400 font-mono mt-0.5 tabular-nums">
              WGS-84 ·{' '}
              {ownShip.accuracy != null
                ? `±${Math.round(ownShip.accuracy)}m`
                : isEs
                  ? 'Ruta demo'
                  : 'Sim fix'}{' '}
              · {fixAgeSec}s
            </p>
            {ownShip.gpsError && gpsSource === 'live' && (
              <p className="text-[11px] text-amber-700 dark:text-amber-300 mt-1 leading-tight">{ownShip.gpsError}</p>
            )}
          </div>

          {/* Active CONANP Protected Area / NOM-131 Ribbon (Dismisses completely on tap) */}
          {activeProtectedZones.length > 0 && (() => {
            const activeZone = activeProtectedZones[0];
            if (acknowledgedZoneIds.includes(activeZone.id)) {
              return null;
            }
            const zoneName = isEs ? activeZone.nameEs : activeZone.nameEn;
            const zoneRules = isEs ? activeZone.rulesEs : activeZone.rulesEn;

            return (
              <div
                role="button"
                tabIndex={0}
                onClick={(e) => {
                  e.stopPropagation();
                  dismissProtectedZone(activeZone.id);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    e.stopPropagation();
                    dismissProtectedZone(activeZone.id);
                  }
                }}
                className="pointer-events-auto cursor-pointer bg-emerald-50/95 dark:bg-emerald-950/95 backdrop-blur-md border border-emerald-400 dark:border-emerald-500/60 rounded-lg px-3 py-2.5 text-xs shadow-xl active:opacity-80"
              >
                <div className="flex items-start justify-between gap-2">
                  <p className="font-bold text-emerald-900 dark:text-emerald-200 flex items-center gap-1.5 leading-snug">
                    <i className="fas fa-shield-alt text-emerald-600 dark:text-emerald-400 shrink-0"></i>
                    <span>{zoneName}</span>
                  </p>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      dismissProtectedZone(activeZone.id);
                    }}
                    aria-label={isEs ? 'Cerrar aviso de área protegida' : 'Dismiss protected area alert'}
                    className="text-emerald-700 hover:text-emerald-950 dark:text-emerald-300/80 dark:hover:text-white p-1 -mt-1 -mr-1 rounded transition-colors shrink-0"
                  >
                    <i className="fas fa-times"></i>
                  </button>
                </div>
                <p className="text-[11px] text-emerald-900/90 dark:text-emerald-100/90 mt-1 leading-snug">{zoneRules}</p>
                <div className="mt-2 flex items-center justify-between gap-2">
                  <span className="text-[10px] text-emerald-700 dark:text-emerald-300/80">
                    {isEs ? 'Toca para cerrar' : 'Tap anywhere to dismiss'}
                  </span>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      dismissProtectedZone(activeZone.id);
                    }}
                    className="px-3 py-1 rounded-md bg-emerald-600 hover:bg-emerald-500 active:bg-emerald-700 text-white text-xs font-semibold shadow-sm transition-colors flex items-center gap-1.5"
                  >
                    <i className="fas fa-check text-[11px]"></i>
                    <span>{isEs ? 'Entendido' : 'Acknowledge'}</span>
                  </button>
                </div>
              </div>
            );
          })()}

          {mobWaypoint && mobInfo && !isLand && (
            <div className="pointer-events-auto bg-red-700/95 text-white p-3 rounded-lg shadow-lg border border-red-400">
              <div className="flex justify-between items-center mb-1">
                <h3 className="font-bold text-sm">
                  <i className="fas fa-life-ring mr-1.5"></i>MAN OVERBOARD
                </h3>
                <button type="button" onClick={cancelMob} className="text-lg font-bold px-1">
                  &times;
                </button>
              </div>
              <p className="font-mono text-center tabular-nums">
                <span className="text-xl font-bold">
                  {formatDistanceFromNm(mobInfo.range, unitPreferences.distanceUnit, 2)}
                </span>{' '}
                · <span className="text-xl font-bold">{mobInfo.bearing.toFixed(0)}</span>°
              </p>
            </div>
          )}
        </div>

        {/* Top-Right: Collapsible Map Options & Telemetry Panel Toggles */}
        <div
          className="absolute top-3 right-3 z-20 flex flex-col items-end gap-2"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setIsMapOptionsOpen((open) => !open)}
              aria-expanded={isMapOptionsOpen}
              aria-label={isEs ? 'Opciones de mapa' : 'Map options'}
              title={isEs ? 'Mostrar / ocultar opciones de mapa' : 'Show / hide map options'}
              className={`h-10 px-3 rounded-lg text-xs font-semibold border shadow-lg backdrop-blur-md transition-colors flex items-center gap-1.5 ${
                isMapOptionsOpen
                  ? 'bg-cyan-600 border-cyan-500 text-white'
                  : 'bg-white/95 dark:bg-navy-950/90 border-slate-300 dark:border-navy-700 text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-navy-800'
              }`}
            >
              <i className={`fas ${isMapOptionsOpen ? 'fa-times' : 'fa-layer-group'}`}></i>
              <span className="hidden sm:inline">
                {isEs ? 'Opciones Mapa' : 'Map Options'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setIsDataPanelOpen((open) => !open)}
              aria-expanded={isDataPanelOpen}
              aria-label={isEs ? 'Panel de instrumentos' : 'Telemetry panel'}
              title={
                isDataPanelOpen
                  ? isEs
                    ? 'Ocultar panel de instrumentos'
                    : 'Hide telemetry panel'
                  : isEs
                    ? 'Mostrar panel de instrumentos'
                    : 'Show telemetry panel'
              }
              className={`h-10 px-3 rounded-lg text-xs font-semibold border shadow-lg backdrop-blur-md transition-colors flex items-center gap-1.5 ${
                isDataPanelOpen
                  ? 'bg-cyan-50/95 dark:bg-navy-800/95 border-cyan-500/70 text-cyan-800 dark:text-cyan-300'
                  : 'bg-white/95 dark:bg-navy-950/90 border-slate-300 dark:border-navy-700 text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-navy-800'
              }`}
            >
              <i className={`fas ${isDataPanelOpen ? 'fa-chevron-right' : 'fa-sliders-h'}`}></i>
              <span className="hidden sm:inline">
                {isEs ? 'Datos' : 'Data'}
              </span>
            </button>
          </div>

          {isMapOptionsOpen && (
            <div className="w-[240px] max-w-[calc(100vw-76px)] max-h-[72dvh] overflow-y-auto bg-white/98 dark:bg-navy-950/95 backdrop-blur-md border border-slate-300 dark:border-navy-700 rounded-xl p-3 shadow-2xl text-xs space-y-3">
              <div className="flex items-center justify-between border-b border-slate-200 dark:border-navy-800 pb-2">
                <span className="font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                  <i className="fas fa-map text-cyan-600 dark:text-cyan-400"></i>
                  {isEs ? 'Opciones del Mapa' : 'Map Options'}
                </span>
                <button
                  type="button"
                  onClick={() => setIsMapOptionsOpen(false)}
                  className="text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white p-1 -mr-1"
                  aria-label={isEs ? 'Cerrar' : 'Close'}
                >
                  <i className="fas fa-times"></i>
                </button>
              </div>

              {/* Base Map Source */}
              <div className="space-y-1.5">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  {isEs ? 'Mapa Base' : 'Base Map'}
                </p>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => setVisualOptions((v) => ({ ...v, showMaps: true }))}
                    className={`px-2.5 py-1.5 rounded-md font-semibold border transition-colors ${
                      visualOptions.showMaps
                        ? 'bg-cyan-600 border-cyan-500 text-white'
                        : 'bg-slate-100 dark:bg-navy-900 border-slate-300 dark:border-navy-700 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-navy-800'
                    }`}
                  >
                    {isEs ? 'Google Maps' : 'Google Maps'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setVisualOptions((v) => ({ ...v, showMaps: false }))}
                    className={`px-2.5 py-1.5 rounded-md font-semibold border transition-colors ${
                      !visualOptions.showMaps
                        ? 'bg-cyan-600 border-cyan-500 text-white'
                        : 'bg-slate-100 dark:bg-navy-900 border-slate-300 dark:border-navy-700 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-navy-800'
                    }`}
                  >
                    {isEs ? 'Carta Offline' : 'Offline Chart'}
                  </button>
                </div>
              </div>

              {/* Google Map Type */}
              {visualOptions.showMaps && (
                <div className="space-y-1.5">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    {isEs ? 'Estilo de Mapa' : 'Map Style'}
                  </p>
                  <div className="grid grid-cols-2 gap-1.5">
                    {(['hybrid', 'satellite', 'terrain', 'roadmap'] as GoogleMapTypeId[]).map(
                      (type) => (
                        <button
                          key={type}
                          type="button"
                          onClick={() => setMapTypeId(type)}
                          className={`px-2.5 py-1.5 rounded-md capitalize border transition-colors ${
                            mapTypeId === type
                              ? 'bg-cyan-600 border-cyan-500 text-white font-semibold'
                              : 'bg-slate-100 dark:bg-navy-900 border-slate-300 dark:border-navy-700 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-navy-800'
                          }`}
                        >
                          {type === 'roadmap' ? (isEs ? 'Mapa' : 'Map') : type}
                        </button>
                      )
                    )}
                  </div>
                </div>
              )}

              {/* Offline Regions, Local Chart Import & Google Maps App Handoff */}
              <div className="space-y-1.5 pt-1 border-t border-slate-200 dark:border-navy-800">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  {isEs ? 'Uso en Campo / Sin Wi-Fi' : 'Field / Offline Maps'}
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setIsMapOptionsOpen(false);
                    setIsOfflineModalOpen(true);
                  }}
                  className="w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-md bg-cyan-50 hover:bg-cyan-100 dark:bg-cyan-950/70 dark:hover:bg-cyan-900/80 border border-cyan-300 dark:border-cyan-500/50 text-cyan-900 dark:text-cyan-100 font-semibold transition-colors"
                >
                  <span className="flex items-center gap-2">
                    <i className="fas fa-cloud-download-alt text-cyan-600 dark:text-cyan-400"></i>
                    <span>
                      {isEs ? 'Regiones y Cartas Offline' : 'Offline Regions & Charts'}
                    </span>
                  </span>
                  <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-white dark:bg-navy-950 border border-cyan-200 dark:border-navy-700 text-cyan-800 dark:text-cyan-300">
                    {savedOfflineRegionsCount + customOverlays.length}
                  </span>
                </button>

                {!visualOptions.showMaps && (
                  <button
                    type="button"
                    onClick={() => setShowOfflineSeamark((prev) => !prev)}
                    className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-md border transition-colors ${
                      showOfflineSeamark
                        ? 'bg-cyan-50 dark:bg-cyan-950/60 border-cyan-300 dark:border-cyan-500/50 text-cyan-900 dark:text-cyan-200'
                        : 'bg-slate-100 dark:bg-navy-900 border-slate-200 dark:border-navy-800 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                    }`}
                  >
                    <span className="flex items-center gap-2">
                      <i className="fas fa-anchor w-3.5 text-center"></i>
                      <span>{isEs ? 'Marcas OpenSeaMap' : 'OpenSeaMap Marks'}</span>
                    </span>
                    <span
                      className={`text-[10px] font-bold uppercase ${
                        showOfflineSeamark ? 'text-cyan-700 dark:text-cyan-400' : 'text-slate-500'
                      }`}
                    >
                      {showOfflineSeamark ? (isEs ? 'Sí' : 'On') : isEs ? 'No' : 'Off'}
                    </span>
                  </button>
                )}

                <a
                  href={buildGoogleMapsHandoffUrl(ownShip.lat, ownShip.lon)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-md bg-slate-100 hover:bg-slate-200 dark:bg-navy-900 dark:hover:bg-navy-800 border border-slate-300 dark:border-navy-700 text-slate-800 dark:text-slate-200 font-semibold transition-colors"
                >
                  <span className="flex items-center gap-2">
                    <i className="fas fa-map-pin text-amber-600 dark:text-amber-400 w-3.5 text-center"></i>
                    <span>
                      {isEs ? 'Abrir en App Google Maps' : 'Open in Google Maps App'}
                    </span>
                  </span>
                  <i className="fas fa-external-link-alt text-[10px] text-slate-500 dark:text-slate-400"></i>
                </a>
              </div>

              {/* Map Layers */}
              <div className="space-y-1.5">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  {isEs ? 'Capas' : 'Layers'}
                </p>
                <div className="space-y-1">
                  {(
                    [
                      {
                        key: 'showSightings',
                        label: isEs ? 'Avistamientos' : 'Sightings',
                        icon: 'fa-binoculars',
                      },
                      {
                        key: 'showProtectedAreas',
                        label: isEs ? 'Áreas Protegidas (ANP)' : 'Protected Areas',
                        icon: 'fa-shield-alt',
                      },
                      {
                        key: 'showTrack',
                        label: isEs ? 'Track GPS' : 'GPS Track',
                        icon: 'fa-route',
                      },
                      {
                        key: 'showTransects',
                        label: isEs ? 'Transectos' : 'Survey Transects',
                        icon: 'fa-project-diagram',
                      },
                      {
                        key: 'showWeatherOverlay',
                        label: isEs ? 'Viento / Clima' : 'Wind / Weather',
                        icon: 'fa-wind',
                      },
                    ] as const
                  ).map((layer) => {
                    const enabled = visualOptions[layer.key];
                    return (
                      <button
                        key={layer.key}
                        type="button"
                        onClick={() =>
                          setVisualOptions((v) => ({ ...v, [layer.key]: !v[layer.key] }))
                        }
                        className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-md border transition-colors ${
                          enabled
                            ? 'bg-cyan-50 dark:bg-cyan-950/60 border-cyan-300 dark:border-cyan-500/50 text-cyan-900 dark:text-cyan-200'
                            : 'bg-slate-100 dark:bg-navy-900 border-slate-200 dark:border-navy-800 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                        }`}
                      >
                        <span className="flex items-center gap-2">
                          <i className={`fas ${layer.icon} w-3.5 text-center`}></i>
                          <span>{layer.label}</span>
                        </span>
                        <span
                          className={`text-[10px] font-bold uppercase ${
                            enabled ? 'text-cyan-700 dark:text-cyan-400' : 'text-slate-500'
                          }`}
                        >
                          {enabled ? (isEs ? 'Sí' : 'On') : isEs ? 'No' : 'Off'}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Marked Point Action Card */}
        {pinnedPoint && (
          <div
            onClick={(e) => e.stopPropagation()}
            className="absolute bottom-14 sm:bottom-16 left-2.5 sm:left-3 z-30 w-[345px] max-w-[calc(100%-20px)] bg-white/98 dark:bg-navy-900/98 backdrop-blur-md border border-amber-400/80 dark:border-amber-500/60 rounded-xl shadow-2xl overflow-hidden text-slate-900 dark:text-slate-100"
          >
            <div className="px-3 py-2 bg-slate-50 dark:bg-navy-950 border-b border-slate-200 dark:border-navy-800 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                  <i className="fas fa-map-pin text-amber-600 dark:text-amber-400"></i>
                  <span>{isEs ? 'Punto Marcado' : 'Marked Map Point'}</span>
                </p>
                <p className="text-[11px] font-mono text-cyan-700 dark:text-cyan-300 tabular-nums">
                  WGS-84: {formatCoordinates(pinnedPoint.lat, pinnedPoint.lon, unitPreferences.coordFormat)}
                </p>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    setPinnedPoint(null);
                    startMapPick('pin');
                  }}
                  title={isEs ? 'Mover punto' : 'Reposition point'}
                  className="px-2 py-1 rounded bg-slate-100 hover:bg-slate-200 dark:bg-navy-800 dark:hover:bg-navy-700 border border-slate-300 dark:border-navy-700 text-[11px] font-semibold text-slate-700 dark:text-slate-200"
                >
                  <i className="fas fa-pen-nib mr-1 text-amber-600 dark:text-amber-400"></i>
                  {isEs ? 'Mover' : 'Move'}
                </button>
                <button
                  type="button"
                  onClick={() => setPinnedPoint(null)}
                  aria-label="Close"
                  className="text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white text-lg leading-none px-1.5"
                >
                  &times;
                </button>
              </div>
            </div>

            <div className="p-3 space-y-2.5 text-xs">
              {pinFeedback && (
                <div className="px-2.5 py-1.5 rounded-md bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-300 dark:border-emerald-500/40 text-emerald-800 dark:text-emerald-200 text-[11px] font-semibold flex items-center gap-1.5">
                  <i className="fas fa-check-circle text-emerald-600 dark:text-emerald-400 shrink-0"></i>
                  <span>{pinFeedback}</span>
                </div>
              )}

              {/* Add Waypoint */}
              <div className="space-y-1">
                <div className="flex items-center justify-between text-[11px] text-slate-600 dark:text-slate-400">
                  <span className="truncate">
                    {isEs ? 'Destino:' : 'Target:'}{' '}
                    <strong className="text-slate-800 dark:text-slate-200">
                      {activeRoute?.name || (isEs ? 'Nueva Ruta' : 'New Route')}
                    </strong>
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setPinnedPoint(null);
                      setActiveView('route');
                    }}
                    className="text-cyan-700 dark:text-cyan-300 hover:underline shrink-0 ml-2 font-semibold"
                  >
                    {isEs ? 'Viajes →' : 'Trips →'}
                  </button>
                </div>
                <form onSubmit={handlePinAddWaypoint} className="flex gap-1.5">
                  <input
                    type="text"
                    value={pinWaypointName}
                    onChange={(e) => setPinWaypointName(e.target.value)}
                    placeholder={isEs ? 'Nombre de waypoint (opcional)' : 'Waypoint name (optional)'}
                    className="flex-1 min-w-0 bg-white dark:bg-navy-950 border border-slate-300 dark:border-navy-700 rounded-md px-2.5 py-1.5 text-xs text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-slate-500 focus:outline-none focus:border-fuchsia-500"
                  />
                  <button
                    type="submit"
                    className="px-2.5 py-1.5 rounded-md bg-fuchsia-600 hover:bg-fuchsia-500 text-white font-semibold whitespace-nowrap shrink-0 transition-colors"
                  >
                    <i className="fas fa-plus-circle mr-1"></i>
                    {isEs ? 'Waypoint' : 'Add Waypoint'}
                  </button>
                </form>
              </div>

              {/* Add Field Note */}
              <form onSubmit={handlePinAddFieldNote} className="flex gap-1.5">
                <input
                  type="text"
                  value={pinFieldNote}
                  onChange={(e) => setPinFieldNote(e.target.value)}
                  placeholder={
                    isEs ? 'Nota de campo en esta posición...' : 'Field note at this position...'
                  }
                  className="flex-1 min-w-0 bg-white dark:bg-navy-950 border border-slate-300 dark:border-navy-700 rounded-md px-2.5 py-1.5 text-xs text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-slate-500 focus:outline-none focus:border-cyan-500"
                />
                <button
                  type="submit"
                  disabled={!pinFieldNote.trim()}
                  className="px-2.5 py-1.5 rounded-md bg-slate-800 hover:bg-slate-700 dark:bg-cyan-700 dark:hover:bg-cyan-600 text-white font-semibold whitespace-nowrap shrink-0 disabled:opacity-40 transition-colors"
                >
                  <i className="fas fa-sticky-note mr-1"></i>
                  {isEs ? 'Nota' : 'Field Note'}
                </button>
              </form>

              {/* Send GPS to Sighting / Citizen Science */}
              <div className="grid grid-cols-2 gap-1.5 pt-1 border-t border-slate-200 dark:border-navy-800">
                <button
                  type="button"
                  onClick={() => {
                    const target = pinnedPoint;
                    setPinnedPoint(null);
                    openQuickSighting({ lat: target.lat, lon: target.lon });
                  }}
                  className="px-2.5 py-2 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white font-bold text-[11px] flex items-center justify-center gap-1.5 transition-colors"
                >
                  <i className="fas fa-binoculars"></i>
                  <span>{isEs ? 'Avistamiento Rápido' : 'Quick-Mark Sighting'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const target = pinnedPoint;
                    setPinnedPoint(null);
                    openCitizenScienceAtCoord({ lat: target.lat, lon: target.lon });
                  }}
                  className="px-2.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-[11px] flex items-center justify-center gap-1.5 transition-colors"
                >
                  <i className="fas fa-leaf"></i>
                  <span>{isEs ? 'Flora y Fauna' : 'Flora & Fauna Form'}</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Bottom-Left: 1-Tap Quick-Mark Sighting, Pen/Point Tool & Track Recording */}
        <div className="absolute bottom-2.5 sm:bottom-3 left-2.5 sm:left-3 z-20 flex flex-wrap items-center gap-1.5 sm:gap-2 max-w-[calc(100%-60px)]">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              openQuickSighting({ lat: ownShip.lat, lon: ownShip.lon });
            }}
            className="px-2.5 sm:px-3.5 py-2 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white text-xs sm:text-sm font-bold shadow-xl border border-cyan-400/60 flex items-center gap-1.5 sm:gap-2 transition-colors"
          >
            <i className="fas fa-binoculars"></i>
            <span>{isEs ? 'Marcar Avistamiento' : 'Mark Sighting'}</span>
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              if (mapPickTarget === 'pin') {
                cancelMapPick();
              } else {
                setPinnedPoint(null);
                setContextMenu(null);
                setIsMapOptionsOpen(false);
                startMapPick('pin');
              }
            }}
            aria-pressed={mapPickTarget === 'pin'}
            title={
              isEs
                ? 'Apunta en el mapa para asignar waypoint, nota de campo o GPS de avistamiento'
                : 'Point on map to assign a waypoint, field note, or sighting GPS'
            }
            className={`px-2.5 sm:px-3 py-2 rounded-lg text-xs sm:text-sm font-bold shadow-xl border flex items-center gap-1.5 transition-colors ${
              mapPickTarget === 'pin'
                ? 'bg-amber-500 hover:bg-amber-400 border-amber-300 text-slate-950'
                : 'bg-white/95 hover:bg-slate-100 dark:bg-navy-950/90 dark:hover:bg-navy-800 border-slate-300 dark:border-navy-700 text-slate-800 dark:text-slate-100'
            }`}
          >
            <i
              className={`fas ${
                mapPickTarget === 'pin'
                  ? 'fa-times'
                  : 'fa-pen-nib text-amber-600 dark:text-amber-400'
              }`}
            ></i>
            <span>
              {mapPickTarget === 'pin'
                ? isEs
                  ? 'Cancelar Pin'
                  : 'Cancel Pin'
                : isEs
                  ? 'Marcar Punto'
                  : 'Mark Point'}
            </span>
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              if (activeTrack) {
                void stopTrackRecording();
              } else {
                startTrackRecording();
              }
            }}
            className={`px-2.5 sm:px-3 py-2 rounded-lg text-xs font-bold shadow-xl border flex items-center gap-1.5 transition-colors ${
              activeTrack
                ? 'bg-red-600 hover:bg-red-500 border-red-400 text-white'
                : 'bg-white/95 hover:bg-slate-100 dark:bg-navy-950/90 dark:hover:bg-navy-800 border-slate-300 dark:border-navy-700 text-slate-800 dark:text-slate-100'
            }`}
          >
            <i className={`fas ${activeTrack ? 'fa-stop' : 'fa-circle text-red-500 dark:text-red-400'}`}></i>
            <span>
              {activeTrack
                ? `${isEs ? 'Detener' : 'Stop'} (${activeTrack.points.length})`
                : isEs
                  ? 'Track'
                  : 'Rec Track'}
            </span>
          </button>
        </div>

        {/* Bottom-Right: Recenter & Zoom */}
        <div className="absolute bottom-2.5 sm:bottom-3 right-2.5 sm:right-3 z-10 flex flex-col space-y-1.5 sm:space-y-2">
          <button
            type="button"
            onClick={() => setIsFollowing((f) => !f)}
            className={`bg-white/95 dark:bg-navy-950/90 hover:bg-slate-100 dark:hover:bg-navy-800 border rounded-full w-9 h-9 sm:w-10 sm:h-10 flex items-center justify-center backdrop-blur-sm shadow-lg transition-colors ${
              isFollowing
                ? 'text-cyan-700 dark:text-cyan-400 border-cyan-500'
                : 'text-slate-700 dark:text-white border-slate-300 dark:border-navy-700'
            }`}
            title={isEs ? 'Centrar en posición' : 'Center on position'}
          >
            <i className="fas fa-crosshairs"></i>
          </button>
          <button
            type="button"
            onClick={() => handleZoom('in')}
            className="bg-white/95 dark:bg-navy-950/90 text-slate-800 dark:text-white hover:bg-slate-100 dark:hover:bg-navy-800 border border-slate-300 dark:border-navy-700 rounded-full w-9 h-9 sm:w-10 sm:h-10 flex items-center justify-center backdrop-blur-sm shadow-lg transition-colors"
            title="Zoom In"
          >
            <i className="fas fa-plus"></i>
          </button>
          <button
            type="button"
            onClick={() => handleZoom('out')}
            className="bg-white/95 dark:bg-navy-950/90 text-slate-800 dark:text-white hover:bg-slate-100 dark:hover:bg-navy-800 border border-slate-300 dark:border-navy-700 rounded-full w-9 h-9 sm:w-10 sm:h-10 flex items-center justify-center backdrop-blur-sm shadow-lg transition-colors"
            title="Zoom Out"
          >
            <i className="fas fa-minus"></i>
          </button>
        </div>

        {contextMenu && (
          <ContextMenu
            x={contextMenu.x}
            y={contextMenu.y}
            isEs={isEs}
            onAddWaypoint={handleAddWaypoint}
            onMarkPointAtMenu={handleMarkPointAtMenu}
            onLogSightingHere={handleLogSightingAtMenu}
            onOpenScienceHere={handleOpenScienceAtMenu}
          />
        )}
      </div>

      {/* Right Side Telemetry & Field Panel (Collapsible to maximize mobile map space) */}
      {isDataPanelOpen && (
        <div className="w-full max-h-[48vh] md:max-h-none md:w-[340px] xl:w-[370px] bg-slate-50 dark:bg-navy-900/95 border-t md:border-t-0 md:border-l border-slate-200 dark:border-navy-800 overflow-y-auto shrink-0 transition-colors">
          <DataPanel />
        </div>
      )}

      {isOfflineModalOpen && (
        <OfflineMapsModal
          isEs={isEs}
          isOnline={isOnline}
          ownShip={{ lat: ownShip.lat, lon: ownShip.lon }}
          currentViewBounds={currentViewBounds}
          currentZoom={view.zoom}
          activeWaypoint={activeRoute?.waypoints?.[0] ?? null}
          onClose={() => setIsOfflineModalOpen(false)}
          onJumpToBounds={handleJumpToOfflineBounds}
          onOfflineDataChanged={() => {
            setOfflineCacheVersion((v) => v + 1);
            void syncOfflineRegionBookmarks();
          }}
        />
      )}
    </div>
  );
};

export default Dashboard;