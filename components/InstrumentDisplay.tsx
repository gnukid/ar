import React from 'react';

interface InstrumentDisplayProps {
  label: string;
  value: string | number;
  unit: string;
  className?: string;
  valueClassName?: string;
}

const InstrumentDisplay: React.FC<InstrumentDisplayProps> = ({
  label,
  value,
  unit,
  className = '',
  valueClassName = '',
}) => {
  return (
    <div
      className={`flex flex-col items-center justify-center px-2.5 py-2.5 bg-gray-950/70 border border-gray-800 rounded-lg ${className}`}
    >
      <span className="text-[11px] text-cyan-300 font-semibold uppercase tracking-wider">
        {label}
      </span>
      <div className="flex items-baseline mt-0.5">
        <span
          className={`text-2xl sm:text-3xl font-mono tabular-nums font-bold text-gray-100 ${valueClassName}`}
        >
          {value}
        </span>
        <span className="text-xs sm:text-sm text-gray-400 ml-1 font-mono">{unit}</span>
      </div>
    </div>
  );
};

export default InstrumentDisplay;
