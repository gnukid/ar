import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type Timestamp,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from './firebase';
import {
  AlarmSettings,
  CitizenScienceObservation,
  FieldErgonomics,
  FuelSettings,
  GpsSourceMode,
  Language,
  LastMapView,
  LogEntry,
  ObservationCategory,
  OfflineRegionBookmark,
  OperationMode,
  RegionSelection,
  SurveyTransect,
  ThemeMode,
  UnitPreferences,
  UserExtendedProfile,
  UserRole,
  UserTrip,
  VisualOptions,
  Waypoint,
} from '../types';
import { DEFAULT_UNIT_PREFERENCES } from '../utils/unitFormat';
import { isValidRegionSelection } from '../data/regionsData';

export interface CloudUserSettingsPayload {
  displayName?: string;
  email?: string;
  operationMode: OperationMode;
  gpsSource: GpsSourceMode;
  userRole: UserRole;
  language: Language;
  themeMode: ThemeMode;
  regionPreference?: RegionSelection;
  activeTripId?: string;
  userProfile: UserExtendedProfile;
  visualOptions: VisualOptions;
  alarmSettings: AlarmSettings;
  fuelSettings: FuelSettings;
  lastMapView?: LastMapView | null;
}

export interface LoadedCloudState {
  profileDocExists: boolean;
  settings?: {
    operationMode?: OperationMode;
    gpsSource?: GpsSourceMode;
    userRole?: UserRole;
    language?: Language;
    themeMode?: ThemeMode;
    regionPreference?: RegionSelection;
    activeTripId?: string;
    userProfile?: Partial<UserExtendedProfile>;
    visualOptions?: Partial<VisualOptions>;
    alarmSettings?: Partial<AlarmSettings>;
    fuelSettings?: Partial<FuelSettings>;
    lastMapView?: LastMapView | null;
    lastSessionLabel?: string;
    updatedAtMs?: number;
  };
  trips: UserTrip[];
  transects: SurveyTransect[];
  fieldNotes: LogEntry[];
  sightings: CitizenScienceObservation[];
}

function clampString(val: unknown, maxLen: number): string {
  if (typeof val !== 'string') return '';
  return val.trim().slice(0, maxLen);
}

function clampNumber(val: unknown, min: number, max: number, fallback: number): number {
  const n = typeof val === 'number' ? val : Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

function sanitizeHttpsUrl(val: unknown, maxLen: number): string {
  if (typeof val !== 'string') return '';
  const trimmed = val.trim();
  if (!trimmed || trimmed.length > maxLen) return '';
  return /^https:\/\/.+/.test(trimmed) ? trimmed : '';
}

export function sanitizeFirestoreId(raw: string, prefix: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 110);
  if (cleaned.length >= 1) return cleaned;
  return `${prefix}-${Date.now()}`;
}

export function buildDeviceSessionLabel(): string {
  if (typeof navigator === 'undefined') return 'Web Session';
  const ua = navigator.userAgent || '';
  const platform =
    /iPhone|iPad|iPod/i.test(ua)
      ? 'iOS'
      : /Android/i.test(ua)
        ? 'Android'
        : /Mac/i.test(ua)
          ? 'macOS'
          : /Windows/i.test(ua)
            ? 'Windows'
            : /Linux/i.test(ua)
              ? 'Linux'
              : 'Web';
  const browser = /Edg/i.test(ua)
    ? 'Edge'
    : /Chrome/i.test(ua)
      ? 'Chrome'
      : /Safari/i.test(ua)
        ? 'Safari'
        : /Firefox/i.test(ua)
          ? 'Firefox'
          : 'Browser';
  return `${platform} · ${browser}`.slice(0, 120);
}

function timestampToMs(ts: unknown): number | undefined {
  if (!ts) return undefined;
  if (typeof ts === 'number') return ts;
  if (typeof (ts as Timestamp).toMillis === 'function') {
    return (ts as Timestamp).toMillis();
  }
  return undefined;
}

function sanitizeUnitPreferences(u?: Partial<UnitPreferences>): UnitPreferences {
  return {
    speedUnit: u?.speedUnit === 'kmh' || u?.speedUnit === 'mph' ? u.speedUnit : 'kts',
    distanceUnit: u?.distanceUnit === 'km' || u?.distanceUnit === 'mi' ? u.distanceUnit : 'nm',
    depthElevationUnit:
      u?.depthElevationUnit === 'ft' || u?.depthElevationUnit === 'fm'
        ? u.depthElevationUnit
        : 'm',
    temperatureUnit: u?.temperatureUnit === 'f' ? 'f' : 'c',
    fuelUnit: u?.fuelUnit === 'gal' ? 'gal' : 'l',
    coordFormat: u?.coordFormat === 'ddm' || u?.coordFormat === 'dms' ? u.coordFormat : 'dd',
  };
}

function sanitizeFieldErgonomics(e?: Partial<FieldErgonomics>): FieldErgonomics {
  return {
    keepScreenAwake: Boolean(e?.keepScreenAwake),
    muteAlarmAudio: Boolean(e?.muteAlarmAudio),
    trackIntervalSec: clampNumber(e?.trackIntervalSec, 5, 600, 10),
  };
}

function sanitizeBookmarks(list?: OfflineRegionBookmark[]): OfflineRegionBookmark[] {
  if (!Array.isArray(list)) return [];
  return list.slice(0, 25).map((b, idx) => {
    const rawNorth = clampNumber(b.north, -90, 90, 24.5);
    const rawSouth = clampNumber(b.south, -90, 90, 24.0);
    const north = Math.max(rawNorth, rawSouth);
    const south = Math.min(rawNorth, rawSouth);
    const rawMinZoom = clampNumber(b.minZoom, 1, 20, 9);
    const rawMaxZoom = clampNumber(b.maxZoom, 1, 20, 13);
    const minZoom = Math.min(rawMinZoom, rawMaxZoom);
    const maxZoom = Math.max(rawMinZoom, rawMaxZoom);
    return {
      id: sanitizeFirestoreId(b.id || `region-${idx + 1}`, 'region'),
      name: clampString(b.name || `Region ${idx + 1}`, 120) || `Region ${idx + 1}`,
      north,
      south,
      east: clampNumber(b.east, -180, 180, -110.0),
      west: clampNumber(b.west, -180, 180, -110.6),
      minZoom,
      maxZoom,
    };
  });
}

function sanitizeWaypoints(waypoints: Waypoint[]): Waypoint[] {
  return waypoints.slice(0, 100).map((wp, idx) => {
    const clean: Waypoint = {
      id: sanitizeFirestoreId(wp.id || `wp-${idx + 1}`, 'wp'),
      name: clampString(wp.name || `WP ${idx + 1}`, 120) || `WP ${idx + 1}`,
      lat: clampNumber(wp.lat, -90, 90, 24.32),
      lon: clampNumber(wp.lon, -180, 180, -110.32),
    };
    const notes = clampString(wp.notes, 300);
    if (notes) clean.notes = notes;
    return clean;
  });
}

function sanitizeCategory(raw: unknown): ObservationCategory {
  if (
    raw === 'marine_fauna' ||
    raw === 'terrestrial_fauna' ||
    raw === 'coastal_flora' ||
    raw === 'terrestrial_flora'
  ) {
    return raw;
  }
  return 'marine_fauna';
}

function buildProfileDocData(uid: string, payload: CloudUserSettingsPayload) {
  const p = payload.userProfile;
  const unitPrefs = sanitizeUnitPreferences(p.unitPreferences ?? DEFAULT_UNIT_PREFERENCES);
  const ergonomics = sanitizeFieldErgonomics(p.fieldErgonomics);
  const bookmarks = sanitizeBookmarks(p.offlineRegionBookmarks);

  const docData: Record<string, unknown> = {
    uid,
    displayName: clampString(payload.displayName, 120),
    email: clampString(auth.currentUser?.email ?? payload.email, 200),
    operationMode: payload.operationMode === 'land' ? 'land' : 'marine',
    gpsSource: payload.gpsSource === 'live' ? 'live' : 'simulation',
    userRole:
      payload.userRole === 'crew' || payload.userRole === 'observer'
        ? payload.userRole
        : 'captain',
    language: payload.language === 'es' ? 'es' : 'en',
    themeMode: payload.themeMode === 'light' ? 'light' : 'dark',
    regionPreference: isValidRegionSelection(payload.regionPreference)
      ? payload.regionPreference
      : 'auto',
    preferredUnits: p.preferredUnits === 'imperial' ? 'imperial' : 'metric_nautical',
    unitPreferences: unitPrefs,
    fieldErgonomics: ergonomics,
    offlineRegionBookmarks: bookmarks,
    vesselName: clampString(p.vesselName, 120),
    callSignOrPlate: clampString(p.callSignOrPlate, 64),
    vhfChannel: clampString(p.vhfChannel, 32),
    conanpPermitId: clampString(p.conanpPermitId, 80),
    homePort: clampString(p.homePort, 120),
    defaultAnchorRadiusMeters: clampNumber(p.defaultAnchorRadiusMeters, 10, 1000, 50),
    emergencyContactName: clampString(p.emergencyContactName, 120),
    emergencyContactPhone: clampString(p.emergencyContactPhone, 40),
    linkedSheetId: clampString(p.linkedSheetId, 128),
    activeTripId: clampString(payload.activeTripId, 128),
    lastSessionLabel: buildDeviceSessionLabel(),
    crewDefaults: {
      observerName: clampString(p.crewDefaults?.observerName, 100),
      boatName: clampString(p.crewDefaults?.boatName, 100),
      captainName: clampString(p.crewDefaults?.captainName, 100),
      guideName: clampString(p.crewDefaults?.guideName, 100),
    },
    visualOptions: {
      showMaps: Boolean(payload.visualOptions.showMaps),
      showGrid: Boolean(payload.visualOptions.showGrid),
      showTopography: Boolean(payload.visualOptions.showTopography),
      showDepthContours: Boolean(payload.visualOptions.showDepthContours),
      showSurface: Boolean(payload.visualOptions.showSurface),
      showWeatherOverlay: Boolean(payload.visualOptions.showWeatherOverlay),
      showSightings: Boolean(payload.visualOptions.showSightings),
      showProtectedAreas: Boolean(payload.visualOptions.showProtectedAreas),
      showTrack: Boolean(payload.visualOptions.showTrack),
      showTransects: Boolean(payload.visualOptions.showTransects),
    },
    alarmSettings: {
      cpaThresholdNm: clampNumber(payload.alarmSettings.cpaThresholdNm, 0.05, 20, 1.0),
      tcpaThresholdMin: clampNumber(payload.alarmSettings.tcpaThresholdMin, 1, 120, 10),
      minDepthMeters: clampNumber(payload.alarmSettings.minDepthMeters, 0.5, 100, 3.5),
      geofenceAlertsEnabled: Boolean(payload.alarmSettings.geofenceAlertsEnabled),
    },
    fuelSettings: {
      tankCapacityLiters: clampNumber(payload.fuelSettings.tankCapacityLiters, 1, 100000, 180),
      currentFuelPercent: clampNumber(payload.fuelSettings.currentFuelPercent, 0, 100, 80),
      marineBurnLitersPerHour: clampNumber(
        payload.fuelSettings.marineBurnLitersPerHour,
        0.1,
        2000,
        22
      ),
      cruiseSpeedKnots: clampNumber(payload.fuelSettings.cruiseSpeedKnots, 1, 80, 12),
      landConsumptionLitersPer100Km: clampNumber(
        payload.fuelSettings.landConsumptionLitersPer100Km,
        1,
        100,
        13
      ),
      landCruiseKmh: clampNumber(payload.fuelSettings.landCruiseKmh, 5, 200, 55),
      reservePercent: clampNumber(payload.fuelSettings.reservePercent, 0, 80, 25),
    },
  };

  if (payload.lastMapView) {
    const validType =
      payload.lastMapView.mapTypeId === 'satellite' ||
      payload.lastMapView.mapTypeId === 'roadmap' ||
      payload.lastMapView.mapTypeId === 'terrain'
        ? payload.lastMapView.mapTypeId
        : 'hybrid';
    docData.lastMapView = {
      lat: clampNumber(payload.lastMapView.lat, -90, 90, 24.32),
      lon: clampNumber(payload.lastMapView.lon, -180, 180, -110.32),
      zoom: clampNumber(payload.lastMapView.zoom, 3, 20, 11),
      mapTypeId: validType,
    };
  }

  return docData;
}

export async function saveUserProfileSettings(
  uid: string,
  payload: CloudUserSettingsPayload
): Promise<void> {
  const path = `users/${uid}`;
  const ref = doc(db, 'users', uid);
  let op: OperationType = OperationType.GET;
  try {
    const snap = await getDoc(ref);
    const data = buildProfileDocData(uid, payload);
    if (!snap.exists()) {
      op = OperationType.CREATE;
      await setDoc(ref, {
        ...data,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      op = OperationType.UPDATE;
      const { uid: _omitUid, ...mutableFields } = data;
      void _omitUid;
      await updateDoc(ref, {
        ...mutableFields,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, op, path);
  }
}

export async function loadUserCloudState(uid: string): Promise<LoadedCloudState> {
  const userPath = `users/${uid}`;
  let profileDocExists = false;
  let settings: LoadedCloudState['settings'];

  try {
    const snap = await getDoc(doc(db, 'users', uid));
    if (snap.exists()) {
      profileDocExists = true;
      const d = snap.data();
      settings = {
        operationMode: d.operationMode === 'land' ? 'land' : 'marine',
        gpsSource: d.gpsSource === 'live' ? 'live' : 'simulation',
        userRole:
          d.userRole === 'crew' || d.userRole === 'observer' ? d.userRole : 'captain',
        language: d.language === 'es' ? 'es' : 'en',
        themeMode: d.themeMode === 'light' ? 'light' : 'dark',
        regionPreference: isValidRegionSelection(d.regionPreference)
          ? d.regionPreference
          : undefined,
        activeTripId: typeof d.activeTripId === 'string' ? d.activeTripId : undefined,
        userProfile: {
          preferredUnits: d.preferredUnits === 'imperial' ? 'imperial' : 'metric_nautical',
          unitPreferences:
            d.unitPreferences && typeof d.unitPreferences === 'object'
              ? sanitizeUnitPreferences(d.unitPreferences as Partial<UnitPreferences>)
              : undefined,
          fieldErgonomics:
            d.fieldErgonomics && typeof d.fieldErgonomics === 'object'
              ? sanitizeFieldErgonomics(d.fieldErgonomics as Partial<FieldErgonomics>)
              : undefined,
          offlineRegionBookmarks: Array.isArray(d.offlineRegionBookmarks)
            ? sanitizeBookmarks(d.offlineRegionBookmarks as OfflineRegionBookmark[])
            : undefined,
          vesselName: typeof d.vesselName === 'string' ? d.vesselName : '',
          callSignOrPlate: typeof d.callSignOrPlate === 'string' ? d.callSignOrPlate : '',
          vhfChannel: typeof d.vhfChannel === 'string' ? d.vhfChannel : '16',
          conanpPermitId: typeof d.conanpPermitId === 'string' ? d.conanpPermitId : '',
          homePort: typeof d.homePort === 'string' ? d.homePort : '',
          defaultAnchorRadiusMeters:
            typeof d.defaultAnchorRadiusMeters === 'number' ? d.defaultAnchorRadiusMeters : 50,
          emergencyContactName:
            typeof d.emergencyContactName === 'string' ? d.emergencyContactName : '',
          emergencyContactPhone:
            typeof d.emergencyContactPhone === 'string' ? d.emergencyContactPhone : '',
          linkedSheetId: typeof d.linkedSheetId === 'string' ? d.linkedSheetId : '',
          lastSessionLabel:
            typeof d.lastSessionLabel === 'string' ? d.lastSessionLabel : undefined,
          crewDefaults:
            d.crewDefaults && typeof d.crewDefaults === 'object' ? d.crewDefaults : undefined,
        },
        visualOptions:
          d.visualOptions && typeof d.visualOptions === 'object' ? d.visualOptions : undefined,
        alarmSettings:
          d.alarmSettings && typeof d.alarmSettings === 'object' ? d.alarmSettings : undefined,
        fuelSettings:
          d.fuelSettings && typeof d.fuelSettings === 'object' ? d.fuelSettings : undefined,
        lastMapView:
          d.lastMapView && typeof d.lastMapView === 'object' ? (d.lastMapView as LastMapView) : null,
        lastSessionLabel: typeof d.lastSessionLabel === 'string' ? d.lastSessionLabel : undefined,
        updatedAtMs: timestampToMs(d.updatedAt),
      };
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, userPath);
  }

  const tripsPath = `users/${uid}/trips`;
  const trips: UserTrip[] = [];
  try {
    const q = query(collection(db, tripsPath), where('ownerId', '==', uid), limit(50));
    const snap = await getDocs(q);
    snap.forEach((docSnap) => {
      const d = docSnap.data();
      trips.push({
        id: docSnap.id,
        name: typeof d.name === 'string' ? d.name : 'Saved Trip',
        description: typeof d.description === 'string' ? d.description : '',
        mode: d.mode === 'land' ? 'land' : 'marine',
        plannedDate: typeof d.plannedDate === 'string' ? d.plannedDate : '',
        waypoints: Array.isArray(d.waypoints) ? (d.waypoints as Waypoint[]) : [],
        createdAtMs: timestampToMs(d.createdAt),
        updatedAtMs: timestampToMs(d.updatedAt),
        synced: true,
      });
    });
    trips.sort((a, b) => (b.updatedAtMs ?? 0) - (a.updatedAtMs ?? 0));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, tripsPath);
  }

  const transectsPath = `users/${uid}/transects`;
  const transects: SurveyTransect[] = [];
  try {
    const q = query(collection(db, transectsPath), where('ownerId', '==', uid), limit(30));
    const snap = await getDocs(q);
    snap.forEach((docSnap) => {
      const d = docSnap.data();
      transects.push({
        id: docSnap.id,
        name: typeof d.name === 'string' ? d.name : 'Transect',
        mode: d.mode === 'land' ? 'land' : 'marine',
        createdAt: timestampToMs(d.createdAt) ?? Date.now(),
        stations: Array.isArray(d.stations) ? d.stations : [],
      });
    });
    transects.sort((a, b) => b.createdAt - a.createdAt);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, transectsPath);
  }

  const notesPath = `users/${uid}/fieldNotes`;
  const fieldNotes: LogEntry[] = [];
  try {
    const q = query(collection(db, notesPath), where('ownerId', '==', uid), limit(100));
    const snap = await getDocs(q);
    snap.forEach((docSnap) => {
      const d = docSnap.data();
      fieldNotes.push({
        timestamp:
          typeof d.clientTimestamp === 'number'
            ? d.clientTimestamp
            : timestampToMs(d.createdAt) ?? Date.now(),
        lat: typeof d.lat === 'number' ? d.lat : 24.32,
        lon: typeof d.lon === 'number' ? d.lon : -110.32,
        sog: typeof d.sog === 'number' ? d.sog : 0,
        cog: typeof d.cog === 'number' ? d.cog : 0,
        depth: typeof d.depth === 'number' ? d.depth : 0,
        windSpeed: typeof d.windSpeed === 'number' ? d.windSpeed : 0,
        mode: d.mode === 'land' ? 'land' : 'marine',
        note: typeof d.note === 'string' ? d.note : '',
        manual: true,
      });
    });
    fieldNotes.sort((a, b) => a.timestamp - b.timestamp);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, notesPath);
  }

  const sightingsPath = `users/${uid}/sightings`;
  const sightings: CitizenScienceObservation[] = [];
  try {
    const q = query(collection(db, sightingsPath), where('ownerId', '==', uid), limit(150));
    const snap = await getDocs(q);
    snap.forEach((docSnap) => {
      const d = docSnap.data();
      sightings.push({
        id: docSnap.id,
        timestamp: typeof d.timestamp === 'string' ? d.timestamp : '',
        category: sanitizeCategory(d.category),
        faunaType: typeof d.faunaType === 'string' ? d.faunaType : '',
        identification: typeof d.identification === 'string' ? d.identification : 'Sighting',
        scientificName: typeof d.scientificName === 'string' ? d.scientificName : '',
        count: typeof d.count === 'number' ? d.count : 1,
        action: typeof d.action === 'string' ? d.action : '',
        habitat: typeof d.habitat === 'string' ? d.habitat : '',
        lifeStageOrCondition:
          typeof d.lifeStageOrCondition === 'string' ? d.lifeStageOrCondition : '',
        notes: typeof d.notes === 'string' ? d.notes : '',
        lat: typeof d.lat === 'number' ? d.lat : null,
        lon: typeof d.lon === 'number' ? d.lon : null,
        gpsCoordinates: typeof d.gpsCoordinates === 'string' ? d.gpsCoordinates : '',
        observerName: typeof d.observerName === 'string' ? d.observerName : '',
        boatName: typeof d.boatName === 'string' ? d.boatName : '',
        captainName: typeof d.captainName === 'string' ? d.captainName : '',
        guideName: typeof d.guideName === 'string' ? d.guideName : '',
        photoUrl: typeof d.photoUrl === 'string' ? d.photoUrl : '',
        photoFileName: typeof d.photoFileName === 'string' ? d.photoFileName : '',
        weatherSnapshot: typeof d.weatherSnapshot === 'string' ? d.weatherSnapshot : '',
        operationMode: d.operationMode === 'land' ? 'land' : 'marine',
        syncStatus:
          d.syncStatus === 'synced' || d.syncStatus === 'local_only'
            ? d.syncStatus
            : 'pending_sync',
        coordinateUncertaintyM:
          typeof d.coordinateUncertaintyM === 'number' ? d.coordinateUncertaintyM : undefined,
        seaStateBeaufort: typeof d.seaStateBeaufort === 'string' ? d.seaStateBeaufort : undefined,
        waterTempC: typeof d.waterTempC === 'number' ? d.waterTempC : undefined,
        effortMinutes: typeof d.effortMinutes === 'number' ? d.effortMinutes : undefined,
        samplingProtocol: typeof d.samplingProtocol === 'string' ? d.samplingProtocol : undefined,
        cloudSynced: true,
        updatedAtMs: timestampToMs(d.updatedAt),
      });
    });
    sightings.sort((a, b) => (b.timestamp || '').localeCompare(a.timestamp || ''));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, sightingsPath);
  }

  return { profileDocExists, settings, trips, transects, fieldNotes, sightings };
}

export async function saveCloudTrip(
  uid: string,
  trip: UserTrip,
  fallbackProfilePayload: CloudUserSettingsPayload
): Promise<UserTrip> {
  const tripId = sanitizeFirestoreId(trip.id || `trip-${Date.now()}`, 'trip');
  const path = `users/${uid}/trips/${tripId}`;
  const ref = doc(db, 'users', uid, 'trips', tripId);

  try {
    const parentSnap = await getDoc(doc(db, 'users', uid));
    if (!parentSnap.exists()) {
      await saveUserProfileSettings(uid, fallbackProfilePayload);
    }

    const cleanWaypoints = sanitizeWaypoints(trip.waypoints);
    const cleanName = clampString(trip.name, 120) || 'Untitled Trip';
    const cleanDescription = clampString(trip.description, 500);
    const cleanDate = clampString(trip.plannedDate, 32);
    const cleanMode: OperationMode = trip.mode === 'land' ? 'land' : 'marine';

    const existingSnap = await getDoc(ref);
    if (!existingSnap.exists()) {
      await setDoc(ref, {
        id: tripId,
        ownerId: uid,
        name: cleanName,
        description: cleanDescription,
        mode: cleanMode,
        plannedDate: cleanDate,
        waypoints: cleanWaypoints,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        name: cleanName,
        description: cleanDescription,
        mode: cleanMode,
        plannedDate: cleanDate,
        waypoints: cleanWaypoints,
        updatedAt: serverTimestamp(),
      });
    }

    return {
      ...trip,
      id: tripId,
      name: cleanName,
      description: cleanDescription,
      mode: cleanMode,
      plannedDate: cleanDate,
      waypoints: cleanWaypoints,
      updatedAtMs: Date.now(),
      synced: true,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteCloudTrip(uid: string, tripId: string): Promise<void> {
  const cleanId = sanitizeFirestoreId(tripId, 'trip');
  const path = `users/${uid}/trips/${cleanId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'trips', cleanId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function saveCloudTransect(
  uid: string,
  transect: SurveyTransect,
  fallbackProfilePayload: CloudUserSettingsPayload
): Promise<void> {
  const transectId = sanitizeFirestoreId(transect.id || `transect-${Date.now()}`, 'transect');
  const path = `users/${uid}/transects/${transectId}`;
  const ref = doc(db, 'users', uid, 'transects', transectId);

  try {
    const parentSnap = await getDoc(doc(db, 'users', uid));
    if (!parentSnap.exists()) {
      await saveUserProfileSettings(uid, fallbackProfilePayload);
    }

    const cleanStations = transect.stations.slice(0, 60).map((st, idx) => ({
      id: sanitizeFirestoreId(st.id || `st-${idx + 1}`, 'st'),
      label: clampString(st.label || `S${idx + 1}`, 40) || `S${idx + 1}`,
      lat: clampNumber(st.lat, -90, 90, 24.32),
      lon: clampNumber(st.lon, -180, 180, -110.32),
    }));

    const cleanName = clampString(transect.name, 120) || 'Survey Transect';
    const cleanMode: OperationMode = transect.mode === 'land' ? 'land' : 'marine';
    const existingSnap = await getDoc(ref);
    if (!existingSnap.exists()) {
      await setDoc(ref, {
        id: transectId,
        ownerId: uid,
        name: cleanName,
        mode: cleanMode,
        stations: cleanStations,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        name: cleanName,
        mode: cleanMode,
        stations: cleanStations,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteCloudTransect(uid: string, transectId: string): Promise<void> {
  const cleanId = sanitizeFirestoreId(transectId, 'transect');
  const path = `users/${uid}/transects/${cleanId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'transects', cleanId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function saveCloudFieldNote(
  uid: string,
  entry: LogEntry,
  fallbackProfilePayload: CloudUserSettingsPayload
): Promise<void> {
  const noteId = sanitizeFirestoreId(`note-${entry.timestamp}`, 'note');
  const path = `users/${uid}/fieldNotes/${noteId}`;
  const ref = doc(db, 'users', uid, 'fieldNotes', noteId);

  try {
    const parentSnap = await getDoc(doc(db, 'users', uid));
    if (!parentSnap.exists()) {
      await saveUserProfileSettings(uid, fallbackProfilePayload);
    }

    await setDoc(ref, {
      id: noteId,
      ownerId: uid,
      note: clampString(entry.note || 'Manual Note', 600) || 'Manual Note',
      lat: clampNumber(entry.lat, -90, 90, 24.32),
      lon: clampNumber(entry.lon, -180, 180, -110.32),
      sog: clampNumber(entry.sog, 0, 200, 0),
      cog: clampNumber(entry.cog, 0, 360, 0),
      depth: clampNumber(entry.depth, 0, 12000, 0),
      windSpeed: clampNumber(entry.windSpeed, 0, 250, 0),
      mode: entry.mode === 'land' ? 'land' : 'marine',
      clientTimestamp: clampNumber(entry.timestamp, 1577836800000, 4102444800000, Date.now()),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function saveCloudSighting(
  uid: string,
  obs: CitizenScienceObservation,
  fallbackProfilePayload: CloudUserSettingsPayload
): Promise<CitizenScienceObservation> {
  const sightingId = sanitizeFirestoreId(obs.id || `sighting-${Date.now()}`, 'sighting');
  const path = `users/${uid}/sightings/${sightingId}`;
  const ref = doc(db, 'users', uid, 'sightings', sightingId);
  let op: OperationType = OperationType.WRITE;

  try {
    const parentSnap = await getDoc(doc(db, 'users', uid));
    if (!parentSnap.exists()) {
      await saveUserProfileSettings(uid, fallbackProfilePayload);
    }

    const mutableFields: Record<string, unknown> = {
      timestamp: clampString(obs.timestamp || new Date().toISOString().slice(0, 16), 64),
      category: sanitizeCategory(obs.category),
      faunaType: clampString(obs.faunaType, 120),
      identification: clampString(obs.identification, 160) || 'Sighting',
      scientificName: clampString(obs.scientificName, 160),
      count: clampNumber(obs.count, 1, 100000, 1),
      action: clampString(obs.action, 120),
      habitat: clampString(obs.habitat, 120),
      lifeStageOrCondition: clampString(obs.lifeStageOrCondition, 120),
      notes: clampString(obs.notes, 1200),
      gpsCoordinates: clampString(obs.gpsCoordinates, 80),
      observerName: clampString(obs.observerName, 120),
      boatName: clampString(obs.boatName, 120),
      captainName: clampString(obs.captainName, 120),
      guideName: clampString(obs.guideName, 120),
      photoUrl: sanitizeHttpsUrl(obs.photoUrl, 500),
      photoFileName: clampString(obs.photoFileName, 200),
      weatherSnapshot: clampString(obs.weatherSnapshot, 300),
      operationMode: obs.operationMode === 'land' ? 'land' : 'marine',
      syncStatus:
        obs.syncStatus === 'synced' || obs.syncStatus === 'local_only'
          ? obs.syncStatus
          : 'pending_sync',
    };

    if (
      typeof obs.lat === 'number' &&
      Number.isFinite(obs.lat) &&
      typeof obs.lon === 'number' &&
      Number.isFinite(obs.lon)
    ) {
      mutableFields.lat = clampNumber(obs.lat, -90, 90, 24.32);
      mutableFields.lon = clampNumber(obs.lon, -180, 180, -110.32);
    }
    if (typeof obs.coordinateUncertaintyM === 'number' && Number.isFinite(obs.coordinateUncertaintyM)) {
      mutableFields.coordinateUncertaintyM = clampNumber(obs.coordinateUncertaintyM, 0, 50000, 10);
    }
    if (obs.seaStateBeaufort) {
      mutableFields.seaStateBeaufort = clampString(obs.seaStateBeaufort, 64);
    }
    if (typeof obs.waterTempC === 'number' && Number.isFinite(obs.waterTempC)) {
      mutableFields.waterTempC = clampNumber(obs.waterTempC, -5, 50, 24);
    }
    if (typeof obs.effortMinutes === 'number' && Number.isFinite(obs.effortMinutes)) {
      mutableFields.effortMinutes = clampNumber(obs.effortMinutes, 0, 1440, 0);
    }
    if (obs.samplingProtocol) {
      mutableFields.samplingProtocol = clampString(obs.samplingProtocol, 120);
    }

    const existingSnap = await getDoc(ref);
    if (!existingSnap.exists()) {
      op = OperationType.CREATE;
      await setDoc(ref, {
        id: sightingId,
        ownerId: uid,
        ...mutableFields,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      op = OperationType.UPDATE;
      await updateDoc(ref, {
        ...mutableFields,
        updatedAt: serverTimestamp(),
      });
    }

    return {
      ...obs,
      id: sightingId,
      cloudSynced: true,
      updatedAtMs: Date.now(),
    };
  } catch (error) {
    handleFirestoreError(error, op, path);
  }
}

export async function deleteCloudSighting(uid: string, sightingId: string): Promise<void> {
  const cleanId = sanitizeFirestoreId(sightingId, 'sighting');
  const path = `users/${uid}/sightings/${cleanId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'sightings', cleanId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
