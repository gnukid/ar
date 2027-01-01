import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Language,
  OperationMode,
  TideExtreme,
  UnitPreferences,
  WeatherData,
  WeatherHourlyPoint,
} from '../types';
import { extractTimeHHMM, getSunMoonAlmanac } from '../utils/astronomy';
import {
  depthElevationUnitLabel,
  formatCoordinates,
  formatDepthOrElevValue,
  formatDistanceFromKm,
  formatPressure,
  formatSpeed,
  formatTemperature,
  formatTideHeight,
} from '../utils/unitFormat';

interface WeatherForecastModalProps {
  isOpen: boolean;
  onClose: () => void;
  weather: WeatherData;
  lat: number;
  lon: number;
  language: Language;
  operationMode: OperationMode;
  unitPreferences: UnitPreferences;
  isWeatherLoading: boolean;
  onRefresh: () => void;
}

type HorizonHours = 24 | 48 | 72;

const COMPASS_POINTS = [
  'N',
  'NNE',
  'NE',
  'ENE',
  'E',
  'ESE',
  'SE',
  'SSE',
  'S',
  'SSW',
  'SW',
  'WSW',
  'W',
  'WNW',
  'NW',
  'NNW',
];

function degToCompass(deg: number | null | undefined): string {
  if (typeof deg !== 'number' || !Number.isFinite(deg)) return '—';
  const idx = Math.round((((deg % 360) + 360) % 360) / 22.5) % 16;
  return COMPASS_POINTS[idx];
}

function formatShortDay(dateStr: string, language: Language): string {
  const parts = dateStr.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return dateStr;
  const d = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2], 12, 0, 0));
  return d.toLocaleDateString(language === 'es' ? 'es-MX' : 'en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  });
}

function formatLocalSlotLabel(isoLocal: string, language: Language): { day: string; time: string } {
  const [datePart, timePart] = isoLocal.split('T');
  const hhmm = timePart ? timePart.slice(0, 5) : '';
  if (!datePart) return { day: '', time: hhmm };
  const parts = datePart.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) {
    return { day: datePart, time: hhmm };
  }
  const d = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2], 12, 0, 0));
  const day = d.toLocaleDateString(language === 'es' ? 'es-MX' : 'en-US', {
    weekday: 'short',
    timeZone: 'UTC',
  });
  return { day, time: hhmm };
}

function parseLocalIsoToUtcMs(isoLocal: string): number {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(isoLocal);
  if (!match) return NaN;
  return Date.UTC(
    Number(match[1]),
    Number(match[2]) - 1,
    Number(match[3]),
    Number(match[4]),
    Number(match[5])
  );
}

const MoonPhaseDisc: React.FC<{ phase: number }> = ({ phase }) => {
  // Visual approximation of lunar illumination disc using SVG clip/ellipses
  const p = ((phase % 1) + 1) % 1;
  const isWaxing = p < 0.5;
  const rx = Math.abs(Math.cos(p * 2 * Math.PI)) * 12;
  const litHalfSweep = isWaxing ? 1 : 0;
  const terminatorSweep = p < 0.25 || p > 0.75 ? (isWaxing ? 0 : 1) : isWaxing ? 1 : 0;

  return (
    <svg
      viewBox="0 0 28 28"
      className="w-8 h-8 shrink-0"
      aria-hidden="true"
    >
      <circle cx="14" cy="14" r="12" className="fill-slate-800 dark:fill-navy-950 stroke-slate-400 dark:stroke-slate-600" strokeWidth="1" />
      {p >= 0.02 && p <= 0.98 && (
        <path
          d={`M 14 2 A 12 12 0 0 ${litHalfSweep} 14 26 A ${rx.toFixed(2)} 12 0 0 ${terminatorSweep} 14 2 Z`}
          className="fill-amber-200 dark:fill-amber-300"
        />
      )}
    </svg>
  );
};

const TideCurveChart: React.FC<{
  points: WeatherHourlyPoint[];
  extremes: TideExtreme[];
  unitPreferences: UnitPreferences;
  language: Language;
}> = ({ points, extremes, unitPreferences, language }) => {
  const validPoints = useMemo(
    () =>
      points
        .map((pt, idx) => ({
          idx,
          time: pt.time,
          ms: parseLocalIsoToUtcMs(pt.time),
          h: pt.tideHeightM,
        }))
        .filter((p): p is { idx: number; time: string; ms: number; h: number } =>
          typeof p.h === 'number' && Number.isFinite(p.h) && Number.isFinite(p.ms)
        ),
    [points]
  );

  if (validPoints.length < 3) return null;

  const minMs = validPoints[0].ms;
  const maxMs = validPoints[validPoints.length - 1].ms;
  const spanMs = Math.max(1, maxMs - minMs);

  const heights = validPoints.map((p) => p.h);
  const rawMin = Math.min(...heights);
  const rawMax = Math.max(...heights);
  const pad = Math.max(0.15, (rawMax - rawMin) * 0.22);
  const minH = rawMin - pad;
  const maxH = rawMax + pad;
  const spanH = Math.max(0.1, maxH - minH);

  const W = 680;
  const H = 156;
  const padL = 44;
  const padR = 16;
  const padT = 18;
  const padB = 26;
  const innerW = W - padL - padR;
  const innerH = H - padT - padB;

  const xForMs = (ms: number) => padL + ((ms - minMs) / spanMs) * innerW;
  const yForH = (h: number) => padT + (1 - (h - minH) / spanH) * innerH;

  const linePath = validPoints
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${xForMs(p.ms).toFixed(1)} ${yForH(p.h).toFixed(1)}`)
    .join(' ');
  const areaPath = `${linePath} L ${xForMs(validPoints[validPoints.length - 1].ms).toFixed(1)} ${(
    padT + innerH
  ).toFixed(1)} L ${xForMs(validPoints[0].ms).toFixed(1)} ${(padT + innerH).toFixed(1)} Z`;

  const visibleExtremes = extremes
    .map((e) => ({ ...e, ms: parseLocalIsoToUtcMs(e.time) }))
    .filter((e) => Number.isFinite(e.ms) && e.ms >= minMs && e.ms <= maxMs);

  const tickCount = 5;
  const xTicks = Array.from({ length: tickCount }, (_, i) => {
    const idx = Math.min(
      validPoints.length - 1,
      Math.round((i / (tickCount - 1)) * (validPoints.length - 1))
    );
    const pt = validPoints[idx];
    const slot = formatLocalSlotLabel(pt.time, language);
    return {
      x: xForMs(pt.ms),
      label: i === 0 || validPoints.length > 24 ? `${slot.day} ${slot.time}` : slot.time,
    };
  });

  const yTicks = [rawMax, (rawMax + rawMin) / 2, rawMin];

  return (
    <div className="w-full overflow-x-auto">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="w-full min-w-[300px] sm:min-w-[420px] h-auto"
        role="img"
        aria-label={language === 'es' ? 'Curva de marea' : 'Tide height curve'}
      >
        <defs>
          <linearGradient id="tideCurveFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#06b6d4" stopOpacity="0.34" />
            <stop offset="100%" stopColor="#06b6d4" stopOpacity="0.03" />
          </linearGradient>
        </defs>

        {yTicks.map((val, idx) => {
          const y = yForH(val);
          return (
            <g key={idx}>
              <line
                x1={padL}
                x2={W - padR}
                y1={y}
                y2={y}
                className="stroke-slate-200 dark:stroke-navy-800"
                strokeDasharray="3 3"
              />
              <text
                x={padL - 6}
                y={y + 3}
                textAnchor="end"
                className="fill-slate-500 dark:fill-slate-400 text-[9px] font-mono"
              >
                {formatTideHeight(val, unitPreferences.depthElevationUnit)}
              </text>
            </g>
          );
        })}

        <path d={areaPath} fill="url(#tideCurveFill)" />
        <path
          d={linePath}
          fill="none"
          className="stroke-cyan-600 dark:stroke-cyan-400"
          strokeWidth="2.2"
          strokeLinejoin="round"
        />

        {visibleExtremes.map((ex, idx) => {
          const cx = xForMs(ex.ms);
          const cy = yForH(ex.heightM);
          const isHigh = ex.type === 'high';
          const hhmm = extractTimeHHMM(ex.time) ?? '';
          return (
            <g key={`${ex.time}-${idx}`}>
              <circle
                cx={cx}
                cy={cy}
                r="3.8"
                className={
                  isHigh
                    ? 'fill-cyan-600 dark:fill-cyan-300 stroke-white dark:stroke-navy-900'
                    : 'fill-amber-500 dark:fill-amber-400 stroke-white dark:stroke-navy-900'
                }
                strokeWidth="1.5"
              />
              <text
                x={cx}
                y={isHigh ? Math.max(11, cy - 7) : Math.min(padT + innerH - 3, cy + 12)}
                textAnchor="middle"
                className={`text-[9px] font-mono font-semibold ${
                  isHigh
                    ? 'fill-cyan-800 dark:fill-cyan-200'
                    : 'fill-amber-800 dark:fill-amber-300'
                }`}
              >
                {isHigh ? 'H' : 'L'} {hhmm}
              </text>
            </g>
          );
        })}

        {xTicks.map((t, idx) => (
          <text
            key={idx}
            x={t.x}
            y={H - 6}
            textAnchor={idx === 0 ? 'start' : idx === xTicks.length - 1 ? 'end' : 'middle'}
            className="fill-slate-500 dark:fill-slate-400 text-[9px] font-mono"
          >
            {t.label}
          </text>
        ))}
      </svg>
    </div>
  );
};

const WeatherForecastModal: React.FC<WeatherForecastModalProps> = ({
  isOpen,
  onClose,
  weather,
  lat,
  lon,
  language,
  operationMode,
  unitPreferences,
  isWeatherLoading,
  onRefresh,
}) => {
  const [horizon, setHorizon] = useState<HorizonHours>(24);
  const isEs = language === 'es';

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  const almanac = useMemo(
    () => getSunMoonAlmanac(lat, lon, new Date(), weather.utcOffsetSeconds),
    [lat, lon, weather.utcOffsetSeconds]
  );

  const todaySummary = weather.dailyForecast?.[0];
  const sunriseStr = extractTimeHHMM(todaySummary?.sunrise) ?? almanac.sunrise ?? '—';
  const sunsetStr = extractTimeHHMM(todaySummary?.sunset) ?? almanac.sunset ?? '—';
  const moonriseStr = almanac.moonrise ?? '—';
  const moonsetStr = almanac.moonset ?? '—';

  const horizonHourly = useMemo(() => {
    const all = weather.hourlyForecast ?? [];
    return all.slice(0, horizon);
  }, [weather.hourlyForecast, horizon]);

  const sampledRows = useMemo(() => {
    // 3-hour intervals across the chosen 24h / 48h / 72h horizon
    return horizonHourly.filter((_, idx) => idx % 3 === 0);
  }, [horizonHourly]);

  const horizonTideExtremes = useMemo(() => {
    const all = weather.tideExtremes ?? [];
    if (all.length === 0 || horizonHourly.length === 0) return all;
    const endMs = parseLocalIsoToUtcMs(horizonHourly[horizonHourly.length - 1].time);
    if (!Number.isFinite(endMs)) return all;
    return all.filter((e) => {
      const ms = parseLocalIsoToUtcMs(e.time);
      return Number.isFinite(ms) && ms <= endMs;
    });
  }, [weather.tideExtremes, horizonHourly]);

  const hasMarineData =
    weather.waveHeightM != null ||
    weather.seaSurfaceTempC != null ||
    horizonHourly.some((p) => p.waveHeightM != null || p.tideHeightM != null);

  const hasTideData =
    horizonTideExtremes.length > 0 || horizonHourly.some((p) => p.tideHeightM != null);

  if (!isOpen) return null;

  const trendMeta =
    weather.pressureTrend === 'rising'
      ? {
          icon: 'fa-arrow-up',
          label: isEs ? 'Subiendo' : 'Rising',
          cls: 'text-emerald-700 dark:text-emerald-400',
        }
      : weather.pressureTrend === 'falling'
      ? {
          icon: 'fa-arrow-down',
          label: isEs ? 'Bajando' : 'Falling',
          cls: 'text-amber-700 dark:text-amber-400',
        }
      : {
          icon: 'fa-arrows-alt-h',
          label: isEs ? 'Estable' : 'Steady',
          cls: 'text-slate-600 dark:text-slate-400',
        };

  const updatedStr = new Date(weather.lastUpdated).toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
  });

  const modalContent = (
    <div
      className="fixed top-12 right-0 bottom-0 left-14 sm:left-16 z-50 bg-slate-900/50 dark:bg-navy-950/80 backdrop-blur-sm flex items-center justify-center p-1.5 sm:p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={isEs ? 'Pronóstico, Mareas y Sol/Luna' : 'Weather, Tides & Sun/Moon'}
    >
      <div
        className="bg-white dark:bg-navy-900 border border-slate-200 dark:border-navy-700 rounded-xl shadow-2xl w-full max-w-4xl max-h-full flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <header className="px-3 py-2.5 sm:px-4 sm:py-3 bg-slate-50 dark:bg-navy-950 border-b border-slate-200 dark:border-navy-800 flex items-center justify-between gap-2 sm:gap-3 shrink-0">
          <div className="min-w-0">
            <h2 className="text-xs sm:text-base font-bold text-slate-900 dark:text-white flex items-center gap-1.5 sm:gap-2">
              <i className="fas fa-cloud-sun text-cyan-600 dark:text-cyan-400 shrink-0"></i>
              <span className="truncate">
                {isEs ? 'Clima, Mareas y Sol/Luna' : 'Weather, Tides & Sun/Moon'}
              </span>
            </h2>
            <p className="text-[10px] sm:text-[11px] font-mono text-slate-600 dark:text-slate-400 truncate mt-0.5">
              {formatCoordinates(lat, lon, unitPreferences.coordFormat)}
              {weather.timezone ? ` · ${weather.timezone}` : ''} ·{' '}
              {isEs ? 'Actualizado' : 'Updated'} {updatedStr}
            </p>
          </div>
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={onRefresh}
              disabled={isWeatherLoading}
              className="px-2 sm:px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-navy-800 dark:hover:bg-navy-700 text-xs font-semibold text-cyan-700 dark:text-cyan-300 disabled:opacity-50"
              title={isEs ? 'Actualizar clima' : 'Refresh weather'}
              aria-label={isEs ? 'Actualizar clima' : 'Refresh weather'}
            >
              <i className={`fas fa-sync ${isWeatherLoading ? 'fa-spin' : ''} sm:mr-1`}></i>
              <span className="hidden sm:inline">{isEs ? 'Actualizar' : 'Refresh'}</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="w-8 h-8 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-navy-800 dark:hover:bg-navy-700 text-slate-700 dark:text-slate-300 flex items-center justify-center"
              aria-label={isEs ? 'Cerrar' : 'Close'}
            >
              <i className="fas fa-times"></i>
            </button>
          </div>
        </header>

        {/* Scrollable Body */}
        <div className="p-2.5 sm:p-4 flex-1 min-h-0 overflow-y-auto space-y-3 sm:space-y-4">
          {/* Current Telemetry Grid */}
          <section className="grid grid-cols-2 sm:grid-cols-4 gap-2 sm:gap-2.5">
            <div className="bg-slate-50 dark:bg-navy-950/70 border border-slate-200 dark:border-navy-800 rounded-lg p-2 sm:p-2.5 min-w-0">
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                <i className="fas fa-thermometer-half mr-1 text-cyan-600 dark:text-cyan-400"></i>
                {isEs ? 'Temperatura' : 'Air Temp'}
              </p>
              <p className="text-lg font-mono font-bold text-slate-900 dark:text-white tabular-nums mt-0.5">
                {weather.temperatureC != null
                  ? formatTemperature(weather.temperatureC, unitPreferences.temperatureUnit, 1)
                  : '—'}
              </p>
              <p className="text-[11px] text-slate-600 dark:text-slate-400 truncate">
                {weather.conditionLabel || (isEs ? 'Despejado' : 'Fair')}
                {weather.apparentTempC != null
                  ? ` · ${isEs ? 'Sens.' : 'Feels'} ${formatTemperature(
                      weather.apparentTempC,
                      unitPreferences.temperatureUnit,
                      0
                    )}`
                  : ''}
              </p>
            </div>

            <div className="bg-slate-50 dark:bg-navy-950/70 border border-slate-200 dark:border-navy-800 rounded-lg p-2.5">
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                <i className="fas fa-wind mr-1 text-cyan-600 dark:text-cyan-400"></i>
                {isEs ? 'Viento y Rachas' : 'Wind & Gusts'}
              </p>
              <p className="text-lg font-mono font-bold text-slate-900 dark:text-white tabular-nums mt-0.5">
                {formatSpeed(weather.windSpeed, unitPreferences.speedUnit, 0)}
              </p>
              <p className="text-[11px] font-mono text-slate-600 dark:text-slate-400 tabular-nums">
                {degToCompass(weather.windDirection)} ({weather.windDirection.toFixed(0)}°)
                {weather.windGusts != null
                  ? ` · G ${formatSpeed(weather.windGusts, unitPreferences.speedUnit, 0)}`
                  : ''}
              </p>
            </div>

            <div className="bg-slate-50 dark:bg-navy-950/70 border border-slate-200 dark:border-navy-800 rounded-lg p-2.5">
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                <i className="fas fa-tint mr-1 text-cyan-600 dark:text-cyan-400"></i>
                {isEs ? 'Humedad' : 'Humidity'}
              </p>
              <p className="text-lg font-mono font-bold text-slate-900 dark:text-white tabular-nums mt-0.5">
                {weather.humidityPct != null ? `${weather.humidityPct}%` : '—'}
              </p>
              <p className="text-[11px] font-mono text-slate-600 dark:text-slate-400 tabular-nums">
                {weather.uvIndex != null ? `UV ${weather.uvIndex.toFixed(1)}` : 'UV —'}
                {weather.visibilityKm != null
                  ? ` · ${isEs ? 'Vis' : 'Vis'} ${formatDistanceFromKm(
                      weather.visibilityKm,
                      unitPreferences.distanceUnit,
                      0
                    )}`
                  : ''}
              </p>
            </div>

            <div className="bg-slate-50 dark:bg-navy-950/70 border border-slate-200 dark:border-navy-800 rounded-lg p-2.5">
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                <i className="fas fa-tachometer-alt mr-1 text-cyan-600 dark:text-cyan-400"></i>
                {isEs ? 'Presión Barom.' : 'Barometric'}
              </p>
              <p className="text-lg font-mono font-bold text-slate-900 dark:text-white tabular-nums mt-0.5">
                {weather.pressureHpa != null
                  ? formatPressure(weather.pressureHpa, unitPreferences.temperatureUnit)
                  : '—'}
              </p>
              <p className={`text-[11px] font-semibold ${trendMeta.cls}`}>
                <i className={`fas ${trendMeta.icon} mr-1`}></i>
                {trendMeta.label}
              </p>
            </div>

            {hasMarineData && (
              <>
                <div className="bg-slate-50 dark:bg-navy-950/70 border border-slate-200 dark:border-navy-800 rounded-lg p-2.5">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    <i className="fas fa-water mr-1 text-cyan-600 dark:text-cyan-400"></i>
                    {isEs ? 'Oleaje y Periodo' : 'Swell & Period'}
                  </p>
                  <p className="text-base font-mono font-bold text-cyan-800 dark:text-cyan-300 tabular-nums mt-0.5">
                    {weather.waveHeightM != null
                      ? `${formatDepthOrElevValue(
                          weather.waveHeightM,
                          unitPreferences.depthElevationUnit,
                          1
                        )} ${depthElevationUnitLabel(unitPreferences.depthElevationUnit)}`
                      : '—'}
                  </p>
                  <p className="text-[11px] font-mono text-slate-600 dark:text-slate-400 tabular-nums">
                    {weather.wavePeriodSec != null ? `${weather.wavePeriodSec.toFixed(1)}s` : '—'}
                    {operationMode === 'marine' && weather.currentSpeed > 0
                      ? ` · ${isEs ? 'Corr.' : 'Curr'} ${formatSpeed(
                          weather.currentSpeed,
                          unitPreferences.speedUnit,
                          1
                        )}`
                      : ''}
                  </p>
                </div>

                <div className="bg-slate-50 dark:bg-navy-950/70 border border-slate-200 dark:border-navy-800 rounded-lg p-2.5">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    <i className="fas fa-thermometer-quarter mr-1 text-cyan-600 dark:text-cyan-400"></i>
                    {isEs ? 'Temp. del Mar (SST)' : 'Sea Temp (SST)'}
                  </p>
                  <p className="text-base font-mono font-bold text-cyan-800 dark:text-cyan-300 tabular-nums mt-0.5">
                    {weather.seaSurfaceTempC != null
                      ? formatTemperature(
                          weather.seaSurfaceTempC,
                          unitPreferences.temperatureUnit,
                          1
                        )
                      : '—'}
                  </p>
                  <p className="text-[11px] text-slate-600 dark:text-slate-400">
                    {isEs ? 'Superficie marina' : 'Surface water'}
                  </p>
                </div>
              </>
            )}

            {/* Sun & Moon Almanac Card (spans 2 columns when marine data shown, or full 4 columns inland) */}
            <div
              className={`bg-slate-50 dark:bg-navy-950/70 border border-slate-200 dark:border-navy-800 rounded-lg p-2.5 flex flex-col justify-between ${
                hasMarineData ? 'col-span-2' : 'col-span-2 sm:col-span-4'
              }`}
            >
              <div className="flex items-center justify-between gap-2 mb-1.5">
                <p className="text-[10px] font-bold uppercase tracking-wider text-amber-700 dark:text-amber-300">
                  <i className="fas fa-sun mr-1"></i>
                  {isEs ? 'Almanaque Sol y Luna (Hoy)' : 'Sun & Moon Almanac (Today)'}
                </p>
                <div className="flex items-center gap-2">
                  <MoonPhaseDisc phase={almanac.moonPhase.phase} />
                  <div className="text-right leading-tight">
                    <p className="text-[11px] font-semibold text-slate-800 dark:text-slate-200">
                      {isEs ? almanac.moonPhase.nameEs : almanac.moonPhase.nameEn}
                    </p>
                    <p className="text-[10px] font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                      {almanac.moonPhase.illuminationPct}% {isEs ? 'ilum.' : 'lit'}
                    </p>
                  </div>
                </div>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs font-mono tabular-nums pt-1.5 border-t border-slate-200 dark:border-navy-800">
                <div>
                  <span className="block text-[10px] font-sans text-slate-500 dark:text-slate-400">
                    {isEs ? 'Amanecer' : 'Sunrise'}
                  </span>
                  <span className="font-bold text-amber-700 dark:text-amber-300">{sunriseStr}</span>
                </div>
                <div>
                  <span className="block text-[10px] font-sans text-slate-500 dark:text-slate-400">
                    {isEs ? 'Atardecer' : 'Sunset'}
                  </span>
                  <span className="font-bold text-orange-700 dark:text-orange-300">{sunsetStr}</span>
                </div>
                <div>
                  <span className="block text-[10px] font-sans text-slate-500 dark:text-slate-400">
                    {isEs ? 'Salida Luna' : 'Moonrise'}
                  </span>
                  <span className="font-bold text-slate-800 dark:text-slate-200">{moonriseStr}</span>
                </div>
                <div>
                  <span className="block text-[10px] font-sans text-slate-500 dark:text-slate-400">
                    {isEs ? 'Puesta Luna' : 'Moonset'}
                  </span>
                  <span className="font-bold text-slate-800 dark:text-slate-200">{moonsetStr}</span>
                </div>
              </div>
            </div>
          </section>

          {/* Horizon Selector Bar (24h / 48h / 72h) */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <h3 className="text-xs font-bold uppercase tracking-wider text-cyan-700 dark:text-cyan-300">
              <i className="fas fa-clock mr-1.5"></i>
              {isEs ? 'Pronóstico y Mareas' : 'Forecast & Tides Horizon'}
            </h3>
            <div className="inline-flex rounded-lg bg-slate-100 dark:bg-navy-950 p-0.5 border border-slate-200 dark:border-navy-800">
              {([24, 48, 72] as HorizonHours[]).map((hrs) => (
                <button
                  key={hrs}
                  type="button"
                  onClick={() => setHorizon(hrs)}
                  className={`px-3 py-1 rounded-md text-xs font-mono font-semibold transition-colors ${
                    horizon === hrs
                      ? 'bg-cyan-600 text-white shadow-xs'
                      : 'text-slate-700 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-navy-800'
                  }`}
                >
                  {hrs}h
                </button>
              ))}
            </div>
          </div>

          {/* High & Low Tides Section */}
          <section className="bg-slate-50 dark:bg-navy-950/70 border border-slate-200 dark:border-navy-800 rounded-lg p-3 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h4 className="text-xs font-bold uppercase tracking-wider text-cyan-700 dark:text-cyan-300">
                <i className="fas fa-water mr-1.5"></i>
                {isEs ? `Mareas Altas y Bajas (${horizon}h)` : `High & Low Tides (${horizon}h)`}
              </h4>
              <span className="text-[10px] font-mono text-slate-500 dark:text-slate-400">
                MSL · {unitPreferences.depthElevationUnit === 'ft' ? 'ft' : 'm'}
              </span>
            </div>

            {hasTideData ? (
              <>
                <TideCurveChart
                  points={horizonHourly}
                  extremes={horizonTideExtremes}
                  unitPreferences={unitPreferences}
                  language={language}
                />

                {horizonTideExtremes.length > 0 && (
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 sm:gap-2">
                    {horizonTideExtremes.slice(0, horizon === 24 ? 4 : horizon === 48 ? 8 : 12).map((ex, idx) => {
                      const slot = formatLocalSlotLabel(ex.time, language);
                      const isHigh = ex.type === 'high';
                      return (
                        <div
                          key={`${ex.time}-${idx}`}
                          className="bg-white dark:bg-navy-900 border border-slate-200 dark:border-navy-800 rounded-md px-2 py-1.5 sm:px-2.5 sm:py-2 flex items-center justify-between gap-1.5 min-w-0"
                        >
                          <div>
                            <span
                              className={`text-[10px] font-bold uppercase tracking-wider ${
                                isHigh
                                  ? 'text-cyan-700 dark:text-cyan-300'
                                  : 'text-amber-700 dark:text-amber-300'
                              }`}
                            >
                              <i className={`fas ${isHigh ? 'fa-arrow-up' : 'fa-arrow-down'} mr-1`}></i>
                              {isHigh ? (isEs ? 'Alta' : 'High') : isEs ? 'Baja' : 'Low'}
                            </span>
                            <p className="text-xs font-mono font-bold text-slate-900 dark:text-white tabular-nums">
                              {slot.day} {slot.time}
                            </p>
                          </div>
                          <span className="text-xs font-mono font-semibold text-slate-700 dark:text-slate-200 tabular-nums">
                            {formatTideHeight(ex.heightM, unitPreferences.depthElevationUnit)}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </>
            ) : (
              <p className="text-xs text-slate-600 dark:text-slate-400">
                {isEs
                  ? 'Sin datos de estación mareográfica para esta coordenada interior. Mueva la posición a la costa o al mar para ver mareas altas y bajas.'
                  : 'No coastal tide model data at this inland coordinate. Move to coastal or marine waters to view High & Low tides.'}
              </p>
            )}
          </section>

          {/* 3-Day Summary Cards */}
          {weather.dailyForecast && weather.dailyForecast.length > 0 && (
            <section className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {weather.dailyForecast.slice(0, 3).map((day) => (
                <div
                  key={day.date}
                  className="bg-slate-50 dark:bg-navy-950/70 border border-slate-200 dark:border-navy-800 rounded-lg p-2.5 space-y-1"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-slate-900 dark:text-white">
                      {formatShortDay(day.date, language)}
                    </span>
                    <span className="text-[11px] text-slate-600 dark:text-slate-300 truncate">
                      {day.conditionLabel}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-xs font-mono tabular-nums">
                    <span className="text-slate-900 dark:text-white font-semibold">
                      {day.tempMaxC != null
                        ? formatTemperature(day.tempMaxC, unitPreferences.temperatureUnit, 0)
                        : '—'}{' '}
                      /{' '}
                      <span className="text-slate-500 dark:text-slate-400">
                        {day.tempMinC != null
                          ? formatTemperature(day.tempMinC, unitPreferences.temperatureUnit, 0)
                          : '—'}
                      </span>
                    </span>
                    <span className="text-cyan-700 dark:text-cyan-300">
                      <i className="fas fa-wind mr-1 text-[10px]"></i>
                      {day.windMaxKn != null
                        ? formatSpeed(day.windMaxKn, unitPreferences.speedUnit, 0)
                        : '—'}
                    </span>
                    <span className="text-slate-600 dark:text-slate-400">
                      <i className="fas fa-cloud-rain mr-1 text-[10px]"></i>
                      {day.precipProbMaxPct != null ? `${day.precipProbMaxPct}%` : '—'}
                    </span>
                  </div>
                  <div className="text-[10px] font-mono text-slate-500 dark:text-slate-400 flex items-center justify-between pt-0.5">
                    <span>
                      <i className="fas fa-sun text-amber-500 mr-1"></i>
                      {extractTimeHHMM(day.sunrise) ?? '—'} – {extractTimeHHMM(day.sunset) ?? '—'}
                    </span>
                    {day.uvMax != null && <span>UV {day.uvMax.toFixed(0)}</span>}
                  </div>
                </div>
              ))}
            </section>
          )}

          {/* 3-Hour Interval Forecast Table */}
          <section className="bg-white dark:bg-navy-950/70 border border-slate-200 dark:border-navy-800 rounded-lg overflow-hidden">
            <div className="px-3 py-2 bg-slate-50 dark:bg-navy-950 border-b border-slate-200 dark:border-navy-800 flex items-center justify-between">
              <h4 className="text-xs font-bold uppercase tracking-wider text-cyan-700 dark:text-cyan-300">
                <i className="fas fa-calendar-alt mr-1.5"></i>
                {isEs
                  ? `Pronóstico Detallado (${horizon}h · cada 3h)`
                  : `Detailed ${horizon}h Forecast (3-hour intervals)`}
              </h4>
            </div>

            {sampledRows.length > 0 ? (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-navy-800 text-[10px] uppercase tracking-wider text-slate-500 dark:text-slate-400 bg-slate-50/70 dark:bg-navy-950/60">
                      <th className="py-2 px-2.5">{isEs ? 'Hora' : 'Time'}</th>
                      <th className="py-2 px-2">{isEs ? 'Clima' : 'Sky'}</th>
                      <th className="py-2 px-2 text-right">{isEs ? 'Temp' : 'Temp'}</th>
                      <th className="py-2 px-2 text-right">{isEs ? 'Viento' : 'Wind'}</th>
                      <th className="py-2 px-2 text-right">{isEs ? 'Lluvia' : 'Rain'}</th>
                      <th className="py-2 px-2 text-right">{isEs ? 'Hum' : 'Hum'}</th>
                      <th className="py-2 px-2 text-right">{isEs ? 'Presión' : 'Press.'}</th>
                      {hasMarineData && (
                        <>
                          <th className="py-2 px-2 text-right">{isEs ? 'Oleaje' : 'Swell'}</th>
                          <th className="py-2 px-2.5 text-right">{isEs ? 'Marea' : 'Tide'}</th>
                        </>
                      )}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-navy-800 font-mono tabular-nums">
                    {sampledRows.map((row) => {
                      const slot = formatLocalSlotLabel(row.time, language);
                      return (
                        <tr
                          key={row.time}
                          className="hover:bg-slate-50 dark:hover:bg-navy-800/40 transition-colors"
                        >
                          <td className="py-2 px-2.5 whitespace-nowrap font-semibold text-slate-900 dark:text-white">
                            <span className="text-slate-500 dark:text-slate-400 mr-1 font-sans font-normal">
                              {slot.day}
                            </span>
                            {slot.time}
                          </td>
                          <td className="py-2 px-2 font-sans text-slate-700 dark:text-slate-300 whitespace-nowrap">
                            {row.conditionLabel}
                          </td>
                          <td className="py-2 px-2 text-right whitespace-nowrap text-slate-900 dark:text-white">
                            {row.temperatureC != null
                              ? formatTemperature(
                                  row.temperatureC,
                                  unitPreferences.temperatureUnit,
                                  0
                                )
                              : '—'}
                          </td>
                          <td className="py-2 px-2 text-right whitespace-nowrap text-slate-800 dark:text-slate-200">
                            {row.windSpeedKn != null
                              ? formatSpeed(row.windSpeedKn, unitPreferences.speedUnit, 0)
                              : '—'}{' '}
                            <span className="text-[10px] text-slate-500 dark:text-slate-400">
                              {degToCompass(row.windDirection)}
                            </span>
                          </td>
                          <td className="py-2 px-2 text-right whitespace-nowrap text-slate-700 dark:text-slate-300">
                            {row.precipProbPct != null ? `${row.precipProbPct}%` : '—'}
                          </td>
                          <td className="py-2 px-2 text-right whitespace-nowrap text-slate-700 dark:text-slate-300">
                            {row.humidityPct != null ? `${row.humidityPct}%` : '—'}
                          </td>
                          <td className="py-2 px-2 text-right whitespace-nowrap text-slate-700 dark:text-slate-300">
                            {row.pressureHpa != null
                              ? formatPressure(row.pressureHpa, unitPreferences.temperatureUnit)
                              : '—'}
                          </td>
                          {hasMarineData && (
                            <>
                              <td className="py-2 px-2 text-right whitespace-nowrap text-cyan-700 dark:text-cyan-300">
                                {row.waveHeightM != null
                                  ? `${formatDepthOrElevValue(
                                      row.waveHeightM,
                                      unitPreferences.depthElevationUnit,
                                      1
                                    )}${depthElevationUnitLabel(
                                      unitPreferences.depthElevationUnit
                                    )}`
                                  : '—'}
                              </td>
                              <td className="py-2 px-2.5 text-right whitespace-nowrap text-cyan-700 dark:text-cyan-300">
                                {row.tideHeightM != null
                                  ? formatTideHeight(
                                      row.tideHeightM,
                                      unitPreferences.depthElevationUnit
                                    )
                                  : '—'}
                              </td>
                            </>
                          )}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="p-4 text-center text-xs text-slate-500 dark:text-slate-400">
                {isEs
                  ? 'Conéctese a internet y pulse Actualizar para cargar el pronóstico de 72 horas.'
                  : 'Connect online and press Refresh to load the 72-hour forecast.'}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modalContent, document.body) : modalContent;
};

export default WeatherForecastModal;
