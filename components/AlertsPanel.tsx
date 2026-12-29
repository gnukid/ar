import React from 'react';
import { Alarm } from '../types';

interface AlertsPanelProps {
  alarms: Alarm[];
  onAcknowledge: (id: string) => void;
  onClose: () => void;
}

const getAlarmIcon = (type: Alarm['type']) => {
  switch (type) {
    case 'cpa':
      return 'fa-ship';
    case 'anchor':
      return 'fa-anchor';
    case 'geofence':
      return 'fa-shield-alt';
    case 'depth':
      return 'fa-water';
    default:
      return 'fa-bell';
  }
};

const getAlarmStyle = (type: Alarm['type']) => {
  if (type === 'geofence') {
    return 'bg-emerald-950/70 border border-emerald-500/40 text-emerald-100';
  }
  if (type === 'depth') {
    return 'bg-amber-950/70 border border-amber-500/50 text-amber-100';
  }
  return 'bg-red-950/70 border border-red-500/50 text-red-100';
};

const AlertsPanel: React.FC<AlertsPanelProps> = ({ alarms, onAcknowledge, onClose }) => {
  const unacknowledgedAlarms = alarms.filter((a) => !a.acknowledged);

  return (
    <div
      onClick={onClose}
      className="fixed top-12 right-0 bottom-0 left-14 sm:left-16 bg-black/70 backdrop-blur-sm flex items-center justify-center z-50 p-2 sm:p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-gray-900 border border-gray-700 rounded-xl shadow-2xl w-full max-w-lg max-h-full overflow-hidden flex flex-col"
      >
        <header className="flex justify-between items-center p-3.5 sm:p-4 border-b border-gray-800 shrink-0">
          <h2 className="text-sm sm:text-lg font-bold text-red-400 truncate">
            <i className="fas fa-exclamation-triangle mr-2"></i>Active Alerts ({unacknowledgedAlarms.length})
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="text-gray-400 hover:text-white text-2xl leading-none shrink-0"
          >
            &times;
          </button>
        </header>
        <div className="p-3.5 sm:p-4 flex-1 min-h-0 overflow-y-auto">
          {unacknowledgedAlarms.length > 0 ? (
            <ul className="space-y-2.5">
              {unacknowledgedAlarms
                .slice()
                .reverse()
                .map((alarm) => (
                  <li
                    key={alarm.id}
                    className={`p-3 rounded-lg flex justify-between items-center gap-3 ${getAlarmStyle(alarm.type)}`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <i className={`fas ${getAlarmIcon(alarm.type)} text-lg w-6 text-center shrink-0`}></i>
                      <div className="min-w-0">
                        <p className="font-semibold text-xs sm:text-sm leading-snug">{alarm.message}</p>
                        <p className="text-[11px] opacity-75 font-mono">
                          {new Date(alarm.timestamp).toLocaleTimeString()}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onAcknowledge(alarm.id)}
                      className="bg-gray-950/70 hover:bg-gray-950 text-white font-bold py-1.5 px-3 rounded-md text-xs shrink-0 border border-white/20"
                    >
                      Ack
                    </button>
                  </li>
                ))}
            </ul>
          ) : (
            <p className="text-center text-gray-400 py-8 text-sm">No active alerts.</p>
          )}
        </div>
      </div>
    </div>
  );
};

export default AlertsPanel;
