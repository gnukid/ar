import React, { useContext, useState } from 'react';
import { NavigationContext } from '../App';
import { GpsSourceMode, Language, OperationMode, UserRole } from '../types';

interface OnboardingModalProps {
  onClose: () => void;
  onOpenLegal?: (tab: 'privacy' | 'terms') => void;
}

const CREW_DEFAULTS_KEY = 'auranav_citizen_science_crew_defaults';
const OOTO_LOGO_SRC = '/assets/aistudio/Ooto_Wavelt_Logo-removebg-youtube_b7c44a62.png';

const OnboardingModal: React.FC<OnboardingModalProps> = ({ onClose, onOpenLegal }) => {
  const nav = useContext(NavigationContext);
  if (!nav) return null;

  const {
    operationMode,
    setOperationMode,
    userRole,
    setUserRole,
    language,
    setLanguage,
    gpsSource,
    setGpsSource,
  } = nav;

  const [observerName, setObserverName] = useState<string>(() => {
    try {
      const raw = localStorage.getItem(CREW_DEFAULTS_KEY);
      return raw ? JSON.parse(raw).observerName || '' : '';
    } catch {
      return '';
    }
  });
  const [unitName, setUnitName] = useState<string>(() => {
    try {
      const raw = localStorage.getItem(CREW_DEFAULTS_KEY);
      return raw ? JSON.parse(raw).boatName || '' : '';
    } catch {
      return '';
    }
  });

  const isEs = language === 'es';

  const handleFinish = (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const existingRaw = localStorage.getItem(CREW_DEFAULTS_KEY);
      const existing = existingRaw ? JSON.parse(existingRaw) : {};
      localStorage.setItem(
        CREW_DEFAULTS_KEY,
        JSON.stringify({
          ...existing,
          observerName: observerName.trim(),
          boatName: unitName.trim(),
        })
      );
    } catch {
      // ignore storage errors
    }
    onClose();
  };

  return (
    <div className="fixed top-12 right-0 bottom-0 left-14 sm:left-16 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4">
      <form
        onSubmit={handleFinish}
        className="max-w-lg w-full max-h-full bg-gray-900 border border-gray-700 rounded-xl shadow-2xl overflow-hidden flex flex-col"
      >
        <div className="px-4 sm:px-5 py-3.5 sm:py-4 bg-gray-950 border-b border-gray-800 flex items-start justify-between gap-2 shrink-0">
          <div className="min-w-0">
            <div className="flex items-center gap-2 mb-1.5 flex-wrap">
              <img
                src={OOTO_LOGO_SRC}
                alt="Ooto Logo"
                className="h-5 sm:h-6 w-auto object-contain brightness-0 invert"
              />
              <span className="text-[10px] sm:text-[11px] font-mono uppercase tracking-wider text-cyan-400 border-l border-gray-800 pl-2">
                AuraNav · Baja California Sur
              </span>
            </div>
            <h2 className="text-base sm:text-lg font-bold text-white mt-0.5">
              {isEs ? 'Configuración Rápida de Expedición' : 'Quick Field Expedition Setup'}
            </h2>
            <p className="text-xs text-gray-400 mt-1">
              {isEs
                ? 'Navegación marina y terrestre + registro sin conexión de Flora y Fauna.'
                : 'Marine & overland navigation + offline-ready Citizen Science Flora & Fauna logging.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-xs text-gray-400 hover:text-white underline shrink-0"
          >
            {isEs ? 'Omitir' : 'Skip'}
          </button>
        </div>

        <div className="p-4 sm:p-5 space-y-3.5 sm:space-y-4 flex-1 min-h-0 overflow-y-auto">
          {/* Language */}
          <div>
            <label className="block text-xs font-semibold text-gray-300 mb-1.5">
              Language / Idioma
            </label>
            <div className="grid grid-cols-2 gap-2">
              {(['en', 'es'] as Language[]).map((lang) => (
                <button
                  key={lang}
                  type="button"
                  onClick={() => setLanguage(lang)}
                  className={`py-2 px-3 rounded-lg border text-xs font-semibold transition-colors ${
                    language === lang
                      ? 'bg-cyan-600/20 border-cyan-400 text-white'
                      : 'bg-gray-950 border-gray-800 text-gray-400 hover:text-gray-200'
                  }`}
                >
                  {lang === 'en' ? 'English' : 'Español (MX)'}
                </button>
              ))}
            </div>
          </div>

          {/* Operation Mode */}
          <div>
            <label className="block text-xs font-semibold text-gray-300 mb-1.5">
              {isEs ? 'Modo de Operación' : 'Operation Mode'}
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {(
                [
                  ['marine', 'fa-ship', isEs ? 'Marino (Embarcación)' : 'Marine Vessel', isEs ? 'Nudos, MN, Profundidad, AIS' : 'Knots, NM, Depth, AIS'],
                  ['land', 'fa-truck-pickup', isEs ? 'Terrestre (Vehículo)' : 'Land Vehicle', isEs ? 'km/h, km, Elevación, Terreno' : 'km/h, km, Elevation, Terrain'],
                ] as Array<[OperationMode, string, string, string]>
              ).map(([mode, icon, label, sub]) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setOperationMode(mode)}
                  className={`p-3 rounded-lg border text-left transition-colors ${
                    operationMode === mode
                      ? 'bg-cyan-600/20 border-cyan-400 text-white'
                      : 'bg-gray-950 border-gray-800 text-gray-400 hover:text-gray-200'
                  }`}
                >
                  <p className="text-xs font-bold flex items-center gap-1.5">
                    <i className={`fas ${icon} text-cyan-400`}></i>
                    {label}
                  </p>
                  <p className="text-[11px] text-gray-400 mt-0.5">{sub}</p>
                </button>
              ))}
            </div>
          </div>

          {/* Team Role */}
          <div>
            <label className="block text-xs font-semibold text-gray-300 mb-1.5">
              {isEs ? 'Tu Rol en la Expedición' : 'Your Expedition Role'}
            </label>
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  ['captain', isEs ? 'Capitán / Conductor' : 'Captain / Driver'],
                  ['crew', isEs ? 'Tripulación / Guía' : 'Crew / Guide'],
                  ['observer', isEs ? 'Observador' : 'Observer'],
                ] as Array<[UserRole, string]>
              ).map(([role, label]) => (
                <button
                  key={role}
                  type="button"
                  onClick={() => setUserRole(role)}
                  className={`py-2 px-2 rounded-lg border text-xs font-semibold transition-colors ${
                    userRole === role
                      ? 'bg-cyan-600/20 border-cyan-400 text-white'
                      : 'bg-gray-950 border-gray-800 text-gray-400 hover:text-gray-200'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {/* GPS Source */}
          <div>
            <label className="block text-xs font-semibold text-gray-300 mb-1.5">
              {isEs ? 'Fuente GPS' : 'GPS Positioning Source'}
            </label>
            <div className="grid grid-cols-2 gap-2">
              {(
                [
                  ['simulation', isEs ? 'Simulación Baja Sur' : 'Baja Sur Demo Sim'],
                  ['live', isEs ? 'GPS Real del Dispositivo' : 'Live Device GPS'],
                ] as Array<[GpsSourceMode, string]>
              ).map(([src, label]) => (
                <button
                  key={src}
                  type="button"
                  onClick={() => setGpsSource(src)}
                  className={`py-2 px-3 rounded-lg border text-xs font-semibold transition-colors ${
                    gpsSource === src
                      ? 'bg-emerald-600/20 border-emerald-400 text-white'
                      : 'bg-gray-950 border-gray-800 text-gray-400 hover:text-gray-200'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {/* Optional Crew Defaults */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
            <div>
              <label className="block text-[11px] font-semibold text-gray-400 mb-1">
                {isEs ? 'Tu Nombre (Opcional)' : 'Observer Name (Optional)'}
              </label>
              <input
                type="text"
                value={observerName}
                onChange={(e) => setObserverName(e.target.value)}
                placeholder={isEs ? 'Ej. Dra. Elena' : 'e.g. Dr. Ben Carter'}
                className="w-full bg-gray-950 border border-gray-700 rounded-md px-2.5 py-1.5 text-xs text-white"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-gray-400 mb-1">
                {operationMode === 'land'
                  ? isEs
                    ? 'Vehículo (Opcional)'
                    : 'Vehicle Name (Optional)'
                  : isEs
                    ? 'Embarcación (Opcional)'
                    : 'Vessel Name (Optional)'}
              </label>
              <input
                type="text"
                value={unitName}
                onChange={(e) => setUnitName(e.target.value)}
                placeholder={operationMode === 'land' ? 'Baja 4x4 #1' : 'R/V Mar de Cortés'}
                className="w-full bg-gray-950 border border-gray-700 rounded-md px-2.5 py-1.5 text-xs text-white"
              />
            </div>
          </div>
        </div>

        <div className="px-5 py-3.5 bg-gray-950 border-t border-gray-800 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-3 text-[11px] text-gray-400">
            {onOpenLegal && (
              <>
                <button
                  type="button"
                  onClick={() => onOpenLegal('privacy')}
                  className="hover:text-cyan-300 underline"
                >
                  {isEs ? 'Privacidad' : 'Privacy'}
                </button>
                <button
                  type="button"
                  onClick={() => onOpenLegal('terms')}
                  className="hover:text-cyan-300 underline"
                >
                  {isEs ? 'Términos' : 'Terms'}
                </button>
              </>
            )}
          </div>
          <button
            type="submit"
            className="px-5 py-2.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-xs sm:text-sm font-bold text-white"
          >
            {isEs ? 'Iniciar Sesión de Campo' : 'Launch Field Workspace'}
            <i className="fas fa-arrow-right ml-2"></i>
          </button>
        </div>
      </form>
    </div>
  );
};

export default OnboardingModal;
