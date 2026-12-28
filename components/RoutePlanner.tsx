import React, { useState, useContext } from 'react';
import { getRouteAdvice } from '../services/geminiService';
import { NavigationContext } from '../App';
import { Waypoint } from '../types';

const RoutePlanner: React.FC = () => {
  const navData = useContext(NavigationContext);
  const [advice, setAdvice] = useState<string>('');
  const [isLoading, setIsLoading] = useState<boolean>(false);

  if (!navData || !navData.activeRoute) {
    return (
      <div className="p-4 text-center text-gray-400">
        <i className="fas fa-route text-4xl mb-4"></i>
        <p>No active route. Create a route to get started.</p>
      </div>
    );
  }

  const { activeRoute, updateRoute, ownShip } = navData;
  
  const handleGetAdvice = async () => {
    setIsLoading(true);
    setAdvice('');
    const result = await getRouteAdvice(activeRoute.waypoints);
    setAdvice(result);
    setIsLoading(false);
  };

  const addWaypoint = () => {
    const newWaypoint: Waypoint = {
        id: new Date().toISOString(),
        name: `WP ${activeRoute.waypoints.length + 1}`,
        lat: ownShip.lat,
        lon: ownShip.lon,
    };
    updateRoute({ ...activeRoute, waypoints: [...activeRoute.waypoints, newWaypoint]});
  }

  const removeWaypoint = (id: string) => {
    const updatedWaypoints = activeRoute.waypoints.filter(wp => wp.id !== id);
    updateRoute({ ...activeRoute, waypoints: updatedWaypoints });
  };

  const moveWaypoint = (index: number, direction: 'up' | 'down') => {
    if ((direction === 'up' && index === 0) || (direction === 'down' && index === activeRoute.waypoints.length - 1)) {
        return;
    }

    const newWaypoints = [...activeRoute.waypoints];
    const item = newWaypoints.splice(index, 1)[0];
    const newIndex = direction === 'up' ? index - 1 : index + 1;
    newWaypoints.splice(newIndex, 0, item);

    updateRoute({ ...activeRoute, waypoints: newWaypoints });
  };


  return (
    <div className="p-4 space-y-4 h-full flex flex-col">
      <h2 className="text-2xl font-bold text-cyan-300">Route: {activeRoute.name}</h2>
      
      <div className="flex-grow overflow-y-auto pr-2">
        <ul className="space-y-2">
          {activeRoute.waypoints.map((wp, index) => (
            <li key={wp.id} className="bg-gray-700/50 p-3 rounded-lg flex justify-between items-center group">
              <div className="flex items-center">
                <span className="text-gray-400 font-mono mr-3">{index + 1}</span>
                <div>
                    <p className="font-semibold text-white">{wp.name}</p>
                    <p className="text-sm text-gray-400">
                    {wp.lat.toFixed(4)}, {wp.lon.toFixed(4)}
                    </p>
                </div>
              </div>
              <div className="flex items-center space-x-3 opacity-0 group-hover:opacity-100 transition-opacity">
                <div className="flex flex-col">
                    <button 
                        onClick={() => moveWaypoint(index, 'up')}
                        disabled={index === 0}
                        className="text-gray-400 hover:text-white disabled:opacity-30 disabled:cursor-not-allowed"
                        title="Move up"
                    >
                        <i className="fas fa-chevron-up text-xs"></i>
                    </button>
                    <button 
                        onClick={() => moveWaypoint(index, 'down')}
                        disabled={index === activeRoute.waypoints.length - 1}
                        className="text-gray-400 hover:text-white disabled:opacity-30 disabled:cursor-not-allowed"
                        title="Move down"
                    >
                        <i className="fas fa-chevron-down text-xs"></i>
                    </button>
                </div>
                <button onClick={() => removeWaypoint(wp.id)} className="text-red-400 hover:text-red-300" title="Remove waypoint">
                  <i className="fas fa-trash"></i>
                </button>
              </div>
            </li>
          ))}
        </ul>
      </div>

      <button
        onClick={addWaypoint}
        className="w-full bg-cyan-600 hover:bg-cyan-500 text-white font-bold py-2 px-4 rounded-lg transition-colors"
      >
        <i className="fas fa-plus-circle mr-2"></i>Add Waypoint at Ship
      </button>

      <div className="mt-auto pt-4 border-t border-gray-700">
        <button
          onClick={handleGetAdvice}
          disabled={isLoading || activeRoute.waypoints.length < 2}
          className="w-full bg-indigo-600 hover:bg-indigo-500 text-white font-bold py-2 px-4 rounded-lg transition-colors disabled:bg-gray-500 disabled:cursor-not-allowed flex items-center justify-center"
        >
          {isLoading ? (
            <i className="fas fa-spinner fa-spin mr-2"></i>
          ) : (
            <i className="fas fa-brain mr-2"></i>
          )}
          {isLoading ? 'Getting Advice...' : 'Get AI Route Advice'}
        </button>
        {advice && (
          <div className="mt-4 p-4 bg-gray-800 rounded-lg whitespace-pre-wrap text-sm text-gray-300 max-h-48 overflow-y-auto">
            {advice}
          </div>
        )}
      </div>
    </div>
  );
};

export default RoutePlanner;
