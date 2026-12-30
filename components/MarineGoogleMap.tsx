import React, { useEffect, useRef, useState, useCallback, useMemo } from 'react';
import {
  APIProvider,
  Map as GoogleMap,
  AdvancedMarker,
  InfoWindow,
  useMap,
  useAdvancedMarkerRef,
  useApiLoadingStatus,
  APILoadingStatus,
  type MapCameraChangedEvent,
  type MapMouseEvent,
} from '@vis.gl/react-google-maps';
import {
  AisTarget,
  AnchorStatus,
  CitizenScienceObservation,
  Language,
  OperationMode,
  OwnShipData,
  ProtectedAreaZone,
  Route,
  SurveyTransect,
  TrackRecording,
  VisualOptions,
  Waypoint,
} from '../types';
import { OBSERVATION_CATEGORIES } from '../data/bajaSurData';

export type GoogleMapTypeId = 'hybrid' | 'satellite' | 'roadmap' | 'terrain';

interface MarineGoogleMapProps {
  operationMode: OperationMode;
  language: Language;
  ownShip: OwnShipData;
  aisTargets: AisTarget[];
  activeRoute: Route | null;
  mobWaypoint: { lat: number; lon: number } | null;
  anchorStatus: AnchorStatus;
  cpaAlarmTargetIds: Set<string | undefined>;
  sightings: CitizenScienceObservation[];
  protectedAreas: ProtectedAreaZone[];
  activeTrack: TrackRecording | null;
  transects: SurveyTransect[];
  visualOptions: VisualOptions;
  isFollowing: boolean;
  onUserPan: () => void;
  zoom: number;
  onZoomChange: (zoom: number) => void;
  onCenterChange?: (center: { lat: number; lon: number }) => void;
  mapTypeId: GoogleMapTypeId;
  onRightClickMap: (x: number, y: number, lat: number, lon: number) => void;
  onMapClick: () => void;
  isPointerMode?: boolean;
  pinnedPoint?: { lat: number; lon: number } | null;
  onMapPointSelect?: (lat: number, lon: number) => void;
}

const BUILD_TIME_GOOGLE_MAPS_API_KEY =
  (import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined)?.trim() || '';

const OwnShipAdvancedMarker: React.FC<{
  ownShip: OwnShipData;
  operationMode: OperationMode;
}> = ({ ownShip, operationMode }) => {
  const [markerRef, marker] = useAdvancedMarkerRef();
  const [open, setOpen] = useState(false);

  const isLand = operationMode === 'land';
  const speedDisplay = isLand
    ? `${(ownShip.sog * 1.852).toFixed(1)} km/h`
    : `${ownShip.sog.toFixed(1)} kn`;

  return (
    <>
      <AdvancedMarker
        ref={markerRef}
        position={{ lat: ownShip.lat, lng: ownShip.lon }}
        title={isLand ? 'Field Vehicle' : 'Own Vessel'}
        zIndex={100}
        onClick={() => setOpen(true)}
      >
        <div
          className="cursor-pointer drop-shadow-[0_0_6px_rgba(34,211,238,0.85)]"
          style={{ transform: `rotate(${ownShip.heading}deg)` }}
        >
          {isLand ? (
            <svg width="28" height="30" viewBox="-14 -15 28 30">
              <path
                d="M0 -13 L 10 9 L 0 4 L -10 9 Z"
                fill="#f59e0b"
                stroke="#451a03"
                strokeWidth="1.8"
              />
            </svg>
          ) : (
            <svg width="28" height="32" viewBox="-12 -18 24 32">
              <path
                d="M0 -15 L 8 10 L 0 5 L -8 10 Z"
                fill="#22d3ee"
                stroke="#083344"
                strokeWidth="1.5"
              />
            </svg>
          )}
        </div>
      </AdvancedMarker>
      {open && marker && (
        <InfoWindow anchor={marker} onCloseClick={() => setOpen(false)}>
          <div className="text-gray-900 text-xs space-y-1 min-w-[165px]">
            <p className="font-bold text-sm text-cyan-900">
              {isLand ? 'Field Vehicle' : 'Own Vessel'}
            </p>
            <p className="font-mono">
              Speed: {speedDisplay} · HDG: {ownShip.heading.toFixed(0)}°
            </p>
            {isLand ? (
              <p className="font-mono">
                Elev: {ownShip.altitude != null ? `${ownShip.altitude.toFixed(0)} m` : '—'}
              </p>
            ) : (
              <p className="font-mono">Depth: {ownShip.depth.toFixed(1)} m</p>
            )}
            <p className="font-mono text-[11px] text-gray-600">
              {ownShip.lat.toFixed(5)}, {ownShip.lon.toFixed(5)}
            </p>
          </div>
        </InfoWindow>
      )}
    </>
  );
};

const AisTargetAdvancedMarker: React.FC<{ target: AisTarget; isAlarm: boolean }> = ({
  target,
  isAlarm,
}) => {
  const [markerRef, marker] = useAdvancedMarkerRef();
  const [open, setOpen] = useState(false);

  return (
    <>
      <AdvancedMarker
        ref={markerRef}
        position={{ lat: target.lat, lng: target.lon }}
        title={target.name}
        zIndex={isAlarm ? 90 : 70}
        onClick={() => setOpen(true)}
      >
        <div className="relative flex items-center justify-center cursor-pointer">
          <div style={{ transform: `rotate(${target.cog}deg)` }}>
            <svg width="22" height="24" viewBox="-10 -12 20 22">
              <path
                d="M0 -10 L 6 7 L 0 4 L -6 7 Z"
                fill={isAlarm ? 'rgba(239,68,68,0.45)' : 'rgba(45,212,191,0.35)'}
                stroke={isAlarm ? '#ef4444' : '#2dd4bf'}
                strokeWidth="2"
              />
            </svg>
          </div>
        </div>
      </AdvancedMarker>
      {open && marker && (
        <InfoWindow anchor={marker} onCloseClick={() => setOpen(false)}>
          <div className="text-gray-900 text-xs space-y-1 min-w-[160px]">
            <p className={`font-bold text-sm ${isAlarm ? 'text-red-600' : 'text-teal-700'}`}>
              {target.name}
            </p>
            <p className="font-mono">
              SOG: {target.sog.toFixed(1)} kn · COG: {target.cog.toFixed(0)}°
            </p>
            <p className="font-mono">
              CPA:{' '}
              <span className={isAlarm ? 'font-bold text-red-600' : ''}>
                {target.cpa.toFixed(2)} NM
              </span>{' '}
              · TCPA: {target.tcpa.toFixed(0)} min
            </p>
          </div>
        </InfoWindow>
      )}
    </>
  );
};

const WaypointAdvancedMarker: React.FC<{ waypoint: Waypoint; index: number }> = ({
  waypoint,
  index,
}) => {
  const [markerRef, marker] = useAdvancedMarkerRef();
  const [open, setOpen] = useState(false);

  return (
    <>
      <AdvancedMarker
        ref={markerRef}
        position={{ lat: waypoint.lat, lng: waypoint.lon }}
        title={waypoint.name}
        zIndex={60}
        onClick={() => setOpen(true)}
      >
        <div className="w-6 h-6 rounded-full bg-fuchsia-600/85 border-2 border-fuchsia-200 text-white text-[11px] font-bold flex items-center justify-center shadow-md cursor-pointer">
          {index + 1}
        </div>
      </AdvancedMarker>
      {open && marker && (
        <InfoWindow anchor={marker} onCloseClick={() => setOpen(false)}>
          <div className="text-gray-900 text-xs space-y-1">
            <p className="font-bold text-sm text-fuchsia-700">
              WP {index + 1}: {waypoint.name}
            </p>
            <p className="font-mono text-[11px] text-gray-600">
              {waypoint.lat.toFixed(5)}, {waypoint.lon.toFixed(5)}
            </p>
          </div>
        </InfoWindow>
      )}
    </>
  );
};

const SightingAdvancedMarker: React.FC<{
  sighting: CitizenScienceObservation;
  language: Language;
}> = ({ sighting, language }) => {
  const [markerRef, marker] = useAdvancedMarkerRef();
  const [open, setOpen] = useState(false);

  if (sighting.lat === null || sighting.lon === null) return null;

  const catMeta = OBSERVATION_CATEGORIES.find((c) => c.id === sighting.category);
  const color = catMeta?.color ?? '#22d3ee';

  return (
    <>
      <AdvancedMarker
        ref={markerRef}
        position={{ lat: sighting.lat, lng: sighting.lon }}
        title={sighting.identification}
        zIndex={80}
        onClick={() => setOpen(true)}
      >
        <div
          className="w-6 h-6 rounded-full border-2 border-gray-950 shadow-lg flex items-center justify-center cursor-pointer"
          style={{ backgroundColor: color }}
        >
          <i className={`fas ${catMeta?.icon ?? 'fa-binoculars'} text-[10px] text-gray-950`}></i>
        </div>
      </AdvancedMarker>
      {open && marker && (
        <InfoWindow anchor={marker} onCloseClick={() => setOpen(false)}>
          <div className="text-gray-900 text-xs space-y-1 max-w-[230px]">
            <p className="font-bold text-sm text-gray-900">
              {sighting.identification}{' '}
              <span className="font-mono text-xs text-cyan-800">×{sighting.count || 1}</span>
            </p>
            {sighting.scientificName && (
              <p className="italic text-[11px] text-gray-600">{sighting.scientificName}</p>
            )}
            <p className="text-gray-700">
              {language === 'es' ? catMeta?.labelEs : catMeta?.labelEn} · {sighting.action || sighting.faunaType}
            </p>
            {sighting.notes && <p className="text-gray-700 leading-snug">{sighting.notes}</p>}
            <p className="font-mono text-[10px] text-gray-500">
              {sighting.timestamp} · {sighting.syncStatus === 'synced' ? 'Synced' : 'Offline Draft'}
            </p>
            {sighting.photoUrl && (
              <a
                href={sighting.photoUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="text-cyan-700 underline text-[11px] inline-block"
              >
                Open Field Photo
              </a>
            )}
          </div>
        </InfoWindow>
      )}
    </>
  );
};

const ProtectedAreaMarker: React.FC<{ zone: ProtectedAreaZone; language: Language }> = ({
  zone,
  language,
}) => {
  const [markerRef, marker] = useAdvancedMarkerRef();
  const [open, setOpen] = useState(false);
  const name = language === 'es' ? zone.nameEs : zone.nameEn;
  const rules = language === 'es' ? zone.rulesEs : zone.rulesEn;

  return (
    <>
      <AdvancedMarker
        ref={markerRef}
        position={{ lat: zone.lat, lng: zone.lon }}
        title={name}
        zIndex={45}
        onClick={() => setOpen(true)}
      >
        <div className="px-2 py-0.5 rounded bg-emerald-950/90 border border-emerald-400/70 text-[10px] font-semibold text-emerald-200 shadow cursor-pointer whitespace-nowrap">
          <i className="fas fa-shield-alt mr-1 text-emerald-400"></i>
          {name}
        </div>
      </AdvancedMarker>
      {open && marker && (
        <InfoWindow anchor={marker} onCloseClick={() => setOpen(false)}>
          <div className="text-gray-900 text-xs space-y-1 max-w-[250px]">
            <p className="font-bold text-sm text-emerald-900">{name}</p>
            <p className="text-[11px] font-semibold text-emerald-700">{zone.designation}</p>
            {zone.maxSpeedKnots != null && (
              <p className="font-mono text-[11px] text-amber-800">
                Advisory Max Speed: {zone.maxSpeedKnots} kn
              </p>
            )}
            <p className="text-gray-700 leading-snug">{rules}</p>
          </div>
        </InfoWindow>
      )}
    </>
  );
};

const MobAdvancedMarker: React.FC<{ lat: number; lon: number }> = ({ lat, lon }) => (
  <AdvancedMarker position={{ lat, lng: lon }} title="Man Overboard" zIndex={120}>
    <div className="drop-shadow-[0_0_8px_rgba(239,68,68,0.95)]">
      <svg width="36" height="36" viewBox="-18 -18 36 36">
        <circle r="16" fill="rgba(239,68,68,0.2)" stroke="#ef4444" strokeWidth="3" />
        <circle r="5" fill="#ef4444" />
        <line x1="0" y1="-16" x2="0" y2="-8" stroke="#ef4444" strokeWidth="3" />
        <line x1="0" y1="8" x2="0" y2="16" stroke="#ef4444" strokeWidth="3" />
        <line x1="-16" y1="0" x2="-8" y2="0" stroke="#ef4444" strokeWidth="3" />
        <line x1="8" y1="0" x2="16" y2="0" stroke="#ef4444" strokeWidth="3" />
      </svg>
    </div>
  </AdvancedMarker>
);

const PinnedPointAdvancedMarker: React.FC<{ lat: number; lon: number }> = ({ lat, lon }) => (
  <AdvancedMarker position={{ lat, lng: lon }} title="Marked Map Point" zIndex={115}>
    <div className="relative -translate-y-1/2 flex flex-col items-center pointer-events-none">
      <div className="w-7 h-7 rounded-full bg-amber-500 border-2 border-white shadow-lg flex items-center justify-center text-slate-950">
        <i className="fas fa-map-pin text-xs"></i>
      </div>
      <div className="w-0.5 h-2.5 bg-amber-500 shadow"></div>
      <div className="w-2.5 h-2.5 rounded-full bg-amber-400/50 border border-amber-500 -mt-1"></div>
    </div>
  </AdvancedMarker>
);

interface MapOverlaysProps {
  operationMode: OperationMode;
  ownShipLat: number;
  ownShipLon: number;
  isFollowing: boolean;
  zoom: number;
  activeRoute: Route | null;
  anchorStatus: AnchorStatus;
  protectedAreas: ProtectedAreaZone[];
  showProtectedAreas: boolean;
  activeTrack: TrackRecording | null;
  showTrack: boolean;
  transects: SurveyTransect[];
  showTransects: boolean;
  isPointerMode?: boolean;
  onRightClickMap: (x: number, y: number, lat: number, lon: number) => void;
}

const MapOverlaysAndController: React.FC<MapOverlaysProps> = ({
  operationMode,
  ownShipLat,
  ownShipLon,
  isFollowing,
  zoom,
  activeRoute,
  anchorStatus,
  protectedAreas,
  showProtectedAreas,
  activeTrack,
  showTrack,
  transects,
  showTransects,
  isPointerMode,
  onRightClickMap,
}) => {
  const map = useMap();
  const polylineRef = useRef<google.maps.Polyline | null>(null);
  const trackPolylineRef = useRef<google.maps.Polyline | null>(null);
  const transectPolylinesRef = useRef<google.maps.Polyline[]>([]);
  const protectedCirclesRef = useRef<google.maps.Circle[]>([]);
  const anchorCircleRef = useRef<google.maps.Circle | null>(null);
  const rightClickCbRef = useRef(onRightClickMap);

  useEffect(() => {
    rightClickCbRef.current = onRightClickMap;
  }, [onRightClickMap]);

  useEffect(() => {
    if (!map) return;
    map.setOptions({
      draggableCursor: isPointerMode ? 'crosshair' : null,
    });
  }, [map, isPointerMode]);

  useEffect(() => {
    if (!map || !isFollowing) return;
    map.panTo({ lat: ownShipLat, lng: ownShipLon });
  }, [map, isFollowing, ownShipLat, ownShipLon]);

  useEffect(() => {
    if (!map) return;
    const currentZoom = map.getZoom();
    if (typeof currentZoom === 'number' && Math.round(currentZoom) !== zoom) {
      map.setZoom(zoom);
    }
  }, [map, zoom]);

  // Route Polyline
  const waypointsKey = activeRoute
    ? activeRoute.waypoints.map((wp) => `${wp.id}:${wp.lat},${wp.lon}`).join('|')
    : '';

  useEffect(() => {
    if (!map) return;
    const path =
      activeRoute && activeRoute.waypoints.length > 1
        ? activeRoute.waypoints.map((wp) => ({ lat: wp.lat, lng: wp.lon }))
        : [];

    if (!polylineRef.current) {
      polylineRef.current = new google.maps.Polyline({
        path,
        geodesic: true,
        strokeColor: '#e879f9',
        strokeOpacity: 0.9,
        strokeWeight: 3,
        map: path.length > 1 ? map : null,
      });
    } else {
      polylineRef.current.setPath(path);
      polylineRef.current.setMap(path.length > 1 ? map : null);
    }
  }, [map, waypointsKey]);

  // Active GPS Breadcrumb Track Polyline
  const trackKey = activeTrack ? `${activeTrack.id}:${activeTrack.points.length}` : '';

  useEffect(() => {
    if (!map) return;
    const path =
      showTrack && activeTrack && activeTrack.points.length > 1
        ? activeTrack.points.map((p) => ({ lat: p.lat, lng: p.lon }))
        : [];

    if (!trackPolylineRef.current) {
      trackPolylineRef.current = new google.maps.Polyline({
        path,
        geodesic: true,
        strokeColor: '#38bdf8',
        strokeOpacity: 0.95,
        strokeWeight: 3,
        map: path.length > 1 ? map : null,
      });
    } else {
      trackPolylineRef.current.setPath(path);
      trackPolylineRef.current.setMap(path.length > 1 ? map : null);
    }
  }, [map, showTrack, trackKey]);

  // Survey Transect Polylines
  const transectsKey = transects.map((tr) => `${tr.id}:${tr.stations.length}`).join('|');

  useEffect(() => {
    if (!map) return;
    transectPolylinesRef.current.forEach((pl) => pl.setMap(null));
    transectPolylinesRef.current = [];

    if (!showTransects) return;

    transects.forEach((tr) => {
      if (tr.stations.length < 2) return;
      const pl = new google.maps.Polyline({
        path: tr.stations.map((s) => ({ lat: s.lat, lng: s.lon })),
        geodesic: true,
        strokeColor: '#facc15',
        strokeOpacity: 0.85,
        strokeWeight: 2,
        map,
      });
      transectPolylinesRef.current.push(pl);
    });

    return () => {
      transectPolylinesRef.current.forEach((pl) => pl.setMap(null));
      transectPolylinesRef.current = [];
    };
  }, [map, showTransects, transectsKey]);

  // CONANP Protected Area Circles
  const zonesKey = protectedAreas.map((z) => z.id).join('|');

  useEffect(() => {
    if (!map) return;
    protectedCirclesRef.current.forEach((c) => c.setMap(null));
    protectedCirclesRef.current = [];

    if (!showProtectedAreas) return;

    protectedAreas.forEach((zone) => {
      const strokeColor =
        zone.category === 'marine'
          ? '#10b981'
          : zone.category === 'coastal'
            ? '#2dd4bf'
            : '#84cc16';
      const circle = new google.maps.Circle({
        map,
        center: { lat: zone.lat, lng: zone.lon },
        radius: zone.radiusMeters,
        fillColor: strokeColor,
        fillOpacity: 0.1,
        strokeColor,
        strokeOpacity: 0.75,
        strokeWeight: 1.5,
        clickable: false,
      });
      protectedCirclesRef.current.push(circle);
    });

    return () => {
      protectedCirclesRef.current.forEach((c) => c.setMap(null));
      protectedCirclesRef.current = [];
    };
  }, [map, showProtectedAreas, zonesKey]);

  // Anchor Watch Circle (Marine mode only)
  useEffect(() => {
    if (!map) return;
    if (!anchorStatus.active || operationMode === 'land') {
      anchorCircleRef.current?.setMap(null);
      return;
    }

    const center = { lat: anchorStatus.lat, lng: anchorStatus.lon };
    if (!anchorCircleRef.current) {
      anchorCircleRef.current = new google.maps.Circle({
        map,
        center,
        radius: anchorStatus.radius,
        fillColor: '#0ea5e9',
        fillOpacity: 0.15,
        strokeColor: '#0ea5e9',
        strokeOpacity: 0.9,
        strokeWeight: 2,
      });
    } else {
      anchorCircleRef.current.setCenter(center);
      anchorCircleRef.current.setRadius(anchorStatus.radius);
      anchorCircleRef.current.setMap(map);
    }
  }, [map, operationMode, anchorStatus.active, anchorStatus.lat, anchorStatus.lon, anchorStatus.radius]);

  // Global cleanup on unmount
  useEffect(() => {
    return () => {
      polylineRef.current?.setMap(null);
      polylineRef.current = null;
      trackPolylineRef.current?.setMap(null);
      trackPolylineRef.current = null;
      anchorCircleRef.current?.setMap(null);
      anchorCircleRef.current = null;
      transectPolylinesRef.current.forEach((pl) => pl.setMap(null));
      transectPolylinesRef.current = [];
      protectedCirclesRef.current.forEach((c) => c.setMap(null));
      protectedCirclesRef.current = [];
    };
  }, []);

  // Right-click listener
  useEffect(() => {
    if (!map) return;
    const listener = map.addListener('rightclick', (event: google.maps.MapMouseEvent) => {
      if (!event.latLng) return;
      const domEvent = event.domEvent as MouseEvent | undefined;
      if (domEvent) {
        domEvent.preventDefault();
      }
      const x = domEvent?.clientX ?? window.innerWidth / 2;
      const y = domEvent?.clientY ?? window.innerHeight / 2;
      rightClickCbRef.current(x, y, event.latLng.lat(), event.latLng.lng());
    });
    return () => {
      listener.remove();
    };
  }, [map]);

  return null;
};

const MapContent: React.FC<MarineGoogleMapProps> = (props) => {
  const status = useApiLoadingStatus();
  const {
    operationMode,
    language,
    ownShip,
    aisTargets,
    activeRoute,
    mobWaypoint,
    anchorStatus,
    cpaAlarmTargetIds,
    sightings,
    protectedAreas,
    activeTrack,
    transects,
    visualOptions,
    isFollowing,
    onUserPan,
    zoom,
    onZoomChange,
    onCenterChange,
    mapTypeId,
    onRightClickMap,
    onMapClick,
    isPointerMode,
    pinnedPoint,
    onMapPointSelect,
  } = props;

  const initialCenterRef = useRef({ lat: ownShip.lat, lng: ownShip.lon });
  const initialZoomRef = useRef(zoom);

  const handleCameraChanged = useCallback(
    (ev: MapCameraChangedEvent) => {
      const nextZoom = Math.round(ev.detail.zoom);
      if (Number.isFinite(nextZoom) && nextZoom !== zoom) {
        onZoomChange(nextZoom);
      }
      const center = ev.detail.center;
      if (
        onCenterChange &&
        !isFollowing &&
        center &&
        Number.isFinite(center.lat) &&
        Number.isFinite(center.lng)
      ) {
        onCenterChange({ lat: center.lat, lon: center.lng });
      }
    },
    [zoom, onZoomChange, onCenterChange, isFollowing]
  );

  const mappableSightings = useMemo(
    () =>
      visualOptions.showSightings
        ? sightings.filter((s) => s.lat !== null && s.lon !== null)
        : [],
    [visualOptions.showSightings, sightings]
  );

  if (status === APILoadingStatus.FAILED || status === APILoadingStatus.AUTH_FAILURE) {
    return (
      <div className="w-full h-full flex flex-col items-center justify-center bg-slate-50 dark:bg-navy-900 text-slate-700 dark:text-slate-300 p-6 text-center">
        <i className="fas fa-map-marked-alt text-4xl text-amber-500 dark:text-amber-400 mb-3"></i>
        <p className="font-semibold text-base text-slate-900 dark:text-white">Unable to load Google Maps</p>
        <p className="text-xs text-slate-600 dark:text-slate-400 mt-1 max-w-sm">
          You may be offline in the field. Switch off &ldquo;Maps On&rdquo; to use the offline chart &amp; sightings grid.
        </p>
      </div>
    );
  }

  return (
    <GoogleMap
      defaultCenter={initialCenterRef.current}
      defaultZoom={initialZoomRef.current}
      mapId="DEMO_MAP_ID"
      mapTypeId={mapTypeId}
      gestureHandling="greedy"
      disableDefaultUI={true}
      clickableIcons={false}
      onDragstart={onUserPan}
      onClick={(ev: MapMouseEvent) => {
        if (isPointerMode && ev.detail.latLng && onMapPointSelect) {
          onMapPointSelect(ev.detail.latLng.lat, ev.detail.latLng.lng);
          return;
        }
        onMapClick();
      }}
      onCameraChanged={handleCameraChanged}
      internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
      style={{ width: '100%', height: '100%' }}
    >
      <MapOverlaysAndController
        operationMode={operationMode}
        ownShipLat={ownShip.lat}
        ownShipLon={ownShip.lon}
        isFollowing={isFollowing}
        zoom={zoom}
        activeRoute={activeRoute}
        anchorStatus={anchorStatus}
        protectedAreas={protectedAreas}
        showProtectedAreas={visualOptions.showProtectedAreas}
        activeTrack={activeTrack}
        showTrack={visualOptions.showTrack}
        transects={transects}
        showTransects={visualOptions.showTransects}
        isPointerMode={isPointerMode}
        onRightClickMap={onRightClickMap}
      />

      {visualOptions.showProtectedAreas &&
        protectedAreas.map((zone) => (
          <ProtectedAreaMarker key={zone.id} zone={zone} language={language} />
        ))}

      {visualOptions.showTransects &&
        transects.flatMap((tr) =>
          tr.stations.map((st) => (
            <AdvancedMarker
              key={st.id}
              position={{ lat: st.lat, lng: st.lon }}
              title={`${tr.name} — ${st.label}`}
              zIndex={55}
            >
              <div className="px-1.5 py-0.5 rounded bg-yellow-400 text-gray-950 font-mono text-[9px] font-bold border border-gray-950">
                {st.label}
              </div>
            </AdvancedMarker>
          ))
        )}

      {activeRoute?.waypoints.map((wp, index) => (
        <WaypointAdvancedMarker key={wp.id} waypoint={wp} index={index} />
      ))}

      {mappableSightings.map((s) => (
        <SightingAdvancedMarker key={s.id} sighting={s} language={language} />
      ))}

      {operationMode === 'marine' &&
        aisTargets.map((target) => (
          <AisTargetAdvancedMarker
            key={target.id}
            target={target}
            isAlarm={cpaAlarmTargetIds.has(target.id)}
          />
        ))}

      {mobWaypoint && operationMode === 'marine' && (
        <MobAdvancedMarker lat={mobWaypoint.lat} lon={mobWaypoint.lon} />
      )}

      {pinnedPoint && (
        <PinnedPointAdvancedMarker lat={pinnedPoint.lat} lon={pinnedPoint.lon} />
      )}

      <OwnShipAdvancedMarker ownShip={ownShip} operationMode={operationMode} />
    </GoogleMap>
  );
};

const MarineGoogleMap: React.FC<MarineGoogleMapProps> = (props) => {
  const [apiKey, setApiKey] = useState<string>(BUILD_TIME_GOOGLE_MAPS_API_KEY);
  const [isLoadingConfig, setIsLoadingConfig] = useState<boolean>(!BUILD_TIME_GOOGLE_MAPS_API_KEY);

  useEffect(() => {
    if (BUILD_TIME_GOOGLE_MAPS_API_KEY) {
      return;
    }

    let cancelled = false;
    fetch('/api/config')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { googleMapsApiKey?: unknown } | null) => {
        if (cancelled) return;
        const runtimeKey =
          typeof data?.googleMapsApiKey === 'string' ? data.googleMapsApiKey.trim() : '';
        if (runtimeKey) {
          setApiKey(runtimeKey);
        }
      })
      .catch(() => {
        // Offline or unconfigured fallback renders cleanly
      })
      .finally(() => {
        if (!cancelled) {
          setIsLoadingConfig(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, []);

  if (isLoadingConfig) {
    return (
      <div className="w-full h-full flex flex-col items-center justify-center bg-slate-50 dark:bg-navy-900 text-slate-700 dark:text-slate-300 p-6 text-center">
        <i className="fas fa-spinner fa-spin text-3xl text-cyan-600 dark:text-cyan-400 mb-3"></i>
        <p className="text-sm text-slate-600 dark:text-slate-400">Connecting to Google Maps...</p>
      </div>
    );
  }

  if (!apiKey) {
    return (
      <div className="w-full h-full flex flex-col items-center justify-center bg-slate-50 dark:bg-navy-900 text-slate-700 dark:text-slate-300 p-6 text-center">
        <i className="fas fa-map text-4xl text-cyan-600 dark:text-cyan-400 mb-3"></i>
        <p className="font-semibold text-base text-slate-900 dark:text-white">Google Maps unavailable offline</p>
        <p className="text-xs text-slate-600 dark:text-slate-400 mt-1 max-w-sm">
          Toggle &ldquo;Maps On&rdquo; off to use the offline chart &amp; sightings plotter.
        </p>
      </div>
    );
  }

  return (
    <div className="w-full h-full relative">
      <APIProvider
        apiKey={apiKey}
        libraries={['marker']}
        language={props.language}
        region="MX"
      >
        <MapContent {...props} />
      </APIProvider>
    </div>
  );
};

export default MarineGoogleMap;
