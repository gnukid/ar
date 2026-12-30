import React, { useState, createContext, useEffect, useMemo, useRef, useCallback } from 'react';
import { useNavigationData } from './hooks/useNavigationData';
import { useOnlineStatus } from './hooks/useOnlineStatus';
import {
  NavigationContextType,
  Route,
  Alarm,
  AnchorStatus,
  VisualOptions,
  Waypoint,
  AlarmSettings,
  LogEntry,
  OperationMode,
  GpsSourceMode,
  UserRole,
  Language,
  ThemeMode,
  FuelSettings,
  CitizenScienceObservation,
  TrackRecording,
  SurveyTransect,
  QuickSightingDraftCoord,
  MapPickTarget,
  PickedMapCoord,
} from './types';
import Dashboard from './components/Dashboard';
import RoutePlanner from './components/RoutePlanner';
import AlertsPanel from './components/AlertsPanel';
import SettingsPanel from './components/SettingsPanel';
import NavLogPanel from './components/NavLogPanel';
import CitizenSciencePanel from './components/CitizenSciencePanel';
import SafetyBrmPanel from './components/SafetyBrmPanel';
import QuickSightingModal from './components/QuickSightingModal';
import OnboardingModal from './components/OnboardingModal';
import PWAInstallButton from './components/PWAInstallButton';
import LegalModal, { LegalTab } from './components/LegalModal';
import FeedbackModal from './components/FeedbackModal';
import QuickStartGuideModal from './components/QuickStartGuideModal';
import { getDynamicNavAdvice } from './services/geminiService';

const OOTO_LOGO_SRC = '/assets/aistudio/Ooto_Wavelt_Logo-removebg-youtube_b7c44a62.png';

function detectStandaloneLegalRoute(): LegalTab | null {
  if (typeof window === 'undefined') return null;
  const p = window.location.pathname.toLowerCase().replace(/\/+$/, '');
  if (p === '/privacy' || p === '/privacy-policy') return 'privacy';
  if (p === '/terms' || p === '/terms-of-service') return 'terms';
  if (p === '/limited-use' || p === '/google-limited-use') return 'limited-use';
  return null;
}
import {
  clearPersistedNavLogs,
  deleteLocalObservation,
  deleteTrackRecording,
  getAllLocalObservations,
  getAllSavedTracks,
  getPersistedNavLogs,
  saveLocalObservation,
  saveNavLogEntry,
  saveTrackRecording,
} from './services/offlineStore';
import { BAJA_PRESET_ROUTES, BAJA_PROTECTED_AREAS } from './data/bajaSurData';
import { t } from './data/i18n';

export const NavigationContext = createContext<NavigationContextType | null>(null);

const PREFS_KEY = 'auranav_bcs_prefs_v1';
const THEME_KEY = 'auranav_theme';
const TRANSECTS_KEY = 'auranav_bcs_transects_v1';
const ONBOARDING_KEY = 'auranav_onboarding_done';

const haversineMeters = (lat1: number, lon1: number, lat2: number, lon2: number) => {
  const R = 6371e3;
  const φ1 = (lat1 * Math.PI) / 180;
  const φ2 = (lat2 * Math.PI) / 180;
  const Δφ = ((lat2 - lat1) * Math.PI) / 180;
  const Δλ = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(Δφ / 2) * Math.sin(Δφ / 2) +
    Math.cos(φ1) * Math.cos(φ2) * Math.sin(Δλ / 2) * Math.sin(Δλ / 2);
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
};

function loadSavedPrefs() {
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

const DEFAULT_FUEL_SETTINGS: FuelSettings = {
  tankCapacityLiters: 180,
  currentFuelPercent: 80,
  marineBurnLitersPerHour: 22,
  cruiseSpeedKnots: 12,
  landConsumptionLitersPer100Km: 13,
  landCruiseKmh: 55,
  reservePercent: 25,
};

const App: React.FC = () => {
  const savedPrefs = useMemo(() => loadSavedPrefs(), []);
  const isOnline = useOnlineStatus();

  // --- CORE PROFILE & MODE STATE ---
  const [operationMode, setOperationMode] = useState<OperationMode>(
    savedPrefs.operationMode === 'land' ? 'land' : 'marine'
  );
  const [gpsSource, setGpsSource] = useState<GpsSourceMode>(
    savedPrefs.gpsSource === 'live' ? 'live' : 'simulation'
  );
  const [userRole, setUserRole] = useState<UserRole>(
    savedPrefs.userRole === 'crew' || savedPrefs.userRole === 'observer'
      ? savedPrefs.userRole
      : 'captain'
  );
  const [language, setLanguage] = useState<Language>(
    savedPrefs.language === 'es' ? 'es' : 'en'
  );
  const [themeMode, setThemeMode] = useState<ThemeMode>(() => {
    try {
      const direct = localStorage.getItem(THEME_KEY);
      if (direct === 'light' || direct === 'dark') return direct;
    } catch {
      // ignore storage errors
    }
    return savedPrefs.themeMode === 'light' ? 'light' : 'dark';
  });

  const toggleThemeMode = useCallback(() => {
    setThemeMode((prev) => (prev === 'dark' ? 'light' : 'dark'));
  }, []);

  // Sync <html class="dark">, color-scheme, and theme-color meta tag
  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('dark', themeMode === 'dark');
    root.style.colorScheme = themeMode;
    const themeMeta = document.querySelector('meta[name="theme-color"]');
    if (themeMeta) {
      themeMeta.setAttribute('content', themeMode === 'dark' ? '#061326' : '#ffffff');
    }
    try {
      localStorage.setItem(THEME_KEY, themeMode);
    } catch {
      // ignore storage errors
    }
  }, [themeMode]);

  const [activeView, setActiveView] = useState<'dashboard' | 'route' | 'science' | 'safety'>('dashboard');
  const [activeRoute, setActiveRoute] = useState<Route | null>(() => BAJA_PRESET_ROUTES[0]);

  // --- NAVIGATION TELEMETRY & LIVE WEATHER ---
  const { ownShip, aisTargets, weather, refreshWeather, isWeatherLoading, jumpSimulationTo } =
    useNavigationData(operationMode, gpsSource, isOnline);

  // --- ALARMS, SAFETY, ANCHOR & MODALS ---
  const [alarms, setAlarms] = useState<Alarm[]>([]);
  const [isAlertsPanelOpen, setIsAlertsPanelOpen] = useState(false);
  const [mobWaypoint, setMobWaypoint] = useState<{ lat: number; lon: number } | null>(null);
  const [mobConfirmOpen, setMobConfirmOpen] = useState(false);
  const [anchorStatus, setAnchorStatus] = useState<AnchorStatus>({
    active: false,
    lat: 0,
    lon: 0,
    radius: 50,
  });
  const [anchorModalOpen, setAnchorModalOpen] = useState(false);
  const [anchorRadiusInput, setAnchorRadiusInput] = useState('50');

  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isNavLogOpen, setIsNavLogOpen] = useState(false);
  const [isFeedbackOpen, setIsFeedbackOpen] = useState(false);
  const [isHelpGuideOpen, setIsHelpGuideOpen] = useState(false);
  const [legalModalTab, setLegalModalTab] = useState<LegalTab | null>(null);
  const [standaloneLegalTab, setStandaloneLegalTab] = useState<LegalTab | null>(() =>
    detectStandaloneLegalRoute()
  );
  const [quickSightingCoord, setQuickSightingCoord] = useState<QuickSightingDraftCoord | null>(null);
  const [mapPickTarget, setMapPickTarget] = useState<MapPickTarget | null>(null);
  const [citizenSciencePickedCoord, setCitizenSciencePickedCoord] = useState<PickedMapCoord | null>(
    null
  );
  const [showOnboarding, setShowOnboarding] = useState<boolean>(() => {
    if (detectStandaloneLegalRoute()) return false;
    try {
      return localStorage.getItem(ONBOARDING_KEY) !== '1';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    const onPopState = () => {
      setStandaloneLegalTab(detectStandaloneLegalRoute());
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const [visualOptions, setVisualOptions] = useState<VisualOptions>({
    showMaps: true,
    showGrid: true,
    showTopography: false,
    showDepthContours: true,
    showSurface: true,
    showWeatherOverlay: false,
    showSightings: true,
    showProtectedAreas: true,
    showTrack: true,
    showTransects: true,
  });

  const [alarmSettings, setAlarmSettings] = useState<AlarmSettings>(() => ({
    cpaThresholdNm: savedPrefs.alarmSettings?.cpaThresholdNm ?? 1.0,
    tcpaThresholdMin: savedPrefs.alarmSettings?.tcpaThresholdMin ?? 10,
    minDepthMeters: savedPrefs.alarmSettings?.minDepthMeters ?? 3.5,
    geofenceAlertsEnabled: savedPrefs.alarmSettings?.geofenceAlertsEnabled ?? true,
  }));

  const [fuelSettings, setFuelSettings] = useState<FuelSettings>(() => ({
    ...DEFAULT_FUEL_SETTINGS,
    ...(savedPrefs.fuelSettings ?? {}),
  }));

  const [gmpQuotaExceeded, setGmpQuotaExceeded] = useState<boolean>(false);
  const [navAdvice, setNavAdvice] = useState<string>(
    'Ready. Click refresh for AI field navigation advice.'
  );
  const [isAdviceLoading, setIsAdviceLoading] = useState<boolean>(false);

  // --- OFFLINE-PERSISTED FIELD DATA ---
  const [navLog, setNavLog] = useState<LogEntry[]>([]);
  const [localSightings, setLocalSightings] = useState<CitizenScienceObservation[]>([]);
  const [syncedSightings, setSyncedSightings] = useState<CitizenScienceObservation[]>([]);
  const [activeTrack, setActiveTrack] = useState<TrackRecording | null>(null);
  const [savedTracks, setSavedTracks] = useState<TrackRecording[]>([]);
  const [transects, setTransects] = useState<SurveyTransect[]>(() => {
    try {
      const raw = localStorage.getItem(TRANSECTS_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });

  // Track which CONANP zones have already triggered an entry alert this session
  const alertedZonesRef = useRef<Set<string>>(new Set());

  // Persist user preferences
  useEffect(() => {
    try {
      localStorage.setItem(
        PREFS_KEY,
        JSON.stringify({
          operationMode,
          gpsSource,
          userRole,
          language,
          themeMode,
          alarmSettings,
          fuelSettings,
        })
      );
    } catch {
      // ignore storage errors
    }
  }, [operationMode, gpsSource, userRole, language, themeMode, alarmSettings, fuelSettings]);

  useEffect(() => {
    try {
      localStorage.setItem(TRANSECTS_KEY, JSON.stringify(transects));
    } catch {
      // ignore storage errors
    }
  }, [transects]);

  // Boot offline IndexedDB stores
  useEffect(() => {
    let active = true;
    Promise.all([getAllLocalObservations(), getAllSavedTracks(), getPersistedNavLogs()])
      .then(([obs, tracks, logs]) => {
        if (!active) return;
        setLocalSightings(obs);
        setSavedTracks(tracks);
        setNavLog(logs);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const handleQuotaExceeded = () => setGmpQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', handleQuotaExceeded);
    return () => window.removeEventListener('gmp-quota-exceeded', handleQuotaExceeded);
  }, []);

  // Merge local drafts + synced sheet sightings
  const allSightings = useMemo(() => {
    const combined = [...localSightings, ...syncedSightings];
    return combined.sort((a, b) => (b.timestamp || '').localeCompare(a.timestamp || ''));
  }, [localSightings, syncedSightings]);

  // Active CONANP Protected Areas enclosing current GPS position
  const activeProtectedZones = useMemo(
    () =>
      BAJA_PROTECTED_AREAS.filter(
        (z) => haversineMeters(ownShip.lat, ownShip.lon, z.lat, z.lon) <= z.radiusMeters
      ),
    [ownShip.lat, ownShip.lon]
  );

  // --- CITIZEN SCIENCE LOCAL STORE HELPERS ---
  const upsertLocalSighting = useCallback(async (obs: CitizenScienceObservation) => {
    await saveLocalObservation(obs);
    setLocalSightings((prev) => {
      const idx = prev.findIndex((o) => o.id === obs.id);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = obs;
        return next;
      }
      return [obs, ...prev];
    });
  }, []);

  const removeLocalSighting = useCallback(async (id: string) => {
    await deleteLocalObservation(id);
    setLocalSightings((prev) => prev.filter((o) => o.id !== id));
  }, []);

  // --- ROUTE HELPERS ---
  const updateRoute = (route: Route) => {
    setActiveRoute(route);
  };

  const addWaypointAtCoord = (lat: number, lon: number, name?: string, notes?: string) => {
    const cleanName = name?.trim();
    const cleanNotes = notes?.trim();
    if (!activeRoute) {
      const newWaypoint: Waypoint = {
        id: `wp-${Date.now()}`,
        name: cleanName || 'WP 1',
        lat,
        lon,
        ...(cleanNotes ? { notes: cleanNotes } : {}),
      };
      updateRoute({
        id: `route-custom-${Date.now()}`,
        name: operationMode === 'land' ? 'Custom Land Route' : 'Custom Marine Route',
        mode: operationMode,
        waypoints: [newWaypoint],
      });
      return;
    }
    const newWaypoint: Waypoint = {
      id: `wp-${Date.now()}`,
      name: cleanName || `WP ${activeRoute.waypoints.length + 1}`,
      lat,
      lon,
      ...(cleanNotes ? { notes: cleanNotes } : {}),
    };
    updateRoute({ ...activeRoute, waypoints: [...activeRoute.waypoints, newWaypoint] });
  };

  // --- TRACK RECORDING ---
  const startTrackRecording = (name?: string) => {
    const label =
      name ||
      `${operationMode === 'land' ? 'Land' : 'Marine'} Track ${new Date().toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
      })}`;
    setActiveTrack({
      id: `track-${Date.now()}`,
      name: label,
      mode: operationMode,
      startedAt: Date.now(),
      isActive: true,
      points: [
        {
          lat: ownShip.lat,
          lon: ownShip.lon,
          timestamp: Date.now(),
          sog: ownShip.sog,
          altitude: ownShip.altitude,
        },
      ],
    });
  };

  const stopTrackRecording = async () => {
    if (!activeTrack) return;
    const finished: TrackRecording = {
      ...activeTrack,
      endedAt: Date.now(),
      isActive: false,
    };
    setActiveTrack(null);
    await saveTrackRecording(finished);
    setSavedTracks((prev) => [finished, ...prev]);
  };

  const deleteSavedTrack = async (id: string) => {
    await deleteTrackRecording(id);
    setSavedTracks((prev) => prev.filter((tr) => tr.id !== id));
  };

  // Append breadcrumb point while recording
  useEffect(() => {
    if (!activeTrack) return;
    const lastPt = activeTrack.points[activeTrack.points.length - 1];
    const now = Date.now();
    const movedMeters = lastPt
      ? haversineMeters(lastPt.lat, lastPt.lon, ownShip.lat, ownShip.lon)
      : 999;
    const elapsedMs = lastPt ? now - lastPt.timestamp : 99999;

    if (movedMeters >= 15 || elapsedMs >= 10000) {
      setActiveTrack((prev) => {
        if (!prev) return null;
        return {
          ...prev,
          points: [
            ...prev.points,
            {
              lat: ownShip.lat,
              lon: ownShip.lon,
              timestamp: now,
              sog: ownShip.sog,
              altitude: ownShip.altitude,
            },
          ],
        };
      });
    }
  }, [ownShip.lat, ownShip.lon, activeTrack]);

  // --- TRANSECTS ---
  const addTransect = (transect: SurveyTransect) => {
    setTransects((prev) => [transect, ...prev]);
  };

  const removeTransect = (id: string) => {
    setTransects((prev) => prev.filter((tr) => tr.id !== id));
  };

  // --- AI NAV ADVICE (on-demand) ---
  const refreshNavAdvice = async () => {
    if (isAdviceLoading) return;
    setIsAdviceLoading(true);
    try {
      const advice = await getDynamicNavAdvice(
        ownShip,
        operationMode === 'marine' ? aisTargets : [],
        activeRoute,
        weather,
        operationMode,
        language
      );
      setNavAdvice(advice);
    } finally {
      setIsAdviceLoading(false);
    }
  };

  // --- PERSISTENT EXPEDITION LOGBOOK ---
  const ownShipRef = useRef(ownShip);
  const weatherRef = useRef(weather);
  const modeRef = useRef(operationMode);
  useEffect(() => {
    ownShipRef.current = ownShip;
    weatherRef.current = weather;
    modeRef.current = operationMode;
  }, [ownShip, weather, operationMode]);

  useEffect(() => {
    const logInterval = setInterval(() => {
      const s = ownShipRef.current;
      const w = weatherRef.current;
      const entry: LogEntry = {
        timestamp: Date.now(),
        lat: s.lat,
        lon: s.lon,
        sog: s.sog,
        cog: s.cog,
        depth: s.depth,
        altitude: s.altitude,
        windSpeed: w.windSpeed,
        mode: modeRef.current,
        manual: false,
      };
      setNavLog((prev) => [...prev.slice(-499), entry]);
      void saveNavLogEntry(entry);
    }, 60000);
    return () => clearInterval(logInterval);
  }, []);

  const addManualLogNote = (note: string, coords?: QuickSightingDraftCoord) => {
    const entry: LogEntry = {
      timestamp: Date.now(),
      lat: coords ? coords.lat : ownShip.lat,
      lon: coords ? coords.lon : ownShip.lon,
      sog: ownShip.sog,
      cog: ownShip.cog,
      depth: ownShip.depth,
      altitude: ownShip.altitude,
      windSpeed: weather.windSpeed,
      mode: operationMode,
      note,
      manual: true,
    };
    setNavLog((prev) => [...prev, entry]);
    void saveNavLogEntry(entry);
  };

  const clearNavLog = () => {
    setNavLog([]);
    void clearPersistedNavLogs();
  };

  // --- ALARM LOGIC (CPA, ANCHOR, SHALLOW DEPTH, CONANP GEOFENCE) ---
  const triggerAlarm = useCallback(
    (alarmInfo: Omit<Alarm, 'id' | 'timestamp' | 'acknowledged'>, autoOpen = true) => {
      const newAlarm: Alarm = {
        id: `${alarmInfo.type}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        timestamp: Date.now(),
        acknowledged: false,
        ...alarmInfo,
      };
      setAlarms((prev) => [newAlarm, ...prev]);
      if (autoOpen) setIsAlertsPanelOpen(true);
    },
    []
  );

  useEffect(() => {
    // Marine-only alarms: CPA, Anchor Watch, Shallow Depth
    if (operationMode === 'marine') {
      aisTargets.forEach((target) => {
        if (
          target.cpa < alarmSettings.cpaThresholdNm &&
          target.tcpa < alarmSettings.tcpaThresholdMin
        ) {
          const exists = alarms.some(
            (a) => a.type === 'cpa' && a.targetId === target.id && !a.acknowledged
          );
          if (!exists) {
            triggerAlarm({
              type: 'cpa',
              message: `Collision risk: ${target.name} (CPA ${target.cpa.toFixed(2)} NM)`,
              targetId: target.id,
            });
          }
        }
      });

      if (anchorStatus.active) {
        const distance = haversineMeters(
          ownShip.lat,
          ownShip.lon,
          anchorStatus.lat,
          anchorStatus.lon
        );
        if (distance > anchorStatus.radius) {
          const exists = alarms.some((a) => a.type === 'anchor' && !a.acknowledged);
          if (!exists) {
            triggerAlarm({
              type: 'anchor',
              message: `Anchor Dragging! Drifted ${Math.round(distance)}m beyond ${anchorStatus.radius}m radius.`,
            });
          }
        }
      }

      if (ownShip.depth > 0 && ownShip.depth < alarmSettings.minDepthMeters) {
        const exists = alarms.some((a) => a.type === 'depth' && !a.acknowledged);
        if (!exists) {
          triggerAlarm(
            {
              type: 'depth',
              message: `Shallow water alert: ${ownShip.depth.toFixed(1)}m (min ${alarmSettings.minDepthMeters}m).`,
            },
            false
          );
        }
      }
    }

    // CONANP Protected Area Geofence Entry Alert (non-spamming once per zone)
    if (alarmSettings.geofenceAlertsEnabled) {
      activeProtectedZones.forEach((zone) => {
        if (!alertedZonesRef.current.has(zone.id)) {
          alertedZonesRef.current.add(zone.id);
          const name = language === 'es' ? zone.nameEs : zone.nameEn;
          triggerAlarm(
            {
              type: 'geofence',
              message: `${language === 'es' ? 'Ingresando a ANP:' : 'Entering Protected Area:'} ${name}${
                zone.maxSpeedKnots && operationMode === 'marine'
                  ? ` (Max ${zone.maxSpeedKnots} kn)`
                  : ''
              }`,
              targetId: zone.id,
            },
            false
          );
        }
      });
    }
  }, [
    operationMode,
    aisTargets,
    ownShip.lat,
    ownShip.lon,
    ownShip.depth,
    anchorStatus,
    alarmSettings,
    activeProtectedZones,
    language,
    alarms,
    triggerAlarm,
  ]);

  const acknowledgeAlarm = (id: string) => {
    setAlarms((prev) => prev.map((a) => (a.id === id ? { ...a, acknowledged: true } : a)));
  };

  const closeAllOverlays = () => {
    setIsAlertsPanelOpen(false);
    setIsNavLogOpen(false);
    setIsSettingsOpen(false);
    setIsFeedbackOpen(false);
    setIsHelpGuideOpen(false);
    setLegalModalTab(null);
    setMobConfirmOpen(false);
    setAnchorModalOpen(false);
  };

  const hasOpenOverlay =
    isAlertsPanelOpen ||
    isNavLogOpen ||
    isSettingsOpen ||
    isFeedbackOpen ||
    isHelpGuideOpen ||
    legalModalTab !== null ||
    mobConfirmOpen ||
    anchorModalOpen;

  const startMapPick = useCallback((target: MapPickTarget) => {
    setIsAlertsPanelOpen(false);
    setIsNavLogOpen(false);
    setIsSettingsOpen(false);
    setIsFeedbackOpen(false);
    setIsHelpGuideOpen(false);
    setLegalModalTab(null);
    setMobConfirmOpen(false);
    setAnchorModalOpen(false);
    setMapPickTarget(target);
    setActiveView('dashboard');
  }, []);

  const cancelMapPick = useCallback(() => {
    setMapPickTarget((prev) => {
      if (prev === 'citizen_science') {
        setActiveView('science');
      }
      return null;
    });
  }, []);

  const completeMapPick = useCallback((lat: number, lon: number) => {
    setMapPickTarget((prev) => {
      if (prev === 'quick_sighting') {
        setQuickSightingCoord({ lat, lon });
      } else if (prev === 'citizen_science') {
        setCitizenSciencePickedCoord({ lat, lon, ts: Date.now() });
        setActiveView('science');
      }
      return null;
    });
  }, []);

  const clearCitizenSciencePickedCoord = useCallback(() => {
    setCitizenSciencePickedCoord(null);
  }, []);

  const openCitizenScienceAtCoord = useCallback((coords: QuickSightingDraftCoord) => {
    setMapPickTarget(null);
    setCitizenSciencePickedCoord({ lat: coords.lat, lon: coords.lon, ts: Date.now() });
    setActiveView('science');
  }, []);

  const toggleView = (view: 'dashboard' | 'route' | 'science' | 'safety') => {
    setMapPickTarget(null);
    if (hasOpenOverlay) {
      closeAllOverlays();
      setActiveView(view);
      return;
    }
    if (view === 'dashboard') {
      setActiveView('dashboard');
      return;
    }
    setActiveView((prev) => (prev === view ? 'dashboard' : view));
  };

  const toggleOverlayPanel = (
    panel: 'alerts' | 'navlog' | 'settings' | 'feedback' | 'legal' | 'help'
  ) => {
    const isCurrentlyOpen =
      (panel === 'alerts' && isAlertsPanelOpen) ||
      (panel === 'navlog' && isNavLogOpen) ||
      (panel === 'settings' && isSettingsOpen) ||
      (panel === 'feedback' && isFeedbackOpen) ||
      (panel === 'help' && isHelpGuideOpen) ||
      (panel === 'legal' && legalModalTab !== null);

    closeAllOverlays();
    if (!isCurrentlyOpen) {
      if (panel === 'alerts') setIsAlertsPanelOpen(true);
      if (panel === 'navlog') setIsNavLogOpen(true);
      if (panel === 'settings') setIsSettingsOpen(true);
      if (panel === 'feedback') setIsFeedbackOpen(true);
      if (panel === 'help') setIsHelpGuideOpen(true);
      if (panel === 'legal') setLegalModalTab('privacy');
    }
  };

  const openLegalTab = (tab: LegalTab) => {
    closeAllOverlays();
    setLegalModalTab(tab);
  };

  // --- SAFETY FEATURE HANDLERS (CUSTOM IN-APP MODALS, NO window.confirm / prompt) ---
  const handleMob = () => {
    if (mobConfirmOpen) {
      setMobConfirmOpen(false);
      return;
    }
    closeAllOverlays();
    if (mobWaypoint) {
      setMobWaypoint({ lat: ownShip.lat, lon: ownShip.lon });
      setActiveView('dashboard');
      return;
    }
    setMobConfirmOpen(true);
  };

  const confirmActivateMob = () => {
    setMobWaypoint({ lat: ownShip.lat, lon: ownShip.lon });
    setMobConfirmOpen(false);
    setActiveView('dashboard');
    addManualLogNote('MAN OVERBOARD waypoint marked');
  };

  const cancelMob = () => {
    setMobWaypoint(null);
  };

  const toggleAnchorWatch = () => {
    if (anchorModalOpen) {
      setAnchorModalOpen(false);
      return;
    }
    closeAllOverlays();
    if (anchorStatus.active) {
      setAnchorStatus({ ...anchorStatus, active: false });
      addManualLogNote('Anchor Watch disengaged');
    } else {
      setAnchorRadiusInput(String(anchorStatus.radius || 50));
      setAnchorModalOpen(true);
    }
  };

  const confirmAnchorWatch = (e: React.FormEvent) => {
    e.preventDefault();
    const radius = parseInt(anchorRadiusInput, 10);
    if (Number.isFinite(radius) && radius >= 10 && radius <= 1000) {
      setAnchorStatus({ active: true, lat: ownShip.lat, lon: ownShip.lon, radius });
      setAnchorModalOpen(false);
      addManualLogNote(`Anchor Watch set (${radius}m radius)`);
    }
  };

  const closeOnboarding = () => {
    setShowOnboarding(false);
    try {
      localStorage.setItem(ONBOARDING_KEY, '1');
    } catch {
      // ignore
    }
  };

  const pendingSyncCount = useMemo(
    () => localSightings.filter((s) => s.syncStatus !== 'synced').length,
    [localSightings]
  );
  const unackedAlarmCount = useMemo(
    () => alarms.filter((a) => !a.acknowledged).length,
    [alarms]
  );

  const navContextValue: NavigationContextType = {
    operationMode,
    setOperationMode,
    gpsSource,
    setGpsSource,
    userRole,
    setUserRole,
    language,
    setLanguage,
    themeMode,
    setThemeMode,
    toggleThemeMode,
    isOnline,
    ownShip,
    aisTargets,
    activeRoute,
    weather,
    refreshWeather,
    isWeatherLoading,
    setActiveRoute,
    updateRoute,
    addWaypointAtCoord,
    jumpSimulationTo,
    alarms,
    acknowledgeAlarm,
    alarmSettings,
    setAlarmSettings,
    fuelSettings,
    setFuelSettings,
    activeProtectedZones,
    mobWaypoint,
    handleMob,
    cancelMob,
    anchorStatus,
    toggleAnchorWatch,
    visualOptions,
    setVisualOptions,
    navAdvice,
    refreshNavAdvice,
    isAdviceLoading,
    navLog,
    addManualLogNote,
    clearNavLog,
    allSightings,
    localSightings,
    syncedSightings,
    setSyncedSightings,
    upsertLocalSighting,
    removeLocalSighting,
    openQuickSighting: (coords) =>
      setQuickSightingCoord(coords ?? { lat: ownShip.lat, lon: ownShip.lon }),
    mapPickTarget,
    startMapPick,
    cancelMapPick,
    completeMapPick,
    citizenSciencePickedCoord,
    clearCitizenSciencePickedCoord,
    openCitizenScienceAtCoord,
    activeTrack,
    savedTracks,
    startTrackRecording,
    stopTrackRecording,
    deleteSavedTrack,
    transects,
    addTransect,
    removeTransect,
    setActiveView,
    openOnboarding: () => setShowOnboarding(true),
  };

  if (standaloneLegalTab) {
    return (
      <NavigationContext.Provider value={navContextValue}>
        <LegalModal
          initialTab={standaloneLegalTab}
          language={language}
          standalone
          onClose={() => {
            setStandaloneLegalTab(null);
            try {
              window.history.pushState({}, '', '/');
            } catch {
              // ignore history API errors
            }
          }}
        />
      </NavigationContext.Provider>
    );
  }

  return (
    <NavigationContext.Provider value={navContextValue}>
      <div className="h-[100dvh] w-full flex flex-col bg-white dark:bg-navy-950 text-slate-900 dark:text-slate-100 antialiased overflow-hidden transition-colors duration-150">
        {/* Quota Banner */}
        {gmpQuotaExceeded && (
          <div className="bg-amber-50 dark:bg-amber-950/90 border-b border-amber-300 dark:border-amber-600/50 text-amber-900 dark:text-amber-200 px-3 py-1.5 text-xs text-center shrink-0">
            Google Maps Platform quota reached. Switch off &ldquo;Maps On&rdquo; to continue with the offline chart view.
          </div>
        )}

        {/* Offline Field Banner */}
        {!isOnline && (
          <div className="bg-amber-50 dark:bg-amber-950/90 border-b border-amber-300 dark:border-amber-600/50 text-amber-900 dark:text-amber-200 px-3 py-1.5 text-[11px] sm:text-xs text-center shrink-0 flex items-center justify-center gap-2">
            <i className="fas fa-wifi-slash text-amber-600 dark:text-amber-400"></i>
            <span className="truncate">{t(language, 'offlineBanner')}</span>
          </div>
        )}

        {/* Top Compact Expedition Control Ribbon */}
        <header className="h-12 bg-white dark:bg-navy-950 border-b border-slate-200 dark:border-navy-800 px-2 sm:px-3 flex items-center justify-between gap-1.5 sm:gap-2 shrink-0 z-[60] transition-colors duration-150">
          <div className="flex items-center gap-1.5 sm:gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => toggleView('dashboard')}
              className="flex items-center gap-2 shrink-0 focus:outline-none group"
              title="AuraNav by Ooto"
            >
              <img
                src={OOTO_LOGO_SRC}
                alt="Ooto"
                className="h-5 sm:h-6 w-auto object-contain brightness-0 dark:invert opacity-95 group-hover:opacity-100 transition-opacity"
              />
              <div className="hidden sm:flex items-baseline gap-1.5 border-l border-slate-200 dark:border-navy-800 pl-2">
                <span className="text-sm font-bold text-slate-900 dark:text-white tracking-tight">AuraNav</span>
                <span className="text-xs text-slate-600 dark:text-slate-400">Baja California Sur</span>
              </div>
            </button>

            {/* Marine / Land Switcher */}
            <div className="flex bg-slate-100 dark:bg-navy-900 border border-slate-200 dark:border-navy-700 rounded-lg p-0.5 text-[11px] sm:text-xs">
              <button
                type="button"
                onClick={() => setOperationMode('marine')}
                className={`px-2 sm:px-2.5 py-1 rounded-md font-semibold transition-colors whitespace-nowrap ${
                  operationMode === 'marine'
                    ? 'bg-cyan-600 text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <i className="fas fa-ship mr-1"></i>
                {t(language, 'marineMode')}
              </button>
              <button
                type="button"
                onClick={() => setOperationMode('land')}
                className={`px-2 sm:px-2.5 py-1 rounded-md font-semibold transition-colors whitespace-nowrap ${
                  operationMode === 'land'
                    ? 'bg-amber-600 text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <i className="fas fa-truck-pickup mr-1"></i>
                {t(language, 'landMode')}
              </button>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {/* Role Selector */}
            <select
              value={userRole}
              onChange={(e) => setUserRole(e.target.value as UserRole)}
              aria-label="Expedition Role"
              className="hidden md:block bg-slate-100 dark:bg-navy-900 border border-slate-300 dark:border-navy-700 rounded-md px-2 py-1 text-xs text-slate-800 dark:text-slate-100 focus:outline-none focus:border-cyan-500"
            >
              <option value="captain">{t(language, 'roleCaptain')}</option>
              <option value="crew">{t(language, 'roleCrew')}</option>
              <option value="observer">{t(language, 'roleObserver')}</option>
            </select>

            {/* Light / Dark Display Mode Toggle (shows "Light" on white, "Dark" on deep blue) */}
            <button
              type="button"
              onClick={toggleThemeMode}
              aria-pressed={themeMode === 'dark'}
              aria-label={
                themeMode === 'light'
                  ? language === 'es'
                    ? 'Modo de pantalla Light activo. Cambiar a modo Dark'
                    : 'Light display mode active. Switch to Dark mode'
                  : language === 'es'
                    ? 'Modo de pantalla Dark activo. Cambiar a modo Light'
                    : 'Dark display mode active. Switch to Light mode'
              }
              title={
                themeMode === 'light'
                  ? language === 'es'
                    ? 'Modo Light activo — cambiar a Dark (azul profundo)'
                    : 'Light mode active — switch to Dark (deep blue)'
                  : language === 'es'
                    ? 'Modo Dark activo — cambiar a Light (fondo blanco)'
                    : 'Dark mode active — switch to Light (white background)'
              }
              className="px-2 sm:px-2.5 py-1 rounded-md bg-slate-100 hover:bg-slate-200 dark:bg-navy-900 dark:hover:bg-navy-800 border border-slate-300 dark:border-navy-700 text-xs font-semibold text-slate-800 dark:text-slate-100 transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500"
            >
              <i
                className={`fas ${
                  themeMode === 'light' ? 'fa-sun text-amber-500' : 'fa-moon text-cyan-300'
                }`}
              ></i>
              <span>{themeMode === 'light' ? 'Light' : 'Dark'}</span>
            </button>

            {/* EN / ES Toggle */}
            <button
              type="button"
              onClick={() => setLanguage((l) => (l === 'en' ? 'es' : 'en'))}
              className="px-2 py-1 rounded-md bg-slate-100 hover:bg-slate-200 dark:bg-navy-900 dark:hover:bg-navy-800 border border-slate-300 dark:border-navy-700 text-xs font-mono font-bold text-cyan-700 dark:text-cyan-300 transition-colors whitespace-nowrap shrink-0"
              title="Switch English / Español"
            >
              {language.toUpperCase()}
            </button>

            {/* Quick Start Help Guide "?" Trigger */}
            <div className="relative group shrink-0">
              <button
                type="button"
                onClick={() => toggleOverlayPanel('help')}
                aria-pressed={isHelpGuideOpen}
                aria-label={t(language, 'quickStartGuide')}
                title={t(language, 'quickStartGuide')}
                className={`w-7 h-7 rounded-md border text-xs font-bold flex items-center justify-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500 ${
                  isHelpGuideOpen
                    ? 'bg-cyan-600 border-cyan-500 text-white shadow-sm'
                    : 'bg-slate-100 hover:bg-slate-200 dark:bg-navy-900 dark:hover:bg-navy-800 border-slate-300 dark:border-navy-700 text-slate-800 dark:text-slate-100'
                }`}
              >
                ?
              </button>
              <span
                role="tooltip"
                className="pointer-events-none opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 transition-opacity duration-150 absolute top-full right-0 mt-1.5 z-[70] px-2.5 py-1 rounded-md bg-slate-900 dark:bg-white text-white dark:text-navy-950 text-[11px] font-semibold shadow-lg whitespace-nowrap"
              >
                {t(language, 'quickStartGuide')}
              </span>
            </div>

            <PWAInstallButton compact />
          </div>
        </header>

        {/* Main Shell: Left Rail + Active View */}
        <div className="flex-grow flex min-h-0">
          <aside className="w-14 sm:w-16 bg-slate-50 dark:bg-navy-950 border-r border-slate-200 dark:border-navy-800 flex flex-col items-center py-2 sm:py-3 gap-1.5 sm:gap-2 z-[60] shrink-0 overflow-y-auto overflow-x-hidden transition-colors duration-150">
            <nav className="flex flex-col gap-1.5">
              <button
                type="button"
                onClick={() => toggleView('dashboard')}
                aria-pressed={activeView === 'dashboard' && !hasOpenOverlay}
                className={`w-10 h-10 rounded-lg flex items-center justify-center transition-colors ${
                  activeView === 'dashboard' && !hasOpenOverlay
                    ? 'bg-cyan-600 text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-200/80 dark:hover:bg-navy-800 hover:text-slate-900 dark:hover:text-white'
                }`}
                title={t(language, 'dashboard')}
              >
                <i className="fas fa-compass"></i>
              </button>
              <button
                type="button"
                onClick={() => toggleView('route')}
                aria-pressed={activeView === 'route' && !hasOpenOverlay}
                className={`w-10 h-10 rounded-lg flex items-center justify-center transition-colors ${
                  activeView === 'route' && !hasOpenOverlay
                    ? 'bg-cyan-600 text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-200/80 dark:hover:bg-navy-800 hover:text-slate-900 dark:hover:text-white'
                }`}
                title={t(language, 'routePlanner')}
              >
                <i className="fas fa-route"></i>
              </button>
              <button
                type="button"
                onClick={() => toggleView('science')}
                aria-pressed={activeView === 'science' && !hasOpenOverlay}
                className={`w-10 h-10 rounded-lg relative flex items-center justify-center transition-colors ${
                  activeView === 'science' && !hasOpenOverlay
                    ? 'bg-cyan-600 text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-200/80 dark:hover:bg-navy-800 hover:text-slate-900 dark:hover:text-white'
                }`}
                title={t(language, 'citizenScience')}
              >
                <i className="fas fa-binoculars"></i>
                {pendingSyncCount > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full bg-amber-500 text-slate-950 font-mono text-[10px] font-bold flex items-center justify-center">
                    {pendingSyncCount}
                  </span>
                )}
              </button>
              <button
                type="button"
                onClick={() => toggleView('safety')}
                aria-pressed={activeView === 'safety' && !hasOpenOverlay}
                className={`w-10 h-10 rounded-lg flex items-center justify-center transition-colors ${
                  activeView === 'safety' && !hasOpenOverlay
                    ? 'bg-emerald-600 text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-200/80 dark:hover:bg-navy-800 hover:text-slate-900 dark:hover:text-white'
                }`}
                title={t(language, 'safetyBrm')}
              >
                <i className="fas fa-shield-alt"></i>
              </button>
            </nav>

            <div className="mt-auto flex flex-col gap-1.5">
              {operationMode === 'marine' && (
                <>
                  <button
                    type="button"
                    onClick={handleMob}
                    aria-pressed={Boolean(mobWaypoint) || mobConfirmOpen}
                    className={`w-10 h-10 rounded-lg flex items-center justify-center transition-colors ${
                      mobWaypoint || mobConfirmOpen
                        ? 'bg-red-600 text-white shadow-sm'
                        : 'text-red-600 dark:text-red-400 hover:bg-red-100 dark:hover:bg-red-500/20'
                    }`}
                    title={t(language, 'mob')}
                  >
                    <i className="fas fa-life-ring"></i>
                  </button>
                  <button
                    type="button"
                    onClick={toggleAnchorWatch}
                    aria-pressed={anchorStatus.active || anchorModalOpen}
                    className={`w-10 h-10 rounded-lg flex items-center justify-center transition-colors ${
                      anchorStatus.active || anchorModalOpen
                        ? 'bg-cyan-100 dark:bg-cyan-600/25 text-cyan-700 dark:text-cyan-300 border border-cyan-400 dark:border-cyan-500/50'
                        : 'text-slate-600 dark:text-slate-400 hover:bg-slate-200/80 dark:hover:bg-navy-800 hover:text-slate-900 dark:hover:text-white'
                    }`}
                    title={t(language, 'anchorWatch')}
                  >
                    <i className="fas fa-anchor"></i>
                  </button>
                </>
              )}

              <button
                type="button"
                onClick={() => toggleOverlayPanel('alerts')}
                aria-pressed={isAlertsPanelOpen}
                className={`w-10 h-10 rounded-lg relative flex items-center justify-center transition-colors ${
                  isAlertsPanelOpen
                    ? 'bg-red-600/90 text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-200/80 dark:hover:bg-navy-800 hover:text-slate-900 dark:hover:text-white'
                }`}
                title={t(language, 'alerts')}
              >
                <i
                  className={`fas fa-bell ${
                    unackedAlarmCount > 0 && !isAlertsPanelOpen ? 'text-amber-500 dark:text-amber-400 animate-bell-shake' : ''
                  }`}
                ></i>
                {unackedAlarmCount > 0 && (
                  <span className="absolute top-1 right-1 min-w-[14px] h-3.5 px-1 rounded-full bg-red-500 text-white font-mono text-[9px] font-bold flex items-center justify-center">
                    {unackedAlarmCount}
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={() => toggleOverlayPanel('navlog')}
                aria-pressed={isNavLogOpen}
                className={`w-10 h-10 rounded-lg flex items-center justify-center transition-colors ${
                  isNavLogOpen
                    ? 'bg-cyan-600 text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-200/80 dark:hover:bg-navy-800 hover:text-slate-900 dark:hover:text-white'
                }`}
                title={t(language, 'navLog')}
              >
                <i className="fas fa-book-open"></i>
              </button>

              <button
                type="button"
                onClick={() => toggleOverlayPanel('settings')}
                aria-pressed={isSettingsOpen}
                className={`w-10 h-10 rounded-lg flex items-center justify-center transition-colors ${
                  isSettingsOpen
                    ? 'bg-cyan-600 text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-200/80 dark:hover:bg-navy-800 hover:text-slate-900 dark:hover:text-white'
                }`}
                title={t(language, 'settings')}
              >
                <i className="fas fa-cog"></i>
              </button>

              <button
                type="button"
                onClick={() => toggleOverlayPanel('feedback')}
                aria-pressed={isFeedbackOpen}
                className={`w-10 h-10 rounded-lg flex items-center justify-center transition-colors ${
                  isFeedbackOpen
                    ? 'bg-cyan-600 text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-200/80 dark:hover:bg-navy-800 hover:text-slate-900 dark:hover:text-white'
                }`}
                title={language === 'es' ? 'Enviar Comentarios / Reportar Error' : 'Feedback & Report Issue'}
              >
                <i className="fas fa-comment-dots"></i>
              </button>

              <button
                type="button"
                onClick={() => toggleOverlayPanel('legal')}
                aria-pressed={legalModalTab !== null}
                className={`w-10 h-10 rounded-lg flex items-center justify-center transition-colors ${
                  legalModalTab !== null
                    ? 'bg-cyan-600 text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-200/80 dark:hover:bg-navy-800 hover:text-slate-900 dark:hover:text-white'
                }`}
                title={language === 'es' ? 'Términos y Privacidad' : 'Terms & Privacy'}
              >
                <i className="fas fa-file-contract"></i>
              </button>
            </div>
          </aside>

          <main className="flex-grow bg-white dark:bg-navy-900 min-w-0 overflow-hidden transition-colors duration-150">
            {activeView === 'dashboard' && <Dashboard />}
            {activeView === 'route' && <RoutePlanner />}
            {(activeView === 'science' || mapPickTarget === 'citizen_science') && (
              <div className={activeView === 'science' ? 'h-full w-full' : 'hidden'}>
                <CitizenSciencePanel />
              </div>
            )}
            {activeView === 'safety' && <SafetyBrmPanel />}
          </main>
        </div>

        {/* Panels & Modals */}
        {isAlertsPanelOpen && (
          <AlertsPanel
            alarms={alarms}
            onAcknowledge={acknowledgeAlarm}
            onClose={() => setIsAlertsPanelOpen(false)}
          />
        )}
        {isSettingsOpen && (
          <SettingsPanel
            onClose={() => setIsSettingsOpen(false)}
            onOpenLegal={openLegalTab}
            onOpenFeedback={() => toggleOverlayPanel('feedback')}
          />
        )}
        {isNavLogOpen && <NavLogPanel onClose={() => setIsNavLogOpen(false)} />}
        {isFeedbackOpen && (
          <FeedbackModal
            onClose={() => setIsFeedbackOpen(false)}
            onOpenLegal={openLegalTab}
          />
        )}
        {isHelpGuideOpen && (
          <QuickStartGuideModal
            onClose={() => setIsHelpGuideOpen(false)}
            onOpenLegal={openLegalTab}
            onOpenFeedback={() => toggleOverlayPanel('feedback')}
            onNavigateView={(view) => {
              closeAllOverlays();
              setActiveView(view);
            }}
          />
        )}
        {legalModalTab && (
          <LegalModal
            initialTab={legalModalTab}
            language={language}
            onClose={() => setLegalModalTab(null)}
            onOpenFeedback={() => toggleOverlayPanel('feedback')}
          />
        )}
        {quickSightingCoord && (
          <div className={mapPickTarget === 'quick_sighting' ? 'hidden' : ''}>
            <QuickSightingModal
              coord={quickSightingCoord}
              onClose={() => {
                setQuickSightingCoord(null);
                setMapPickTarget((prev) => (prev === 'quick_sighting' ? null : prev));
              }}
            />
          </div>
        )}
        {showOnboarding && (
          <OnboardingModal
            onClose={closeOnboarding}
            onOpenLegal={(tab) => {
              closeOnboarding();
              openLegalTab(tab);
            }}
          />
        )}

        {/* Custom MOB Confirmation Modal */}
        {mobConfirmOpen && (
          <div
            onClick={() => setMobConfirmOpen(false)}
            className="fixed top-12 right-0 bottom-0 left-14 sm:left-16 z-50 bg-slate-900/50 dark:bg-navy-950/80 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="max-w-sm w-full max-h-full overflow-y-auto bg-white dark:bg-navy-900 border border-red-300 dark:border-red-500/60 rounded-xl shadow-2xl p-4 sm:p-5 space-y-4"
            >
              <h3 className="text-sm sm:text-base font-bold text-red-700 dark:text-red-400 flex items-center gap-2">
                <i className="fas fa-life-ring"></i>
                {language === 'es' ? '¿Activar Hombre al Agua (MOB)?' : 'Activate Man Overboard (MOB)?'}
              </h3>
              <p className="text-xs text-slate-700 dark:text-slate-300">
                {language === 'es'
                  ? 'Se marcará un punto prioritario en tu posición GPS actual con rumbo y distancia continuos.'
                  : 'This will drop a priority rescue waypoint at your current WGS-84 position with continuous bearing and range.'}
              </p>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setMobConfirmOpen(false)}
                  className="px-3.5 py-2 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-navy-800 dark:hover:bg-navy-700 text-xs font-semibold text-slate-800 dark:text-slate-200"
                >
                  {language === 'es' ? 'Cancelar' : 'Cancel'}
                </button>
                <button
                  type="button"
                  onClick={confirmActivateMob}
                  className="px-4 py-2 rounded-lg bg-red-600 hover:bg-red-500 text-xs font-bold text-white"
                >
                  {language === 'es' ? 'Activar MOB' : 'Activate MOB'}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Custom Anchor Watch Radius Modal */}
        {anchorModalOpen && (
          <div
            onClick={() => setAnchorModalOpen(false)}
            className="fixed top-12 right-0 bottom-0 left-14 sm:left-16 z-50 bg-slate-900/50 dark:bg-navy-950/80 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4"
          >
            <form
              onClick={(e) => e.stopPropagation()}
              onSubmit={confirmAnchorWatch}
              className="max-w-sm w-full max-h-full overflow-y-auto bg-white dark:bg-navy-900 border border-cyan-300 dark:border-cyan-500/50 rounded-xl shadow-2xl p-4 sm:p-5 space-y-4"
            >
              <h3 className="text-base font-bold text-cyan-800 dark:text-cyan-300 flex items-center gap-2">
                <i className="fas fa-anchor"></i>
                {language === 'es' ? 'Configurar Vigía de Fondeo' : 'Set Anchor Watch Radius'}
              </h3>
              <p className="text-xs text-slate-700 dark:text-slate-300">
                {language === 'es'
                  ? 'Define el radio de borneo en metros alrededor de tu posición actual.'
                  : 'Enter your swing radius in meters around the current anchor position.'}
              </p>
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  min={10}
                  max={1000}
                  value={anchorRadiusInput}
                  onChange={(e) => setAnchorRadiusInput(e.target.value)}
                  className="flex-1 bg-slate-50 dark:bg-navy-950 border border-slate-300 dark:border-navy-700 rounded-md px-3 py-2 text-sm font-mono text-slate-900 dark:text-white focus:outline-none focus:border-cyan-500"
                />
                <span className="text-xs text-slate-600 dark:text-slate-400 font-mono">meters</span>
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setAnchorModalOpen(false)}
                  className="px-3.5 py-2 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-navy-800 dark:hover:bg-navy-700 text-xs font-semibold text-slate-800 dark:text-slate-200"
                >
                  {language === 'es' ? 'Cancelar' : 'Cancel'}
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-xs font-bold text-white"
                >
                  {language === 'es' ? 'Activar' : 'Activate'}
                </button>
              </div>
            </form>
          </div>
        )}
      </div>
    </NavigationContext.Provider>
  );
};

export default App;