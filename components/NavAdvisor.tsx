import React, { useContext } from 'react';
import { NavigationContext } from '../App';

const NavAdvisor: React.FC = () => {
  const navData = useContext(NavigationContext);
  if (!navData) return null;

  const { navAdvice, refreshNavAdvice, isAdviceLoading, operationMode, language } = navData;
  const isEs = language === 'es';
  const isLand = operationMode === 'land';

  let adviceColor = 'text-cyan-200';
  const lower = navAdvice.toLowerCase();
  if (lower.includes('risk') || lower.includes('warning') || lower.includes('caution') || lower.includes('alerta')) {
    adviceColor = 'text-amber-300';
  }
  if (lower.includes('collision') || lower.includes('colisión')) {
    adviceColor = 'text-red-400';
  }

  return (
    <div className="bg-gray-950/70 border border-gray-800 rounded-lg p-3">
      <div className="flex justify-between items-center mb-1.5">
        <h3 className="text-xs font-bold uppercase tracking-wider text-cyan-300">
          <i className="fas fa-brain mr-1.5"></i>
          {isLand
            ? isEs
              ? 'Copiloto IA de Campo'
              : 'AI Field Co-Driver'
            : isEs
              ? 'Asistente IA de Puente'
              : 'AI Bridge Mate'}
        </h3>
        <button
          type="button"
          onClick={() => void refreshNavAdvice()}
          disabled={isAdviceLoading}
          className="text-gray-400 hover:text-white disabled:opacity-40 text-xs"
          title="Refresh advice"
        >
          <i className={`fas fa-sync ${isAdviceLoading ? 'fa-spin' : ''}`}></i>
        </button>
      </div>
      <p className={`text-xs leading-relaxed ${adviceColor} min-h-[32px]`}>
        {isAdviceLoading
          ? isEs
            ? 'Analizando condiciones...'
            : 'Analyzing conditions...'
          : navAdvice}
      </p>
    </div>
  );
};

export default NavAdvisor;
