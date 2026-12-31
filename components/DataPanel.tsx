import React, { useContext, useState } from 'react';
import InstrumentDisplay from './InstrumentDisplay';
import { NavigationContext } from '../App';
import { AisTarget, UnitPreferences } from '../types';
import NavAdvisor from './NavAdvisor';
import WeatherForecastModal from './WeatherForecastModal';
import { BAJA_PROTECTED_AREAS, OBSERVATION_CATEGORIES } from '../data/bajaSurData';
import { extractTimeHHMM } from '../utils/astronomy';
import {
  depthElevationUnitLabel,
  formatDepthOrElevValue,
  formatDistanceFromNm,
  formatPressure,
  formatSpeed,
  formatSpeedValue,
  formatTemperatureValue,
  formatTideHeight,
  speedUnitLabel,
  temperatureUnitLabel,
} from '../utils/unitFormat';

const AisTargetListItem: React.FC<{ target: AisTarget; unitPreferences: UnitPreferences }> = ({
  target,
  unitPreferences,
}) => (
  <li className="flex justify-between items-center px-3 py-2 border-b border-slate-200 dark:border-navy-800 hover:bg-slate-50 dark:hover:bg-navy-800/50 transition-colors">
    <div className="min-w-0">
      <p className="font-semibold text-xs text-slate-900 dark:text-white truncate">{target.name}</p>
      <p className="text-[11px] font-mono text-slate-600 dark:text-slate-400 tabular-nums">
        SOG {formatSpeed(target.sog, unitPreferences.speedUnit, 1)} · COG {target.cog.toFixed(0)}°
      </p>
    </div>
    <div className="text-right shrink-0 ml-2">
      <p
        className={`text-xs font-mono font-semibold tabular-nums ${
          target.cpa < 1.0 ? 'text-red-700 dark:text-red-400' : 'text-emerald-700 dark:text-emerald-400'
        }`}
      >
        CPA {formatDistanceFromNm(target.cpa, unitPreferences.distanceUnit, 1)}
      </p>
      <p className="text-[11px] font-mono text-slate-600 dark:text-slate-400 tabular-nums">
        TCPA {target.tcpa.toFixed(0)}m
      </p>
    </div>
  </li>
);

const DataPanel: React.FC = () => {
  const navData = useContext(NavigationContext);
  const [showWeatherModal, setShowWeatherModal] = useState(false);

  if (!navData) return null;

  const {
    operationMode,
    userRole,
    language,
    ownShip,
    aisTargets,
    weather,
    refreshWeather,
    isWeatherLoading,
    allSightings,
    openQuickSighting,
    setActiveView,
    unitPreferences,
  } = navData;

  const isLand = operationMode === 'land';
  const isEs = language === 'es';
  const weatherTimeStr = new Date(weather.lastUpdated).toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
  });

  const nextTide = weather.tideExtremes?.[0];
  const nextTideTime = extractTimeHHMM(nextTide?.time);
  const pressureArrow =
    weather.pressureTrend === 'rising'
      ? '↑'
      : weather.pressureTrend === 'falling'
      ? '↓'
      : weather.pressureTrend === 'steady'
      ? '→'
      : '';

  const recentSightings = allSightings.slice(0, 5);

  return (
    <div className="p-3 sm:p-4 space-y-3.5">
      {/* Core Instruments Grid */}
      <div className="grid grid-cols-2 gap-2.5">
        {isLand ? (
          <>
            <InstrumentDisplay
              label={isEs ? 'VELOCIDAD' : 'SPEED'}
              value={formatSpeedValue(ownShip.sog, unitPreferences.speedUnit, 0)}
              unit={speedUnitLabel(unitPreferences.speedUnit)}
            />
            <InstrumentDisplay
              label={isEs ? 'RUMBO' : 'HDG'}
              value={ownShip.heading.toFixed(0)}
              unit="°"
            />
            <InstrumentDisplay
              label={isEs ? 'ELEVACIÓN' : 'ELEV'}
              value={
                ownShip.altitude != null
                  ? formatDepthOrElevValue(ownShip.altitude, unitPreferences.depthElevationUnit, 0)
                  : '—'
              }
              unit={depthElevationUnitLabel(unitPreferences.depthElevationUnit)}
            />
            <InstrumentDisplay
              label={isEs ? 'TEMP' : 'TEMP'}
              value={
                weather.temperatureC != null
                  ? formatTemperatureValue(weather.temperatureC, unitPreferences.temperatureUnit, 0)
                  : '—'
              }
              unit={temperatureUnitLabel(unitPreferences.temperatureUnit)}
            />
          </>
        ) : (
          <>
            <InstrumentDisplay
              label="SOG"
              value={formatSpeedValue(ownShip.sog, unitPreferences.speedUnit, 1)}
              unit={speedUnitLabel(unitPreferences.speedUnit)}
            />
            <InstrumentDisplay label="HDG" value={ownShip.heading.toFixed(0)} unit="°" />
            <InstrumentDisplay
              label={isEs ? 'PROF.' : 'DEPTH'}
              value={formatDepthOrElevValue(ownShip.depth, unitPreferences.depthElevationUnit, 1)}
              unit={depthElevationUnitLabel(unitPreferences.depthElevationUnit)}
              valueClassName={ownShip.depth < 4 ? 'text-amber-700 dark:text-amber-300' : ''}
            />
            <InstrumentDisplay
              label={isEs ? 'VIENTO' : 'WIND'}
              value={formatSpeedValue(weather.windSpeed, unitPreferences.speedUnit, 0)}
              unit={speedUnitLabel(unitPreferences.speedUnit)}
            />
          </>
        )}
      </div>

      {/* Live Weather Conditions Strip (with explicit observation timestamp & click-for-more modal) */}
      <section className="bg-white dark:bg-navy-950/80 border border-slate-200 dark:border-navy-700 rounded-lg p-3 space-y-2 shadow-xs dark:shadow-none transition-colors">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-xs font-bold uppercase tracking-wider text-cyan-700 dark:text-cyan-300">
            <i className="fas fa-cloud-sun mr-1.5"></i>
            {isEs ? 'Clima Actual' : 'Field Weather'}
          </h3>
          <div className="flex items-center gap-2 text-[11px] font-mono text-slate-600 dark:text-slate-400">
            <span>
              {weather.source === 'live' ? 'Live' : 'Est.'} · {weatherTimeStr}
            </span>
            <button
              type="button"
              onClick={() => void refreshWeather()}
              disabled={isWeatherLoading}
              className="text-cyan-700 hover:text-cyan-900 dark:text-cyan-400 dark:hover:text-cyan-300 disabled:opacity-40"
              title="Refresh live weather"
            >
              <i className={`fas fa-sync ${isWeatherLoading ? 'fa-spin' : ''}`}></i>
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-700 dark:text-slate-200 font-mono tabular-nums">
          <span className="font-sans font-semibold text-slate-900 dark:text-white">
            {weather.conditionLabel || (isEs ? 'Despejado' : 'Fair')}
          </span>
          {weather.temperatureC != null && (
            <span>
              {formatTemperatureValue(weather.temperatureC, unitPreferences.temperatureUnit, 1)}
              {temperatureUnitLabel(unitPreferences.temperatureUnit)}
            </span>
          )}
          <span>
            {formatSpeed(weather.windSpeed, unitPreferences.speedUnit, 0)} @{weather.windDirection.toFixed(0)}°
          </span>
          {!isLand && weather.waveHeightM != null && (
            <span className="text-cyan-700 dark:text-cyan-300">
              Swell {formatDepthOrElevValue(weather.waveHeightM, unitPreferences.depthElevationUnit, 1)}
              {depthElevationUnitLabel(unitPreferences.depthElevationUnit)}
            </span>
          )}
          {weather.uvIndex != null && (
            <span className={weather.uvIndex >= 8 ? 'text-amber-700 dark:text-amber-300' : 'text-slate-600 dark:text-slate-400'}>
              UV {weather.uvIndex.toFixed(0)}
            </span>
          )}
        </div>

        {(weather.humidityPct != null || weather.pressureHpa != null || nextTide) && (
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-mono tabular-nums text-slate-600 dark:text-slate-400 pt-1 border-t border-slate-100 dark:border-navy-800/80">
            {weather.humidityPct != null && (
              <span title={isEs ? 'Humedad relativa' : 'Relative humidity'}>
                <i className="fas fa-tint text-cyan-600 dark:text-cyan-400 mr-1 text-[10px]"></i>
                {weather.humidityPct}%
              </span>
            )}
            {weather.pressureHpa != null && (
              <span title={isEs ? 'Presión barométrica' : 'Barometric pressure'}>
                <i className="fas fa-tachometer-alt text-cyan-600 dark:text-cyan-400 mr-1 text-[10px]"></i>
                {formatPressure(weather.pressureHpa, unitPreferences.temperatureUnit)}
                {pressureArrow ? ` ${pressureArrow}` : ''}
              </span>
            )}
            {nextTide && nextTideTime && (
              <span className="text-cyan-700 dark:text-cyan-300">
                <i className="fas fa-water mr-1 text-[10px]"></i>
                {nextTide.type === 'high' ? (isEs ? 'M. Alta' : 'High') : isEs ? 'M. Baja' : 'Low'}{' '}
                {nextTideTime} ({formatTideHeight(nextTide.heightM, unitPreferences.depthElevationUnit)})
              </span>
            )}
          </div>
        )}

        <button
          type="button"
          onClick={() => setShowWeatherModal(true)}
          className="w-full mt-1 px-2.5 py-1.5 rounded-md bg-cyan-50 hover:bg-cyan-100 dark:bg-cyan-950/60 dark:hover:bg-cyan-900/60 border border-cyan-200 dark:border-cyan-800/60 text-xs font-semibold text-cyan-800 dark:text-cyan-300 flex items-center justify-between transition-colors"
        >
          <span>
            <i className="fas fa-chart-area mr-1.5"></i>
            {isEs ? 'Pronóstico 24-72h, Mareas y Sol/Luna' : '24–72h Forecast, Tides & Sun/Moon'}
          </span>
          <i className="fas fa-chevron-right text-[10px]"></i>
        </button>
      </section>

      <WeatherForecastModal
        isOpen={showWeatherModal}
        onClose={() => setShowWeatherModal(false)}
        weather={weather}
        lat={ownShip.lat}
        lon={ownShip.lon}
        language={language}
        operationMode={operationMode}
        unitPreferences={unitPreferences}
        isWeatherLoading={isWeatherLoading}
        onRefresh={() => void refreshWeather()}
      />

      {/* AI Co-Navigator (Captain & Crew) */}
      {userRole !== 'observer' && <NavAdvisor />}

      {/* Recent Citizen Science Sightings (Prominent for Observer, handy for all roles) */}
      <section className="bg-white dark:bg-navy-950/80 border border-slate-200 dark:border-navy-700 rounded-lg overflow-hidden shadow-xs dark:shadow-none transition-colors">
        <div className="px-3 py-2.5 bg-slate-50 dark:bg-navy-950 border-b border-slate-200 dark:border-navy-800 flex items-center justify-between">
          <h2 className="text-xs font-bold uppercase tracking-wider text-cyan-700 dark:text-cyan-300">
            <i className="fas fa-binoculars mr-1.5"></i>
            {isEs ? 'Avistamientos Recientes' : 'Recent Field Sightings'} ({allSightings.length})
          </h2>
          <button
            type="button"
            onClick={() => setActiveView('science')}
            className="text-[11px] text-cyan-700 dark:text-cyan-400 hover:underline font-semibold"
          >
            {isEs ? 'Ver todos' : 'Open Log'}
          </button>
        </div>

        {recentSightings.length > 0 ? (
          <ul className="divide-y divide-slate-200 dark:divide-navy-800 max-h-44 overflow-y-auto">
            {recentSightings.map((s) => {
              const cat = OBSERVATION_CATEGORIES.find((c) => c.id === s.category);
              return (
                <li key={s.id} className="px-3 py-2 text-xs flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-semibold text-slate-900 dark:text-white truncate">
                      <i
                        className={`fas ${cat?.icon ?? 'fa-circle'} mr-1.5 text-[10px]`}
                        style={{ color: cat?.color ?? '#0891b2' }}
                      ></i>
                      {s.identification}{' '}
                      <span className="font-mono text-cyan-700 dark:text-cyan-300">×{s.count || 1}</span>
                    </p>
                    <p className="text-[11px] text-slate-600 dark:text-slate-400 truncate">
                      {s.action || s.faunaType} · {s.timestamp}
                    </p>
                  </div>
                  <span
                    className={`text-[10px] font-mono px-1.5 py-0.5 rounded shrink-0 ${
                      s.syncStatus === 'synced' || s.cloudSynced
                        ? 'text-emerald-800 dark:text-emerald-300 bg-emerald-100 dark:bg-emerald-950/80'
                        : 'text-amber-800 dark:text-amber-300 bg-amber-100 dark:bg-amber-950/80'
                    }`}
                  >
                    {s.syncStatus === 'synced' ? 'Sheet' : s.cloudSynced ? 'Cloud' : 'Local'}
                  </span>
                </li>
              );
            })}
          </ul>
        ) : (
          <div className="p-3 text-center space-y-2">
            <p className="text-xs text-slate-600 dark:text-slate-400">
              {isEs ? 'Sin avistamientos registrados aún.' : 'No field sightings logged yet.'}
            </p>
            <button
              type="button"
              onClick={() => openQuickSighting({ lat: ownShip.lat, lon: ownShip.lon })}
              className="px-3 py-1.5 rounded bg-cyan-50 hover:bg-cyan-100 dark:bg-cyan-600/20 dark:hover:bg-cyan-600/35 border border-cyan-300 dark:border-cyan-500/40 text-xs font-semibold text-cyan-800 dark:text-cyan-300"
            >
              <i className="fas fa-plus mr-1"></i>
              {isEs ? 'Marcar Primer Avistamiento' : 'Mark First Sighting'}
            </button>
          </div>
        )}
      </section>

      {/* Marine: AIS Targets (Captain/Crew) | Land: CONANP Protected Areas Reference */}
      {!isLand && userRole !== 'observer' && (
        <section className="bg-white dark:bg-navy-950/80 border border-slate-200 dark:border-navy-700 rounded-lg overflow-hidden shadow-xs dark:shadow-none transition-colors">
          <h2 className="text-xs font-bold uppercase tracking-wider px-3 py-2.5 bg-slate-50 dark:bg-navy-950 border-b border-slate-200 dark:border-navy-800 text-cyan-700 dark:text-cyan-300">
            <i className="fas fa-ship mr-1.5"></i>
            {isEs ? 'Tráfico AIS Cercano' : 'Nearby AIS Traffic'} ({aisTargets.length})
          </h2>
          <ul className="max-h-48 overflow-y-auto">
            {aisTargets.length > 0 ? (
              aisTargets.map((target) => (
                <AisTargetListItem
                  key={target.id}
                  target={target}
                  unitPreferences={unitPreferences}
                />
              ))
            ) : (
              <li className="p-3 text-center text-xs text-slate-500 dark:text-slate-400">
                {isEs ? 'Sin embarcaciones AIS en rango.' : 'No AIS targets in range.'}
              </li>
            )}
          </ul>
        </section>
      )}

      {(isLand || userRole === 'observer') && (
        <section className="bg-white dark:bg-navy-950/80 border border-slate-200 dark:border-navy-700 rounded-lg overflow-hidden shadow-xs dark:shadow-none transition-colors">
          <h2 className="text-xs font-bold uppercase tracking-wider px-3 py-2.5 bg-slate-50 dark:bg-navy-950 border-b border-slate-200 dark:border-navy-800 text-emerald-700 dark:text-emerald-300">
            <i className="fas fa-shield-alt mr-1.5"></i>
            {isEs ? 'Áreas Naturales Protegidas (BCS)' : 'Baja Sur Protected Areas (ANPs)'}
          </h2>
          <ul className="divide-y divide-slate-200 dark:divide-navy-800 max-h-44 overflow-y-auto">
            {BAJA_PROTECTED_AREAS.map((zone) => (
              <li key={zone.id} className="px-3 py-2 text-xs">
                <p className="font-semibold text-slate-900 dark:text-slate-100">
                  {isEs ? zone.nameEs : zone.nameEn}
                </p>
                <p className="text-[11px] text-slate-600 dark:text-slate-400">
                  {zone.designation}
                  {zone.maxSpeedKnots != null && !isLand
                    ? ` · Max ${formatSpeed(zone.maxSpeedKnots, unitPreferences.speedUnit, 0)}`
                    : ''}
                </p>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
};

export default DataPanel;
