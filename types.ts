import React from 'react';

export type OperationMode = 'marine' | 'land';
export type GpsSourceMode = 'live' | 'simulation';
export type UserRole = 'captain' | 'crew' | 'observer';
export type Language = 'en' | 'es';
export type ThemeMode = 'light' | 'dark';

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

export interface WeatherData {
  windSpeed: number; // knots
  windGusts?: number; // knots
  windDirection: number; // degrees
  currentSpeed: number; // knots
  currentDirection: number; // degrees
  temperatureC?: number;
  waveHeightM?: number | null;
  uvIndex?: number | null;
  conditionLabel?: string;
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
  isOnline: boolean;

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