import React, { useContext } from 'react';
import { NavigationContext } from '../App';

const NavAdvisor: React.FC = () => {
  const navData = useContext(NavigationContext);
  if (!navData) return null;

  const { navAdvice, refreshNavAdvice, isAdviceLoading, operationMode, language } = navData;
  const isEs = language === 'es';
  const isLand = operationMode === 'land';

  let adviceColor = 'text-slate-800 dark:text-cyan-200';
  const lower = navAdvice.toLowerCase();
  if (lower.includes('risk') || lower.includes('warning') || lower.includes('caution') || lower.includes('alerta')) {
    adviceColor = 'text-amber-800 dark:text-amber-300';
  }
  if (lower.includes('collision') || lower.includes('colisión')) {
    adviceColor = 'text-red-700 dark:text-red-400';
  }

  return (
    <div className="bg-white dark:bg-navy-950/80 border border-slate-200 dark:border-navy-700 rounded-lg p-3 shadow-xs dark:shadow-none transition-colors">
      <div className="flex justify-between items-center mb-1.5">
        <h3 className="text-xs font-bold uppercase tracking-wider text-cyan-700 dark:text-cyan-300">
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
          className="text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white disabled:opacity-40 text-xs transition-colors"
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
