// FIX: Add React import for React.Dispatch and React.SetStateAction types.
import React from 'react';

export interface OwnShipData {
  lat: number;
  lon: number;
  sog: number; // Speed Over Ground in knots
  cog: number; // Course Over Ground in degrees
  heading: number; // True heading in degrees
  depth: number; // Depth in meters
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
}

export interface Route {
  id: string;
  name: string;
  waypoints: Waypoint[];
}

export interface WeatherData {
  windSpeed: number; // knots
  windDirection: number; // degrees
  currentSpeed: number; // knots
  currentDirection: number; // degrees
}

export interface Alarm {
  id: string;
  type: 'cpa' | 'anchor' | 'nav';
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
}

export interface AlarmSettings {
  cpaThresholdNm: number;
  tcpaThresholdMin: number;
}

export interface LogEntry {
  timestamp: number;
  lat: number;
  lon: number;
  sog: number;
  cog: number;
  depth: number;
  windSpeed: number;
}

export interface NavigationContextType {
  ownShip: OwnShipData;
  aisTargets: AisTarget[];
  activeRoute: Route | null;
  weather: WeatherData;
  setActiveRoute: (route: Route | null) => void;
  updateRoute: (route: Route) => void;
  addWaypointAtCoord: (lat: number, lon: number) => void;
  
  // New safety features
  alarms: Alarm[];
  acknowledgeAlarm: (id: string) => void;
  alarmSettings: AlarmSettings;
  setAlarmSettings: React.Dispatch<React.SetStateAction<AlarmSettings>>;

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

  // Nav Log
  navLog: LogEntry[];
  clearNavLog: () => void;
}

export interface CitizenScienceObservation {
  rowNumber?: number;
  timestamp: string;
  faunaType: string;
  identification: string;
  action: string;
  notes: string;
  lat: number | null;
  lon: number | null;
  gpsCoordinates: string;
  observerName: string;
  boatName: string;
  captainName: string;
  guideName: string;
  photoUrl: string;
  photoFileName: string;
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