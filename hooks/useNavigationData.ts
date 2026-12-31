import { useState, useEffect, useCallback, useRef } from 'react';
import type { AisTarget, GpsSourceMode, OperationMode, OwnShipData, WeatherData } from '../types';

const randomInRange = (min: number, max: number) => Math.random() * (max - min) + min;

const DEFAULT_MARINE_START: OwnShipData = {
  lat: 24.305,
  lon: -110.335,
  sog: 7.2,
  cog: 345,
  heading: 345,
  depth: 38.5,
  altitude: 0,
  accuracy: null,
  lastFixTimestamp: Date.now(),
  gpsSource: 'simulation',
  gpsError: null,
};

const DEFAULT_LAND_START: OwnShipData = {
  lat: 24.272,
  lon: -110.326,
  sog: 18.0, // ~33.3 km/h stored in knots internally for unified calculations
  cog: 15,
  heading: 15,
  depth: 0,
  altitude: 28,
  accuracy: null,
  lastFixTimestamp: Date.now(),
  gpsSource: 'simulation',
  gpsError: null,
};

const initialAisTargets: AisTarget[] = [
  { id: 'MMSI2345', name: 'SEA OF CORTEZ EXPLORER', lat: 24.335, lon: -110.345, sog: 8.2, cog: 165, cpa: 1.4, tcpa: 12 },
  { id: 'MMSI6789', name: 'PANGA ESPÍRITU', lat: 24.295, lon: -110.315, sog: 5.4, cog: 330, cpa: 0.9, tcpa: 16 },
  { id: 'MMSI1011', name: 'MARISOL RESEARCH', lat: 24.32, lon: -110.37, sog: 6.5, cog: 85, cpa: 2.1, tcpa: 11 },
];

const initialWeather: WeatherData = {
  windSpeed: 11,
  windGusts: 15,
  windDirection: 285,
  currentSpeed: 0.6,
  currentDirection: 170,
  temperatureC: 27,
  waveHeightM: 0.7,
  uvIndex: 6,
  conditionLabel: 'Clear (Simulated)',
  source: 'simulated',
  lastUpdated: Date.now(),
};

export const useNavigationData = (
  operationMode: OperationMode,
  gpsSource: GpsSourceMode,
  isOnline: boolean
) => {
  const [ownShip, setOwnShip] = useState<OwnShipData>(DEFAULT_MARINE_START);
  const [aisTargets, setAisTargets] = useState<AisTarget[]>(initialAisTargets);
  const [weather, setWeather] = useState<WeatherData>(initialWeather);
  const [isWeatherLoading, setIsWeatherLoading] = useState<boolean>(false);

  const ownShipRef = useRef(ownShip);
  ownShipRef.current = ownShip;

  // Adjust simulation baseline defaults gently when toggling Marine vs Land while in simulation mode
  const prevModeRef = useRef<OperationMode>(operationMode);
  useEffect(() => {
    if (prevModeRef.current !== operationMode) {
      prevModeRef.current = operationMode;
      if (gpsSource === 'simulation') {
        setOwnShip((prev) => ({
          ...prev,
          sog: operationMode === 'land' ? 21.5 : 7.2,
          depth: operationMode === 'land' ? 0 : 38.5,
          altitude: operationMode === 'land' ? 42 : 0,
        }));
      }
    }
  }, [operationMode, gpsSource]);

  const jumpSimulationTo = useCallback(
    (lat: number, lon: number) => {
      setOwnShip((prev) => ({
        ...prev,
        lat,
        lon,
        lastFixTimestamp: Date.now(),
      }));
      // Re-center simulated AIS targets near the new Baja zone
      setAisTargets([
        { id: 'MMSI2345', name: 'SEA OF CORTEZ EXPLORER', lat: lat + 0.025, lon: lon - 0.015, sog: 8.2, cog: 165, cpa: 1.4, tcpa: 12 },
        { id: 'MMSI6789', name: 'PANGA ESPÍRITU', lat: lat - 0.015, lon: lon + 0.018, sog: 5.4, cog: 330, cpa: 0.9, tcpa: 16 },
        { id: 'MMSI1011', name: 'MARISOL RESEARCH', lat: lat + 0.012, lon: lon - 0.03, sog: 6.5, cog: 85, cpa: 2.1, tcpa: 11 },
      ]);
    },
    []
  );

  // Live Device GPS Watch or Demo Simulation
  useEffect(() => {
    if (gpsSource === 'live') {
      if (typeof navigator === 'undefined' || !navigator.geolocation) {
        setOwnShip((prev) => ({
          ...prev,
          gpsSource: 'live',
          gpsError: 'Geolocation API is not supported on this device.',
        }));
        return;
      }

      const watchId = navigator.geolocation.watchPosition(
        (pos) => {
          const { latitude, longitude, speed, heading, altitude, accuracy } = pos.coords;
          // browser speed is m/s -> knots (1 m/s = 1.943844 kn)
          const sogKn = typeof speed === 'number' && Number.isFinite(speed) && speed >= 0 ? speed * 1.943844 : 0;
          const validHeading =
            typeof heading === 'number' && Number.isFinite(heading) && heading >= 0 ? heading : null;

          setOwnShip((prev) => ({
            ...prev,
            lat: latitude,
            lon: longitude,
            sog: sogKn,
            cog: validHeading ?? prev.cog,
            heading: validHeading ?? prev.heading,
            altitude: typeof altitude === 'number' && Number.isFinite(altitude) ? altitude : prev.altitude,
            accuracy: typeof accuracy === 'number' && Number.isFinite(accuracy) ? accuracy : null,
            lastFixTimestamp: pos.timestamp || Date.now(),
            gpsSource: 'live',
            gpsError: null,
          }));
        },
        (err) => {
          let message = 'Unable to acquire device GPS fix.';
          if (err.code === err.PERMISSION_DENIED) {
            message = 'Location permission denied. Allow GPS access or switch to Demo Sim.';
          } else if (err.code === err.POSITION_UNAVAILABLE) {
            message = 'GPS signal unavailable. Move to clear sky view or switch to Demo Sim.';
          } else if (err.code === err.TIMEOUT) {
            message = 'GPS fix timed out. Waiting for satellite lock...';
          }
          setOwnShip((prev) => ({
            ...prev,
            gpsSource: 'live',
            gpsError: message,
          }));
        },
        {
          enableHighAccuracy: true,
          maximumAge: 3000,
          timeout: 12000,
        }
      );

      return () => {
        navigator.geolocation.clearWatch(watchId);
      };
    }

    // Simulation mode (1-second gentle updates)
    setOwnShip((prev) => ({
      ...prev,
      gpsSource: 'simulation',
      gpsError: null,
      accuracy: null,
      lastFixTimestamp: Date.now(),
    }));

    const interval = setInterval(() => {
      setOwnShip((prev) => {
        const sog_kps = (prev.sog * 1.852) / 3600;
        const cog_rad = prev.cog * (Math.PI / 180);
        const km_per_deg_lat = 111.32;
        const km_per_deg_lon = km_per_deg_lat * Math.cos(prev.lat * (Math.PI / 180));

        const lat_change_deg_s = (sog_kps * Math.cos(cog_rad)) / km_per_deg_lat;
        const lon_change_deg_s = (sog_kps * Math.sin(cog_rad)) / km_per_deg_lon;

        return {
          ...prev,
          lat: prev.lat + lat_change_deg_s,
          lon: prev.lon + lon_change_deg_s,
          sog: Math.max(0.5, prev.sog + randomInRange(-0.12, 0.12)),
          depth: operationMode === 'marine' ? Math.max(3, prev.depth + randomInRange(-0.25, 0.25)) : 0,
          altitude: operationMode === 'land' ? Math.max(0, (prev.altitude ?? 25) + randomInRange(-0.5, 0.5)) : 0,
          lastFixTimestamp: Date.now(),
          gpsSource: 'simulation',
          gpsError: null,
        };
      });

      if (operationMode === 'marine') {
        setAisTargets((prevTargets) =>
          prevTargets.map((target) => ({
            ...target,
            lat: target.lat + randomInRange(-0.0003, 0.0003),
            lon: target.lon + randomInRange(-0.0003, 0.0003),
            cpa: Math.max(0.15, target.cpa + randomInRange(-0.03, 0.03)),
            tcpa: Math.max(2, target.tcpa - 1 / 60),
          }))
        );
      }
    }, 1000);

    return () => clearInterval(interval);
  }, [gpsSource, operationMode]);

  // Live Weather Fetch via /api/weather (Open-Meteo backend proxy)
  const refreshWeather = useCallback(async () => {
    if (!isOnline) return;
    const { lat, lon } = ownShipRef.current;
    setIsWeatherLoading(true);
    try {
      const res = await fetch(
        `/api/weather?lat=${encodeURIComponent(lat.toFixed(4))}&lon=${encodeURIComponent(lon.toFixed(4))}&mode=${operationMode}`
      );
      if (!res.ok) return;
      const data = await res.json();
      if (typeof data.windSpeed === 'number') {
        setWeather({
          windSpeed: data.windSpeed,
          windGusts: typeof data.windGusts === 'number' ? data.windGusts : undefined,
          windDirection: typeof data.windDirection === 'number' ? data.windDirection : 270,
          currentSpeed: typeof data.currentSpeed === 'number' ? data.currentSpeed : 0.5,
          currentDirection: typeof data.currentDirection === 'number' ? data.currentDirection : 160,
          temperatureC: typeof data.temperatureC === 'number' ? data.temperatureC : undefined,
          apparentTempC: typeof data.apparentTempC === 'number' ? data.apparentTempC : null,
          humidityPct: typeof data.humidityPct === 'number' ? data.humidityPct : null,
          pressureHpa: typeof data.pressureHpa === 'number' ? data.pressureHpa : null,
          pressureTrend:
            data.pressureTrend === 'rising' ||
            data.pressureTrend === 'steady' ||
            data.pressureTrend === 'falling'
              ? data.pressureTrend
              : null,
          visibilityKm: typeof data.visibilityKm === 'number' ? data.visibilityKm : null,
          waveHeightM: typeof data.waveHeightM === 'number' ? data.waveHeightM : null,
          wavePeriodSec: typeof data.wavePeriodSec === 'number' ? data.wavePeriodSec : null,
          seaSurfaceTempC: typeof data.seaSurfaceTempC === 'number' ? data.seaSurfaceTempC : null,
          uvIndex: typeof data.uvIndex === 'number' ? data.uvIndex : null,
          conditionLabel: typeof data.conditionLabel === 'string' ? data.conditionLabel : 'Live Open-Meteo',
          timezone: typeof data.timezone === 'string' ? data.timezone : undefined,
          utcOffsetSeconds: typeof data.utcOffsetSeconds === 'number' ? data.utcOffsetSeconds : undefined,
          hourlyForecast: Array.isArray(data.hourlyForecast) ? data.hourlyForecast : undefined,
          dailyForecast: Array.isArray(data.dailyForecast) ? data.dailyForecast : undefined,
          tideExtremes: Array.isArray(data.tideExtremes) ? data.tideExtremes : undefined,
          source: 'live',
          lastUpdated: typeof data.lastUpdated === 'number' ? data.lastUpdated : Date.now(),
        });
      }
    } catch {
      // Retain last known weather data cleanly when offline/unavailable
    } finally {
      setIsWeatherLoading(false);
    }
  }, [isOnline, operationMode]);

  useEffect(() => {
    void refreshWeather();
    const timer = setInterval(() => {
      void refreshWeather();
    }, 10 * 60 * 1000); // Every 10 minutes
    return () => clearInterval(timer);
  }, [refreshWeather]);

  return {
    ownShip,
    aisTargets: operationMode === 'marine' ? aisTargets : [],
    weather,
    refreshWeather,
    isWeatherLoading,
    jumpSimulationTo,
  };
};

export { DEFAULT_MARINE_START, DEFAULT_LAND_START };