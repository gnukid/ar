
import React from 'react';

interface InstrumentDisplayProps {
  label: string;
  value: string | number;
  unit: string;
  className?: string;
  valueClassName?: string;
}

const InstrumentDisplay: React.FC<InstrumentDisplayProps> = ({ label, value, unit, className = '', valueClassName = '' }) => {
  return (
    <div className={`flex flex-col items-center justify-center p-2 bg-gray-800/50 rounded-lg backdrop-blur-sm ${className}`}>
      <span className="text-xs sm:text-sm text-cyan-300 font-semibold uppercase tracking-wider">{label}</span>
      <div className="flex items-baseline">
        <span className={`text-2xl sm:text-4xl font-mono font-bold text-gray-100 ${valueClassName}`}>{value}</span>
        <span className="text-sm sm:text-base text-gray-400 ml-1">{unit}</span>
      </div>
    </div>
  );
};

export default InstrumentDisplay;
