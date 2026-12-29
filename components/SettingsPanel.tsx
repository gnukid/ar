import React, { useContext } from 'react';
import { NavigationContext } from '../App';
import { Language, OperationMode, UserRole } from '../types';
import PWAInstallButton from './PWAInstallButton';

interface SettingsPanelProps {
  onClose: () => void;
  onOpenLegal?: (tab: 'privacy' | 'terms') => void;
  onOpenFeedback?: () => void;
}

const NumberInput: React.FC<{
  label: string;
  value: number;
  unit: string;
  onChange: (value: number) => void;
  min: number;
  max: number;
  step: number;
}> = ({ label, value, unit, onChange, min, max, step }) => (
  <div className="flex justify-between items-center px-3 py-2.5 bg-slate-50 dark:bg-navy-950/70 border border-slate-200 dark:border-navy-800 rounded-lg">
    <label className="text-xs font-semibold text-slate-800 dark:text-slate-200">{label}</label>
    <div className="flex items-center">
      <input
        type="number"
        value={value}
        onChange={(e) => {
          const parsed = parseFloat(e.target.value);
          if (Number.isFinite(parsed)) onChange(parsed);
        }}
        min={min}
        max={max}
        step={step}
        className="w-20 bg-white dark:bg-navy-900 text-slate-900 dark:text-white text-right font-mono text-xs rounded-md border border-slate-300 dark:border-navy-700 px-2 py-1"
      />
      <span className="ml-2 text-xs text-slate-600 dark:text-slate-400 font-mono">{unit}</span>
    </div>
  </div>
);

const Toggle: React.FC<{
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}> = ({ label, checked, onChange }) => (
  <div className="flex justify-between items-center px-3 py-2.5 bg-slate-50 dark:bg-navy-950/70 border border-slate-200 dark:border-navy-800 rounded-lg">
    <label className="text-xs font-semibold text-slate-800 dark:text-slate-200">{label}</label>
    <button
      type="button"
      onClick={() => onChange(!checked)}
      className={`relative inline-flex items-center h-6 rounded-full w-11 transition-colors ${
        checked ? 'bg-cyan-600' : 'bg-slate-300 dark:bg-navy-700'
      }`}
    >
      <span
        className={`inline-block w-4 h-4 transform bg-white rounded-full shadow-sm transition-transform ${
          checked ? 'translate-x-6' : 'translate-x-1'
        }`}
      />
    </button>
  </div>
);

const SettingsPanel: React.FC<SettingsPanelProps> = ({
  onClose,
  onOpenLegal,
  onOpenFeedback,
}) => {
  const navData = useContext(NavigationContext);
  if (!navData) return null;

  const {
    operationMode,
    setOperationMode,
    userRole,
    setUserRole,
    language,
    setLanguage,
    themeMode,
    setThemeMode,
    gpsSource,
    setGpsSource,
    visualOptions,
    setVisualOptions,
    alarmSettings,
    setAlarmSettings,
    openOnboarding,
  } = navData;

  const isEs = language === 'es';

  return (
    <div
      onClick={onClose}
      className="fixed top-12 right-0 bottom-0 left-14 sm:left-16 bg-slate-900/50 dark:bg-navy-950/80 backdrop-blur-sm flex items-center justify-center z-50 p-2 sm:p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-white dark:bg-navy-900 border border-slate-200 dark:border-navy-700 rounded-xl shadow-2xl w-full max-w-lg max-h-full overflow-hidden flex flex-col text-slate-900 dark:text-slate-100"
      >
        <header className="flex justify-between items-center p-3.5 sm:p-4 border-b border-slate-200 dark:border-navy-800 shrink-0">
          <h2 className="text-sm sm:text-lg font-bold text-cyan-700 dark:text-cyan-300 truncate">
            <i className="fas fa-cog mr-2"></i>
            {isEs ? 'Configuración de Campo' : 'Field & Navigation Settings'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white text-2xl leading-none shrink-0"
          >
            &times;
          </button>
        </header>

        <div className="p-3.5 sm:p-4 space-y-4 sm:space-y-5 flex-1 min-h-0 overflow-y-auto">
          {/* Display Mode (Light / Dark) */}
          <div className="space-y-2">
            <h3 className="text-xs font-bold uppercase tracking-wider text-cyan-700 dark:text-cyan-300">
              {isEs ? 'Modo de Pantalla' : 'Display Mode'}
            </h3>
            <div className="flex items-center justify-between gap-3 px-3 py-2.5 bg-slate-50 dark:bg-navy-950/70 border border-slate-200 dark:border-navy-800 rounded-lg">
              <div>
                <p className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                  {themeMode === 'light'
                    ? isEs
                      ? 'Fondo Blanco — Lectura Diurna'
                      : 'White Background — Daylight'
                    : isEs
                      ? 'Fondo Azul Profundo — Nocturno'
                      : 'Deep Blue Background — Night'}
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  {isEs
                    ? 'Alterna entre visualización Light y Dark en toda la app.'
                    : 'Switch between Light and Dark readability across the app.'}
                </p>
              </div>
              <div className="flex items-center bg-slate-200/80 dark:bg-navy-900 border border-slate-300 dark:border-navy-700 rounded-md p-0.5 text-xs shrink-0">
                <button
                  type="button"
                  onClick={() => setThemeMode('light')}
                  className={`px-2.5 py-1 rounded font-semibold transition-colors flex items-center gap-1.5 ${
                    themeMode === 'light'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <i className="fas fa-sun text-amber-500"></i>
                  <span>Light</span>
                </button>
                <button
                  type="button"
                  onClick={() => setThemeMode('dark')}
                  className={`px-2.5 py-1 rounded font-semibold transition-colors flex items-center gap-1.5 ${
                    themeMode === 'dark'
                      ? 'bg-navy-800 text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <i className="fas fa-moon text-cyan-500 dark:text-cyan-300"></i>
                  <span>Dark</span>
                </button>
              </div>
            </div>
          </div>

          {/* Expedition Profile */}
          <div className="space-y-2.5">
            <h3 className="text-xs font-bold uppercase tracking-wider text-cyan-700 dark:text-cyan-300">
              {isEs ? 'Perfil de Operación' : 'Expedition Profile'}
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
              <label className="bg-slate-50 dark:bg-navy-950/70 border border-slate-200 dark:border-navy-800 rounded-lg p-2.5">
                <span className="block text-[11px] text-slate-600 dark:text-slate-400 mb-1">
                  {isEs ? 'Modo' : 'Mode'}
                </span>
                <select
                  value={operationMode}
                  onChange={(e) => setOperationMode(e.target.value as OperationMode)}
                  className="w-full bg-white dark:bg-navy-900 border border-slate-300 dark:border-navy-700 rounded px-2 py-1 text-slate-900 dark:text-white"
                >
                  <option value="marine">{isEs ? 'Marino (Embarcación)' : 'Marine Vessel'}</option>
                  <option value="land">{isEs ? 'Terrestre (Vehículo)' : 'Land Vehicle'}</option>
                </select>
              </label>
              <label className="bg-slate-50 dark:bg-navy-950/70 border border-slate-200 dark:border-navy-800 rounded-lg p-2.5">
                <span className="block text-[11px] text-slate-600 dark:text-slate-400 mb-1">
                  {isEs ? 'Rol' : 'Role'}
                </span>
                <select
                  value={userRole}
                  onChange={(e) => setUserRole(e.target.value as UserRole)}
                  className="w-full bg-white dark:bg-navy-900 border border-slate-300 dark:border-navy-700 rounded px-2 py-1 text-slate-900 dark:text-white"
                >
                  <option value="captain">{isEs ? 'Capitán / Conductor' : 'Captain / Driver'}</option>
                  <option value="crew">{isEs ? 'Tripulación / Guía' : 'Crew / Guide'}</option>
                  <option value="observer">{isEs ? 'Observador Ciencia Ciudadana' : 'Citizen Science Observer'}</option>
                </select>
              </label>
              <label className="bg-slate-50 dark:bg-navy-950/70 border border-slate-200 dark:border-navy-800 rounded-lg p-2.5">
                <span className="block text-[11px] text-slate-600 dark:text-slate-400 mb-1">
                  {isEs ? 'Idioma' : 'Language'}
                </span>
                <select
                  value={language}
                  onChange={(e) => setLanguage(e.target.value as Language)}
                  className="w-full bg-white dark:bg-navy-900 border border-slate-300 dark:border-navy-700 rounded px-2 py-1 text-slate-900 dark:text-white"
                >
                  <option value="en">English</option>
                  <option value="es">Español (Baja Sur)</option>
                </select>
              </label>
              <label className="bg-slate-50 dark:bg-navy-950/70 border border-slate-200 dark:border-navy-800 rounded-lg p-2.5">
                <span className="block text-[11px] text-slate-600 dark:text-slate-400 mb-1">GPS Source</span>
                <select
                  value={gpsSource}
                  onChange={(e) => setGpsSource(e.target.value as 'live' | 'simulation')}
                  className="w-full bg-white dark:bg-navy-900 border border-slate-300 dark:border-navy-700 rounded px-2 py-1 text-slate-900 dark:text-white"
                >
                  <option value="live">{isEs ? 'GPS Real del Dispositivo' : 'Live Device GPS'}</option>
                  <option value="simulation">{isEs ? 'Simulación Baja Sur' : 'Demo Simulation'}</option>
                </select>
              </label>
            </div>
          </div>

          {/* Map & Field Layers */}
          <div className="space-y-2">
            <h3 className="text-xs font-bold uppercase tracking-wider text-cyan-700 dark:text-cyan-300">
              {isEs ? 'Capas del Mapa y Carta' : 'Map & Field Layers'}
            </h3>
            <Toggle
              label={isEs ? 'Mostrar Google Maps' : 'Show Google Maps'}
              checked={visualOptions.showMaps}
              onChange={(c) => setVisualOptions((v) => ({ ...v, showMaps: c }))}
            />
            <Toggle
              label={isEs ? 'Mostrar Avistamientos Flora/Fauna' : 'Show Flora & Fauna Sightings'}
              checked={visualOptions.showSightings}
              onChange={(c) => setVisualOptions((v) => ({ ...v, showSightings: c }))}
            />
            <Toggle
              label={isEs ? 'Mostrar Áreas Protegidas CONANP' : 'Show CONANP Protected Areas'}
              checked={visualOptions.showProtectedAreas}
              onChange={(c) => setVisualOptions((v) => ({ ...v, showProtectedAreas: c }))}
            />
            <Toggle
              label={isEs ? 'Mostrar Track GPS Grabado' : 'Show GPS Breadcrumb Track'}
              checked={visualOptions.showTrack}
              onChange={(c) => setVisualOptions((v) => ({ ...v, showTrack: c }))}
            />
            <Toggle
              label={isEs ? 'Mostrar Transectos Científicos' : 'Show Survey Transects'}
              checked={visualOptions.showTransects}
              onChange={(c) => setVisualOptions((v) => ({ ...v, showTransects: c }))}
            />
            <Toggle
              label={isEs ? 'Capa de Viento / Clima' : 'Show Weather Wind Overlay'}
              checked={visualOptions.showWeatherOverlay}
              onChange={(c) => setVisualOptions((v) => ({ ...v, showWeatherOverlay: c }))}
            />
            <Toggle
              label={isEs ? 'Cuadrícula y Batimetría Offline' : 'Offline Chart Grid & Contours'}
              checked={visualOptions.showGrid}
              onChange={(c) =>
                setVisualOptions((v) => ({
                  ...v,
                  showGrid: c,
                  showDepthContours: c,
                }))
              }
            />
          </div>

          {/* Safety Alarms */}
          <div className="space-y-2">
            <h3 className="text-xs font-bold uppercase tracking-wider text-cyan-700 dark:text-cyan-300">
              {isEs ? 'Umbrales de Alerta' : 'Safety & Geofence Alarms'}
            </h3>
            <Toggle
              label={isEs ? 'Alertas al entrar a Áreas Protegidas (ANP)' : 'CONANP Protected Area Entry Alerts'}
              checked={alarmSettings.geofenceAlertsEnabled}
              onChange={(c) => setAlarmSettings((as) => ({ ...as, geofenceAlertsEnabled: c }))}
            />
            <NumberInput
              label="CPA Threshold (Marine)"
              value={alarmSettings.cpaThresholdNm}
              onChange={(val) => setAlarmSettings((as) => ({ ...as, cpaThresholdNm: val }))}
              unit="NM"
              min={0.1}
              max={5}
              step={0.1}
            />
            <NumberInput
              label="TCPA Threshold (Marine)"
              value={alarmSettings.tcpaThresholdMin}
              onChange={(val) => setAlarmSettings((as) => ({ ...as, tcpaThresholdMin: val }))}
              unit="min"
              min={1}
              max={30}
              step={1}
            />
            <NumberInput
              label="Shallow Depth Alert"
              value={alarmSettings.minDepthMeters}
              onChange={(val) => setAlarmSettings((as) => ({ ...as, minDepthMeters: val }))}
              unit="m"
              min={1}
              max={20}
              step={0.5}
            />
          </div>

          {/* Install & Onboarding */}
          <div className="pt-2 border-t border-slate-200 dark:border-navy-800 flex flex-wrap items-center justify-between gap-2">
            <PWAInstallButton
              label={isEs ? 'Instalar App' : 'Install App'}
              iosLabel={isEs ? 'Instalar en iOS' : 'Install on iOS'}
            />
            <button
              type="button"
              onClick={() => {
                onClose();
                openOnboarding();
              }}
              className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-navy-800 dark:hover:bg-navy-700 border border-slate-300 dark:border-navy-700 text-xs font-semibold text-slate-800 dark:text-slate-200"
            >
              <i className="fas fa-magic mr-1.5 text-cyan-600 dark:text-cyan-400"></i>
              {isEs ? 'Asistente de Inicio' : 'Re-run Quick Setup'}
            </button>
          </div>

          {/* Support, Feedback & Legal */}
          <div className="pt-3 border-t border-slate-200 dark:border-navy-800 space-y-2.5">
            <h3 className="text-xs font-bold uppercase tracking-wider text-cyan-700 dark:text-cyan-300">
              {isEs ? 'Soporte y Documentación Legal' : 'Support, Feedback & Legal'}
            </h3>
            <div className="flex flex-wrap gap-2">
              {onOpenFeedback && (
                <button
                  type="button"
                  onClick={onOpenFeedback}
                  className="px-3 py-1.5 rounded-lg bg-cyan-50 hover:bg-cyan-100 dark:bg-cyan-600/20 dark:hover:bg-cyan-600/30 border border-cyan-300 dark:border-cyan-500/50 text-xs font-semibold text-cyan-800 dark:text-cyan-200"
                >
                  <i className="fas fa-comment-dots mr-1.5"></i>
                  {isEs ? 'Enviar Comentarios / Reportar Error' : 'Feedback / Report Issue'}
                </button>
              )}
              {onOpenLegal && (
                <>
                  <button
                    type="button"
                    onClick={() => onOpenLegal('privacy')}
                    className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-navy-800 dark:hover:bg-navy-700 border border-slate-300 dark:border-navy-700 text-xs font-semibold text-slate-800 dark:text-slate-200"
                  >
                    <i className="fas fa-user-shield mr-1.5 text-cyan-600 dark:text-cyan-400"></i>
                    {isEs ? 'Política de Privacidad' : 'Privacy Policy'}
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenLegal('terms')}
                    className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-navy-800 dark:hover:bg-navy-700 border border-slate-300 dark:border-navy-700 text-xs font-semibold text-slate-800 dark:text-slate-200"
                  >
                    <i className="fas fa-file-contract mr-1.5 text-cyan-600 dark:text-cyan-400"></i>
                    {isEs ? 'Términos de Servicio' : 'Terms of Service'}
                  </button>
                </>
              )}
            </div>
            <div className="flex items-center justify-between pt-1 text-[11px] text-slate-500 dark:text-slate-400">
              <img
                src="/assets/aistudio/Ooto_Wavelt_Logo-removebg-youtube_b7c44a62.png"
                alt="Ooto"
                className="h-4 w-auto object-contain brightness-0 dark:invert opacity-80"
              />
              <span>ootoout@gmail.com</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default SettingsPanel;