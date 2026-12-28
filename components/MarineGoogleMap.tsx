import React, { useEffect, useRef, useState, useCallback } from 'react';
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
} from '@vis.gl/react-google-maps';
import { AisTarget, AnchorStatus, OwnShipData, Route, Waypoint } from '../types';

export type GoogleMapTypeId = 'hybrid' | 'satellite' | 'roadmap' | 'terrain';

interface MarineGoogleMapProps {
  ownShip: OwnShipData;
  aisTargets: AisTarget[];
  activeRoute: Route | null;
  mobWaypoint: { lat: number; lon: number } | null;
  anchorStatus: AnchorStatus;
  cpaAlarmTargetIds: Set<string | undefined>;
  isFollowing: boolean;
  onUserPan: () => void;
  zoom: number;
  onZoomChange: (zoom: number) => void;
  mapTypeId: GoogleMapTypeId;
  onRightClickMap: (x: number, y: number, lat: number, lon: number) => void;
  onMapClick: () => void;
}

const BUILD_TIME_GOOGLE_MAPS_API_KEY =
  (import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined)?.trim() || '';

const OwnShipAdvancedMarker: React.FC<{ ownShip: OwnShipData }> = ({ ownShip }) => {
  const [markerRef, marker] = useAdvancedMarkerRef();
  const [open, setOpen] = useState(false);

  return (
    <>
      <AdvancedMarker
        ref={markerRef}
        position={{ lat: ownShip.lat, lng: ownShip.lon }}
        title="Own Ship"
        zIndex={100}
        onClick={() => setOpen(true)}
      >
        <div
          className="cursor-pointer drop-shadow-[0_0_6px_rgba(34,211,238,0.9)]"
          style={{ transform: `rotate(${ownShip.heading}deg)` }}
        >
          <svg width="28" height="32" viewBox="-12 -18 24 32">
            <path
              d="M0 -15 L 8 10 L 0 5 L -8 10 Z"
              fill="#22d3ee"
              stroke="#083344"
              strokeWidth="1.5"
            />
          </svg>
        </div>
      </AdvancedMarker>
      {open && marker && (
        <InfoWindow anchor={marker} onCloseClick={() => setOpen(false)}>
          <div className="text-gray-900 text-xs space-y-1 min-w-[150px]">
            <p className="font-bold text-sm text-cyan-800">Own Ship</p>
            <p>SOG: {ownShip.sog.toFixed(1)} kn | COG: {ownShip.cog.toFixed(0)}°</p>
            <p>HDG: {ownShip.heading.toFixed(0)}° | Depth: {ownShip.depth.toFixed(1)} m</p>
            <p className="font-mono text-[11px] text-gray-600">
              {ownShip.lat.toFixed(4)}, {ownShip.lon.toFixed(4)}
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
          {isAlarm && (
            <span className="absolute w-8 h-8 rounded-full bg-red-500/40 animate-ping pointer-events-none" />
          )}
          <div style={{ transform: `rotate(${target.cog}deg)` }}>
            <svg width="22" height="24" viewBox="-10 -12 20 22">
              <path
                d="M0 -10 L 6 7 L 0 4 L -6 7 Z"
                fill={isAlarm ? 'rgba(239,68,68,0.4)' : 'rgba(45,212,191,0.35)'}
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
            <p>SOG: {target.sog.toFixed(1)} kn | COG: {target.cog.toFixed(0)}°</p>
            <p>
              CPA: <span className={isAlarm ? 'font-bold text-red-600' : ''}>{target.cpa.toFixed(2)} NM</span> | TCPA: {target.tcpa.toFixed(0)} min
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
        <div className="w-6 h-6 rounded-full bg-fuchsia-600/80 border-2 border-fuchsia-300 text-white text-[11px] font-bold flex items-center justify-center shadow-md cursor-pointer">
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
              {waypoint.lat.toFixed(4)}, {waypoint.lon.toFixed(4)}
            </p>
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

interface MapOverlaysProps {
  ownShipLat: number;
  ownShipLon: number;
  isFollowing: boolean;
  zoom: number;
  activeRoute: Route | null;
  anchorStatus: AnchorStatus;
  onRightClickMap: (x: number, y: number, lat: number, lon: number) => void;
}

const MapOverlaysAndController: React.FC<MapOverlaysProps> = ({
  ownShipLat,
  ownShipLon,
  isFollowing,
  zoom,
  activeRoute,
  anchorStatus,
  onRightClickMap,
}) => {
  const map = useMap();
  const polylineRef = useRef<google.maps.Polyline | null>(null);
  const anchorCircleRef = useRef<google.maps.Circle | null>(null);
  const rightClickCbRef = useRef(onRightClickMap);

  useEffect(() => {
    rightClickCbRef.current = onRightClickMap;
  }, [onRightClickMap]);

  // Follow ship center when enabled
  useEffect(() => {
    if (!map || !isFollowing) return;
    map.panTo({ lat: ownShipLat, lng: ownShipLon });
  }, [map, isFollowing, ownShipLat, ownShipLon]);

  // Sync external zoom controls with map instance
  useEffect(() => {
    if (!map) return;
    const currentZoom = map.getZoom();
    if (typeof currentZoom === 'number' && Math.round(currentZoom) !== zoom) {
      map.setZoom(zoom);
    }
  }, [map, zoom]);

  // Manage route Polyline imperatively via useRef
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
        strokeColor: '#ff00ff',
        strokeOpacity: 0.85,
        strokeWeight: 3,
        map: path.length > 1 ? map : null,
      });
    } else {
      polylineRef.current.setPath(path);
      polylineRef.current.setMap(path.length > 1 ? map : null);
    }
  }, [map, waypointsKey]);

  useEffect(() => {
    return () => {
      polylineRef.current?.setMap(null);
      polylineRef.current = null;
    };
  }, []);

  // Manage Anchor Watch Circle imperatively via useRef
  useEffect(() => {
    if (!map) return;

    if (!anchorStatus.active) {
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
  }, [map, anchorStatus.active, anchorStatus.lat, anchorStatus.lon, anchorStatus.radius]);

  useEffect(() => {
    return () => {
      anchorCircleRef.current?.setMap(null);
      anchorCircleRef.current = null;
    };
  }, []);

  // Right-click listener to add a waypoint at map coordinates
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
    ownShip,
    aisTargets,
    activeRoute,
    mobWaypoint,
    anchorStatus,
    cpaAlarmTargetIds,
    isFollowing,
    onUserPan,
    zoom,
    onZoomChange,
    mapTypeId,
    onRightClickMap,
    onMapClick,
  } = props;

  const initialCenterRef = useRef({ lat: ownShip.lat, lng: ownShip.lon });
  const initialZoomRef = useRef(zoom);

  const handleCameraChanged = useCallback(
    (ev: MapCameraChangedEvent) => {
      const nextZoom = Math.round(ev.detail.zoom);
      if (Number.isFinite(nextZoom) && nextZoom !== zoom) {
        onZoomChange(nextZoom);
      }
    },
    [zoom, onZoomChange]
  );

  if (status === APILoadingStatus.FAILED || status === APILoadingStatus.AUTH_FAILURE) {
    return (
      <div className="w-full h-full flex flex-col items-center justify-center bg-gray-900 text-gray-300 p-6 text-center">
        <i className="fas fa-map-marked-alt text-4xl text-amber-400 mb-3"></i>
        <p className="font-semibold text-base">Unable to load Google Maps</p>
        <p className="text-xs text-gray-400 mt-1 max-w-sm">
          Please check your network connection or switch off &ldquo;Show Maps&rdquo; to use the chart overlay view.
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
      onClick={onMapClick}
      onCameraChanged={handleCameraChanged}
      internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
      style={{ width: '100%', height: '100%' }}
    >
      <MapOverlaysAndController
        ownShipLat={ownShip.lat}
        ownShipLon={ownShip.lon}
        isFollowing={isFollowing}
        zoom={zoom}
        activeRoute={activeRoute}
        anchorStatus={anchorStatus}
        onRightClickMap={onRightClickMap}
      />

      {activeRoute?.waypoints.map((wp, index) => (
        <WaypointAdvancedMarker key={wp.id} waypoint={wp} index={index} />
      ))}

      {aisTargets.map((target) => (
        <AisTargetAdvancedMarker
          key={target.id}
          target={target}
          isAlarm={cpaAlarmTargetIds.has(target.id)}
        />
      ))}

      {mobWaypoint && <MobAdvancedMarker lat={mobWaypoint.lat} lon={mobWaypoint.lon} />}

      <OwnShipAdvancedMarker ownShip={ownShip} />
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
        const runtimeKey = typeof data?.googleMapsApiKey === 'string' ? data.googleMapsApiKey.trim() : '';
        if (runtimeKey) {
          setApiKey(runtimeKey);
        }
      })
      .catch(() => {
        // Leave apiKey empty so the unconfigured fallback renders cleanly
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
      <div className="w-full h-full flex flex-col items-center justify-center bg-gray-900 text-gray-300 p-6 text-center">
        <i className="fas fa-spinner fa-spin text-3xl text-cyan-400 mb-3"></i>
        <p className="text-sm text-gray-400">Connecting to Google Maps...</p>
      </div>
    );
  }

  if (!apiKey) {
    return (
      <div className="w-full h-full flex flex-col items-center justify-center bg-gray-900 text-gray-300 p-6 text-center">
        <i className="fas fa-map text-4xl text-cyan-400 mb-3"></i>
        <p className="font-semibold text-base">Google Maps is not configured</p>
        <p className="text-xs text-gray-400 mt-1 max-w-sm">
          Toggle &ldquo;Show Maps&rdquo; off to return to the synthetic marine chart view.
        </p>
      </div>
    );
  }

  return (
    <div className="w-full h-full relative">
      <APIProvider
        apiKey={apiKey}
        libraries={['marker']}
        language="en"
        region="US"
      >
        <MapContent {...props} />
      </APIProvider>
    </div>
  );
};

export default MarineGoogleMap;
