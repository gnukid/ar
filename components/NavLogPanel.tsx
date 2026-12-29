import React, { useContext, useState } from 'react';
import { NavigationContext } from '../App';
import { LogEntry } from '../types';
import { exportNavLogCSV } from '../services/exportService';

interface NavLogPanelProps {
  onClose: () => void;
}

const NavLogPanel: React.FC<NavLogPanelProps> = ({ onClose }) => {
  const navData = useContext(NavigationContext);
  const [noteInput, setNoteInput] = useState('');
  const [confirmClear, setConfirmClear] = useState(false);

  if (!navData) return null;

  const { navLog, addManualLogNote, clearNavLog, operationMode, language } = navData;
  const isEs = language === 'es';
  const isLand = operationMode === 'land';

  const handleAddNote = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = noteInput.trim();
    if (!clean) return;
    addManualLogNote(clean);
    setNoteInput('');
  };

  return (
    <div
      onClick={onClose}
      className="fixed top-12 right-0 bottom-0 left-14 sm:left-16 bg-slate-900/50 dark:bg-navy-950/80 backdrop-blur-sm flex items-center justify-center z-50 p-2 sm:p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-white dark:bg-navy-900 border border-slate-200 dark:border-navy-700 rounded-xl shadow-2xl w-full max-w-5xl flex flex-col max-h-full h-full sm:h-[82vh] overflow-hidden text-slate-900 dark:text-slate-100"
      >
        <header className="flex flex-wrap justify-between items-center gap-2 p-3 sm:p-4 border-b border-slate-200 dark:border-navy-800 shrink-0">
          <div>
            <h2 className="text-lg font-bold text-cyan-700 dark:text-cyan-300">
              <i className="fas fa-book-open mr-2"></i>
              {isEs ? 'Bitácora de Expedición (Persistente)' : 'Persistent Expedition Logbook'}
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              {isEs
                ? 'Registro automático cada minuto + notas manuales del capitán/tripulación guardadas sin conexión.'
                : 'Auto-logged every minute + manual Captain/Crew entries persisted offline in IndexedDB.'}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => exportNavLogCSV(navLog)}
              disabled={navLog.length === 0}
              className="px-3 py-1.5 rounded-md bg-slate-100 hover:bg-slate-200 dark:bg-navy-800 dark:hover:bg-navy-700 border border-slate-300 dark:border-navy-700 text-xs font-semibold text-emerald-700 dark:text-emerald-300 disabled:opacity-40"
            >
              <i className="fas fa-file-csv mr-1.5"></i>Export CSV
            </button>
            {!confirmClear ? (
              <button
                type="button"
                onClick={() => setConfirmClear(true)}
                disabled={navLog.length === 0}
                className="px-3 py-1.5 rounded-md bg-slate-100 hover:bg-red-50 dark:bg-navy-800 dark:hover:bg-red-900/60 border border-slate-300 dark:border-navy-700 text-xs font-semibold text-red-700 dark:text-red-300 disabled:opacity-40"
              >
                <i className="fas fa-trash mr-1"></i>
                {isEs ? 'Limpiar' : 'Clear'}
              </button>
            ) : (
              <div className="flex items-center gap-1.5 bg-red-50 dark:bg-red-950/70 border border-red-300 dark:border-red-500/50 rounded-md px-2 py-1 text-xs">
                <span className="text-red-800 dark:text-red-200">{isEs ? '¿Confirmar?' : 'Clear all?'}</span>
                <button
                  type="button"
                  onClick={() => {
                    clearNavLog();
                    setConfirmClear(false);
                  }}
                  className="px-2 py-0.5 rounded bg-red-600 text-white font-bold"
                >
                  Yes
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmClear(false)}
                  className="px-2 py-0.5 rounded bg-slate-200 dark:bg-navy-800 text-slate-700 dark:text-slate-300"
                >
                  No
                </button>
              </div>
            )}
            <button
              type="button"
              onClick={onClose}
              className="text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white text-2xl leading-none px-1"
              aria-label="Close"
            >
              &times;
            </button>
          </div>
        </header>

        {/* Manual Captain/Crew Note Input */}
        <form
          onSubmit={handleAddNote}
          className="px-4 py-3 bg-slate-50 dark:bg-navy-950/70 border-b border-slate-200 dark:border-navy-800 flex flex-wrap gap-2"
        >
          <input
            type="text"
            value={noteInput}
            onChange={(e) => setNoteInput(e.target.value)}
            placeholder={
              isEs
                ? 'Agregar nota manual de bitácora (ej. cambio de guardia, entrada a ANP, revisión de equipo)...'
                : 'Add timestamped manual log entry (e.g., watch change, park check-in, weather shift)...'
            }
            className="flex-1 min-w-0 bg-white dark:bg-navy-900 border border-slate-300 dark:border-navy-700 rounded-md px-3 py-2 text-xs text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-slate-500 focus:outline-none focus:border-cyan-500"
          />
          <button
            type="submit"
            disabled={!noteInput.trim()}
            className="px-3.5 py-2 rounded-md bg-cyan-600 hover:bg-cyan-500 text-xs font-bold text-white disabled:opacity-40 shrink-0"
          >
            <i className="fas fa-plus mr-1.5"></i>
            {isEs ? 'Registrar Nota' : 'Log Entry'}
          </button>
        </form>

        <div className="p-3 sm:p-4 flex-1 min-h-0 overflow-auto">
          {navLog.length > 0 ? (
            <table className="w-full min-w-[540px] text-xs text-left text-slate-700 dark:text-slate-300">
              <thead className="text-[11px] text-cyan-800 dark:text-cyan-300 uppercase bg-slate-100 dark:bg-navy-950 sticky top-0">
                <tr>
                  <th className="px-3 py-2">Time</th>
                  <th className="px-3 py-2">Position (WGS-84)</th>
                  <th className="px-3 py-2 text-right">{isLand ? 'Speed' : 'SOG'}</th>
                  <th className="px-3 py-2 text-right">COG</th>
                  <th className="px-3 py-2 text-right">{isLand ? 'Elev' : 'Depth'}</th>
                  <th className="px-3 py-2 text-right">Wind</th>
                  <th className="px-3 py-2">Notes</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-navy-800">
                {navLog
                  .slice()
                  .reverse()
                  .map((entry: LogEntry) => {
                    const entryLand = entry.mode === 'land';
                    return (
                      <tr
                        key={entry.timestamp}
                        className={
                          entry.manual
                            ? 'bg-cyan-50 dark:bg-cyan-950/25'
                            : 'hover:bg-slate-50 dark:hover:bg-navy-800/40'
                        }
                      >
                        <td className="px-3 py-2 font-mono tabular-nums whitespace-nowrap">
                          {new Date(entry.timestamp).toLocaleTimeString()}
                        </td>
                        <td className="px-3 py-2 font-mono tabular-nums whitespace-nowrap">
                          {entry.lat.toFixed(4)}, {entry.lon.toFixed(4)}
                        </td>
                        <td className="px-3 py-2 font-mono tabular-nums text-right whitespace-nowrap">
                          {entryLand
                            ? `${(entry.sog * 1.852).toFixed(0)} km/h`
                            : `${entry.sog.toFixed(1)} kn`}
                        </td>
                        <td className="px-3 py-2 font-mono tabular-nums text-right">
                          {entry.cog.toFixed(0)}°
                        </td>
                        <td className="px-3 py-2 font-mono tabular-nums text-right whitespace-nowrap">
                          {entryLand
                            ? entry.altitude != null
                              ? `${entry.altitude.toFixed(0)} m`
                              : '—'
                            : `${entry.depth.toFixed(1)} m`}
                        </td>
                        <td className="px-3 py-2 font-mono tabular-nums text-right whitespace-nowrap">
                          {entry.windSpeed.toFixed(0)} kn
                        </td>
                        <td className="px-3 py-2 text-slate-900 dark:text-slate-200">
                          {entry.note || (entry.manual ? 'Manual Entry' : 'Auto fix')}
                        </td>
                      </tr>
                    );
                  })}
              </tbody>
            </table>
          ) : (
            <p className="text-center text-slate-500 pt-16 text-sm">
              {isEs
                ? 'La bitácora está vacía. Se registrará automáticamente cada minuto o puedes agregar notas manuales.'
                : 'Expedition logbook is empty. Auto-logs record every minute, or add a manual entry above.'}
            </p>
          )}
        </div>
      </div>
    </div>
  );
};

export default NavLogPanel;
