import React, { useContext, useEffect, useState } from 'react';
import { NavigationContext } from '../App';
import {
  BAJA_EMERGENCY_CONTACTS,
  BAJA_PROTECTED_AREAS,
  LAND_BRM_CHECKLIST,
  MARINE_BRM_CHECKLIST,
} from '../data/bajaSurData';

const CHECKLIST_STORAGE_KEY = 'auranav_brm_checklist_state';

function formatDMS(deg: number, isLat: boolean): string {
  const dir = isLat ? (deg >= 0 ? 'N' : 'S') : deg >= 0 ? 'E' : 'W';
  const abs = Math.abs(deg);
  const d = Math.floor(abs);
  const mFloat = (abs - d) * 60;
  const m = Math.floor(mFloat);
  const s = ((mFloat - m) * 60).toFixed(1);
  return `${d}° ${String(m).padStart(2, '0')}' ${s}" ${dir}`;
}

function loadChecklistState(): Record<string, boolean> {
  try {
    const raw = localStorage.getItem(CHECKLIST_STORAGE_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

const SafetyBrmPanel: React.FC = () => {
  const nav = useContext(NavigationContext);
  const [checkedMap, setCheckedMap] = useState<Record<string, boolean>>(() => loadChecklistState());
  const [copiedPos, setCopiedPos] = useState(false);

  useEffect(() => {
    try {
      localStorage.setItem(CHECKLIST_STORAGE_KEY, JSON.stringify(checkedMap));
    } catch {
      // ignore storage errors
    }
  }, [checkedMap]);

  if (!nav) return null;

  const {
    operationMode,
    language,
    ownShip,
    activeProtectedZones,
    handleMob,
    toggleAnchorWatch,
    anchorStatus,
  } = nav;

  const isEs = language === 'es';
  const isLand = operationMode === 'land';
  const checklist = isLand ? LAND_BRM_CHECKLIST : MARINE_BRM_CHECKLIST;
  const completedCount = checklist.filter((item) => checkedMap[item.id]).length;

  const toggleItem = (id: string) => {
    setCheckedMap((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const resetChecklist = () => {
    const next = { ...checkedMap };
    checklist.forEach((item) => {
      delete next[item.id];
    });
    setCheckedMap(next);
  };

  const copyCoordinates = async () => {
    const text = `WGS-84: ${ownShip.lat.toFixed(6)}, ${ownShip.lon.toFixed(6)} (${formatDMS(ownShip.lat, true)}, ${formatDMS(ownShip.lon, false)})`;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedPos(true);
      setTimeout(() => setCopiedPos(false), 2500);
    } catch {
      setCopiedPos(false);
    }
  };

  return (
    <div className="h-full w-full bg-white dark:bg-navy-900 text-slate-900 dark:text-slate-100 overflow-y-auto p-3 sm:p-5 space-y-4 sm:space-y-5 transition-colors">
      <header className="border-b border-slate-200 dark:border-navy-800 pb-3 flex flex-wrap items-center justify-between gap-2.5 sm:gap-3">
        <div>
          <h1 className="text-base sm:text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <i className="fas fa-shield-alt text-emerald-600 dark:text-emerald-400"></i>
            {isEs ? 'Seguridad de Campo, BRM y Normas BCS' : 'Field Safety, BRM & Baja Sur Compliance'}
          </h1>
          <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
            {isEs
              ? 'Listas de verificación previas a la salida, tarjeta de emergencia WGS-84 y reglas CONANP / NOM-131.'
              : 'Pre-departure Bridge & Field Resource Management, WGS-84 emergency card, and CONANP / NOM-131 wildlife guidelines.'}
          </p>
        </div>

        {!isLand && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleMob}
              className="px-3.5 py-2 rounded-lg bg-red-600 hover:bg-red-500 text-xs font-bold text-white"
            >
              <i className="fas fa-life-ring mr-1.5"></i>
              {isEs ? 'Hombre al Agua (MOB)' : 'Man Overboard (MOB)'}
            </button>
            <button
              type="button"
              onClick={toggleAnchorWatch}
              className={`px-3.5 py-2 rounded-lg text-xs font-bold border ${
                anchorStatus.active
                  ? 'bg-cyan-50 dark:bg-cyan-600/20 border-cyan-400 text-cyan-800 dark:text-cyan-200'
                  : 'bg-slate-100 hover:bg-slate-200 dark:bg-navy-800 dark:hover:bg-navy-700 border-slate-300 dark:border-navy-700 text-slate-800 dark:text-slate-200'
              }`}
            >
              <i className="fas fa-anchor mr-1.5"></i>
              {anchorStatus.active
                ? isEs
                  ? `Fondeo Activo (${anchorStatus.radius}m)`
                  : `Anchor Watch (${anchorStatus.radius}m)`
                : isEs
                  ? 'Activar Vigía Fondeo'
                  : 'Set Anchor Watch'}
            </button>
          </div>
        )}
      </header>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left: Baja Sur Emergency Position & Contacts Card */}
        <section className="lg:col-span-5 space-y-4">
          <div className="bg-red-50 dark:bg-red-950/35 border border-red-200 dark:border-red-500/40 rounded-xl p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-red-700 dark:text-red-300 uppercase tracking-wider">
                <i className="fas fa-broadcast-tower mr-1.5"></i>
                {isEs ? 'Posición de Emergencia (WGS-84)' : 'Emergency Position Readout (WGS-84)'}
              </h2>
              <button
                type="button"
                onClick={() => void copyCoordinates()}
                className="px-2.5 py-1 rounded bg-red-600 hover:bg-red-500 dark:bg-red-600/30 dark:hover:bg-red-600/50 border border-red-600 dark:border-red-400/50 text-xs font-semibold text-white dark:text-red-100"
              >
                <i className={`fas ${copiedPos ? 'fa-check' : 'fa-copy'} mr-1`}></i>
                {copiedPos ? (isEs ? 'Copiado' : 'Copied') : isEs ? 'Copiar GPS' : 'Copy GPS'}
              </button>
            </div>

            <div className="bg-white dark:bg-navy-950/90 border border-red-200 dark:border-navy-800 rounded-lg p-3 font-mono tabular-nums space-y-1">
              <p className="text-lg sm:text-xl font-bold text-slate-900 dark:text-white">
                {ownShip.lat.toFixed(6)}, {ownShip.lon.toFixed(6)}
              </p>
              <p className="text-xs text-cyan-700 dark:text-cyan-300">
                {formatDMS(ownShip.lat, true)} · {formatDMS(ownShip.lon, false)}
              </p>
              <p className="text-[11px] text-slate-600 dark:text-slate-400">
                Datum: WGS-84 ·{' '}
                {ownShip.accuracy != null ? `±${Math.round(ownShip.accuracy)}m` : 'Simulated'} ·{' '}
                HDG {ownShip.heading.toFixed(0)}°
              </p>
            </div>

            <div className="space-y-2 pt-1">
              <h3 className="text-xs font-bold uppercase tracking-wider text-red-900 dark:text-slate-300">
                {isEs ? 'Contactos de Emergencia — Baja California Sur' : 'Baja California Sur Emergency Contacts'}
              </h3>
              {BAJA_EMERGENCY_CONTACTS.map((contact) => (
                <div
                  key={contact.value}
                  className="bg-white dark:bg-navy-950/80 border border-red-200/80 dark:border-navy-800 rounded-lg px-3 py-2 flex flex-wrap items-start justify-between gap-2"
                >
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-semibold text-slate-900 dark:text-white">
                      {isEs ? contact.labelEs : contact.labelEn}
                    </p>
                    <p className="text-[11px] text-slate-600 dark:text-slate-400">
                      {isEs ? contact.detailEs : contact.detailEn}
                    </p>
                  </div>
                  <span className="font-mono text-xs font-bold text-amber-700 dark:text-amber-300 whitespace-nowrap">
                    {contact.value}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Right: Pre-Departure BRM Checklist + CONANP / NOM-131 */}
        <section className="lg:col-span-7 space-y-4">
          {/* Pre-Departure BRM Checklist */}
          <div className="bg-slate-50 dark:bg-navy-950/70 border border-slate-200 dark:border-navy-800 rounded-xl p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-bold text-cyan-700 dark:text-cyan-300 uppercase tracking-wider">
                  <i className={`fas ${isLand ? 'fa-truck-pickup' : 'fa-clipboard-check'} mr-1.5`}></i>
                  {isLand
                    ? isEs
                      ? 'Lista Pre-Salida Terrestre (4x4 / Campo)'
                      : 'Pre-Departure Overland Safety Checklist'
                    : isEs
                      ? 'Lista Pre-Zarpe BRM (Puente y Tripulación)'
                      : 'Pre-Departure Marine BRM Checklist'}
                </h2>
                <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5 font-mono">
                  {completedCount} / {checklist.length}{' '}
                  {isEs ? 'verificados' : 'items verified'}
                </p>
              </div>
              <button
                type="button"
                onClick={resetChecklist}
                className="px-2.5 py-1 rounded bg-white hover:bg-slate-100 dark:bg-navy-800 dark:hover:bg-navy-700 border border-slate-300 dark:border-navy-700 text-xs text-slate-700 dark:text-slate-300"
              >
                {isEs ? 'Reiniciar Lista' : 'Reset'}
              </button>
            </div>

            <div className="w-full h-1.5 bg-slate-200 dark:bg-navy-800 rounded-full overflow-hidden">
              <div
                className="h-full bg-emerald-500 transition-all"
                style={{ width: `${(completedCount / checklist.length) * 100}%` }}
              />
            </div>

            <ul className="space-y-2">
              {checklist.map((item) => {
                const done = Boolean(checkedMap[item.id]);
                return (
                  <li key={item.id}>
                    <label
                      className={`flex items-start gap-3 p-2.5 rounded-lg border cursor-pointer transition-colors ${
                        done
                          ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-300 dark:border-emerald-700/50 text-slate-600 dark:text-slate-300'
                          : 'bg-white dark:bg-navy-900 border-slate-200 dark:border-navy-800 text-slate-900 dark:text-slate-100 hover:border-slate-300 dark:hover:border-navy-700'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={done}
                        onChange={() => toggleItem(item.id)}
                        className="mt-0.5 rounded border-slate-400 dark:border-navy-600 bg-white dark:bg-navy-950 text-emerald-600 dark:text-emerald-500"
                      />
                      <span className={`text-xs leading-relaxed ${done ? 'line-through opacity-75' : ''}`}>
                        {isEs ? item.labelEs : item.labelEn}
                      </span>
                    </label>
                  </li>
                );
              })}
            </ul>
          </div>

          {/* CONANP Protected Areas & NOM-131 Reference */}
          <div className="bg-slate-50 dark:bg-navy-950/70 border border-slate-200 dark:border-navy-800 rounded-xl p-4 space-y-3">
            <h2 className="text-sm font-bold text-emerald-700 dark:text-emerald-300 uppercase tracking-wider">
              <i className="fas fa-leaf mr-1.5"></i>
              {isEs
                ? 'Normas CONANP y NOM-131-SEMARNAT (Baja California Sur)'
                : 'CONANP Protected Areas & NOM-131-SEMARNAT Wildlife Ethics'}
            </h2>

            {activeProtectedZones.length > 0 && (
              <div className="p-3 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-300 dark:border-emerald-500/50 text-xs">
                <p className="font-bold text-emerald-900 dark:text-emerald-200">
                  {isEs ? 'Actualmente dentro de:' : 'Currently Inside Protected Area:'}{' '}
                  {isEs ? activeProtectedZones[0].nameEs : activeProtectedZones[0].nameEn}
                </p>
                <p className="text-emerald-800 dark:text-emerald-100/90 mt-1">
                  {isEs ? activeProtectedZones[0].rulesEs : activeProtectedZones[0].rulesEn}
                </p>
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
              {BAJA_PROTECTED_AREAS.map((zone) => (
                <div
                  key={zone.id}
                  className="bg-white dark:bg-navy-900 border border-slate-200 dark:border-navy-800 rounded-lg p-3 space-y-1"
                >
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-xs font-bold text-slate-900 dark:text-white">
                      {isEs ? zone.nameEs : zone.nameEn}
                    </h3>
                    {zone.maxSpeedKnots != null && (
                      <span className="font-mono text-[10px] text-amber-700 dark:text-amber-300 shrink-0">
                        ≤{zone.maxSpeedKnots} kn
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-emerald-700 dark:text-emerald-400">{zone.designation}</p>
                  <p className="text-[11px] text-slate-700 dark:text-slate-300 leading-relaxed">
                    {isEs ? zone.rulesEs : zone.rulesEn}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>
      </div>
    </div>
  );
};

export default SafetyBrmPanel;
