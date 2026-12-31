import React, { useState, useContext, useMemo } from 'react';
import { getRouteAdvice } from '../services/geminiService';
import { NavigationContext } from '../App';
import { Route, SurveyTransect, Waypoint } from '../types';
import { BAJA_PRESET_ROUTES } from '../data/bajaSurData';
import { exportRouteGPX, exportTrackGPX } from '../services/exportService';
import {
  formatCoordinates,
  formatDistanceFromKm,
  formatDistanceFromNm,
  formatFuelVolume,
} from '../utils/unitFormat';

function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function totalDistanceKm(points: Array<{ lat: number; lon: number }>): number {
  let sum = 0;
  for (let i = 1; i < points.length; i++) {
    sum += haversineKm(points[i - 1].lat, points[i - 1].lon, points[i].lat, points[i].lon);
  }
  return sum;
}

function offsetLatLon(lat: number, lon: number, northKm: number, eastKm: number) {
  const dLat = northKm / 111.32;
  const dLon = eastKm / (111.32 * Math.cos((lat * Math.PI) / 180));
  return { lat: lat + dLat, lon: lon + dLon };
}

const RoutePlanner: React.FC = () => {
  const navData = useContext(NavigationContext);
  const [advice, setAdvice] = useState<string>('');
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [activeTab, setActiveTab] = useState<'route' | 'trips' | 'presets' | 'transects' | 'tracks'>('route');

  // Save-as-Trip inline form state
  const [isSaveTripOpen, setIsSaveTripOpen] = useState<boolean>(false);
  const [tripNameInput, setTripNameInput] = useState<string>('');
  const [tripDescInput, setTripDescInput] = useState<string>('');
  const [tripDateInput, setTripDateInput] = useState<string>('');
  const [isSavingTrip, setIsSavingTrip] = useState<boolean>(false);
  const [tripStatusMsg, setTripStatusMsg] = useState<string | null>(null);
  const [confirmDeleteTripId, setConfirmDeleteTripId] = useState<string | null>(null);

  // Transect generator controls
  const [transectName, setTransectName] = useState<string>('Coastal Transect A');
  const [transectPattern, setTransectPattern] = useState<'linear' | 'grid'>('linear');
  const [stationCount, setStationCount] = useState<number>(5);
  const [spacingKm, setSpacingKm] = useState<number>(1.0);
  const [transectBearing, setTransectBearing] = useState<number>(0);

  if (!navData) return null;

  const {
    operationMode,
    setOperationMode,
    language,
    activeRegion,
    authUser,
    signInUser,
    savedTrips,
    activeTripId,
    saveRouteAsTrip,
    loadTrip,
    deleteTrip,
    activeRoute,
    setActiveRoute,
    updateRoute,
    ownShip,
    jumpSimulationTo,
    fuelSettings,
    setFuelSettings,
    activeTrack,
    savedTracks,
    startTrackRecording,
    stopTrackRecording,
    deleteSavedTrack,
    transects,
    addTransect,
    removeTransect,
    gpsSource,
    startMapPick,
    setActiveView,
    unitPreferences,
  } = navData;

  const isLand = operationMode === 'land';
  const isEs = language === 'es';
  const currentSavedTrip = useMemo(
    () => (activeTripId ? savedTrips.find((tr) => tr.id === activeTripId) ?? null : null),
    [activeTripId, savedTrips]
  );

  const routeDistanceKm = useMemo(
    () => (activeRoute ? totalDistanceKm(activeRoute.waypoints) : 0),
    [activeRoute]
  );
  const routeDistanceNm = routeDistanceKm / 1.852;

  // Fuel & Range Calculations
  const fuelSummary = useMemo(() => {
    const currentLiters = (fuelSettings.tankCapacityLiters * fuelSettings.currentFuelPercent) / 100;
    const reserveLiters = (fuelSettings.tankCapacityLiters * fuelSettings.reservePercent) / 100;
    const usableLiters = Math.max(0, currentLiters - reserveLiters);

    if (isLand) {
      const estHours = routeDistanceKm / Math.max(10, fuelSettings.landCruiseKmh);
      const litersNeeded = (routeDistanceKm / 100) * fuelSettings.landConsumptionLitersPer100Km;
      const maxUsableKm = (usableLiters / Math.max(1, fuelSettings.landConsumptionLitersPer100Km)) * 100;
      return {
        distanceDisplay: formatDistanceFromKm(routeDistanceKm, unitPreferences.distanceUnit, 1),
        estHours,
        litersNeeded,
        usableLiters,
        maxRangeDisplay: formatDistanceFromKm(maxUsableKm, unitPreferences.distanceUnit, 0),
        exceedsUsable: litersNeeded > usableLiters,
      };
    } else {
      const estHours = routeDistanceNm / Math.max(2, fuelSettings.cruiseSpeedKnots);
      const litersNeeded = estHours * fuelSettings.marineBurnLitersPerHour;
      const maxUsableHours = usableLiters / Math.max(1, fuelSettings.marineBurnLitersPerHour);
      const maxUsableNm = maxUsableHours * fuelSettings.cruiseSpeedKnots;
      return {
        distanceDisplay: formatDistanceFromNm(routeDistanceNm, unitPreferences.distanceUnit, 1),
        estHours,
        litersNeeded,
        usableLiters,
        maxRangeDisplay: formatDistanceFromNm(maxUsableNm, unitPreferences.distanceUnit, 1),
        exceedsUsable: litersNeeded > usableLiters,
      };
    }
  }, [fuelSettings, isLand, routeDistanceKm, routeDistanceNm, unitPreferences.distanceUnit]);

  const handleGetAdvice = async () => {
    if (!activeRoute) return;
    setIsLoading(true);
    setAdvice('');
    const result = await getRouteAdvice(
      activeRoute.waypoints,
      operationMode,
      language,
      activeRegion
    );
    setAdvice(result);
    setIsLoading(false);
  };

  const addWaypoint = () => {
    const newWaypoint: Waypoint = {
      id: `wp-${Date.now()}`,
      name: `WP ${(activeRoute?.waypoints.length ?? 0) + 1}`,
      lat: ownShip.lat,
      lon: ownShip.lon,
    };
    if (!activeRoute) {
      setActiveRoute({
        id: `route-${Date.now()}`,
        name: isLand ? 'Baja Overland Route' : 'Baja Marine Route',
        mode: operationMode,
        waypoints: [newWaypoint],
      });
    } else {
      updateRoute({ ...activeRoute, waypoints: [...activeRoute.waypoints, newWaypoint] });
    }
  };

  const removeWaypoint = (id: string) => {
    if (!activeRoute) return;
    updateRoute({ ...activeRoute, waypoints: activeRoute.waypoints.filter((wp) => wp.id !== id) });
  };

  const moveWaypoint = (index: number, direction: 'up' | 'down') => {
    if (!activeRoute) return;
    if (
      (direction === 'up' && index === 0) ||
      (direction === 'down' && index === activeRoute.waypoints.length - 1)
    ) {
      return;
    }
    const newWaypoints = [...activeRoute.waypoints];
    const [item] = newWaypoints.splice(index, 1);
    newWaypoints.splice(direction === 'up' ? index - 1 : index + 1, 0, item);
    updateRoute({ ...activeRoute, waypoints: newWaypoints });
  };

  const handleOpenSaveTrip = () => {
    setTripNameInput(currentSavedTrip?.name || activeRoute?.name || '');
    setTripDescInput(currentSavedTrip?.description || activeRoute?.description || '');
    setTripDateInput(currentSavedTrip?.plannedDate || '');
    setTripStatusMsg(null);
    setIsSaveTripOpen(true);
  };

  const handleConfirmSaveTrip = async (asNewCopy: boolean) => {
    const cleanName = tripNameInput.trim();
    if (!cleanName) return;
    setIsSavingTrip(true);
    try {
      await saveRouteAsTrip({
        id: !asNewCopy && currentSavedTrip ? currentSavedTrip.id : undefined,
        name: cleanName,
        description: tripDescInput.trim(),
        plannedDate: tripDateInput.trim(),
        mode: activeRoute?.mode ?? operationMode,
        waypoints: activeRoute?.waypoints ?? [],
      });
      setIsSaveTripOpen(false);
      setTripStatusMsg(
        authUser
          ? isEs
            ? `Viaje "${cleanName}" guardado y sincronizado en tu cuenta.`
            : `Trip "${cleanName}" saved & synced to your account.`
          : isEs
            ? `Viaje "${cleanName}" guardado localmente. Inicia sesión para sincronizarlo.`
            : `Trip "${cleanName}" saved locally. Sign in with Google to sync across devices.`
      );
    } finally {
      setIsSavingTrip(false);
    }
  };

  const handleLoadPreset = (preset: Route) => {
    const cloned: Route = {
      ...preset,
      waypoints: preset.waypoints.map((w) => ({ ...w })),
    };
    if (preset.mode && preset.mode !== operationMode) {
      setOperationMode(preset.mode);
    }
    setActiveRoute(cloned);
    if (gpsSource === 'simulation' && cloned.waypoints.length > 0) {
      jumpSimulationTo(cloned.waypoints[0].lat, cloned.waypoints[0].lon);
    }
    setAdvice('');
    setActiveTab('route');
  };

  const handleGenerateTransect = (e: React.FormEvent) => {
    e.preventDefault();
    const stations: SurveyTransect['stations'] = [];
    const count = Math.max(2, Math.min(20, Math.round(stationCount)));
    const rad = (transectBearing * Math.PI) / 180;
    const step = Math.max(0.1, spacingKm);

    if (transectPattern === 'linear') {
      for (let i = 0; i < count; i++) {
        const dist = i * step;
        const pos = offsetLatLon(
          ownShip.lat,
          ownShip.lon,
          dist * Math.cos(rad),
          dist * Math.sin(rad)
        );
        stations.push({
          id: `st-${Date.now()}-${i}`,
          label: `S${i + 1}`,
          lat: pos.lat,
          lon: pos.lon,
        });
      }
    } else {
      // Parallel boustrophedon (lawnmower) 3-line survey grid
      const lines = 3;
      const perLine = Math.max(2, Math.ceil(count / lines));
      let idx = 1;
      for (let l = 0; l < lines; l++) {
        for (let p = 0; p < perLine; p++) {
          const along = (l % 2 === 0 ? p : perLine - 1 - p) * step;
          const across = l * step;
          const north = along * Math.cos(rad) - across * Math.sin(rad);
          const east = along * Math.sin(rad) + across * Math.cos(rad);
          const pos = offsetLatLon(ownShip.lat, ownShip.lon, north, east);
          stations.push({
            id: `st-${Date.now()}-${idx}`,
            label: `G${idx}`,
            lat: pos.lat,
            lon: pos.lon,
          });
          idx++;
        }
      }
    }

    addTransect({
      id: `transect-${Date.now()}`,
      name: transectName.trim() || 'Survey Transect',
      mode: operationMode,
      createdAt: Date.now(),
      stations,
    });
  };

  return (
    <div className="p-3 sm:p-5 h-full flex flex-col bg-white dark:bg-navy-900 text-slate-900 dark:text-slate-100 overflow-y-auto lg:overflow-hidden gap-3 sm:gap-4 transition-colors">
      {/* Header & Section Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 sm:gap-3 shrink-0 border-b border-slate-200 dark:border-navy-800 pb-3">
        <div>
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">
            {isEs ? 'Rutas, Combustible, Transectos y Tracks' : 'Routes, Fuel Range, Transects & Tracks'}
          </h2>
          <p className="text-xs text-slate-600 dark:text-slate-400">
            {isLand
              ? isEs
                ? 'Modo Terrestre · Distancias en km · Expediciones Baja California Sur'
                : 'Land Vehicle Mode · km units · Baja California Sur Overland'
              : isEs
                ? 'Modo Marino · Distancias en MN · Expediciones Mar de Cortés y Pacífico'
                : 'Marine Vessel Mode · NM units · Sea of Cortez & Pacific BCS'}
          </p>
        </div>

        <div className="flex flex-wrap bg-slate-100 dark:bg-navy-950 border border-slate-200 dark:border-navy-800 rounded-lg p-1 text-xs">
          {(
            [
              ['route', isEs ? 'Ruta y Combustible' : 'Active Route & Fuel'],
              ['trips', isEs ? `Mis Viajes (${savedTrips.length})` : `My Trips (${savedTrips.length})`],
              ['presets', isEs ? 'Rutas Baja Sur' : 'Baja Sur Presets'],
              ['transects', isEs ? 'Transectos' : 'Survey Transects'],
              ['tracks', isEs ? `Tracks (${savedTracks.length})` : `Tracks (${savedTracks.length})`],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setActiveTab(id)}
              className={`px-3 py-1.5 rounded-md font-semibold transition-colors ${
                activeTab === id
                  ? 'bg-cyan-600 text-white'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* TAB 1: ACTIVE ROUTE, FUEL ESTIMATOR & AI ROUTE BRIEFING */}
      {activeTab === 'route' && (
        <div className="flex-grow min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-4 overflow-y-auto lg:overflow-hidden">
          {/* Left: Waypoints List */}
          <div className="lg:col-span-6 flex flex-col min-h-0 bg-slate-50 dark:bg-navy-950/60 border border-slate-200 dark:border-navy-800 rounded-xl p-4">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3 shrink-0">
              <div className="min-w-0">
                <h3 className="text-sm font-bold text-cyan-700 dark:text-cyan-300 truncate">
                  {activeRoute ? activeRoute.name : isEs ? 'Sin ruta activa' : 'No Active Route'}
                </h3>
                {currentSavedTrip && (
                  <p className="text-[11px] text-emerald-700 dark:text-emerald-300 flex items-center gap-1">
                    <i className="fas fa-bookmark text-[10px]"></i>
                    <span>
                      {isEs ? 'Viaje guardado activo' : 'Active Saved Trip'}
                      {currentSavedTrip.plannedDate ? ` · ${currentSavedTrip.plannedDate}` : ''}
                    </span>
                  </p>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleOpenSaveTrip}
                  className="px-2.5 py-1.5 rounded bg-emerald-600 hover:bg-emerald-500 text-xs font-semibold text-white"
                  title={isEs ? 'Guardar waypoints como un Viaje' : 'Save waypoints as a Trip'}
                >
                  <i className="fas fa-bookmark mr-1"></i>
                  {isEs ? 'Guardar Viaje' : 'Save as Trip'}
                </button>
                <button
                  type="button"
                  onClick={() => startMapPick('pin')}
                  className="px-2.5 py-1.5 rounded bg-amber-50 hover:bg-amber-100 dark:bg-amber-600/20 dark:hover:bg-amber-600/35 border border-amber-300 dark:border-amber-500/40 text-xs font-semibold text-amber-900 dark:text-amber-200"
                  title={isEs ? 'Marcar waypoint en el mapa' : 'Point on map to drop a waypoint'}
                >
                  <i className="fas fa-pen-nib mr-1 text-amber-600 dark:text-amber-400"></i>
                  {isEs ? 'Mapa' : 'Map Pin'}
                </button>
                <button
                  type="button"
                  onClick={addWaypoint}
                  className="px-2.5 py-1.5 rounded bg-cyan-600 hover:bg-cyan-500 text-xs font-semibold text-white"
                >
                  <i className="fas fa-plus mr-1"></i>
                  {isEs ? 'Agregar WP' : 'Add WP'}
                </button>
                {activeRoute && activeRoute.waypoints.length > 0 && (
                  <button
                    type="button"
                    onClick={() => exportRouteGPX(activeRoute)}
                    className="px-2.5 py-1.5 rounded bg-white hover:bg-slate-100 dark:bg-navy-800 dark:hover:bg-navy-700 border border-slate-300 dark:border-navy-700 text-xs font-semibold text-amber-700 dark:text-amber-300"
                    title="Export route as GPX"
                  >
                    <i className="fas fa-download mr-1"></i>GPX
                  </button>
                )}
              </div>
            </div>

            {tripStatusMsg && (
              <div className="mb-3 px-3 py-2 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-300 dark:border-emerald-500/40 text-emerald-900 dark:text-emerald-200 text-xs flex items-center justify-between gap-2 shrink-0">
                <span>
                  <i className="fas fa-check-circle mr-1.5 text-emerald-600 dark:text-emerald-400"></i>
                  {tripStatusMsg}
                </span>
                <button
                  type="button"
                  onClick={() => setTripStatusMsg(null)}
                  className="font-bold opacity-70 hover:opacity-100"
                >
                  &times;
                </button>
              </div>
            )}

            {isSaveTripOpen && (
              <div className="mb-3 p-3 rounded-lg bg-white dark:bg-navy-900 border border-emerald-300 dark:border-emerald-500/50 space-y-2 text-xs shrink-0">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-slate-900 dark:text-white">
                    <i className="fas fa-bookmark mr-1.5 text-emerald-600 dark:text-emerald-400"></i>
                    {isEs ? 'Guardar Waypoints como Viaje' : 'Save Waypoints as Trip'}
                  </span>
                  <button
                    type="button"
                    onClick={() => setIsSaveTripOpen(false)}
                    className="text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white font-bold"
                  >
                    &times;
                  </button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <input
                    type="text"
                    value={tripNameInput}
                    onChange={(e) => setTripNameInput(e.target.value)}
                    placeholder={isEs ? 'Nombre del Viaje (ej. Fin de semana Espíritu Santo)' : 'Trip Name (e.g. Espiritu Santo Weekend)'}
                    maxLength={120}
                    className="sm:col-span-2 bg-slate-50 dark:bg-navy-950 border border-slate-300 dark:border-navy-700 rounded-md px-2.5 py-1.5 text-xs text-slate-900 dark:text-white"
                  />
                  <input
                    type="date"
                    value={tripDateInput}
                    onChange={(e) => setTripDateInput(e.target.value)}
                    className="bg-slate-50 dark:bg-navy-950 border border-slate-300 dark:border-navy-700 rounded-md px-2 py-1.5 text-xs text-slate-900 dark:text-white"
                  />
                </div>
                <input
                  type="text"
                  value={tripDescInput}
                  onChange={(e) => setTripDescInput(e.target.value)}
                  placeholder={isEs ? 'Notas del viaje / objetivo (opcional)' : 'Trip notes / itinerary (optional)'}
                  maxLength={500}
                  className="w-full bg-slate-50 dark:bg-navy-950 border border-slate-300 dark:border-navy-700 rounded-md px-2.5 py-1.5 text-xs text-slate-900 dark:text-white"
                />
                <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                  {currentSavedTrip && (
                    <button
                      type="button"
                      disabled={isSavingTrip || !tripNameInput.trim()}
                      onClick={() => void handleConfirmSaveTrip(true)}
                      className="px-3 py-1.5 rounded-md bg-slate-100 hover:bg-slate-200 dark:bg-navy-800 dark:hover:bg-navy-700 border border-slate-300 dark:border-navy-700 text-xs font-semibold text-slate-800 dark:text-slate-200 disabled:opacity-40"
                    >
                      {isEs ? 'Guardar como Copia Nueva' : 'Save as New Copy'}
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={isSavingTrip || !tripNameInput.trim()}
                    onClick={() => void handleConfirmSaveTrip(false)}
                    className="px-3.5 py-1.5 rounded-md bg-emerald-600 hover:bg-emerald-500 text-xs font-bold text-white disabled:opacity-40"
                  >
                    <i className={`fas ${isSavingTrip ? 'fa-spinner fa-spin' : 'fa-check'} mr-1.5`}></i>
                    {currentSavedTrip
                      ? isEs
                        ? 'Actualizar Viaje'
                        : 'Update Trip'
                      : isEs
                        ? 'Guardar Viaje'
                        : 'Save Trip'}
                  </button>
                </div>
              </div>
            )}

            <div className="flex-grow overflow-y-auto space-y-2 pr-1">
              {activeRoute && activeRoute.waypoints.length > 0 ? (
                activeRoute.waypoints.map((wp, index) => (
                  <div
                    key={wp.id}
                    className="bg-white dark:bg-navy-900 border border-slate-200 dark:border-navy-800 px-3 py-2.5 rounded-lg flex justify-between items-center gap-2"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="w-6 h-6 rounded-full bg-fuchsia-100 dark:bg-fuchsia-600/30 border border-fuchsia-300 dark:border-fuchsia-400/60 text-fuchsia-800 dark:text-fuchsia-200 text-xs font-mono font-bold flex items-center justify-center shrink-0">
                        {index + 1}
                      </span>
                      <div className="min-w-0">
                        <p className="font-semibold text-xs text-slate-900 dark:text-white truncate">{wp.name}</p>
                        <p className="text-[11px] font-mono text-slate-600 dark:text-slate-400 tabular-nums">
                          {formatCoordinates(wp.lat, wp.lon, unitPreferences.coordFormat)}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => moveWaypoint(index, 'up')}
                        disabled={index === 0}
                        className="p-1 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white disabled:opacity-25"
                        title="Move up"
                      >
                        <i className="fas fa-chevron-up text-xs"></i>
                      </button>
                      <button
                        type="button"
                        onClick={() => moveWaypoint(index, 'down')}
                        disabled={index === activeRoute.waypoints.length - 1}
                        className="p-1 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white disabled:opacity-25"
                        title="Move down"
                      >
                        <i className="fas fa-chevron-down text-xs"></i>
                      </button>
                      <button
                        type="button"
                        onClick={() => removeWaypoint(wp.id)}
                        className="p-1 text-red-600 dark:text-red-400 hover:text-red-700 dark:hover:text-red-300"
                        title="Remove waypoint"
                      >
                        <i className="fas fa-trash text-xs"></i>
                      </button>
                    </div>
                  </div>
                ))
              ) : (
                <p className="text-xs text-slate-500 py-8 text-center">
                  {isEs
                    ? 'Carga una ruta de Baja Sur o agrega puntos de ruta desde el mapa.'
                    : 'Load a Baja Sur preset route or add waypoints from the chart.'}
                </p>
              )}
            </div>
          </div>

          {/* Right: Fuel/Range Estimator + AI Route Analysis */}
          <div className="lg:col-span-6 flex flex-col gap-4 overflow-y-auto">
            <section className="bg-slate-50 dark:bg-navy-950/60 border border-slate-200 dark:border-navy-800 rounded-xl p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-cyan-700 dark:text-cyan-300">
                  <i className="fas fa-gas-pump mr-1.5"></i>
                  {isEs ? 'Estimador de Distancia, ETA y Combustible' : 'Distance, ETA & Fuel Range'}
                </h3>
                <span className="font-mono text-xs text-slate-600 dark:text-slate-400 tabular-nums">
                  {fuelSummary.distanceDisplay} · ~{fuelSummary.estHours.toFixed(1)}h
                </span>
              </div>

              <div className="grid grid-cols-3 gap-2 text-center">
                <div className="bg-white dark:bg-navy-900 border border-slate-200 dark:border-navy-800 rounded-lg p-2.5">
                  <p className="text-[10px] uppercase text-slate-500 dark:text-slate-400">
                    {isEs ? 'Necesario' : 'Trip Fuel'}
                  </p>
                  <p className="text-base font-mono font-bold text-slate-900 dark:text-white tabular-nums">
                    {formatFuelVolume(fuelSummary.litersNeeded, unitPreferences.fuelUnit, 1)}
                  </p>
                </div>
                <div className="bg-white dark:bg-navy-900 border border-slate-200 dark:border-navy-800 rounded-lg p-2.5">
                  <p className="text-[10px] uppercase text-slate-500 dark:text-slate-400">
                    {isEs ? 'Útil (c/ reserva)' : 'Usable Fuel'}
                  </p>
                  <p className="text-base font-mono font-bold text-cyan-700 dark:text-cyan-300 tabular-nums">
                    {formatFuelVolume(fuelSummary.usableLiters, unitPreferences.fuelUnit, 1)}
                  </p>
                </div>
                <div className="bg-white dark:bg-navy-900 border border-slate-200 dark:border-navy-800 rounded-lg p-2.5">
                  <p className="text-[10px] uppercase text-slate-500 dark:text-slate-400">
                    {isEs ? 'Autonomía' : 'Safe Range'}
                  </p>
                  <p className="text-base font-mono font-bold text-emerald-700 dark:text-emerald-300 tabular-nums">
                    {fuelSummary.maxRangeDisplay}
                  </p>
                </div>
              </div>

              {fuelSummary.exceedsUsable && (
                <div className="p-2.5 rounded-lg bg-red-50 dark:bg-red-950/60 border border-red-300 dark:border-red-500/50 text-red-900 dark:text-red-200 text-xs">
                  <i className="fas fa-exclamation-triangle mr-1.5 text-red-600 dark:text-red-400"></i>
                  {isEs
                    ? 'Alerta: la ruta excede el combustible útil manteniendo la reserva de seguridad.'
                    : 'Warning: Planned route exceeds usable fuel while maintaining your safety reserve.'}
                </div>
              )}

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                <label className="block">
                  <span className="text-[11px] text-slate-600 dark:text-slate-400">Tank (L)</span>
                  <input
                    type="number"
                    min={10}
                    value={fuelSettings.tankCapacityLiters}
                    onChange={(e) =>
                      setFuelSettings((f) => ({
                        ...f,
                        tankCapacityLiters: Math.max(10, Number(e.target.value) || 10),
                      }))
                    }
                    className="mt-0.5 w-full bg-white dark:bg-navy-900 border border-slate-300 dark:border-navy-700 rounded px-2 py-1 font-mono text-slate-900 dark:text-white"
                  />
                </label>
                <label className="block">
                  <span className="text-[11px] text-slate-600 dark:text-slate-400">Fuel (%)</span>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={fuelSettings.currentFuelPercent}
                    onChange={(e) =>
                      setFuelSettings((f) => ({
                        ...f,
                        currentFuelPercent: Math.max(0, Math.min(100, Number(e.target.value) || 0)),
                      }))
                    }
                    className="mt-0.5 w-full bg-white dark:bg-navy-900 border border-slate-300 dark:border-navy-700 rounded px-2 py-1 font-mono text-slate-900 dark:text-white"
                  />
                </label>
                <label className="block">
                  <span className="text-[11px] text-slate-600 dark:text-slate-400">
                    {isLand ? 'L / 100km' : 'Burn (L/hr)'}
                  </span>
                  <input
                    type="number"
                    min={1}
                    step={0.5}
                    value={
                      isLand
                        ? fuelSettings.landConsumptionLitersPer100Km
                        : fuelSettings.marineBurnLitersPerHour
                    }
                    onChange={(e) => {
                      const val = Math.max(1, Number(e.target.value) || 1);
                      setFuelSettings((f) =>
                        isLand
                          ? { ...f, landConsumptionLitersPer100Km: val }
                          : { ...f, marineBurnLitersPerHour: val }
                      );
                    }}
                    className="mt-0.5 w-full bg-white dark:bg-navy-900 border border-slate-300 dark:border-navy-700 rounded px-2 py-1 font-mono text-slate-900 dark:text-white"
                  />
                </label>
                <label className="block">
                  <span className="text-[11px] text-slate-600 dark:text-slate-400">Reserve (%)</span>
                  <input
                    type="number"
                    min={5}
                    max={50}
                    value={fuelSettings.reservePercent}
                    onChange={(e) =>
                      setFuelSettings((f) => ({
                        ...f,
                        reservePercent: Math.max(5, Math.min(50, Number(e.target.value) || 20)),
                      }))
                    }
                    className="mt-0.5 w-full bg-white dark:bg-navy-900 border border-slate-300 dark:border-navy-700 rounded px-2 py-1 font-mono text-slate-900 dark:text-white"
                  />
                </label>
              </div>
            </section>

            {/* AI Route Analysis */}
            <section className="bg-slate-50 dark:bg-navy-950/60 border border-slate-200 dark:border-navy-800 rounded-xl p-4 space-y-3">
              <button
                type="button"
                onClick={handleGetAdvice}
                disabled={isLoading || !activeRoute || activeRoute.waypoints.length < 2}
                className="w-full bg-indigo-600 hover:bg-indigo-500 text-white font-bold py-2.5 px-4 rounded-lg text-xs sm:text-sm transition-colors disabled:opacity-40 flex items-center justify-center gap-2"
              >
                <i className={`fas ${isLoading ? 'fa-spinner fa-spin' : 'fa-brain'}`}></i>
                <span>
                  {isLoading
                    ? isEs
                      ? 'Analizando ruta...'
                      : 'Analyzing route...'
                    : isEs
                      ? 'Obtener Análisis IA de Ruta (BCS)'
                      : 'Get AI Route & Safety Briefing'}
                </span>
              </button>
              {advice && (
                <div className="p-3 bg-white dark:bg-navy-900 border border-slate-200 dark:border-navy-800 rounded-lg whitespace-pre-wrap text-xs text-slate-800 dark:text-slate-200 max-h-56 overflow-y-auto leading-relaxed">
                  {advice}
                </div>
              )}
            </section>
          </div>
        </div>
      )}

      {/* TAB: SAVED TRIPS (PER-USER WAYPOINT COLLECTIONS) */}
      {activeTab === 'trips' && (
        <div className="flex-grow overflow-y-auto space-y-3">
          {!authUser ? (
            <div className="p-4 rounded-xl bg-cyan-50 dark:bg-cyan-950/40 border border-cyan-300 dark:border-cyan-500/40 flex flex-wrap items-center justify-between gap-3">
              <div className="space-y-0.5">
                <p className="text-sm font-bold text-slate-900 dark:text-white">
                  <i className="fas fa-cloud-upload-alt mr-1.5 text-cyan-600 dark:text-cyan-400"></i>
                  {isEs
                    ? 'Sincroniza tus Viajes en todos tus dispositivos'
                    : 'Sync Your Saved Trips Across Devices'}
                </p>
                <p className="text-xs text-slate-700 dark:text-slate-300">
                  {isEs
                    ? 'Inicia sesión con Google para guardar tus Viajes, waypoints y configuración de AuraNav en la nube y recargarlos automáticamente al volver.'
                    : 'Sign in with Google to save your Trips, waypoints, and AuraNav settings to your account and reload them automatically whenever you return.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => void signInUser()}
                className="px-3.5 py-2 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-bold shrink-0"
              >
                <i className="fab fa-google mr-1.5"></i>
                {isEs ? 'Iniciar sesión con Google' : 'Sign in with Google'}
              </button>
            </div>
          ) : (
            <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-navy-950/70 border border-slate-200 dark:border-navy-800 flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                  <i className="fas fa-user-check text-emerald-600 dark:text-emerald-400"></i>
                  <span>
                    {isEs ? 'Viajes guardados de ' : 'Saved Trips for '}
                    {authUser.displayName || authUser.email}
                  </span>
                </p>
                <p className="text-[11px] text-slate-600 dark:text-slate-400">
                  {isEs
                    ? 'Tus viajes y waypoints se recargan automáticamente al iniciar sesión.'
                    : 'Your Trips and waypoints reload automatically whenever you sign in.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setActiveTab('route');
                  handleOpenSaveTrip();
                }}
                className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold"
              >
                <i className="fas fa-bookmark mr-1.5"></i>
                {isEs ? 'Guardar Ruta Actual como Viaje' : 'Save Current Route as Trip'}
              </button>
            </div>
          )}

          {savedTrips.length === 0 ? (
            <div className="p-8 text-center border border-dashed border-slate-300 dark:border-navy-800 rounded-xl space-y-2">
              <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                {isEs ? 'Aún no tienes Viajes guardados' : 'No saved Trips yet'}
              </p>
              <p className="text-xs text-slate-600 dark:text-slate-400 max-w-md mx-auto">
                {isEs
                  ? 'Marca waypoints en el mapa con la herramienta Marcar Punto o en Ruta Activa, luego presiona "Guardar Viaje" para conservarlos.'
                  : 'Drop waypoints on the map with the Mark Point tool or build a route in Active Route, then click "Save as Trip" to store it under your account.'}
              </p>
              <button
                type="button"
                onClick={() => {
                  setActiveTab('route');
                  handleOpenSaveTrip();
                }}
                className="mt-2 px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold"
              >
                <i className="fas fa-bookmark mr-1.5"></i>
                {isEs ? 'Guardar Ruta Actual como Viaje' : 'Save Active Route as Trip'}
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {savedTrips.map((trip) => {
                const distKm = totalDistanceKm(trip.waypoints);
                const isTripLand = trip.mode === 'land';
                const isCurrent = activeTripId === trip.id;
                return (
                  <div
                    key={trip.id}
                    className={`rounded-xl p-4 flex flex-col justify-between gap-3 border ${
                      isCurrent
                        ? 'bg-cyan-50/60 dark:bg-navy-950 border-cyan-500 dark:border-cyan-400/70'
                        : 'bg-slate-50 dark:bg-navy-950/70 border-slate-200 dark:border-navy-800'
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`text-[11px] font-semibold uppercase tracking-wider ${
                            isTripLand
                              ? 'text-amber-700 dark:text-amber-300'
                              : 'text-cyan-700 dark:text-cyan-300'
                          }`}
                        >
                          <i
                            className={`fas ${isTripLand ? 'fa-truck-pickup' : 'fa-ship'} mr-1.5`}
                          ></i>
                          {isTripLand
                            ? isEs
                              ? 'Viaje Terrestre'
                              : 'Land Trip'
                            : isEs
                              ? 'Viaje Marino'
                              : 'Marine Trip'}
                        </span>
                        <span className="font-mono text-xs text-slate-600 dark:text-slate-400 flex items-center gap-1.5">
                          <span>
                            {formatDistanceFromKm(distKm, unitPreferences.distanceUnit, 1)} ·{' '}
                            {trip.waypoints.length} WPs
                          </span>
                          {trip.synced && (
                            <i
                              className="fas fa-cloud text-emerald-600 dark:text-emerald-400 text-[10px]"
                              title={isEs ? 'Sincronizado en la nube' : 'Synced to cloud'}
                            ></i>
                          )}
                        </span>
                      </div>
                      <h3 className="text-sm font-bold text-slate-900 dark:text-white mt-1">
                        {trip.name}
                      </h3>
                      {trip.plannedDate && (
                        <p className="text-[11px] font-mono text-cyan-700 dark:text-cyan-300 mt-0.5">
                          <i className="fas fa-calendar-alt mr-1"></i>
                          {trip.plannedDate}
                        </p>
                      )}
                      {trip.description && (
                        <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
                          {trip.description}
                        </p>
                      )}
                    </div>

                    <div className="space-y-2 pt-2 border-t border-slate-200 dark:border-navy-800">
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                        {trip.waypoints.length > 0
                          ? trip.waypoints.map((w) => w.name).join(' → ')
                          : isEs
                            ? 'Sin waypoints aún'
                            : 'No waypoints yet'}
                      </p>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              loadTrip(trip.id);
                              setActiveTab('route');
                            }}
                            className="px-3 py-1.5 rounded-md bg-cyan-600 hover:bg-cyan-500 text-xs font-bold text-white"
                          >
                            {isCurrent
                              ? isEs
                                ? 'Activo'
                                : 'Active'
                              : isEs
                                ? 'Cargar Viaje'
                                : 'Load Trip'}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              loadTrip(trip.id);
                              setActiveView('dashboard');
                            }}
                            className="px-2.5 py-1.5 rounded-md bg-white hover:bg-slate-100 dark:bg-navy-800 dark:hover:bg-navy-700 border border-slate-300 dark:border-navy-700 text-xs font-semibold text-slate-800 dark:text-slate-200"
                            title={isEs ? 'Ver en mapa' : 'Open Trip on map'}
                          >
                            <i className="fas fa-map mr-1 text-cyan-600 dark:text-cyan-400"></i>
                            {isEs ? 'Mapa' : 'Map'}
                          </button>
                          <button
                            type="button"
                            onClick={() => exportRouteGPX(trip)}
                            className="px-2 py-1.5 rounded-md bg-white hover:bg-slate-100 dark:bg-navy-800 dark:hover:bg-navy-700 border border-slate-300 dark:border-navy-700 text-xs font-semibold text-amber-700 dark:text-amber-300"
                            title="Export GPX"
                          >
                            GPX
                          </button>
                        </div>

                        {confirmDeleteTripId === trip.id ? (
                          <div className="flex items-center gap-1 text-xs">
                            <button
                              type="button"
                              onClick={() => {
                                void deleteTrip(trip.id);
                                setConfirmDeleteTripId(null);
                              }}
                              className="px-2 py-1 rounded bg-red-600 text-white font-bold"
                            >
                              {isEs ? 'Borrar' : 'Delete'}
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteTripId(null)}
                              className="px-2 py-1 rounded bg-slate-200 dark:bg-navy-800 text-slate-700 dark:text-slate-300"
                            >
                              {isEs ? 'No' : 'Cancel'}
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteTripId(trip.id)}
                            className="p-1.5 rounded text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40"
                            title={isEs ? 'Eliminar viaje' : 'Delete Trip'}
                          >
                            <i className="fas fa-trash text-xs"></i>
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: BAJA CALIFORNIA SUR PRESET ROUTES */}
      {activeTab === 'presets' && (
        <div className="flex-grow overflow-y-auto grid grid-cols-1 md:grid-cols-2 gap-3">
          {BAJA_PRESET_ROUTES.map((preset) => {
            const distKm = totalDistanceKm(preset.waypoints);
            const isPresetLand = preset.mode === 'land';
            return (
              <div
                key={preset.id}
                className="bg-slate-50 dark:bg-navy-950/70 border border-slate-200 dark:border-navy-800 rounded-xl p-4 flex flex-col justify-between gap-3"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`text-[11px] font-semibold uppercase tracking-wider ${
                        isPresetLand
                          ? 'text-amber-700 dark:text-amber-300'
                          : 'text-cyan-700 dark:text-cyan-300'
                      }`}
                    >
                      <i
                        className={`fas ${isPresetLand ? 'fa-truck-pickup' : 'fa-ship'} mr-1.5`}
                      ></i>
                      {isPresetLand ? 'Land Touring' : 'Marine Expedition'}
                    </span>
                    <span className="font-mono text-xs text-slate-600 dark:text-slate-400">
                      {formatDistanceFromKm(distKm, unitPreferences.distanceUnit, 1)} ·{' '}
                      {preset.waypoints.length} WPs
                    </span>
                  </div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white mt-1">{preset.name}</h3>
                  {preset.description && (
                    <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">{preset.description}</p>
                  )}
                </div>

                <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-200 dark:border-navy-800">
                  <span className="text-[11px] text-slate-500 truncate">
                    {preset.waypoints.map((w) => w.name).join(' → ')}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleLoadPreset(preset)}
                    className="px-3 py-1.5 rounded-md bg-cyan-600 hover:bg-cyan-500 text-xs font-bold text-white shrink-0"
                  >
                    {isEs ? 'Cargar Ruta' : 'Load Route'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* TAB 3: SURVEY TRANSECT GENERATOR */}
      {activeTab === 'transects' && (
        <div className="flex-grow min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-4 overflow-y-auto">
          <form
            onSubmit={handleGenerateTransect}
            className="lg:col-span-5 bg-slate-50 dark:bg-navy-950/70 border border-slate-200 dark:border-navy-800 rounded-xl p-4 space-y-3 h-fit"
          >
            <h3 className="text-sm font-bold text-amber-700 dark:text-yellow-300">
              <i className="fas fa-draw-polygon mr-1.5"></i>
              {isEs ? 'Generador de Transectos Científicos' : 'Survey Transect Generator'}
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              {isEs
                ? 'Genera estaciones georreferenciadas desde tu posición actual para censos de flora o fauna.'
                : 'Generate georeferenced sampling stations from your current GPS position for flora/fauna surveys.'}
            </p>

            <div>
              <label className="block text-xs text-slate-700 dark:text-slate-300 mb-1">Transect Name</label>
              <input
                type="text"
                value={transectName}
                onChange={(e) => setTransectName(e.target.value)}
                className="w-full bg-white dark:bg-navy-900 border border-slate-300 dark:border-navy-700 rounded-md px-2.5 py-1.5 text-xs text-slate-900 dark:text-white"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <label className="block text-xs text-slate-700 dark:text-slate-300">
                Pattern
                <select
                  value={transectPattern}
                  onChange={(e) => setTransectPattern(e.target.value as 'linear' | 'grid')}
                  className="mt-1 w-full bg-white dark:bg-navy-900 border border-slate-300 dark:border-navy-700 rounded-md px-2 py-1.5 text-xs text-slate-900 dark:text-white"
                >
                  <option value="linear">Linear Line</option>
                  <option value="grid">3-Line Survey Grid</option>
                </select>
              </label>
              <label className="block text-xs text-slate-700 dark:text-slate-300">
                Stations
                <input
                  type="number"
                  min={2}
                  max={20}
                  value={stationCount}
                  onChange={(e) => setStationCount(Number(e.target.value) || 4)}
                  className="mt-1 w-full bg-white dark:bg-navy-900 border border-slate-300 dark:border-navy-700 rounded-md px-2 py-1.5 text-xs font-mono text-slate-900 dark:text-white"
                />
              </label>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <label className="block text-xs text-slate-700 dark:text-slate-300">
                Spacing (km)
                <input
                  type="number"
                  min={0.1}
                  step={0.1}
                  value={spacingKm}
                  onChange={(e) => setSpacingKm(Number(e.target.value) || 0.5)}
                  className="mt-1 w-full bg-white dark:bg-navy-900 border border-slate-300 dark:border-navy-700 rounded-md px-2 py-1.5 text-xs font-mono text-slate-900 dark:text-white"
                />
              </label>
              <label className="block text-xs text-slate-700 dark:text-slate-300">
                Bearing (°)
                <input
                  type="number"
                  min={0}
                  max={359}
                  value={transectBearing}
                  onChange={(e) => setTransectBearing(Number(e.target.value) || 0)}
                  className="mt-1 w-full bg-white dark:bg-navy-900 border border-slate-300 dark:border-navy-700 rounded-md px-2 py-1.5 text-xs font-mono text-slate-900 dark:text-white"
                />
              </label>
            </div>

            <button
              type="submit"
              className="w-full py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs"
            >
              <i className="fas fa-plus mr-1.5"></i>
              {isEs ? 'Crear Transecto en Mapa' : 'Plot Transect on Chart'}
            </button>
          </form>

          <div className="lg:col-span-7 space-y-2.5">
            {transects.length === 0 ? (
              <div className="p-8 text-center border border-dashed border-slate-300 dark:border-navy-800 rounded-xl text-xs text-slate-500">
                No active survey transects yet. Create one on the left to plot sampling stations.
              </div>
            ) : (
              transects.map((tr) => (
                <div
                  key={tr.id}
                  className="bg-slate-50 dark:bg-navy-950/70 border border-slate-200 dark:border-navy-800 rounded-xl p-3.5 flex items-center justify-between gap-3"
                >
                  <div>
                    <p className="text-sm font-bold text-slate-900 dark:text-white">{tr.name}</p>
                    <p className="text-xs text-slate-600 dark:text-slate-400 font-mono">
                      {tr.stations.length} stations · {totalDistanceKm(tr.stations).toFixed(2)} km ·{' '}
                      {new Date(tr.createdAt).toLocaleTimeString()}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => removeTransect(tr.id)}
                    className="px-2.5 py-1.5 rounded bg-slate-200 hover:bg-red-100 dark:bg-navy-800 dark:hover:bg-red-900/60 text-xs text-red-700 dark:text-red-300"
                  >
                    <i className="fas fa-trash"></i>
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* TAB 4: GPS BREADCRUMB TRACK RECORDINGS */}
      {activeTab === 'tracks' && (
        <div className="flex-grow overflow-y-auto space-y-3">
          <div className="bg-slate-50 dark:bg-navy-950/70 border border-slate-200 dark:border-navy-800 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                {activeTrack
                  ? `${isEs ? 'Grabando:' : 'Recording:'} ${activeTrack.name}`
                  : isEs
                    ? 'Grabador de Recorrido GPS'
                    : 'GPS Breadcrumb Track Recorder'}
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-400 font-mono">
                {activeTrack
                  ? `${activeTrack.points.length} pts · ${totalDistanceKm(activeTrack.points).toFixed(2)} km`
                  : isEs
                    ? 'Registra tu trayectoria real en campo y expórtala a GPX.'
                    : 'Record your field path offline in IndexedDB and export to GPX.'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => (activeTrack ? void stopTrackRecording() : startTrackRecording())}
              className={`px-4 py-2 rounded-lg text-xs font-bold text-white ${
                activeTrack ? 'bg-red-600 hover:bg-red-500' : 'bg-cyan-600 hover:bg-cyan-500'
              }`}
            >
              <i className={`fas ${activeTrack ? 'fa-stop' : 'fa-circle'} mr-1.5`}></i>
              {activeTrack
                ? isEs
                  ? 'Detener y Guardar'
                  : 'Stop & Save Track'
                : isEs
                  ? 'Iniciar Grabación'
                  : 'Start Recording'}
            </button>
          </div>

          {savedTracks.length === 0 ? (
            <div className="p-8 text-center border border-dashed border-slate-300 dark:border-navy-800 rounded-xl text-xs text-slate-500">
              No saved tracks yet. Start recording to save your expedition track for GPX export.
            </div>
          ) : (
            savedTracks.map((tr) => (
              <div
                key={tr.id}
                className="bg-slate-50 dark:bg-navy-950/70 border border-slate-200 dark:border-navy-800 rounded-xl p-3.5 flex flex-wrap items-center justify-between gap-3"
              >
                <div>
                  <p className="text-sm font-bold text-slate-900 dark:text-white">{tr.name}</p>
                  <p className="text-xs text-slate-600 dark:text-slate-400 font-mono">
                    {tr.mode.toUpperCase()} · {tr.points.length} pts ·{' '}
                    {totalDistanceKm(tr.points).toFixed(2)} km ·{' '}
                    {new Date(tr.startedAt).toLocaleString()}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => exportTrackGPX(tr)}
                    className="px-3 py-1.5 rounded bg-white hover:bg-slate-100 dark:bg-navy-800 dark:hover:bg-navy-700 border border-slate-300 dark:border-navy-700 text-xs font-semibold text-amber-700 dark:text-amber-300"
                  >
                    <i className="fas fa-download mr-1"></i>GPX
                  </button>
                  <button
                    type="button"
                    onClick={() => void deleteSavedTrack(tr.id)}
                    className="px-2.5 py-1.5 rounded bg-slate-200 hover:bg-red-100 dark:bg-navy-800 dark:hover:bg-red-900/60 text-xs text-red-700 dark:text-red-300"
                    title="Delete track"
                  >
                    <i className="fas fa-trash"></i>
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
};

export default RoutePlanner;
