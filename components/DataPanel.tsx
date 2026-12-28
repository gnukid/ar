import React, { useContext } from 'react';
import InstrumentDisplay from './InstrumentDisplay';
import { NavigationContext } from '../App';
import { AisTarget } from '../types';
import NavAdvisor from './NavAdvisor';
import { BAJA_PROTECTED_AREAS, OBSERVATION_CATEGORIES } from '../data/bajaSurData';

const AisTargetListItem: React.FC<{ target: AisTarget }> = ({ target }) => (
  <li className="flex justify-between items-center px-3 py-2 border-b border-gray-800 hover:bg-gray-800/50 transition-colors">
    <div className="min-w-0">
      <p className="font-semibold text-xs text-white truncate">{target.name}</p>
      <p className="text-[11px] font-mono text-gray-400 tabular-nums">
        SOG {target.sog.toFixed(1)}kn · COG {target.cog.toFixed(0)}°
      </p>
    </div>
    <div className="text-right shrink-0 ml-2">
      <p
        className={`text-xs font-mono font-semibold tabular-nums ${
          target.cpa < 1.0 ? 'text-red-400' : 'text-emerald-400'
        }`}
      >
        CPA {target.cpa.toFixed(1)} NM
      </p>
      <p className="text-[11px] font-mono text-gray-400 tabular-nums">
        TCPA {target.tcpa.toFixed(0)}m
      </p>
    </div>
  </li>
);

const DataPanel: React.FC = () => {
  const navData = useContext(NavigationContext);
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
  } = navData;

  const isLand = operationMode === 'land';
  const isEs = language === 'es';
  const weatherTimeStr = new Date(weather.lastUpdated).toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
  });

  const recentSightings = allSightings.slice(0, 5);

  return (
    <div className="p-3 sm:p-4 space-y-3.5">
      {/* Core Instruments Grid */}
      <div className="grid grid-cols-2 gap-2.5">
        {isLand ? (
          <>
            <InstrumentDisplay
              label={isEs ? 'VELOCIDAD' : 'SPEED'}
              value={(ownShip.sog * 1.852).toFixed(0)}
              unit="km/h"
            />
            <InstrumentDisplay
              label={isEs ? 'RUMBO' : 'HDG'}
              value={ownShip.heading.toFixed(0)}
              unit="°"
            />
            <InstrumentDisplay
              label={isEs ? 'ELEVACIÓN' : 'ELEV'}
              value={ownShip.altitude != null ? ownShip.altitude.toFixed(0) : '—'}
              unit="m"
            />
            <InstrumentDisplay
              label={isEs ? 'TEMP' : 'TEMP'}
              value={weather.temperatureC != null ? weather.temperatureC.toFixed(0) : '—'}
              unit="°C"
            />
          </>
        ) : (
          <>
            <InstrumentDisplay label="SOG" value={ownShip.sog.toFixed(1)} unit="kn" />
            <InstrumentDisplay label="HDG" value={ownShip.heading.toFixed(0)} unit="°" />
            <InstrumentDisplay
              label={isEs ? 'PROF.' : 'DEPTH'}
              value={ownShip.depth.toFixed(1)}
              unit="m"
              valueClassName={ownShip.depth < 4 ? 'text-amber-300' : ''}
            />
            <InstrumentDisplay
              label={isEs ? 'VIENTO' : 'WIND'}
              value={weather.windSpeed.toFixed(0)}
              unit="kn"
            />
          </>
        )}
      </div>

      {/* Live Weather Conditions Strip (with explicit observation timestamp) */}
      <section className="bg-gray-950/70 border border-gray-800 rounded-lg p-3 space-y-2">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-xs font-bold uppercase tracking-wider text-cyan-300">
            <i className="fas fa-cloud-sun mr-1.5"></i>
            {isEs ? 'Clima Actual' : 'Field Weather'}
          </h3>
          <div className="flex items-center gap-2 text-[11px] font-mono text-gray-400">
            <span>
              {weather.source === 'live' ? 'Live' : 'Est.'} · {weatherTimeStr}
            </span>
            <button
              type="button"
              onClick={() => void refreshWeather()}
              disabled={isWeatherLoading}
              className="text-cyan-400 hover:text-cyan-300 disabled:opacity-40"
              title="Refresh live weather"
            >
              <i className={`fas fa-sync ${isWeatherLoading ? 'fa-spin' : ''}`}></i>
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-gray-200 font-mono tabular-nums">
          <span className="font-sans font-medium text-white">
            {weather.conditionLabel || (isEs ? 'Despejado' : 'Fair')}
          </span>
          {weather.temperatureC != null && <span>{weather.temperatureC.toFixed(1)}°C</span>}
          <span>
            {isLand
              ? `${(weather.windSpeed * 1.852).toFixed(0)} km/h`
              : `${weather.windSpeed.toFixed(0)} kn`}{' '}
            @{weather.windDirection.toFixed(0)}°
          </span>
          {!isLand && weather.waveHeightM != null && (
            <span className="text-cyan-300">Swell {weather.waveHeightM.toFixed(1)}m</span>
          )}
          {weather.uvIndex != null && (
            <span className={weather.uvIndex >= 8 ? 'text-amber-300' : 'text-gray-400'}>
              UV {weather.uvIndex.toFixed(0)}
            </span>
          )}
        </div>
      </section>

      {/* AI Co-Navigator (Captain & Crew) */}
      {userRole !== 'observer' && <NavAdvisor />}

      {/* Recent Citizen Science Sightings (Prominent for Observer, handy for all roles) */}
      <section className="bg-gray-950/70 border border-gray-800 rounded-lg overflow-hidden">
        <div className="px-3 py-2.5 bg-gray-950 border-b border-gray-800 flex items-center justify-between">
          <h2 className="text-xs font-bold uppercase tracking-wider text-cyan-300">
            <i className="fas fa-binoculars mr-1.5"></i>
            {isEs ? 'Avistamientos Recientes' : 'Recent Field Sightings'} ({allSightings.length})
          </h2>
          <button
            type="button"
            onClick={() => setActiveView('science')}
            className="text-[11px] text-cyan-400 hover:underline font-semibold"
          >
            {isEs ? 'Ver todos' : 'Open Log'}
          </button>
        </div>

        {recentSightings.length > 0 ? (
          <ul className="divide-y divide-gray-800 max-h-44 overflow-y-auto">
            {recentSightings.map((s) => {
              const cat = OBSERVATION_CATEGORIES.find((c) => c.id === s.category);
              return (
                <li key={s.id} className="px-3 py-2 text-xs flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-semibold text-white truncate">
                      <i
                        className={`fas ${cat?.icon ?? 'fa-circle'} mr-1.5 text-[10px]`}
                        style={{ color: cat?.color ?? '#22d3ee' }}
                      ></i>
                      {s.identification}{' '}
                      <span className="font-mono text-cyan-300">×{s.count || 1}</span>
                    </p>
                    <p className="text-[11px] text-gray-400 truncate">
                      {s.action || s.faunaType} · {s.timestamp}
                    </p>
                  </div>
                  <span
                    className={`text-[10px] font-mono px-1.5 py-0.5 rounded shrink-0 ${
                      s.syncStatus === 'synced'
                        ? 'text-emerald-300 bg-emerald-950/80'
                        : 'text-amber-300 bg-amber-950/80'
                    }`}
                  >
                    {s.syncStatus === 'synced' ? 'Sync' : 'Local'}
                  </span>
                </li>
              );
            })}
          </ul>
        ) : (
          <div className="p-3 text-center space-y-2">
            <p className="text-xs text-gray-400">
              {isEs ? 'Sin avistamientos registrados aún.' : 'No field sightings logged yet.'}
            </p>
            <button
              type="button"
              onClick={() => openQuickSighting({ lat: ownShip.lat, lon: ownShip.lon })}
              className="px-3 py-1.5 rounded bg-cyan-600/20 hover:bg-cyan-600/35 border border-cyan-500/40 text-xs font-semibold text-cyan-300"
            >
              <i className="fas fa-plus mr-1"></i>
              {isEs ? 'Marcar Primer Avistamiento' : 'Mark First Sighting'}
            </button>
          </div>
        )}
      </section>

      {/* Marine: AIS Targets (Captain/Crew) | Land: CONANP Protected Areas Reference */}
      {!isLand && userRole !== 'observer' && (
        <section className="bg-gray-950/70 border border-gray-800 rounded-lg overflow-hidden">
          <h2 className="text-xs font-bold uppercase tracking-wider px-3 py-2.5 bg-gray-950 border-b border-gray-800 text-cyan-300">
            <i className="fas fa-ship mr-1.5"></i>
            {isEs ? 'Tráfico AIS Cercano' : 'Nearby AIS Traffic'} ({aisTargets.length})
          </h2>
          <ul className="max-h-48 overflow-y-auto">
            {aisTargets.length > 0 ? (
              aisTargets.map((target) => <AisTargetListItem key={target.id} target={target} />)
            ) : (
              <li className="p-3 text-center text-xs text-gray-500">
                {isEs ? 'Sin embarcaciones AIS en rango.' : 'No AIS targets in range.'}
              </li>
            )}
          </ul>
        </section>
      )}

      {(isLand || userRole === 'observer') && (
        <section className="bg-gray-950/70 border border-gray-800 rounded-lg overflow-hidden">
          <h2 className="text-xs font-bold uppercase tracking-wider px-3 py-2.5 bg-gray-950 border-b border-gray-800 text-emerald-300">
            <i className="fas fa-shield-alt mr-1.5"></i>
            {isEs ? 'Áreas Naturales Protegidas (BCS)' : 'Baja Sur Protected Areas (ANPs)'}
          </h2>
          <ul className="divide-y divide-gray-800 max-h-44 overflow-y-auto">
            {BAJA_PROTECTED_AREAS.map((zone) => (
              <li key={zone.id} className="px-3 py-2 text-xs">
                <p className="font-semibold text-gray-100">
                  {isEs ? zone.nameEs : zone.nameEn}
                </p>
                <p className="text-[11px] text-gray-400">
                  {zone.designation}
                  {zone.maxSpeedKnots != null && !isLand ? ` · Max ${zone.maxSpeedKnots} kn` : ''}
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
