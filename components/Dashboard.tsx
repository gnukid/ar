import React, { useContext, useState, useRef, useEffect, useMemo } from 'react';
import DataPanel from './DataPanel';
import { NavigationContext } from '../App';
import MapLayers from './MapLayers'; // Import MapLayers
import MarineGoogleMap, { GoogleMapTypeId } from './MarineGoogleMap';
import { AisTarget, Waypoint, WeatherData } from '../types';

// --- HELPER FUNCTIONS ---
const haversineDistanceNM = (lat1: number, lon1: number, lat2: number, lon2: number) => {
  const R = 3440.065; // Radius of Earth in Nautical Miles
  const dLat = (lat2 - lat1) * Math.PI / 180;
  const dLon = (lon2 - lon1) * Math.PI / 180;
  const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
            Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
            Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

const calculateBearing = (lat1: number, lon1: number, lat2: number, lon2: number) => {
  const φ1 = lat1 * Math.PI / 180;
  const φ2 = lat2 * Math.PI / 180;
  const λ1 = lon1 * Math.PI / 180;
  const λ2 = lon2 * Math.PI / 180;
  const y = Math.sin(λ2 - λ1) * Math.cos(φ2);
  const x = Math.cos(φ1) * Math.sin(φ2) - Math.sin(φ1) * Math.cos(φ2) * Math.cos(λ2 - λ1);
  const θ = Math.atan2(y, x);
  return (θ * 180 / Math.PI + 360) % 360; // in degrees
}

const ContextMenu: React.FC<{ x: number, y: number, onAddWaypoint: () => void }> = ({ x, y, onAddWaypoint }) => (
    <div className="absolute z-50 bg-gray-800 border border-gray-600 rounded-lg shadow-xl" style={{ top: y, left: x }}>
      <button onClick={onAddWaypoint} className="block w-full text-left px-4 py-2 text-sm text-white hover:bg-cyan-600">
        <i className="fas fa-plus-circle mr-2"></i>Add Waypoint Here
      </button>
    </div>
);

// --- SVG COMPONENTS ---
const OwnShipMarker: React.FC<{ x: number; y: number; heading: number }> = React.memo(({ x, y, heading }) => (
    <g transform={`translate(${x}, ${y}) rotate(${heading})`}>
        <path d="M0 -15 L 8 10 L 0 5 L -8 10 Z" fill="cyan" />
    </g>
));

const AisTargetMarker: React.FC<{ target: AisTarget; x: number; y: number; isAlarm: boolean }> = React.memo(({ target, x, y, isAlarm }) => (
    <g transform={`translate(${x}, ${y})`}>
         {isAlarm && (
            <circle r="15" fill="#ef4444" fillOpacity="0.3" stroke="none">
                <animate attributeName="r" from="15" to="30" dur="1.5s" begin="0s" repeatCount="indefinite" />
                <animate attributeName="fill-opacity" from="0.3" to="0" dur="1.5s" begin="0s" repeatCount="indefinite" />
            </circle>
        )}
        <g transform={`rotate(${target.cog})`}>
            <path d="M0 -10 L 6 7 L 0 4 L -6 7 Z" fill="none" stroke={isAlarm ? '#ef4444' : '#2dd4bf'} strokeWidth="1.5" />
        </g>
    </g>
));

const WaypointMarker: React.FC<{ waypoint: Waypoint; x: number; y: number; index: number }> = React.memo(({ waypoint, x, y, index }) => (
    <g transform={`translate(${x}, ${y})`}>
        <circle r="8" fill="#ff00ff" fillOpacity="0.3" stroke="#ff00ff" strokeWidth="1.5" />
        <text textAnchor="middle" dy="0.3em" fill="white" fontSize="10">{index + 1}</text>
    </g>
));

const MobMarker: React.FC<{x: number, y: number}> = ({x, y}) => (
    <g transform={`translate(${x}, ${y})`}>
        <circle r="16" fill="none" stroke="#ef4444" strokeWidth="3" />
        <circle r="6" fill="#ef4444" />
        <line x1="0" y1="-16" x2="0" y2="-8" stroke="#ef4444" strokeWidth="3" />
        <line x1="0" y1="8" x2="0" y2="16" stroke="#ef4444" strokeWidth="3" />
        <line x1="-16" y1="0" x2="-8" y2="0" stroke="#ef4444" strokeWidth="3" />
        <line x1="8" y1="0" x2="16" y2="0" stroke="#ef4444" strokeWidth="3" />
    </g>
);

// --- WEATHER OVERLAY COMPONENTS ---
const WindBarb: React.FC<{ x: number, y: number, speed: number, direction: number }> = ({ x, y, speed, direction }) => {
    const barbLength = 20;
    const fullFeatherLength = 8;
    const halfFeatherLength = 4;

    let remainingSpeed = Math.round(speed / 5) * 5; // Round to nearest 5
    const barbs = [];
    let currentPos = barbLength;

    while (remainingSpeed >= 50) {
        barbs.push(<path key={`pennant-${barbs.length}`} d={`M ${currentPos} 0 L ${currentPos - 5} ${fullFeatherLength} L ${currentPos} ${fullFeatherLength} Z`} fill="#0ea5e9" />);
        currentPos -= 7;
        remainingSpeed -= 50;
    }
    while (remainingSpeed >= 10) {
        barbs.push(<line key={`full-${barbs.length}`} x1={currentPos} y1="0" x2={currentPos - fullFeatherLength} y2={fullFeatherLength} stroke="#0ea5e9" strokeWidth="1.5" />);
        currentPos -= 4;
        remainingSpeed -= 10;
    }
    if (remainingSpeed >= 5) {
         barbs.push(<line key={`half-${barbs.length}`} x1={currentPos} y1="0" x2={currentPos - halfFeatherLength} y2={halfFeatherLength} stroke="#0ea5e9" strokeWidth="1.5" />);
    }

    return (
        <g transform={`translate(${x}, ${y}) rotate(${direction - 90})`} opacity="0.7">
            <line x1="0" y1="0" x2={barbLength} y2="0" stroke="#0ea5e9" strokeWidth="1.5" />
            {barbs}
            <circle cx="0" cy="0" r="2" fill="#0ea5e9" />
        </g>
    );
};

const CurrentArrow: React.FC<{ x: number, y: number, speed: number, direction: number }> = ({ x, y, speed, direction }) => {
    const opacity = 0.3 + Math.min(speed / 2, 0.6);
    return (
        <g transform={`translate(${x}, ${y}) rotate(${direction - 90})`} opacity={opacity}>
            <path d="M0 -4 L15 0 L0 4 L0 2 L10 0 L0 -2 Z" fill="#7dd3fc" />
        </g>
    );
};

const WeatherOverlay: React.FC<{ mapSize: { width: number, height: number }; weather: WeatherData; }> = React.memo(({ mapSize, weather }) => {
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
                <WindBarb key={`wind-${i}`} x={p.x} y={p.y} speed={weather.windSpeed} direction={weather.windDirection} />
            ))}
            {gridPoints.map((p, i) => (
                <CurrentArrow key={`curr-${i}`} x={p.x + 15} y={p.y + 15} speed={weather.currentSpeed} direction={weather.currentDirection} />
            ))}
        </g>
    );
});


const Dashboard: React.FC = () => {
    const navData = useContext(NavigationContext);
    const mapContainerRef = useRef<HTMLDivElement>(null);
    
    const [view, setView] = useState({ zoom: 13, center: { lat: 23.98, lon: -109.73 }});
    const [mapSize, setMapSize] = useState({ width: 0, height: 0 });
    const [isFollowing, setIsFollowing] = useState(true);
    const [contextMenu, setContextMenu] = useState<{ x: number; y: number; lat: number; lon: number } | null>(null);
    const [mapTypeId, setMapTypeId] = useState<GoogleMapTypeId>('hybrid');
    
    // Resize observer for map container
    useEffect(() => {
        const resizeObserver = new ResizeObserver(entries => {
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
        return <div className="flex-grow flex items-center justify-center"><i className="fas fa-spinner fa-spin text-4xl"></i></div>;
    }
  
    const { ownShip, aisTargets, activeRoute, mobWaypoint, anchorStatus, cancelMob, alarms, addWaypointAtCoord, visualOptions, setVisualOptions, weather } = navData;
    
    // Update view center
    useEffect(() => {
        if(isFollowing) {
           setView(v => ({...v, center: { lat: ownShip.lat, lon: ownShip.lon }}));
        }
    }, [ownShip.lat, ownShip.lon, isFollowing]);

    // Projection Logic
    const { latLonToScreen, screenToLatLon, metersToPixels } = useMemo(() => {
        if (mapSize.width === 0 || mapSize.height === 0) {
            return { latLonToScreen: () => ({x: 0, y: 0}), screenToLatLon: () => ({lat: 0, lon: 0}), metersToPixels: () => 0 };
        }
        
        const DEG_TO_RAD = Math.PI / 180;
        const lonFactorCalc = Math.cos(view.center.lat * DEG_TO_RAD);
        
        const scale = Math.pow(2, view.zoom) * 50;

        const latLonToScreen = (lat: number, lon: number) => {
            const x = (lon - view.center.lon) * scale * lonFactorCalc + mapSize.width / 2;
            const y = (view.center.lat - lat) * scale + mapSize.height / 2;
            return { x, y };
        };
        
        const screenToLatLon = (x: number, y: number) => {
            const lat = view.center.lat - (y - mapSize.height / 2) / scale;
            const lon = view.center.lon + (x - mapSize.width / 2) / (scale * lonFactorCalc);
            return { lat, lon };
        };

        const metersToPixels = (meters: number) => {
            const metersPerDegree = 111320;
            const degrees = meters / metersPerDegree;
            return degrees * scale;
        };

        return { latLonToScreen, screenToLatLon, metersToPixels };
    }, [view.zoom, view.center, mapSize]);


    const cpaAlarmTargetIds = useMemo(() => new Set(alarms.filter(a => a.type === 'cpa' && !a.acknowledged).map(a => a.targetId)), [alarms]);

    let mobInfo = null;
    if (mobWaypoint) {
        mobInfo = {
            range: haversineDistanceNM(ownShip.lat, ownShip.lon, mobWaypoint.lat, mobWaypoint.lon),
            bearing: calculateBearing(ownShip.lat, ownShip.lon, mobWaypoint.lat, mobWaypoint.lon)
        };
    }

    const handleContextMenu = (e: React.MouseEvent<HTMLDivElement>) => {
        if (visualOptions.showMaps) return;
        e.preventDefault();
        if (!activeRoute) return;
        const rect = mapContainerRef.current!.getBoundingClientRect();
        const x = e.clientX - rect.left;
        const y = e.clientY - rect.top;
        const { lat, lon } = screenToLatLon(x, y);
        setContextMenu({ x: e.clientX, y: e.clientY, lat, lon });
    };

    const handleRightClickGoogleMap = (x: number, y: number, lat: number, lon: number) => {
        if (!activeRoute) return;
        setContextMenu({ x, y, lat, lon });
    };

    const handleAddWaypoint = () => {
        if (contextMenu) {
            addWaypointAtCoord(contextMenu.lat, contextMenu.lon);
        }
        setContextMenu(null);
    };

    const handleZoom = (direction: 'in' | 'out') => {
        setView(v => ({ ...v, zoom: Math.max(5, Math.min(18, v.zoom + (direction === 'in' ? 1 : -1))) }));
    };

    const handleMapZoomChange = (nextZoom: number) => {
        const clamped = Math.max(5, Math.min(18, nextZoom));
        setView(v => (v.zoom === clamped ? v : { ...v, zoom: clamped }));
    };
    
    const ownShipPos = latLonToScreen(ownShip.lat, ownShip.lon);

    return (
        <div className="flex-grow flex flex-col md:flex-row h-full overflow-hidden">
            <div className="flex-grow relative bg-gray-900 min-h-[300px]" onContextMenu={handleContextMenu} onClick={() => setContextMenu(null)}>
                <div ref={mapContainerRef} className="w-full h-full bg-blue-900/50 overflow-hidden relative">
                    {visualOptions.showMaps ? (
                        <>
                            <MarineGoogleMap
                                ownShip={ownShip}
                                aisTargets={aisTargets}
                                activeRoute={activeRoute}
                                mobWaypoint={mobWaypoint}
                                anchorStatus={anchorStatus}
                                cpaAlarmTargetIds={cpaAlarmTargetIds}
                                isFollowing={isFollowing}
                                onUserPan={() => setIsFollowing(false)}
                                zoom={view.zoom}
                                onZoomChange={handleMapZoomChange}
                                mapTypeId={mapTypeId}
                                onRightClickMap={handleRightClickGoogleMap}
                                onMapClick={() => setContextMenu(null)}
                            />
                            {visualOptions.showWeatherOverlay && mapSize.width > 0 && (
                                <svg
                                    width={mapSize.width}
                                    height={mapSize.height}
                                    className="absolute inset-0 pointer-events-none z-10"
                                >
                                    <WeatherOverlay mapSize={mapSize} weather={weather} />
                                </svg>
                            )}
                        </>
                    ) : (
                    mapSize.width > 0 && (
                        <svg width={mapSize.width} height={mapSize.height}>
                            <MapLayers
                                view={view}
                                mapSize={mapSize}
                                latLonToScreen={latLonToScreen}
                            />
                            {visualOptions.showWeatherOverlay && <WeatherOverlay mapSize={mapSize} weather={weather} />}

                             {/* Anchor Circle */}
                             {anchorStatus.active && (
                                <circle
                                    cx={latLonToScreen(anchorStatus.lat, anchorStatus.lon).x}
                                    cy={latLonToScreen(anchorStatus.lat, anchorStatus.lon).y}
                                    r={metersToPixels(anchorStatus.radius)}
                                    fill="rgba(14, 165, 233, 0.1)"
                                    stroke="#0ea5e9"
                                    strokeWidth="1.5"
                                    strokeDasharray="4 4"
                                />
                             )}

                            {/* Route Polyline */}
                            {activeRoute && activeRoute.waypoints.length > 1 && (
                                <path
                                    d={`M ${activeRoute.waypoints.map(wp => {
                                        const pos = latLonToScreen(wp.lat, wp.lon);
                                        return `${pos.x} ${pos.y}`;
                                    }).join(' L ')}`}
                                    fill="none"
                                    stroke="#ff00ff"
                                    strokeWidth="2"
                                    strokeOpacity="0.8"
                                />
                            )}
                            
                            {/* Waypoints */}
                            {activeRoute && activeRoute.waypoints.map((wp, i) => (
                                <WaypointMarker
                                    key={wp.id}
                                    waypoint={wp}
                                    x={latLonToScreen(wp.lat, wp.lon).x}
                                    y={latLonToScreen(wp.lat, wp.lon).y}
                                    index={i}
                                />
                            ))}

                            {/* AIS Targets */}
                            {aisTargets.map(target => (
                                <AisTargetMarker
                                    key={target.id}
                                    target={target}
                                    x={latLonToScreen(target.lat, target.lon).x}
                                    y={latLonToScreen(target.lat, target.lon).y}
                                    isAlarm={cpaAlarmTargetIds.has(target.id)}
                                />
                            ))}

                            {/* MOB Marker */}
                            {mobWaypoint && <MobMarker x={latLonToScreen(mobWaypoint.lat, mobWaypoint.lon).x} y={latLonToScreen(mobWaypoint.lat, mobWaypoint.lon).y} />}

                            {/* Own Ship */}
                            <OwnShipMarker x={ownShipPos.x} y={ownShipPos.y} heading={ownShip.heading} />
                        </svg>
                    )
                    )}
                </div>

                {!visualOptions.showMaps && mapSize.width === 0 && (
                    <div className="absolute inset-0 flex items-center justify-center bg-gray-900">
                        <i className="fas fa-spinner fa-spin text-4xl text-cyan-400"></i>
                        <p className="ml-4 text-lg">Loading Chart...</p>
                    </div>
                )}

                <div className="absolute top-4 right-4 z-20 flex items-center gap-2">
                    {visualOptions.showMaps && (
                        <div className="flex bg-gray-900/80 backdrop-blur-sm border border-gray-700 rounded-lg overflow-hidden shadow-lg text-xs">
                            {(['hybrid', 'satellite', 'terrain', 'roadmap'] as GoogleMapTypeId[]).map((type) => (
                                <button
                                    key={type}
                                    onClick={(e) => {
                                        e.stopPropagation();
                                        setMapTypeId(type);
                                    }}
                                    className={`px-2.5 py-1.5 capitalize transition-colors ${
                                        mapTypeId === type
                                            ? 'bg-cyan-600 text-white font-semibold'
                                            : 'text-gray-300 hover:bg-gray-700/80'
                                    }`}
                                >
                                    {type === 'roadmap' ? 'Map' : type}
                                </button>
                            ))}
                        </div>
                    )}
                    <button
                        onClick={(e) => {
                            e.stopPropagation();
                            setVisualOptions((v) => ({ ...v, showMaps: !v.showMaps }));
                        }}
                        className={`px-3 py-1.5 rounded-lg text-xs font-semibold border shadow-lg backdrop-blur-sm transition-colors flex items-center gap-1.5 ${
                            visualOptions.showMaps
                                ? 'bg-cyan-600/90 border-cyan-400 text-white hover:bg-cyan-500'
                                : 'bg-gray-900/80 border-gray-700 text-gray-200 hover:bg-gray-800'
                        }`}
                        title="Toggle Google Maps"
                    >
                        <i className="fas fa-map"></i>
                        <span>{visualOptions.showMaps ? 'Maps On' : 'Show Maps'}</span>
                    </button>
                </div>
                
                {mobWaypoint && mobInfo && (
                    <div className="absolute top-4 left-4 bg-red-600/80 text-white p-3 rounded-lg z-20 shadow-lg border-2 border-red-400">
                        <div className="flex justify-between items-center mb-2">
                            <h3 className="font-bold text-lg"><i className="fas fa-life-ring mr-2"></i>MAN OVERBOARD</h3>
                            <button onClick={cancelMob} className="text-xl font-bold">&times;</button>
                        </div>
                        <p className="font-mono text-center">
                            <span className="text-2xl">{mobInfo.range.toFixed(2)}</span> NM | <span className="text-2xl">{mobInfo.bearing.toFixed(0)}</span>°
                        </p>
                    </div>
                )}
                
                <div className="absolute bottom-4 right-4 z-10 flex flex-col space-y-2">
                    <button onClick={() => setIsFollowing(f => !f)} className={`bg-gray-800/70 text-white hover:bg-gray-700/90 rounded-full w-10 h-10 flex items-center justify-center backdrop-blur-sm shadow-lg transition-colors ${isFollowing ? 'text-cyan-400' : ''}`} title="Center on Ship">
                        <i className="fas fa-crosshairs"></i>
                    </button>
                    <button onClick={() => handleZoom('in')} className="bg-gray-800/70 text-white hover:bg-gray-700/90 rounded-full w-10 h-10 flex items-center justify-center backdrop-blur-sm shadow-lg" title="Zoom In">
                        <i className="fas fa-plus"></i>
                    </button>
                    <button onClick={() => handleZoom('out')} className="bg-gray-800/70 text-white hover:bg-gray-700/90 rounded-full w-10 h-10 flex items-center justify-center backdrop-blur-sm shadow-lg" title="Zoom Out">
                        <i className="fas fa-minus"></i>
                    </button>
                </div>

                {contextMenu && <ContextMenu x={contextMenu.x} y={contextMenu.y} onAddWaypoint={handleAddWaypoint} />}
            </div>
      
            <div className="w-full md:w-1/3 xl:w-1/4 bg-gray-900/80 backdrop-blur-md shadow-2xl overflow-y-auto">
                <DataPanel />
            </div>
        </div>
    );
};

export default Dashboard;