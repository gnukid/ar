import type {
  CoordFormat,
  DepthElevationUnit,
  DistanceUnit,
  FuelUnit,
  SpeedUnit,
  TemperatureUnit,
  UnitPreferences,
} from '../types';

export const DEFAULT_UNIT_PREFERENCES: UnitPreferences = {
  speedUnit: 'kts',
  distanceUnit: 'nm',
  depthElevationUnit: 'm',
  temperatureUnit: 'c',
  fuelUnit: 'l',
  coordFormat: 'dd',
};

export const UNIT_PRESETS: Record<
  'marine_nautical' | 'land_metric' | 'imperial_us',
  UnitPreferences
> = {
  marine_nautical: {
    speedUnit: 'kts',
    distanceUnit: 'nm',
    depthElevationUnit: 'm',
    temperatureUnit: 'c',
    fuelUnit: 'l',
    coordFormat: 'ddm',
  },
  land_metric: {
    speedUnit: 'kmh',
    distanceUnit: 'km',
    depthElevationUnit: 'm',
    temperatureUnit: 'c',
    fuelUnit: 'l',
    coordFormat: 'dd',
  },
  imperial_us: {
    speedUnit: 'mph',
    distanceUnit: 'mi',
    depthElevationUnit: 'ft',
    temperatureUnit: 'f',
    fuelUnit: 'gal',
    coordFormat: 'ddm',
  },
};

export function speedUnitLabel(unit: SpeedUnit): string {
  if (unit === 'kmh') return 'km/h';
  if (unit === 'mph') return 'mph';
  return 'kn';
}

export function convertKnotsToUnit(knots: number, unit: SpeedUnit): number {
  if (unit === 'kmh') return knots * 1.852;
  if (unit === 'mph') return knots * 1.15077945;
  return knots;
}

export function formatSpeedValue(knots: number, unit: SpeedUnit, decimals = 1): string {
  return convertKnotsToUnit(knots, unit).toFixed(decimals);
}

export function formatSpeed(knots: number, unit: SpeedUnit, decimals = 1): string {
  return `${formatSpeedValue(knots, unit, decimals)} ${speedUnitLabel(unit)}`;
}

export function distanceUnitLabel(unit: DistanceUnit): string {
  if (unit === 'km') return 'km';
  if (unit === 'mi') return 'mi';
  return 'NM';
}

export function convertKmToDistanceUnit(km: number, unit: DistanceUnit): number {
  if (unit === 'nm') return km / 1.852;
  if (unit === 'mi') return km * 0.62137119;
  return km;
}

export function convertNmToDistanceUnit(nm: number, unit: DistanceUnit): number {
  if (unit === 'km') return nm * 1.852;
  if (unit === 'mi') return nm * 1.15077945;
  return nm;
}

export function formatDistanceFromKm(km: number, unit: DistanceUnit, decimals = 1): string {
  return `${convertKmToDistanceUnit(km, unit).toFixed(decimals)} ${distanceUnitLabel(unit)}`;
}

export function formatDistanceFromNm(nm: number, unit: DistanceUnit, decimals = 1): string {
  return `${convertNmToDistanceUnit(nm, unit).toFixed(decimals)} ${distanceUnitLabel(unit)}`;
}

export function depthElevationUnitLabel(unit: DepthElevationUnit): string {
  if (unit === 'ft') return 'ft';
  if (unit === 'fm') return 'fm';
  return 'm';
}

export function convertMetersToDepthUnit(meters: number, unit: DepthElevationUnit): number {
  if (unit === 'ft') return meters * 3.2808399;
  if (unit === 'fm') return meters * 0.54680665;
  return meters;
}

export function formatDepthOrElevValue(
  meters: number,
  unit: DepthElevationUnit,
  decimals = 1
): string {
  return convertMetersToDepthUnit(meters, unit).toFixed(decimals);
}

export function formatDepthOrElev(
  meters: number,
  unit: DepthElevationUnit,
  decimals = 1
): string {
  return `${formatDepthOrElevValue(meters, unit, decimals)} ${depthElevationUnitLabel(unit)}`;
}

export function temperatureUnitLabel(unit: TemperatureUnit): string {
  return unit === 'f' ? '°F' : '°C';
}

export function convertCelsiusToUnit(celsius: number, unit: TemperatureUnit): number {
  return unit === 'f' ? (celsius * 9) / 5 + 32 : celsius;
}

export function formatTemperatureValue(
  celsius: number,
  unit: TemperatureUnit,
  decimals = 0
): string {
  return convertCelsiusToUnit(celsius, unit).toFixed(decimals);
}

export function formatTemperature(
  celsius: number,
  unit: TemperatureUnit,
  decimals = 1
): string {
  return `${formatTemperatureValue(celsius, unit, decimals)}${temperatureUnitLabel(unit)}`;
}

export function fuelUnitLabel(unit: FuelUnit): string {
  return unit === 'gal' ? 'gal' : 'L';
}

export function convertLitersToFuelUnit(liters: number, unit: FuelUnit): number {
  return unit === 'gal' ? liters * 0.26417205 : liters;
}

export function formatFuelVolume(liters: number, unit: FuelUnit, decimals = 1): string {
  return `${convertLitersToFuelUnit(liters, unit).toFixed(decimals)} ${fuelUnitLabel(unit)}`;
}

function formatSingleCoordDdm(value: number, isLat: boolean): string {
  const hemi = isLat ? (value >= 0 ? 'N' : 'S') : value >= 0 ? 'E' : 'W';
  const abs = Math.abs(value);
  const deg = Math.floor(abs);
  const min = (abs - deg) * 60;
  return `${deg}° ${min.toFixed(3)}' ${hemi}`;
}

function formatSingleCoordDms(value: number, isLat: boolean): string {
  const hemi = isLat ? (value >= 0 ? 'N' : 'S') : value >= 0 ? 'E' : 'W';
  const abs = Math.abs(value);
  const deg = Math.floor(abs);
  const minFloat = (abs - deg) * 60;
  const min = Math.floor(minFloat);
  const sec = (minFloat - min) * 60;
  return `${deg}° ${min}' ${sec.toFixed(1)}" ${hemi}`;
}

export function formatCoordinates(lat: number, lon: number, format: CoordFormat): string {
  if (format === 'ddm') {
    return `${formatSingleCoordDdm(lat, true)}, ${formatSingleCoordDdm(lon, false)}`;
  }
  if (format === 'dms') {
    return `${formatSingleCoordDms(lat, true)}, ${formatSingleCoordDms(lon, false)}`;
  }
  return `${lat.toFixed(5)}, ${lon.toFixed(5)}`;
}

export function formatPressure(hpa: number, temperatureUnit: TemperatureUnit): string {
  if (temperatureUnit === 'f') {
    return `${(hpa * 0.02952998).toFixed(2)} inHg`;
  }
  return `${Math.round(hpa)} hPa`;
}

export function formatTideHeight(meters: number, depthUnit: DepthElevationUnit): string {
  if (depthUnit === 'ft') {
    return `${(meters * 3.2808399).toFixed(1)} ft`;
  }
  return `${meters.toFixed(2)} m`;
}
