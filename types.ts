import React from 'react';

export type OperationMode = 'marine' | 'land';
export type GpsSourceMode = 'live' | 'simulation';
export type UserRole = 'captain' | 'crew' | 'observer';
export type AccessRole = 'admin' | 'moderator' | 'contributor' | 'viewer' | 'express_limited';
export type Language = 'en' | 'es';
export type ThemeMode = 'light' | 'dark';
export type RegionId =
  | 'baja_sur'
  | 'pacific_california'
  | 'gulf_caribbean'
  | 'us_atlantic'
  | 'alaska_pnw'
  | 'global';
export type RegionSelection = 'auto' | RegionId;

export interface RoleAssignmentRecord {
  email: string;
  role: AccessRole;
  label: string;
  assignedByUid: string;
  assignedByEmail: string;
  createdAtMs?: number;
  updatedAtMs?: number;
}

export type ObservationCategory =
  | 'marine_fauna'
  | 'terrestrial_fauna'
  | 'coastal_flora'
  | 'terrestrial_flora';

export interface OwnShipData {
  lat: number;
  lon: number;
  sog: number; // Speed Over Ground in knots (marine) or converted to km/h in land UI
  cog: number; // Course Over Ground in degrees
  heading: number; // True heading in degrees
  depth: number; // Water depth in meters (marine)
  altitude: number | null; // Elevation in meters (land / GPS)
  accuracy: number | null; // Horizontal GPS accuracy in meters (null when simulated)
  lastFixTimestamp: number; // Epoch ms of last GPS fix
  gpsSource: GpsSourceMode;
  gpsError: string | null;
}

export interface AisTarget {
  id: string;
  name: string;
  lat: number;
  lon: number;
  sog: number;
  cog: number;
  cpa: number; // Closest Point of Approach in nautical miles
  tcpa: number; // Time to Closest Point of Approach in minutes
}

export interface Waypoint {
  id: string;
  lat: number;
  lon: number;
  name: string;
  notes?: string;
}

export interface Route {
  id: string;
  name: string;
  mode?: OperationMode;
  description?: string;
  waypoints: Waypoint[];
}

export interface WeatherHourlyPoint {
  time: string; // Local ISO timestamp e.g. "2026-12-31T14:00"
  temperatureC: number | null;
  windSpeedKn: number | null;
  windGustsKn: number | null;
  windDirection: number | null;
  humidityPct: number | null;
  pressureHpa: number | null;
  precipProbPct: number | null;
  waveHeightM: number | null;
  wavePeriodSec: number | null;
  tideHeightM: number | null;
  conditionLabel: string;
  weatherCode: number | null;
}

export interface WeatherDailySummary {
  date: string; // YYYY-MM-DD
  tempMaxC: number | null;
  tempMinC: number | null;
  windMaxKn: number | null;
  precipProbMaxPct: number | null;
  uvMax: number | null;
  sunrise: string | null; // Local ISO
  sunset: string | null; // Local ISO
  conditionLabel: string;
  weatherCode: number | null;
}

export interface TideExtreme {
  time: string; // Local ISO timestamp e.g. "2026-12-31T15:18"
  heightM: number;
  type: 'high' | 'low';
}

export interface WeatherData {
  windSpeed: number; // knots
  windGusts?: number; // knots
  windDirection: number; // degrees
  currentSpeed: number; // knots
  currentDirection: number; // degrees
  temperatureC?: number;
  apparentTempC?: number | null;
  humidityPct?: number | null;
  pressureHpa?: number | null;
  pressureTrend?: 'rising' | 'steady' | 'falling' | null;
  visibilityKm?: number | null;
  waveHeightM?: number | null;
  wavePeriodSec?: number | null;
  seaSurfaceTempC?: number | null;
  uvIndex?: number | null;
  conditionLabel?: string;
  timezone?: string;
  utcOffsetSeconds?: number;
  hourlyForecast?: WeatherHourlyPoint[];
  dailyForecast?: WeatherDailySummary[];
  tideExtremes?: TideExtreme[];
  source: 'live' | 'simulated';
  lastUpdated: number;
}

export interface Alarm {
  id: string;
  type: 'cpa' | 'anchor' | 'nav' | 'geofence' | 'depth';
  message: string;
  timestamp: number;
  acknowledged: boolean;
  targetId?: string;
}

export interface AnchorStatus {
  active: boolean;
  lat: number;
  lon: number;
  radius: number; // in meters
}

export interface VisualOptions {
  showMaps: boolean;
  showGrid: boolean;
  showTopography: boolean;
  showDepthContours: boolean;
  showSurface: boolean;
  showWeatherOverlay: boolean;
  showSightings: boolean;
  showProtectedAreas: boolean;
  showTrack: boolean;
  showTransects: boolean;
}

export interface AlarmSettings {
  cpaThresholdNm: number;
  tcpaThresholdMin: number;
  minDepthMeters: number;
  geofenceAlertsEnabled: boolean;
}

export interface FuelSettings {
  tankCapacityLiters: number;
  currentFuelPercent: number;
  marineBurnLitersPerHour: number;
  cruiseSpeedKnots: number;
  landConsumptionLitersPer100Km: number;
  landCruiseKmh: number;
  reservePercent: number;
}

export interface LogEntry {
  timestamp: number;
  lat: number;
  lon: number;
  sog: number;
  cog: number;
  depth: number;
  altitude?: number | null;
  windSpeed: number;
  mode?: OperationMode;
  note?: string;
  manual?: boolean;
}

export interface TrackPoint {
  lat: number;
  lon: number;
  timestamp: number;
  sog: number;
  altitude?: number | null;
}

export interface TrackRecording {
  id: string;
  name: string;
  mode: OperationMode;
  startedAt: number;
  endedAt?: number;
  points: TrackPoint[];
  isActive: boolean;
}

export interface SurveyTransect {
  id: string;
  name: string;
  mode: OperationMode;
  createdAt: number;
  stations: Array<{ id: string; label: string; lat: number; lon: number }>;
}

export interface CitizenScienceObservation {
  id: string;
  rowNumber?: number;
  timestamp: string;
  category: ObservationCategory;
  faunaType: string; // Group / Taxon type (Flora or Fauna)
  identification: string; // Common name / species ID
  scientificName?: string;
  count: number;
  action: string; // Behavior (Fauna) or Phenology/Condition (Flora)
  habitat?: string;
  lifeStageOrCondition?: string;
  notes: string;
  lat: number | null;
  lon: number | null;
  gpsCoordinates: string;
  observerName: string;
  boatName: string; // Vessel or Vehicle name
  captainName: string; // Captain or Driver name
  guideName: string;
  photoUrl: string;
  photoFileName: string;
  weatherSnapshot?: string;
  operationMode?: OperationMode;
  syncStatus: 'synced' | 'pending_sync' | 'local_only';
  localPhotoBlobKey?: string;
  cloudSynced?: boolean;
  updatedAtMs?: number;
  // Optional Darwin Core / CONANP academic & government field metadata
  coordinateUncertaintyM?: number;
  seaStateBeaufort?: string;
  waterTempC?: number;
  effortMinutes?: number;
  samplingProtocol?: string;
}

export interface ProtectedAreaZone {
  id: string;
  nameEn: string;
  nameEs: string;
  designation: string;
  category: 'marine' | 'terrestrial' | 'coastal';
  lat: number;
  lon: number;
  radiusMeters: number;
  rulesEn: string;
  rulesEs: string;
  maxSpeedKnots?: number;
}

export interface SpeciesAiSuggestion {
  category: ObservationCategory;
  group: string;
  commonNameEn: string;
  commonNameEs: string;
  scientificName: string;
  confidence: 'high' | 'medium' | 'low';
  suggestedActionOrPhenology: string;
  bcsNotes: string;
  conservationNote?: string;
}

export interface SpreadsheetSummary {
  id: string;
  name: string;
  modifiedTime?: string;
  webViewLink?: string;
}

export interface SheetTabInfo {
  sheetId: number;
  title: string;
}

export interface QuickSightingDraftCoord {
  lat: number;
  lon: number;
}

export type MapPickTarget = 'pin' | 'quick_sighting' | 'citizen_science';

export interface PickedMapCoord {
  lat: number;
  lon: number;
  ts: number;
}

export interface UserTrip extends Route {
  plannedDate?: string;
  createdAtMs?: number;
  updatedAtMs?: number;
  synced?: boolean;
}

export interface UserCrewDefaults {
  observerName: string;
  boatName: string;
  captainName: string;
  guideName: string;
}

export type SpeedUnit = 'kts' | 'kmh' | 'mph';
export type DistanceUnit = 'nm' | 'km' | 'mi';
export type DepthElevationUnit = 'm' | 'ft' | 'fm';
export type TemperatureUnit = 'c' | 'f';
export type FuelUnit = 'l' | 'gal';
export type CoordFormat = 'dd' | 'ddm' | 'dms';

export interface UnitPreferences {
  speedUnit: SpeedUnit;
  distanceUnit: DistanceUnit;
  depthElevationUnit: DepthElevationUnit;
  temperatureUnit: TemperatureUnit;
  fuelUnit: FuelUnit;
  coordFormat: CoordFormat;
}

export interface FieldErgonomics {
  keepScreenAwake: boolean;
  muteAlarmAudio: boolean;
  trackIntervalSec: number;
}

export interface OfflineRegionBookmark {
  id: string;
  name: string;
  north: number;
  south: number;
  east: number;
  west: number;
  minZoom: number;
  maxZoom: number;
}

export interface UserExtendedProfile {
  preferredUnits: 'metric_nautical' | 'imperial';
  unitPreferences: UnitPreferences;
  fieldErgonomics: FieldErgonomics;
  offlineRegionBookmarks: OfflineRegionBookmark[];
  vesselName: string;
  callSignOrPlate: string;
  vhfChannel: string;
  conanpPermitId: string;
  homePort: string;
  defaultAnchorRadiusMeters: number;
  emergencyContactName: string;
  emergencyContactPhone: string;
  linkedSheetId: string;
  lastSessionLabel?: string;
  crewDefaults: UserCrewDefaults;
}

export interface LastMapView {
  lat: number;
  lon: number;
  zoom: number;
  mapTypeId?: 'hybrid' | 'satellite' | 'roadmap' | 'terrain';
}

export interface AuthUserSummary {
  uid: string;
  displayName: string | null;
  email: string | null;
  photoURL: string | null;
  emailVerified: boolean;
}

export type CloudSyncStatus = 'signed_out' | 'loading' | 'synced' | 'saving' | 'offline' | 'error';

export interface SaveTripInput {
  id?: string;
  name: string;
  description?: string;
  plannedDate?: string;
  mode?: OperationMode;
  waypoints?: Waypoint[];
}

export interface NavigationContextType {
  // Core Telemetry & Modes
  operationMode: OperationMode;
  setOperationMode: React.Dispatch<React.SetStateAction<OperationMode>>;
  gpsSource: GpsSourceMode;
  setGpsSource: React.Dispatch<React.SetStateAction<GpsSourceMode>>;
  userRole: UserRole;
  setUserRole: React.Dispatch<React.SetStateAction<UserRole>>;
  language: Language;
  setLanguage: React.Dispatch<React.SetStateAction<Language>>;
  themeMode: ThemeMode;
  setThemeMode: React.Dispatch<React.SetStateAction<ThemeMode>>;
  toggleThemeMode: () => void;
  regionSelection: RegionSelection;
  setRegionSelection: React.Dispatch<React.SetStateAction<RegionSelection>>;
  detectedRegion: RegionId;
  activeRegion: RegionId;
  isOnline: boolean;

  // User Account, Access Role (RBAC) & Cloud Sync
  authUser: AuthUserSummary | null;
  authReady: boolean;
  accessRole: AccessRole;
  isRootAdmin: boolean;
  roleAssignments: RoleAssignmentRecord[];
  isLoadingRoles: boolean;
  refreshRoleAssignments: () => Promise<void>;
  assignUserRole: (email: string, role: AccessRole, label?: string) => Promise<void>;
  revokeUserRole: (email: string) => Promise<void>;
  cloudSyncStatus: CloudSyncStatus;
  cloudSyncError: string | null;
  lastCloudSyncAt: number | null;
  signInUser: () => Promise<void>;
  signOutUser: () => Promise<void>;
  syncNowToCloud: () => Promise<void>;
  userProfile: UserExtendedProfile;
  setUserProfile: React.Dispatch<React.SetStateAction<UserExtendedProfile>>;
  unitPreferences: UnitPreferences;
  setUnitPreferences: (updater: Partial<UnitPreferences>) => void;
  fieldErgonomics: FieldErgonomics;
  setFieldErgonomics: (updater: Partial<FieldErgonomics>) => void;
  syncOfflineRegionBookmarks: () => Promise<void>;
  exportLocalBackup: () => string;
  importLocalBackup: (jsonText: string) => Promise<{ trips: number; sightings: number }>;
  lastMapView: LastMapView | null;
  setLastMapView: (view: LastMapView) => void;

  // Saved Trips (User Waypoint Collections)
  savedTrips: UserTrip[];
  activeTripId: string | null;
  saveRouteAsTrip: (input: SaveTripInput) => Promise<UserTrip>;
  loadTrip: (tripId: string) => void;
  deleteTrip: (tripId: string) => Promise<void>;

  ownShip: OwnShipData;
  aisTargets: AisTarget[];
  activeRoute: Route | null;
  weather: WeatherData;
  refreshWeather: () => Promise<void>;
  isWeatherLoading: boolean;

  setActiveRoute: (route: Route | null) => void;
  updateRoute: (route: Route) => void;
  addWaypointAtCoord: (lat: number, lon: number, name?: string, notes?: string) => void;
  jumpSimulationTo: (lat: number, lon: number) => void;

  // Safety & BRM
  alarms: Alarm[];
  acknowledgeAlarm: (id: string) => void;
  alarmSettings: AlarmSettings;
  setAlarmSettings: React.Dispatch<React.SetStateAction<AlarmSettings>>;
  fuelSettings: FuelSettings;
  setFuelSettings: React.Dispatch<React.SetStateAction<FuelSettings>>;
  activeProtectedZones: ProtectedAreaZone[];

  mobWaypoint: { lat: number; lon: number } | null;
  handleMob: () => void;
  cancelMob: () => void;

  anchorStatus: AnchorStatus;
  toggleAnchorWatch: () => void;

  // Visual options
  visualOptions: VisualOptions;
  setVisualOptions: React.Dispatch<React.SetStateAction<VisualOptions>>;

  // AI nav advice
  navAdvice: string;
  refreshNavAdvice: () => Promise<void>;
  isAdviceLoading: boolean;

  // Persistent Nav Log
  navLog: LogEntry[];
  addManualLogNote: (note: string, coords?: QuickSightingDraftCoord) => void;
  clearNavLog: () => void;

  // Citizen Science shared map/offline state
  allSightings: CitizenScienceObservation[];
  localSightings: CitizenScienceObservation[];
  syncedSightings: CitizenScienceObservation[];
  setSyncedSightings: React.Dispatch<React.SetStateAction<CitizenScienceObservation[]>>;
  upsertLocalSighting: (obs: CitizenScienceObservation) => Promise<void>;
  removeLocalSighting: (id: string) => Promise<void>;
  openQuickSighting: (coords?: QuickSightingDraftCoord) => void;

  // Map Pointer / Coordinate Picker
  mapPickTarget: MapPickTarget | null;
  startMapPick: (target: MapPickTarget) => void;
  cancelMapPick: () => void;
  completeMapPick: (lat: number, lon: number) => void;
  citizenSciencePickedCoord: PickedMapCoord | null;
  clearCitizenSciencePickedCoord: () => void;
  openCitizenScienceAtCoord: (coords: QuickSightingDraftCoord) => void;

  // Track recording & Survey Transects
  activeTrack: TrackRecording | null;
  savedTracks: TrackRecording[];
  startTrackRecording: (name?: string) => void;
  stopTrackRecording: () => Promise<void>;
  deleteSavedTrack: (id: string) => Promise<void>;
  transects: SurveyTransect[];
  addTransect: (transect: SurveyTransect) => void;
  removeTransect: (id: string) => void;

  // UI Navigation helpers
  setActiveView: React.Dispatch<React.SetStateAction<'dashboard' | 'route' | 'science' | 'safety'>>;
  openOnboarding: () => void;
}