import React, { useContext } from 'react';
import InstrumentDisplay from './InstrumentDisplay';
import { NavigationContext } from '../App';
import { AisTarget } from '../types';
import NavAdvisor from './NavAdvisor';

const AisTargetListItem: React.FC<{ target: AisTarget }> = ({ target }) => (
  <li className="flex justify-between items-center p-2 border-b border-gray-700 hover:bg-gray-700/50 transition-colors">
    <div>
      <p className="font-bold text-white">{target.name}</p>
      <p className="text-sm text-gray-400">SOG: {target.sog.toFixed(1)}kn | COG: {target.cog.toFixed(0)}°</p>
    </div>
    <div className="text-right">
      <p className={`font-semibold ${target.cpa < 1.0 ? 'text-red-400' : 'text-green-400'}`}>
        CPA: {target.cpa.toFixed(1)} NM
      </p>
      <p className="text-sm text-gray-400">TCPA: {target.tcpa.toFixed(0)} min</p>
    </div>
  </li>
);

const DataPanel: React.FC = () => {
  const navData = useContext(NavigationContext);

  if (!navData) return null;

  const { ownShip, aisTargets, weather } = navData;

  return (
    <div className="p-2 md:p-4 space-y-4">
      <div className="grid grid-cols-2 md:grid-cols-4 gap-2 md:gap-4">
        <InstrumentDisplay label="SOG" value={ownShip.sog.toFixed(1)} unit="kn" />
        <InstrumentDisplay label="HDG" value={ownShip.heading.toFixed(0)} unit="°" />
        <InstrumentDisplay label="DEPTH" value={ownShip.depth.toFixed(1)} unit="m" />
        <InstrumentDisplay label="WIND" value={weather.windSpeed.toFixed(0)} unit="kn" />
      </div>

      <NavAdvisor />
      
      <div className="bg-gray-800/70 rounded-lg shadow-lg overflow-hidden backdrop-blur-sm">
        <h2 className="text-lg font-bold p-3 bg-gray-900/50 text-cyan-300">AIS Targets</h2>
        <ul className="h-48 md:h-64 overflow-y-auto">
          {aisTargets.length > 0 ? (
            aisTargets.map(target => <AisTargetListItem key={target.id} target={target} />)
          ) : (
            <li className="p-4 text-center text-gray-500">No AIS targets in range.</li>
          )}
        </ul>
      </div>
    </div>
  );
};

export default DataPanel;
