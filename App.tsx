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
  AccessRole,
  RoleAssignmentRecord,
  Language,
  ThemeMode,
  RegionId,
  RegionSelection,
  FuelSettings,
  CitizenScienceObservation,
  TrackRecording,
  SurveyTransect,
  QuickSightingDraftCoord,
  MapPickTarget,
  PickedMapCoord,
  UserTrip,
  UserExtendedProfile,
  UnitPreferences,
  FieldErgonomics,
  OfflineRegionBookmark,
  LastMapView,
  AuthUserSummary,
  CloudSyncStatus,
  SaveTripInput,
} from './types';
import { onAuthStateChanged } from 'firebase/auth';
import { auth, signInWithGoogleAccount, signOutAccount } from './services/firebase';
import {
  deleteCloudSighting,
  deleteCloudTransect,
  deleteCloudTrip,
  loadUserCloudState,
  sanitizeFirestoreId,
  saveCloudFieldNote,
  saveCloudSighting,
  saveCloudTransect,
  saveCloudTrip,
  saveUserProfileSettings,
  type CloudUserSettingsPayload,
} from './services/userCloudStore';
import {
  deleteRoleAssignment,
  isRootAdminEmail,
  listRoleAssignments,
  resolveEffectiveAccessRole,
  upsertRoleAssignment,
} from './services/roleService';
import { getAllOfflineRegions } from './services/offlineMapStore';
import { DEFAULT_UNIT_PREFERENCES } from './utils/unitFormat';
import { detectRegionFromCoords, isValidRegionSelection } from './data/regionsData';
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
  const raw = window.location.pathname.toLowerCase().replace(/\/+$/, '');
  const p = raw === '/ar' ? '/' : raw.startsWith('/ar/') ? raw.slice(3) : raw;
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
const TRIPS_KEY = 'auranav_saved_trips_v1';
const USER_PROFILE_KEY = 'auranav_user_profile_v1';
const ACTIVE_ROUTE_KEY = 'auranav_active_route_v1';
const CREW_DEFAULTS_KEY = 'auranav_citizen_science_crew_defaults';
const LAST_SHEET_ID_KEY = 'auranav_citizen_science_sheet_id';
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

const DEFAULT_VISUAL_OPTIONS: VisualOptions = {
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
};

function loadSavedUserProfile(): UserExtendedProfile {
  let crew = { observerName: '', boatName: '', captainName: '', guideName: '' };
  let linkedSheetId = '';
  try {
    const rawCrew = localStorage.getItem(CREW_DEFAULTS_KEY);
    if (rawCrew) {
      const parsed = JSON.parse(rawCrew);
      crew = {
        observerName: typeof parsed.observerName === 'string' ? parsed.observerName : '',
        boatName: typeof parsed.boatName === 'string' ? parsed.boatName : '',
        captainName: typeof parsed.captainName === 'string' ? parsed.captainName : '',
        guideName: typeof parsed.guideName === 'string' ? parsed.guideName : '',
      };
    }
    linkedSheetId = localStorage.getItem(LAST_SHEET_ID_KEY) || '';
  } catch {
    // ignore storage errors
  }

  const defaultErgonomics: FieldErgonomics = {
    keepScreenAwake: false,
    muteAlarmAudio: false,
    trackIntervalSec: 10,
  };

  try {
    const raw = localStorage.getItem(USER_PROFILE_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    const parsedUnits = parsed.unitPreferences ?? {};
    const unitPreferences: UnitPreferences = {
      speedUnit:
        parsedUnits.speedUnit === 'kmh' || parsedUnits.speedUnit === 'mph'
          ? parsedUnits.speedUnit
          : parsed.preferredUnits === 'imperial'
            ? 'mph'
            : DEFAULT_UNIT_PREFERENCES.speedUnit,
      distanceUnit:
        parsedUnits.distanceUnit === 'km' || parsedUnits.distanceUnit === 'mi'
          ? parsedUnits.distanceUnit
          : parsed.preferredUnits === 'imperial'
            ? 'mi'
            : DEFAULT_UNIT_PREFERENCES.distanceUnit,
      depthElevationUnit:
        parsedUnits.depthElevationUnit === 'ft' || parsedUnits.depthElevationUnit === 'fm'
          ? parsedUnits.depthElevationUnit
          : parsed.preferredUnits === 'imperial'
            ? 'ft'
            : DEFAULT_UNIT_PREFERENCES.depthElevationUnit,
      temperatureUnit:
        parsedUnits.temperatureUnit === 'f'
          ? 'f'
          : parsed.preferredUnits === 'imperial'
            ? 'f'
            : DEFAULT_UNIT_PREFERENCES.temperatureUnit,
      fuelUnit:
        parsedUnits.fuelUnit === 'gal'
          ? 'gal'
          : parsed.preferredUnits === 'imperial'
            ? 'gal'
            : DEFAULT_UNIT_PREFERENCES.fuelUnit,
      coordFormat:
        parsedUnits.coordFormat === 'ddm' || parsedUnits.coordFormat === 'dms'
          ? parsedUnits.coordFormat
          : DEFAULT_UNIT_PREFERENCES.coordFormat,
    };
    const parsedErg = parsed.fieldErgonomics ?? {};
    const fieldErgonomics: FieldErgonomics = {
      keepScreenAwake: Boolean(parsedErg.keepScreenAwake),
      muteAlarmAudio: Boolean(parsedErg.muteAlarmAudio),
      trackIntervalSec:
        typeof parsedErg.trackIntervalSec === 'number' && parsedErg.trackIntervalSec >= 5
          ? Math.min(600, parsedErg.trackIntervalSec)
          : 10,
    };
    const offlineRegionBookmarks: OfflineRegionBookmark[] = Array.isArray(
      parsed.offlineRegionBookmarks
    )
      ? parsed.offlineRegionBookmarks
      : [];

    return {
      preferredUnits: parsed.preferredUnits === 'imperial' ? 'imperial' : 'metric_nautical',
      unitPreferences,
      fieldErgonomics,
      offlineRegionBookmarks,
      vesselName: typeof parsed.vesselName === 'string' ? parsed.vesselName : crew.boatName,
      callSignOrPlate: typeof parsed.callSignOrPlate === 'string' ? parsed.callSignOrPlate : '',
      vhfChannel: typeof parsed.vhfChannel === 'string' ? parsed.vhfChannel : '16',
      conanpPermitId: typeof parsed.conanpPermitId === 'string' ? parsed.conanpPermitId : '',
      homePort: typeof parsed.homePort === 'string' ? parsed.homePort : 'La Paz, BCS',
      defaultAnchorRadiusMeters:
        typeof parsed.defaultAnchorRadiusMeters === 'number' ? parsed.defaultAnchorRadiusMeters : 50,
      emergencyContactName:
        typeof parsed.emergencyContactName === 'string' ? parsed.emergencyContactName : '',
      emergencyContactPhone:
        typeof parsed.emergencyContactPhone === 'string' ? parsed.emergencyContactPhone : '',
      linkedSheetId:
        typeof parsed.linkedSheetId === 'string' && parsed.linkedSheetId
          ? parsed.linkedSheetId
          : linkedSheetId,
      lastSessionLabel:
        typeof parsed.lastSessionLabel === 'string' ? parsed.lastSessionLabel : undefined,
      crewDefaults: parsed.crewDefaults
        ? {
            observerName: parsed.crewDefaults.observerName || crew.observerName,
            boatName: parsed.crewDefaults.boatName || crew.boatName,
            captainName: parsed.crewDefaults.captainName || crew.captainName,
            guideName: parsed.crewDefaults.guideName || crew.guideName,
          }
        : crew,
    };
  } catch {
    return {
      preferredUnits: 'metric_nautical',
      unitPreferences: { ...DEFAULT_UNIT_PREFERENCES },
      fieldErgonomics: defaultErgonomics,
      offlineRegionBookmarks: [],
      vesselName: crew.boatName,
      callSignOrPlate: '',
      vhfChannel: '16',
      conanpPermitId: '',
      homePort: 'La Paz, BCS',
      defaultAnchorRadiusMeters: 50,
      emergencyContactName: '',
      emergencyContactPhone: '',
      linkedSheetId,
      crewDefaults: crew,
    };
  }
}

function loadSavedTrips(): UserTrip[] {
  try {
    const raw = localStorage.getItem(TRIPS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as UserTrip[]) : [];
  } catch {
    return [];
  }
}

function loadSavedActiveRoute(): Route | null {
  try {
    const raw = localStorage.getItem(ACTIVE_ROUTE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed.id === 'string' && Array.isArray(parsed.waypoints)) {
        return parsed as Route;
      }
    }
  } catch {
    // ignore storage errors
  }
  return BAJA_PRESET_ROUTES[0];
}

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
  const [regionSelection, setRegionSelection] = useState<RegionSelection>(() =>
    isValidRegionSelection(savedPrefs.regionSelection) ? savedPrefs.regionSelection : 'auto'
  );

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
  const [savedTrips, setSavedTrips] = useState<UserTrip[]>(() => loadSavedTrips());
  const [activeTripId, setActiveTripId] = useState<string | null>(() =>
    typeof savedPrefs.activeTripId === 'string' && savedPrefs.activeTripId
      ? savedPrefs.activeTripId
      : null
  );
  const [activeRoute, setActiveRoute] = useState<Route | null>(() => loadSavedActiveRoute());
  const [userProfile, setUserProfile] = useState<UserExtendedProfile>(() => loadSavedUserProfile());
  const [lastMapView, setLastMapView] = useState<LastMapView | null>(() =>
    savedPrefs.lastMapView && typeof savedPrefs.lastMapView.lat === 'number'
      ? (savedPrefs.lastMapView as LastMapView)
      : null
  );

  // --- FIREBASE USER ACCOUNT, ACCESS ROLE (RBAC) & CLOUD SYNC STATE ---
  const [authUser, setAuthUser] = useState<AuthUserSummary | null>(null);
  const [authReady, setAuthReady] = useState<boolean>(false);
  const [accessRole, setAccessRole] = useState<AccessRole>('contributor');
  const [roleAssignments, setRoleAssignments] = useState<RoleAssignmentRecord[]>([]);
  const [isLoadingRoles, setIsLoadingRoles] = useState<boolean>(false);
  const accessRoleRef = useRef<AccessRole>('contributor');
  const [cloudSyncStatus, setCloudSyncStatus] = useState<CloudSyncStatus>('signed_out');
  const [cloudSyncError, setCloudSyncError] = useState<string | null>(null);
  const [lastCloudSyncAt, setLastCloudSyncAt] = useState<number | null>(null);
  const isHydratingCloudRef = useRef<boolean>(false);
  const hydratedUidRef = useRef<string | null>(null);
  const lastSyncedHashRef = useRef<string>('');
  const tripSyncTimerRef = useRef<number | null>(null);

  const isRootAdmin = useMemo(() => isRootAdminEmail(authUser?.email), [authUser?.email]);
  useEffect(() => {
    accessRoleRef.current = accessRole;
  }, [accessRole]);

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

  const [visualOptions, setVisualOptions] = useState<VisualOptions>(() => ({
    ...DEFAULT_VISUAL_OPTIONS,
    ...(savedPrefs.visualOptions ?? {}),
  }));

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

  const detectedRegion: RegionId = useMemo(
    () => detectRegionFromCoords(ownShip.lat, ownShip.lon),
    [ownShip.lat, ownShip.lon]
  );
  const activeRegion: RegionId =
    regionSelection === 'auto' ? detectedRegion : regionSelection;

  // Persist user preferences locally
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
          regionSelection,
          alarmSettings,
          fuelSettings,
          visualOptions,
          activeTripId,
          lastMapView,
        })
      );
    } catch {
      // ignore storage errors
    }
  }, [
    operationMode,
    gpsSource,
    userRole,
    language,
    themeMode,
    regionSelection,
    alarmSettings,
    fuelSettings,
    visualOptions,
    activeTripId,
    lastMapView,
  ]);

  useEffect(() => {
    try {
      localStorage.setItem(USER_PROFILE_KEY, JSON.stringify(userProfile));
      localStorage.setItem(CREW_DEFAULTS_KEY, JSON.stringify(userProfile.crewDefaults));
      if (userProfile.linkedSheetId) {
        localStorage.setItem(LAST_SHEET_ID_KEY, userProfile.linkedSheetId);
      }
    } catch {
      // ignore storage errors
    }
  }, [userProfile]);

  useEffect(() => {
    try {
      localStorage.setItem(TRIPS_KEY, JSON.stringify(savedTrips));
    } catch {
      // ignore storage errors
    }
  }, [savedTrips]);

  useEffect(() => {
    try {
      if (activeRoute) {
        localStorage.setItem(ACTIVE_ROUTE_KEY, JSON.stringify(activeRoute));
      } else {
        localStorage.removeItem(ACTIVE_ROUTE_KEY);
      }
    } catch {
      // ignore storage errors
    }
  }, [activeRoute]);

  useEffect(() => {
    try {
      localStorage.setItem(TRANSECTS_KEY, JSON.stringify(transects));
    } catch {
      // ignore storage errors
    }
  }, [transects]);

  // Build current cloud payload helper
  const buildCurrentCloudPayload = useCallback(
    (overrideUser?: AuthUserSummary | null): CloudUserSettingsPayload => {
      const targetUser = overrideUser !== undefined ? overrideUser : authUser;
      return {
        displayName: targetUser?.displayName || '',
        email: targetUser?.email || '',
        operationMode,
        gpsSource,
        userRole,
        language,
        themeMode,
        regionPreference: regionSelection,
        activeTripId: activeTripId || '',
        userProfile,
        visualOptions,
        alarmSettings,
        fuelSettings,
        lastMapView,
      };
    },
    [
      authUser,
      operationMode,
      gpsSource,
      userRole,
      language,
      themeMode,
      regionSelection,
      activeTripId,
      userProfile,
      visualOptions,
      alarmSettings,
      fuelSettings,
      lastMapView,
    ]
  );

  const cloudPayloadRef = useRef<CloudUserSettingsPayload>(buildCurrentCloudPayload(null));
  const savedTripsRef = useRef<UserTrip[]>(savedTrips);
  const localSightingsRef = useRef<CitizenScienceObservation[]>(localSightings);
  useEffect(() => {
    cloudPayloadRef.current = buildCurrentCloudPayload();
  }, [buildCurrentCloudPayload]);
  useEffect(() => {
    savedTripsRef.current = savedTrips;
  }, [savedTrips]);
  useEffect(() => {
    localSightingsRef.current = localSightings;
  }, [localSightings]);

  // Screen Wake Lock when enabled in Field Ergonomics
  useEffect(() => {
    if (!userProfile.fieldErgonomics.keepScreenAwake) return;
    const navAny = navigator as Navigator & {
      wakeLock?: { request: (type: 'screen') => Promise<{ release: () => Promise<void> }> };
    };
    if (!navAny.wakeLock) return;
    let sentinel: { release: () => Promise<void> } | null = null;
    let cancelled = false;
    const requestLock = async () => {
      try {
        const lock = await navAny.wakeLock!.request('screen');
        if (cancelled) {
          await lock.release();
        } else {
          sentinel = lock;
        }
      } catch {
        // Wake Lock may be blocked when tab is hidden
      }
    };
    void requestLock();
    const onVis = () => {
      if (document.visibilityState === 'visible') {
        void requestLock();
      }
    };
    document.addEventListener('visibilitychange', onVis);
    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', onVis);
      if (sentinel) {
        void sentinel.release().catch(() => undefined);
      }
    };
  }, [userProfile.fieldErgonomics.keepScreenAwake]);

  const setUnitPreferences = useCallback((updater: Partial<UnitPreferences>) => {
    setUserProfile((prev) => {
      const nextUnits: UnitPreferences = { ...prev.unitPreferences, ...updater };
      const isImperial =
        nextUnits.depthElevationUnit === 'ft' ||
        nextUnits.speedUnit === 'mph' ||
        nextUnits.temperatureUnit === 'f';
      return {
        ...prev,
        preferredUnits: isImperial ? 'imperial' : 'metric_nautical',
        unitPreferences: nextUnits,
      };
    });
  }, []);

  const setFieldErgonomics = useCallback((updater: Partial<FieldErgonomics>) => {
    setUserProfile((prev) => ({
      ...prev,
      fieldErgonomics: { ...prev.fieldErgonomics, ...updater },
    }));
  }, []);

  const syncOfflineRegionBookmarks = useCallback(async () => {
    try {
      const regions = await getAllOfflineRegions();
      const bookmarks: OfflineRegionBookmark[] = regions.slice(0, 25).map((r) => ({
        id: r.id,
        name: r.name,
        north: Number(r.bounds.north.toFixed(4)),
        south: Number(r.bounds.south.toFixed(4)),
        east: Number(r.bounds.east.toFixed(4)),
        west: Number(r.bounds.west.toFixed(4)),
        minZoom: r.minZoom,
        maxZoom: r.maxZoom,
      }));
      setUserProfile((prev) => ({
        ...prev,
        offlineRegionBookmarks: bookmarks,
      }));
    } catch {
      // ignore IndexedDB errors
    }
  }, []);

  // Subscribe to Firebase Auth & hydrate per-user Firestore state on login
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (fbUser) => {
      setAuthReady(true);
      if (!fbUser) {
        setAuthUser(null);
        setAccessRole('contributor');
        accessRoleRef.current = 'contributor';
        setRoleAssignments([]);
        hydratedUidRef.current = null;
        lastSyncedHashRef.current = '';
        setCloudSyncStatus('signed_out');
        setCloudSyncError(null);
        return;
      }

      const summary: AuthUserSummary = {
        uid: fbUser.uid,
        displayName: fbUser.displayName,
        email: fbUser.email,
        photoURL: fbUser.photoURL,
        emailVerified: fbUser.emailVerified,
      };
      setAuthUser(summary);

      if (!fbUser.emailVerified) {
        setCloudSyncStatus('error');
        setCloudSyncError('Please use a verified Google account to sync cloud data.');
        return;
      }

      if (!navigator.onLine) {
        const offlineRole: AccessRole = isRootAdminEmail(fbUser.email) ? 'admin' : 'contributor';
        setAccessRole(offlineRole);
        accessRoleRef.current = offlineRole;
        setCloudSyncStatus('offline');
        return;
      }

      setCloudSyncStatus('loading');
      setCloudSyncError(null);
      try {
        const resolvedRole = await resolveEffectiveAccessRole(fbUser.email);
        setAccessRole(resolvedRole);
        accessRoleRef.current = resolvedRole;

        if (resolvedRole === 'admin') {
          setIsLoadingRoles(true);
          listRoleAssignments()
            .then((rows) => setRoleAssignments(rows))
            .catch(() => undefined)
            .finally(() => setIsLoadingRoles(false));
        } else {
          setRoleAssignments([]);
        }

        const loaded = await loadUserCloudState(fbUser.uid);
        const canWriteField = resolvedRole !== 'viewer';
        const isExpress = resolvedRole === 'express_limited';

        if (loaded.profileDocExists && loaded.settings) {
          isHydratingCloudRef.current = true;
          const s = loaded.settings;
          if (s.operationMode) setOperationMode(s.operationMode);
          if (s.gpsSource) setGpsSource(s.gpsSource);
          if (s.userRole) setUserRole(s.userRole);
          if (s.language) setLanguage(s.language);
          if (s.themeMode) setThemeMode(s.themeMode);
          if (s.regionPreference && isValidRegionSelection(s.regionPreference)) {
            setRegionSelection(s.regionPreference);
          }
          if (s.visualOptions) {
            setVisualOptions((prev) => ({ ...prev, ...s.visualOptions }));
          }
          if (s.alarmSettings) {
            setAlarmSettings((prev) => ({ ...prev, ...s.alarmSettings }));
          }
          if (s.fuelSettings) {
            setFuelSettings((prev) => ({ ...prev, ...s.fuelSettings }));
          }
          if (s.userProfile) {
            setUserProfile((prev) => ({
              ...prev,
              ...s.userProfile,
              unitPreferences: {
                ...prev.unitPreferences,
                ...(s.userProfile?.unitPreferences ?? {}),
              },
              fieldErgonomics: {
                ...prev.fieldErgonomics,
                ...(s.userProfile?.fieldErgonomics ?? {}),
              },
              offlineRegionBookmarks:
                s.userProfile?.offlineRegionBookmarks ?? prev.offlineRegionBookmarks,
              crewDefaults: {
                ...prev.crewDefaults,
                ...(s.userProfile?.crewDefaults ?? {}),
              },
            }));
          }
          if (s.lastMapView) {
            setLastMapView(s.lastMapView);
          }

          // Merge cloud trips with any unsynced local trips
          const cloudTripIds = new Set(loaded.trips.map((tr) => tr.id));
          const localUnsyncedTrips = savedTripsRef.current.filter(
            (tr) => !tr.synced && !cloudTripIds.has(tr.id)
          );
          const mergedTrips = [...loaded.trips, ...localUnsyncedTrips];
          setSavedTrips(mergedTrips);

          if (s.activeTripId) {
            setActiveTripId(s.activeTripId);
            const matchedTrip = mergedTrips.find((tr) => tr.id === s.activeTripId);
            if (matchedTrip) {
              setActiveRoute(matchedTrip);
            }
          }

          // Push any unsynced local trips up to Firestore (skipped for read-only Viewer)
          if (canWriteField && localUnsyncedTrips.length > 0) {
            const payload = buildCurrentCloudPayload(summary);
            await Promise.all(
              localUnsyncedTrips.map((tr) =>
                saveCloudTrip(
                  fbUser.uid,
                  isExpress ? { ...tr, waypoints: tr.waypoints.slice(0, 10) } : tr,
                  payload
                )
              )
            );
            setSavedTrips((prev) => prev.map((tr) => ({ ...tr, synced: true })));
          }

          // Merge cloud Mark Sightings with local IndexedDB sightings (preserving local photo blob keys)
          const existingLocalById = new Map<string, CitizenScienceObservation>(
            localSightingsRef.current.map((o) => [o.id, o])
          );
          const cloudSightingIds = new Set(loaded.sightings.map((o) => o.id));
          const mergedSightings: CitizenScienceObservation[] = loaded.sightings.map((cloudObs) => {
            const localMatch = existingLocalById.get(cloudObs.id);
            return localMatch?.localPhotoBlobKey
              ? { ...cloudObs, localPhotoBlobKey: localMatch.localPhotoBlobKey }
              : cloudObs;
          });
          const unsyncedLocalSightings = localSightingsRef.current.filter(
            (o) => !o.cloudSynced && !cloudSightingIds.has(o.id)
          );
          if (canWriteField && unsyncedLocalSightings.length > 0) {
            const payload = buildCurrentCloudPayload(summary);
            const pushed = await Promise.all(
              unsyncedLocalSightings.map((o) => saveCloudSighting(fbUser.uid, o, payload))
            );
            mergedSightings.push(...pushed);
          }
          if (mergedSightings.length > 0) {
            mergedSightings.sort((a, b) => (b.timestamp || '').localeCompare(a.timestamp || ''));
            await Promise.all(mergedSightings.map((o) => saveLocalObservation(o)));
            setLocalSightings(mergedSightings);
          }

          if (loaded.transects.length > 0) {
            setTransects((prev) => {
              const map = new Map<string, SurveyTransect>();
              loaded.transects.forEach((tr) => map.set(tr.id, tr));
              prev.forEach((tr) => {
                if (!map.has(tr.id)) map.set(tr.id, tr);
              });
              return Array.from(map.values());
            });
          }

          if (loaded.fieldNotes.length > 0) {
            setNavLog((prev) => {
              const seen = new Set(prev.map((e) => e.timestamp));
              const additions = loaded.fieldNotes.filter((n) => !seen.has(n.timestamp));
              if (additions.length === 0) return prev;
              return [...prev, ...additions].sort((a, b) => a.timestamp - b.timestamp);
            });
          }

          hydratedUidRef.current = fbUser.uid;
          setLastCloudSyncAt(s.updatedAtMs ?? Date.now());
          setCloudSyncStatus('synced');
          window.setTimeout(() => {
            lastSyncedHashRef.current = JSON.stringify(cloudPayloadRef.current);
            isHydratingCloudRef.current = false;
          }, 300);
        } else {
          // First-time cloud initialization for this account: upload local settings (+ trips & sightings if role permits)
          const initialPayload = buildCurrentCloudPayload(summary);
          await saveUserProfileSettings(fbUser.uid, initialPayload);
          if (canWriteField) {
            const existingLocalTrips = savedTripsRef.current;
            if (existingLocalTrips.length > 0) {
              const synced = await Promise.all(
                existingLocalTrips.map((tr) =>
                  saveCloudTrip(
                    fbUser.uid,
                    isExpress ? { ...tr, waypoints: tr.waypoints.slice(0, 10) } : tr,
                    initialPayload
                  )
                )
              );
              setSavedTrips(synced);
            }
            const existingLocalSightings = localSightingsRef.current;
            if (existingLocalSightings.length > 0) {
              const syncedSightingsList = await Promise.all(
                existingLocalSightings.map((o) => saveCloudSighting(fbUser.uid, o, initialPayload))
              );
              await Promise.all(syncedSightingsList.map((o) => saveLocalObservation(o)));
              setLocalSightings(syncedSightingsList);
            }
          }
          hydratedUidRef.current = fbUser.uid;
          lastSyncedHashRef.current = JSON.stringify(initialPayload);
          setLastCloudSyncAt(Date.now());
          setCloudSyncStatus('synced');
        }
      } catch (err) {
        isHydratingCloudRef.current = false;
        setCloudSyncStatus('error');
        setCloudSyncError(
          err instanceof Error ? err.message : 'Unable to load cloud profile. Working locally.'
        );
      }
    });

    return () => unsubscribe();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Debounced auto-save of user settings to Firestore (1.5s debounce, skips no-ops)
  useEffect(() => {
    if (!authUser || !authUser.emailVerified) return;
    if (!isOnline) {
      setCloudSyncStatus('offline');
      return;
    }
    if (hydratedUidRef.current !== authUser.uid || isHydratingCloudRef.current) return;

    const payload = buildCurrentCloudPayload();
    const nextHash = JSON.stringify(payload);
    if (nextHash === lastSyncedHashRef.current) return;

    const timer = window.setTimeout(async () => {
      try {
        setCloudSyncStatus('saving');
        await saveUserProfileSettings(authUser.uid, payload);
        lastSyncedHashRef.current = nextHash;
        setLastCloudSyncAt(Date.now());
        setCloudSyncStatus('synced');
        setCloudSyncError(null);
      } catch (err) {
        setCloudSyncStatus('error');
        setCloudSyncError(err instanceof Error ? err.message : 'Failed to sync settings.');
      }
    }, 1500);

    return () => window.clearTimeout(timer);
  }, [authUser, isOnline, buildCurrentCloudPayload]);

  const signInUser = useCallback(async () => {
    setCloudSyncError(null);
    const res = await signInWithGoogleAccount();
    if (res.status === 'error') {
      setCloudSyncStatus('error');
      setCloudSyncError(res.message);
    }
  }, []);

  const signOutUser = useCallback(async () => {
    await signOutAccount();
    setAuthUser(null);
    setAccessRole('contributor');
    accessRoleRef.current = 'contributor';
    setRoleAssignments([]);
    hydratedUidRef.current = null;
    lastSyncedHashRef.current = '';
    setCloudSyncStatus('signed_out');
    setCloudSyncError(null);
  }, []);

  const refreshRoleAssignments = useCallback(async () => {
    if (!authUser || !authUser.emailVerified || accessRoleRef.current !== 'admin' || !isOnline) {
      return;
    }
    setIsLoadingRoles(true);
    try {
      const rows = await listRoleAssignments();
      setRoleAssignments(rows);
    } finally {
      setIsLoadingRoles(false);
    }
  }, [authUser, isOnline]);

  const assignUserRole = useCallback(
    async (email: string, role: AccessRole, label = '') => {
      const saved = await upsertRoleAssignment(email, role, label);
      setRoleAssignments((prev) => {
        const filtered = prev.filter((r) => r.email !== saved.email);
        return [...filtered, saved].sort((a, b) => a.email.localeCompare(b.email));
      });
    },
    []
  );

  const revokeUserRole = useCallback(async (email: string) => {
    const key = email.trim().toLowerCase();
    await deleteRoleAssignment(key);
    setRoleAssignments((prev) => prev.filter((r) => r.email !== key));
  }, []);

  const syncNowToCloud = useCallback(async () => {
    if (!authUser || !authUser.emailVerified || !isOnline) return;
    setCloudSyncStatus('saving');
    setCloudSyncError(null);
    try {
      const payload = buildCurrentCloudPayload();
      await saveUserProfileSettings(authUser.uid, payload);
      const roleNow = accessRoleRef.current;
      if (roleNow !== 'viewer') {
        const isExpress = roleNow === 'express_limited';
        const unsyncedTrips = savedTripsRef.current.filter((tr) => !tr.synced);
        if (unsyncedTrips.length > 0) {
          await Promise.all(
            unsyncedTrips.map((tr) =>
              saveCloudTrip(
                authUser.uid,
                isExpress ? { ...tr, waypoints: tr.waypoints.slice(0, 10) } : tr,
                payload
              )
            )
          );
          setSavedTrips((prev) => prev.map((tr) => ({ ...tr, synced: true })));
        }
        const unsyncedSightings = localSightingsRef.current.filter((o) => !o.cloudSynced);
        if (unsyncedSightings.length > 0 && !isExpress) {
          const pushed = await Promise.all(
            unsyncedSightings.map((o) => saveCloudSighting(authUser.uid, o, payload))
          );
          await Promise.all(pushed.map((o) => saveLocalObservation(o)));
          const pushedMap = new Map(pushed.map((o) => [o.id, o]));
          setLocalSightings((prev) => prev.map((o) => pushedMap.get(o.id) ?? o));
        }
      }
      lastSyncedHashRef.current = JSON.stringify(payload);
      setLastCloudSyncAt(Date.now());
      setCloudSyncStatus('synced');
    } catch (err) {
      setCloudSyncStatus('error');
      setCloudSyncError(err instanceof Error ? err.message : 'Sync failed.');
    }
  }, [authUser, isOnline, buildCurrentCloudPayload]);

  // Export / Import full local JSON backup (air-gapped offline protection)
  const exportLocalBackup = useCallback((): string => {
    return JSON.stringify(
      {
        format: 'auranav-backup-v1',
        exportedAt: new Date().toISOString(),
        settings: {
          operationMode,
          gpsSource,
          userRole,
          language,
          themeMode,
          regionSelection,
          alarmSettings,
          fuelSettings,
          visualOptions,
          lastMapView,
        },
        userProfile,
        savedTrips,
        transects,
        sightings: localSightings,
      },
      null,
      2
    );
  }, [
    operationMode,
    gpsSource,
    userRole,
    language,
    themeMode,
    regionSelection,
    alarmSettings,
    fuelSettings,
    visualOptions,
    lastMapView,
    userProfile,
    savedTrips,
    transects,
    localSightings,
  ]);

  const importLocalBackup = useCallback(
    async (jsonText: string): Promise<{ trips: number; sightings: number }> => {
      const parsed = JSON.parse(jsonText);
      if (!parsed || typeof parsed !== 'object') {
        throw new Error('Invalid AuraNav backup file.');
      }
      const s = parsed.settings ?? {};
      if (s.operationMode === 'marine' || s.operationMode === 'land') setOperationMode(s.operationMode);
      if (s.gpsSource === 'live' || s.gpsSource === 'simulation') setGpsSource(s.gpsSource);
      if (s.userRole === 'captain' || s.userRole === 'crew' || s.userRole === 'observer') {
        setUserRole(s.userRole);
      }
      if (s.language === 'en' || s.language === 'es') setLanguage(s.language);
      if (s.themeMode === 'light' || s.themeMode === 'dark') setThemeMode(s.themeMode);
      if (isValidRegionSelection(s.regionSelection)) setRegionSelection(s.regionSelection);
      if (s.alarmSettings && typeof s.alarmSettings === 'object') {
        setAlarmSettings((prev) => ({ ...prev, ...s.alarmSettings }));
      }
      if (s.fuelSettings && typeof s.fuelSettings === 'object') {
        setFuelSettings((prev) => ({ ...prev, ...s.fuelSettings }));
      }
      if (s.visualOptions && typeof s.visualOptions === 'object') {
        setVisualOptions((prev) => ({ ...prev, ...s.visualOptions }));
      }
      if (s.lastMapView && typeof s.lastMapView.lat === 'number') {
        setLastMapView(s.lastMapView);
      }
      if (parsed.userProfile && typeof parsed.userProfile === 'object') {
        setUserProfile((prev) => ({
          ...prev,
          ...parsed.userProfile,
          unitPreferences: {
            ...prev.unitPreferences,
            ...(parsed.userProfile.unitPreferences ?? {}),
          },
          fieldErgonomics: {
            ...prev.fieldErgonomics,
            ...(parsed.userProfile.fieldErgonomics ?? {}),
          },
          crewDefaults: {
            ...prev.crewDefaults,
            ...(parsed.userProfile.crewDefaults ?? {}),
          },
        }));
      }

      let importedTripsCount = 0;
      if (Array.isArray(parsed.savedTrips)) {
        const incomingTrips = parsed.savedTrips as UserTrip[];
        importedTripsCount = incomingTrips.length;
        setSavedTrips((prev) => {
          const map = new Map(prev.map((tr) => [tr.id, tr]));
          incomingTrips.forEach((tr) => {
            if (tr && typeof tr.id === 'string') {
              map.set(tr.id, { ...tr, synced: false });
            }
          });
          return Array.from(map.values());
        });
      }

      if (Array.isArray(parsed.transects)) {
        setTransects((prev) => {
          const map = new Map(prev.map((tr) => [tr.id, tr]));
          (parsed.transects as SurveyTransect[]).forEach((tr) => {
            if (tr && typeof tr.id === 'string') map.set(tr.id, tr);
          });
          return Array.from(map.values());
        });
      }

      let importedSightingsCount = 0;
      if (Array.isArray(parsed.sightings)) {
        const incomingSightings = parsed.sightings as CitizenScienceObservation[];
        importedSightingsCount = incomingSightings.length;
        const map = new Map<string, CitizenScienceObservation>(
          localSightingsRef.current.map((o) => [o.id, o])
        );
        for (const o of incomingSightings) {
          if (o && typeof o.id === 'string') {
            const cleanObs: CitizenScienceObservation = { ...o, cloudSynced: false };
            await saveLocalObservation(cleanObs);
            map.set(cleanObs.id, cleanObs);
          }
        }
        const merged = Array.from(map.values()).sort((a, b) =>
          (b.timestamp || '').localeCompare(a.timestamp || '')
        );
        setLocalSightings(merged);
      }

      return { trips: importedTripsCount, sightings: importedSightingsCount };
    },
    []
  );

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

  // --- CITIZEN SCIENCE LOCAL + CLOUD STORE HELPERS (CREATE / EDIT / DELETE) ---
  const upsertLocalSighting = useCallback(
    async (obs: CitizenScienceObservation) => {
      const sanitizedId = sanitizeFirestoreId(obs.id || `sighting-${Date.now()}`, 'sighting');
      let record: CitizenScienceObservation = {
        ...obs,
        id: sanitizedId,
        updatedAtMs: Date.now(),
        cloudSynced: false,
      };
      await saveLocalObservation(record);
      setLocalSightings((prev) => {
        const idx = prev.findIndex((o) => o.id === record.id);
        if (idx >= 0) {
          const next = [...prev];
          next[idx] = record;
          return next;
        }
        return [record, ...prev];
      });

      const canCloudSyncSighting =
        accessRoleRef.current !== 'viewer' &&
        (accessRoleRef.current !== 'express_limited' || !obs.cloudSynced);

      if (authUser && authUser.emailVerified && isOnline && canCloudSyncSighting) {
        try {
          setCloudSyncStatus('saving');
          record = await saveCloudSighting(authUser.uid, record, cloudPayloadRef.current);
          await saveLocalObservation(record);
          setLocalSightings((prev) => prev.map((o) => (o.id === record.id ? record : o)));
          setLastCloudSyncAt(Date.now());
          setCloudSyncStatus('synced');
          setCloudSyncError(null);
        } catch (err) {
          setCloudSyncStatus('error');
          setCloudSyncError(
            err instanceof Error ? err.message : 'Saved locally; cloud sighting sync pending.'
          );
        }
      }
    },
    [authUser, isOnline]
  );

  const removeLocalSighting = useCallback(
    async (id: string) => {
      await deleteLocalObservation(id);
      setLocalSightings((prev) => prev.filter((o) => o.id !== id));
      const canDeleteCloudSighting =
        accessRoleRef.current !== 'viewer' && accessRoleRef.current !== 'express_limited';
      if (authUser && authUser.emailVerified && isOnline && canDeleteCloudSighting) {
        try {
          await deleteCloudSighting(authUser.uid, id);
        } catch (err) {
          setCloudSyncError(
            err instanceof Error ? err.message : 'Failed to delete cloud sighting.'
          );
        }
      }
    },
    [authUser, isOnline]
  );

  // --- ROUTE & SAVED TRIPS HELPERS ---
  const scheduleTripCloudSync = useCallback(
    (trip: UserTrip) => {
      if (!authUser || !authUser.emailVerified || !isOnline || accessRoleRef.current === 'viewer') return;
      if (tripSyncTimerRef.current) {
        window.clearTimeout(tripSyncTimerRef.current);
      }
      tripSyncTimerRef.current = window.setTimeout(async () => {
        try {
          setCloudSyncStatus('saving');
          const tripToSync =
            accessRoleRef.current === 'express_limited'
              ? { ...trip, waypoints: trip.waypoints.slice(0, 10) }
              : trip;
          await saveCloudTrip(authUser.uid, tripToSync, cloudPayloadRef.current);
          setSavedTrips((prev) =>
            prev.map((tr) => (tr.id === trip.id ? { ...tr, synced: true } : tr))
          );
          setLastCloudSyncAt(Date.now());
          setCloudSyncStatus('synced');
        } catch (err) {
          setCloudSyncStatus('error');
          setCloudSyncError(err instanceof Error ? err.message : 'Failed to sync Trip.');
        }
      }, 1500);
    },
    [authUser, isOnline]
  );

  const updateRoute = (route: Route) => {
    setActiveRoute(route);
    if (activeTripId && route.id === activeTripId) {
      const existingTrip = savedTripsRef.current.find((tr) => tr.id === activeTripId);
      if (existingTrip) {
        const updatedTrip: UserTrip = {
          ...existingTrip,
          name: route.name,
          description: route.description,
          mode: route.mode ?? existingTrip.mode ?? operationMode,
          waypoints: route.waypoints,
          updatedAtMs: Date.now(),
          synced: false,
        };
        setSavedTrips((prev) => prev.map((tr) => (tr.id === activeTripId ? updatedTrip : tr)));
        scheduleTripCloudSync(updatedTrip);
      }
    } else if (activeTripId && route.id !== activeTripId) {
      setActiveTripId(null);
    }
  };

  const saveRouteAsTrip = useCallback(
    async (input: SaveTripInput): Promise<UserTrip> => {
      const waypointsSource = input.waypoints ?? activeRoute?.waypoints ?? [];
      const tripId = sanitizeFirestoreId(input.id || `trip-${Date.now()}`, 'trip');
      const now = Date.now();
      const existingTrip = savedTripsRef.current.find((tr) => tr.id === tripId);

      let tripRecord: UserTrip = {
        id: tripId,
        name: input.name.trim() || 'Untitled Trip',
        description: input.description?.trim() || '',
        plannedDate: input.plannedDate?.trim() || '',
        mode: input.mode ?? activeRoute?.mode ?? operationMode,
        waypoints: waypointsSource.map((w) => ({ ...w })),
        createdAtMs: existingTrip?.createdAtMs ?? now,
        updatedAtMs: now,
        synced: false,
      };

      setSavedTrips((prev) => {
        const exists = prev.some((tr) => tr.id === tripRecord.id);
        return exists
          ? prev.map((tr) => (tr.id === tripRecord.id ? tripRecord : tr))
          : [tripRecord, ...prev];
      });
      setActiveTripId(tripRecord.id);
      setActiveRoute(tripRecord);

      if (authUser && authUser.emailVerified && isOnline && accessRoleRef.current !== 'viewer') {
        setCloudSyncStatus('saving');
        try {
          const tripToSave =
            accessRoleRef.current === 'express_limited'
              ? { ...tripRecord, waypoints: tripRecord.waypoints.slice(0, 10) }
              : tripRecord;
          tripRecord = await saveCloudTrip(authUser.uid, tripToSave, cloudPayloadRef.current);
          setSavedTrips((prev) =>
            prev.map((tr) => (tr.id === tripRecord.id ? tripRecord : tr))
          );
          setLastCloudSyncAt(Date.now());
          setCloudSyncStatus('synced');
          setCloudSyncError(null);
        } catch (err) {
          setCloudSyncStatus('error');
          setCloudSyncError(err instanceof Error ? err.message : 'Failed to save Trip to cloud.');
        }
      }

      return tripRecord;
    },
    [activeRoute, operationMode, authUser, isOnline]
  );

  const loadTrip = useCallback(
    (tripId: string) => {
      const target = savedTripsRef.current.find((tr) => tr.id === tripId);
      if (!target) return;
      const cloned: UserTrip = {
        ...target,
        waypoints: target.waypoints.map((w) => ({ ...w })),
      };
      if (cloned.mode && cloned.mode !== operationMode) {
        setOperationMode(cloned.mode);
      }
      setActiveTripId(cloned.id);
      setActiveRoute(cloned);
      if (gpsSource === 'simulation' && cloned.waypoints.length > 0) {
        jumpSimulationTo(cloned.waypoints[0].lat, cloned.waypoints[0].lon);
      }
    },
    [operationMode, gpsSource, jumpSimulationTo]
  );

  const deleteTrip = useCallback(
    async (tripId: string) => {
      setSavedTrips((prev) => prev.filter((tr) => tr.id !== tripId));
      if (activeTripId === tripId) {
        setActiveTripId(null);
      }
      if (authUser && authUser.emailVerified && isOnline && accessRoleRef.current !== 'viewer') {
        try {
          await deleteCloudTrip(authUser.uid, tripId);
        } catch (err) {
          setCloudSyncError(err instanceof Error ? err.message : 'Failed to delete cloud Trip.');
        }
      }
    },
    [activeTripId, authUser, isOnline]
  );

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

    const intervalMs = Math.max(5000, (userProfile.fieldErgonomics.trackIntervalSec || 10) * 1000);
    if (movedMeters >= 15 || elapsedMs >= intervalMs) {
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
  }, [ownShip.lat, ownShip.lon, activeTrack, userProfile.fieldErgonomics.trackIntervalSec]);

  // --- TRANSECTS ---
  const addTransect = (transect: SurveyTransect) => {
    setTransects((prev) => [transect, ...prev]);
    const canWriteTransect =
      accessRoleRef.current !== 'viewer' && accessRoleRef.current !== 'express_limited';
    if (authUser && authUser.emailVerified && isOnline && canWriteTransect) {
      void saveCloudTransect(authUser.uid, transect, cloudPayloadRef.current).catch(() => undefined);
    }
  };

  const removeTransect = (id: string) => {
    setTransects((prev) => prev.filter((tr) => tr.id !== id));
    const canWriteTransect =
      accessRoleRef.current !== 'viewer' && accessRoleRef.current !== 'express_limited';
    if (authUser && authUser.emailVerified && isOnline && canWriteTransect) {
      void deleteCloudTransect(authUser.uid, id).catch(() => undefined);
    }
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
        language,
        activeRegion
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
    if (authUser && authUser.emailVerified && isOnline && accessRoleRef.current !== 'viewer') {
      void saveCloudFieldNote(authUser.uid, entry, cloudPayloadRef.current).catch(() => undefined);
    }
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
      setAnchorRadiusInput(
        String(anchorStatus.radius || userProfile.defaultAnchorRadiusMeters || 50)
      );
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
    regionSelection,
    setRegionSelection,
    detectedRegion,
    activeRegion,
    isOnline,
    authUser,
    authReady,
    accessRole,
    isRootAdmin,
    roleAssignments,
    isLoadingRoles,
    refreshRoleAssignments,
    assignUserRole,
    revokeUserRole,
    cloudSyncStatus,
    cloudSyncError,
    lastCloudSyncAt,
    signInUser,
    signOutUser,
    syncNowToCloud,
    userProfile,
    setUserProfile,
    unitPreferences: userProfile.unitPreferences,
    setUnitPreferences,
    fieldErgonomics: userProfile.fieldErgonomics,
    setFieldErgonomics,
    syncOfflineRegionBookmarks,
    exportLocalBackup,
    importLocalBackup,
    lastMapView,
    setLastMapView,
    savedTrips,
    activeTripId,
    saveRouteAsTrip,
    loadTrip,
    deleteTrip,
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

            {/* Account / Cloud Sync Button */}
            <button
              type="button"
              onClick={() => {
                if (authUser) {
                  toggleOverlayPanel('settings');
                } else {
                  void signInUser();
                }
              }}
              title={
                authUser
                  ? `${authUser.displayName || authUser.email || 'Account'} — ${
                      cloudSyncStatus === 'synced'
                        ? language === 'es'
                          ? 'Datos sincronizados'
                          : 'Cloud synced'
                        : language === 'es'
                          ? 'Abrir perfil y sincronización'
                          : 'Open profile & sync'
                    }`
                  : language === 'es'
                    ? 'Iniciar sesión con Google para guardar Viajes y ajustes'
                    : 'Sign in with Google to save Trips & settings'
              }
              className={`px-2 sm:px-2.5 py-1 rounded-md border text-xs font-semibold transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
                authUser
                  ? 'bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/60 dark:hover:bg-emerald-900/70 border-emerald-300 dark:border-emerald-500/50 text-emerald-900 dark:text-emerald-200'
                  : 'bg-cyan-600 hover:bg-cyan-500 border-cyan-500 text-white'
              }`}
            >
              <i
                className={`fas ${
                  authUser
                    ? cloudSyncStatus === 'saving' || cloudSyncStatus === 'loading'
                      ? 'fa-spinner fa-spin text-emerald-600 dark:text-emerald-400'
                      : 'fa-user-check text-emerald-600 dark:text-emerald-400'
                    : 'fa-user-circle'
                }`}
              ></i>
              <span className="hidden sm:inline max-w-[95px] truncate">
                {authUser
                  ? authUser.displayName?.split(' ')[0] || authUser.email?.split('@')[0] || 'Account'
                  : language === 'es'
                    ? 'Entrar'
                    : 'Sign In'}
              </span>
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