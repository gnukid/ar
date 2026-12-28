import React, { useContext } from 'react';
import { NavigationContext } from '../App';
import { LogEntry } from '../types';

interface NavLogPanelProps {
    onClose: () => void;
}

const NavLogPanel: React.FC<NavLogPanelProps> = ({ onClose }) => {
    const navData = useContext(NavigationContext);
    if (!navData) return null;

    const { navLog, clearNavLog } = navData;

    const handleExport = () => {
        if (navLog.length === 0) {
            alert("Log is empty. Nothing to export.");
            return;
        }
        const headers = "Timestamp,Latitude,Longitude,SOG (kn),COG (°),Depth (m),Wind Speed (kn)\n";
        const rows = navLog.map(entry => 
            [
                new Date(entry.timestamp).toISOString(),
                entry.lat.toFixed(6),
                entry.lon.toFixed(6),
                entry.sog.toFixed(1),
                entry.cog.toFixed(0),
                entry.depth.toFixed(1),
                entry.windSpeed.toFixed(0)
            ].join(',')
        ).join('\n');

        const csvContent = headers + rows;
        const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
        const link = document.createElement('a');

        const url = URL.createObjectURL(blob);
        link.setAttribute('href', url);
        link.setAttribute('download', `AuraNav_Log_${new Date().toISOString().split('T')[0]}.csv`);
        link.style.visibility = 'hidden';
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(url);
    };

    return (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50">
            <div className="bg-gray-800 border border-gray-700 rounded-lg shadow-2xl w-full max-w-4xl m-4 flex flex-col h-[80vh]">
                <header className="flex justify-between items-center p-4 border-b border-gray-700">
                    <h2 className="text-xl font-bold text-cyan-300"><i className="fas fa-book-open mr-2"></i>Navigation Log</h2>
                    <div className="space-x-2">
                        <button onClick={handleExport} className="text-gray-300 hover:text-white" title="Export as CSV"><i className="fas fa-file-csv"></i></button>
                        <button onClick={clearNavLog} className="text-red-400 hover:text-red-300" title="Clear Log"><i className="fas fa-trash"></i></button>
                        <button onClick={onClose} className="text-gray-400 hover:text-white text-2xl leading-none">&times;</button>
                    </div>
                </header>
                <div className="p-4 flex-grow overflow-y-auto">
                    {navLog.length > 0 ? (
                        <table className="w-full text-sm text-left text-gray-400">
                            <thead className="text-xs text-cyan-300 uppercase bg-gray-700/50 sticky top-0">
                                <tr>
                                    <th scope="col" className="px-4 py-2">Time</th>
                                    <th scope="col" className="px-4 py-2">Position</th>
                                    <th scope="col" className="px-4 py-2 text-right">SOG</th>
                                    <th scope="col" className="px-4 py-2 text-right">COG</th>
                                    <th scope="col" className="px-4 py-2 text-right">Depth</th>
                                    <th scope="col" className="px-4 py-2 text-right">Wind</th>
                                </tr>
                            </thead>
                            <tbody>
                                {navLog.slice().reverse().map((entry: LogEntry) => (
                                    <tr key={entry.timestamp} className="border-b border-gray-700 hover:bg-gray-700/30">
                                        <td className="px-4 py-2 font-mono">{new Date(entry.timestamp).toLocaleTimeString()}</td>
                                        <td className="px-4 py-2 font-mono">{entry.lat.toFixed(4)}, {entry.lon.toFixed(4)}</td>
                                        <td className="px-4 py-2 font-mono text-right">{entry.sog.toFixed(1)} kn</td>
                                        <td className="px-4 py-2 font-mono text-right">{entry.cog.toFixed(0)}°</td>
                                        <td className="px-4 py-2 font-mono text-right">{entry.depth.toFixed(1)} m</td>
                                        <td className="px-4 py-2 font-mono text-right">{entry.windSpeed.toFixed(0)} kn</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    ) : (
                        <p className="text-center text-gray-500 pt-16">Navigation log is empty. Data is recorded automatically every minute.</p>
                    )}
                </div>
            </div>
        </div>
    );
};

export default NavLogPanel;
