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
    default:
      return 'fa-bell';
  }
};

const AlertsPanel: React.FC<AlertsPanelProps> = ({ alarms, onAcknowledge, onClose }) => {
  const unacknowledgedAlarms = alarms.filter(a => !a.acknowledged);

  return (
    <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50">
      <div className="bg-gray-800 border border-gray-700 rounded-lg shadow-2xl w-full max-w-lg m-4">
        <header className="flex justify-between items-center p-4 border-b border-gray-700">
          <h2 className="text-xl font-bold text-red-400"><i className="fas fa-exclamation-triangle mr-2"></i>Active Alerts</h2>
          <button onClick={onClose} className="text-gray-400 hover:text-white text-2xl leading-none">&times;</button>
        </header>
        <div className="p-4 max-h-[60vh] overflow-y-auto">
          {unacknowledgedAlarms.length > 0 ? (
            <ul className="space-y-3">
              {unacknowledgedAlarms.slice().reverse().map(alarm => (
                <li key={alarm.id} className="bg-red-900/50 p-3 rounded-lg flex justify-between items-center">
                  <div className="flex items-center">
                    <i className={`fas ${getAlarmIcon(alarm.type)} text-red-300 text-2xl mr-4 w-8 text-center`}></i>
                    <div>
                      <p className="font-semibold text-white">{alarm.message}</p>
                      <p className="text-sm text-gray-400">{new Date(alarm.timestamp).toLocaleTimeString()}</p>
                    </div>
                  </div>
                  <button
                    onClick={() => onAcknowledge(alarm.id)}
                    className="bg-red-600 hover:bg-red-500 text-white font-bold py-1 px-3 rounded-lg text-sm transition-colors"
                  >
                    Ack
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-center text-gray-400 py-8">No active alerts.</p>
          )}
        </div>
      </div>
    </div>
  );
};

export default AlertsPanel;
