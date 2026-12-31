import React, { useContext, useRef, useState } from 'react';
import { NavigationContext } from '../App';
import {
  AccessRole,
  CoordFormat,
  DepthElevationUnit,
  DistanceUnit,
  FuelUnit,
  Language,
  OperationMode,
  RegionSelection,
  SpeedUnit,
  TemperatureUnit,
  UserRole,
} from '../types';
import { UNIT_PRESETS } from '../utils/unitFormat';
import { BIOREGIONS, getRegionMeta } from '../data/regionsData';
import {
  ACCESS_ROLE_META,
  ASSIGNABLE_ROLES,
  ROOT_ADMIN_EMAILS,
} from '../services/roleService';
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
    authUser,
    accessRole,
    isRootAdmin,
    roleAssignments,
    isLoadingRoles,
    refreshRoleAssignments,
    assignUserRole,
    revokeUserRole,
    cloudSyncStatus,
    cloudSyncError,
    lastCloudSyncAt,
    signInUser,
    signOutUser,
    syncNowToCloud,
    userProfile,
    setUserProfile,
    unitPreferences,
    setUnitPreferences,
    fieldErgonomics,
    setFieldErgonomics,
    exportLocalBackup,
    importLocalBackup,
    savedTrips,
    localSightings,
    regionSelection,
    setRegionSelection,
    detectedRegion,
    activeRegion,
    jumpSimulationTo,
  } = navData;

  const isEs = language === 'es';
  const detectedRegionMeta = getRegionMeta(detectedRegion);
  const activeRegionMeta = getRegionMeta(activeRegion);
  const [backupFeedback, setBackupFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);
  const backupFileInputRef = useRef<HTMLInputElement | null>(null);

  const [roleEmailInput, setRoleEmailInput] = useState('');
  const [roleSelectInput, setRoleSelectInput] = useState<AccessRole>('moderator');
  const [roleLabelInput, setRoleLabelInput] = useState('');
  const [roleSaving, setRoleSaving] = useState(false);
  const [roleFeedback, setRoleFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  const formatRoleError = (err: unknown): string => {
    const raw = err instanceof Error ? err.message : 'Unable to update role.';
    try {
      const parsed = JSON.parse(raw) as { error?: string };
      if (parsed && typeof parsed.error === 'string') return parsed.error;
    } catch {
      // plain string
    }
    return raw;
  };

  const handleAssignRoleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setRoleFeedback(null);
    setRoleSaving(true);
    try {
      await assignUserRole(roleEmailInput, roleSelectInput, roleLabelInput);
      const roleMeta = ACCESS_ROLE_META[roleSelectInput];
      setRoleFeedback({
        type: 'success',
        message: isEs
          ? `Rol ${roleMeta.labelEs} asignado a ${roleEmailInput.trim().toLowerCase()}.`
          : `Assigned ${roleMeta.labelEn} role to ${roleEmailInput.trim().toLowerCase()}.`,
      });
      setRoleEmailInput('');
      setRoleLabelInput('');
    } catch (err) {
      setRoleFeedback({ type: 'error', message: formatRoleError(err) });
    } finally {
      setRoleSaving(false);
    }
  };

  const handleInlineRoleChange = async (email: string, nextRole: AccessRole, label: string) => {
    setRoleFeedback(null);
    setRoleSaving(true);
    try {
      await assignUserRole(email, nextRole, label);
      const roleMeta = ACCESS_ROLE_META[nextRole];
      setRoleFeedback({
        type: 'success',
        message: isEs
          ? `Rol de ${email} actualizado a ${roleMeta.labelEs}.`
          : `Updated ${email} to ${roleMeta.labelEn}.`,
      });
    } catch (err) {
      setRoleFeedback({ type: 'error', message: formatRoleError(err) });
    } finally {
      setRoleSaving(false);
    }
  };

  const handleRevokeRole = async (email: string) => {
    setRoleFeedback(null);
    setRoleSaving(true);
    try {
      await revokeUserRole(email);
      setRoleFeedback({
        type: 'success',
        message: isEs
          ? `Asignación revocada para ${email} (vuelve a Colaborador).`
          : `Revoked assignment for ${email} (reverts to Contributor).`,
      });
    } catch (err) {
      setRoleFeedback({ type: 'error', message: formatRoleError(err) });
    } finally {
      setRoleSaving(false);
    }
  };

  const handleDownloadBackup = () => {
    try {
      const json = exportLocalBackup();
      const blob = new Blob([json], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      const stamp = new Date().toISOString().slice(0, 10);
      a.href = url;
      a.download = `auranav-backup-${stamp}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      setBackupFeedback({
        type: 'success',
        message: isEs
          ? 'Respaldo JSON descargado (perfil, viajes, avistamientos, rutas y alertas).'
          : 'JSON backup downloaded (profile, trips, sightings, route, and alarms).',
      });
    } catch (err) {
      setBackupFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'Failed to export backup.',
      });
    }
  };

  const handleRestoreBackupFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const summary = await importLocalBackup(text);
      setBackupFeedback({
        type: 'success',
        message: isEs
          ? `Respaldo restaurado: ${summary.trips} viajes y ${summary.sightings} avistamientos.`
          : `Backup restored: ${summary.trips} trips and ${summary.sightings} sightings.`,
      });
    } catch (err) {
      setBackupFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'Invalid backup file.',
      });
    } finally {
      if (backupFileInputRef.current) {
        backupFileInputRef.current.value = '';
      }
    }
  };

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
          {/* User Account & Cloud Sync */}
          <div className="space-y-2">
            <h3 className="text-xs font-bold uppercase tracking-wider text-cyan-700 dark:text-cyan-300">
              {isEs ? 'Cuenta de Usuario y Sincronización' : 'User Account & Cloud Sync'}
            </h3>
            {authUser ? (
              <div className="p-3 rounded-lg bg-emerald-50/70 dark:bg-emerald-950/35 border border-emerald-300 dark:border-emerald-500/40 space-y-2.5 text-xs">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-bold text-slate-900 dark:text-white truncate">
                      <i className="fas fa-user-check mr-1.5 text-emerald-600 dark:text-emerald-400"></i>
                      {authUser.displayName || authUser.email}
                    </p>
                    {authUser.email && (
                      <p className="text-[11px] text-slate-600 dark:text-slate-400 truncate">
                        {authUser.email}
                      </p>
                    )}
                    <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded border text-[10px] font-bold uppercase tracking-wide ${ACCESS_ROLE_META[accessRole].badgeClass}`}
                      >
                        <i className="fas fa-shield-alt mr-1"></i>
                        {isEs ? ACCESS_ROLE_META[accessRole].labelEs : ACCESS_ROLE_META[accessRole].labelEn}
                        {isRootAdmin ? (isEs ? ' · Principal' : ' · Root') : ''}
                      </span>
                      <span className="text-[10px] text-slate-600 dark:text-slate-400">
                        {isEs
                          ? ACCESS_ROLE_META[accessRole].summaryEs
                          : ACCESS_ROLE_META[accessRole].summaryEn}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-600 dark:text-slate-400 mt-1">
                      {savedTrips.length} {isEs ? 'Viajes' : 'Trips'} · {localSightings.length}{' '}
                      {isEs ? 'Avistamientos' : 'Sightings'}
                      {userProfile.lastSessionLabel ? ` · ${userProfile.lastSessionLabel}` : ''}
                      {lastCloudSyncAt
                        ? ` · ${isEs ? 'Guardado' : 'Saved'} ${new Date(lastCloudSyncAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`
                        : ''}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => void syncNowToCloud()}
                      disabled={cloudSyncStatus === 'saving' || cloudSyncStatus === 'loading'}
                      className="px-2.5 py-1.5 rounded-md bg-cyan-600 hover:bg-cyan-500 text-white font-semibold disabled:opacity-50"
                    >
                      <i
                        className={`fas ${
                          cloudSyncStatus === 'saving' || cloudSyncStatus === 'loading'
                            ? 'fa-spinner fa-spin'
                            : 'fa-sync-alt'
                        } mr-1`}
                      ></i>
                      {isEs ? 'Guardar' : 'Sync Now'}
                    </button>
                    <button
                      type="button"
                      onClick={() => void signOutUser()}
                      className="px-2.5 py-1.5 rounded-md bg-white hover:bg-slate-100 dark:bg-navy-800 dark:hover:bg-navy-700 border border-slate-300 dark:border-navy-700 text-slate-700 dark:text-slate-200 font-semibold"
                    >
                      {isEs ? 'Salir' : 'Sign Out'}
                    </button>
                  </div>
                </div>
                {cloudSyncError && (
                  <p className="text-[11px] text-red-700 dark:text-red-300 break-words">
                    {(() => {
                      try {
                        const parsed = JSON.parse(cloudSyncError) as {
                          error?: string;
                          operationType?: string;
                        };
                        if (parsed && typeof parsed.error === 'string') {
                          return `${isEs ? 'Error de sincronización' : 'Cloud sync issue'}: ${parsed.error}`;
                        }
                      } catch {
                        // plain error string
                      }
                      return cloudSyncError;
                    })()}
                  </p>
                )}
              </div>
            ) : (
              <div className="p-3 rounded-lg bg-slate-50 dark:bg-navy-950/70 border border-slate-200 dark:border-navy-800 flex flex-wrap items-center justify-between gap-2.5 text-xs">
                <div className="min-w-0 flex-1">
                  <p className="font-semibold text-slate-900 dark:text-white">
                    {isEs ? 'Guarda tus Viajes y toda tu configuración' : 'Save Trips & reload all app settings'}
                  </p>
                  <p className="text-[11px] text-slate-600 dark:text-slate-400 mt-0.5">
                    {isEs
                      ? 'Inicia sesión con Google para guardar Viajes, perfil de embarcación/vehículo, alertas, combustible y notas en la nube.'
                      : 'Sign in with Google to save Trips, vessel/vehicle profile, alarms, fuel, crew defaults, and field notes across devices.'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void signInUser()}
                  className="px-3 py-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white font-bold shrink-0"
                >
                  <i className="fab fa-google mr-1.5"></i>
                  {isEs ? 'Entrar con Google' : 'Sign in with Google'}
                </button>
              </div>
            )}
          </div>

          {/* Admin Role Management (Visible only to verified Admins) */}
          {authUser && accessRole === 'admin' && (
            <div className="space-y-2.5 p-3 rounded-lg bg-purple-50/60 dark:bg-purple-950/25 border border-purple-200 dark:border-purple-500/40 text-xs">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-xs font-bold uppercase tracking-wider text-purple-800 dark:text-purple-300">
                  <i className="fas fa-user-shield mr-1.5"></i>
                  {isEs ? 'Gestión de Roles (Admin)' : 'Access & Role Management (Admin)'}
                </h3>
                <button
                  type="button"
                  onClick={() => void refreshRoleAssignments()}
                  disabled={isLoadingRoles}
                  className="px-2 py-1 rounded bg-white hover:bg-purple-50 dark:bg-navy-900 dark:hover:bg-navy-800 border border-purple-300 dark:border-purple-500/40 text-[11px] font-semibold text-purple-800 dark:text-purple-200 disabled:opacity-50"
                >
                  <i className={`fas ${isLoadingRoles ? 'fa-spinner fa-spin' : 'fa-sync-alt'} mr-1`}></i>
                  {isEs ? 'Actualizar' : 'Refresh'}
                </button>
              </div>

              <form onSubmit={(e) => void handleAssignRoleSubmit(e)} className="space-y-2">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <input
                    type="email"
                    required
                    value={roleEmailInput}
                    onChange={(e) => setRoleEmailInput(e.target.value)}
                    placeholder={isEs ? 'correo@ejemplo.com' : 'user@example.com'}
                    className="w-full bg-white dark:bg-navy-900 border border-slate-300 dark:border-navy-700 rounded-md px-2.5 py-1.5 text-xs text-slate-900 dark:text-white"
                  />
                  <select
                    value={roleSelectInput}
                    onChange={(e) => setRoleSelectInput(e.target.value as AccessRole)}
                    className="w-full bg-white dark:bg-navy-900 border border-slate-300 dark:border-navy-700 rounded-md px-2 py-1.5 text-xs text-slate-900 dark:text-white"
                  >
                    {ASSIGNABLE_ROLES.map((r) => (
                      <option key={r} value={r}>
                        {isEs ? ACCESS_ROLE_META[r].labelEs : ACCESS_ROLE_META[r].labelEn}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="flex gap-2">
                  <input
                    type="text"
                    maxLength={120}
                    value={roleLabelInput}
                    onChange={(e) => setRoleLabelInput(e.target.value)}
                    placeholder={
                      isEs
                        ? 'Etiqueta opcional (ej. Biólogo CONANP, Tripulación)'
                        : 'Optional note (e.g. CONANP Biologist, Crew)'
                    }
                    className="flex-1 bg-white dark:bg-navy-900 border border-slate-300 dark:border-navy-700 rounded-md px-2.5 py-1.5 text-xs text-slate-900 dark:text-white"
                  />
                  <button
                    type="submit"
                    disabled={roleSaving}
                    className="px-3 py-1.5 rounded-md bg-purple-600 hover:bg-purple-500 text-white font-semibold shrink-0 disabled:opacity-50"
                  >
                    {isEs ? 'Asignar Rol' : 'Assign Role'}
                  </button>
                </div>
              </form>

              {roleFeedback && (
                <p
                  className={`text-[11px] font-medium ${
                    roleFeedback.type === 'success'
                      ? 'text-emerald-700 dark:text-emerald-300'
                      : 'text-red-700 dark:text-red-300'
                  }`}
                >
                  {roleFeedback.message}
                </p>
              )}

              {/* Protected Root Admins */}
              <div className="space-y-1 pt-1 border-t border-purple-200/80 dark:border-purple-500/30">
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  {isEs ? 'Administradores Principales (Protegidos)' : 'Root Admins (Protected)'}
                </p>
                {ROOT_ADMIN_EMAILS.map((adminEmail) => (
                  <div
                    key={adminEmail}
                    className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded bg-white/80 dark:bg-navy-900/70 border border-purple-200/80 dark:border-purple-500/30"
                  >
                    <span className="font-mono text-[11px] text-slate-800 dark:text-slate-200 truncate">
                      {adminEmail}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded border text-[10px] font-bold uppercase ${ACCESS_ROLE_META.admin.badgeClass}`}
                    >
                      {isEs ? 'Admin · Principal' : 'Admin · Root'}
                    </span>
                  </div>
                ))}
              </div>

              {/* Assigned Users List */}
              <div className="space-y-1 pt-1 border-t border-purple-200/80 dark:border-purple-500/30">
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  {isEs
                    ? `Roles Asignados (${roleAssignments.length})`
                    : `Assigned User Roles (${roleAssignments.length})`}
                </p>
                {roleAssignments.length === 0 ? (
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 italic py-1">
                    {isEs
                      ? 'Aún no hay roles asignados manualmente. Los usuarios verificados comienzan como Colaborador.'
                      : 'No custom role assignments yet. Verified sign-ins default to Contributor.'}
                  </p>
                ) : (
                  <div className="space-y-1.5 max-h-48 overflow-y-auto pr-0.5">
                    {roleAssignments.map((rec) => {
                      const isSelf =
                        authUser.email?.trim().toLowerCase() === rec.email.trim().toLowerCase();
                      return (
                        <div
                          key={rec.email}
                          className="flex flex-wrap items-center justify-between gap-2 px-2.5 py-1.5 rounded bg-white dark:bg-navy-900 border border-slate-200 dark:border-navy-700"
                        >
                          <div className="min-w-0 flex-1">
                            <p className="font-mono text-[11px] font-semibold text-slate-900 dark:text-white truncate">
                              {rec.email}
                            </p>
                            {rec.label && (
                              <p className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                                {rec.label}
                              </p>
                            )}
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <select
                              value={rec.role}
                              disabled={roleSaving || isSelf}
                              onChange={(e) =>
                                void handleInlineRoleChange(
                                  rec.email,
                                  e.target.value as AccessRole,
                                  rec.label
                                )
                              }
                              className="bg-slate-50 dark:bg-navy-950 border border-slate-300 dark:border-navy-700 rounded px-1.5 py-1 text-[11px] text-slate-900 dark:text-white disabled:opacity-50"
                            >
                              {ASSIGNABLE_ROLES.map((r) => (
                                <option key={r} value={r}>
                                  {isEs ? ACCESS_ROLE_META[r].labelEs : ACCESS_ROLE_META[r].labelEn}
                                </option>
                              ))}
                            </select>
                            <button
                              type="button"
                              disabled={roleSaving || isSelf}
                              onClick={() => void handleRevokeRole(rec.email)}
                              title={isEs ? 'Revocar rol' : 'Revoke role'}
                              className="px-2 py-1 rounded bg-red-50 hover:bg-red-100 dark:bg-red-950/40 dark:hover:bg-red-900/50 border border-red-200 dark:border-red-500/40 text-red-700 dark:text-red-300 text-[11px] font-semibold disabled:opacity-40"
                            >
                              <i className="fas fa-trash-alt"></i>
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}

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

            {/* Bioregion & Species Identification Catalog */}
            <div className="bg-slate-50 dark:bg-navy-950/70 border border-slate-200 dark:border-navy-800 rounded-lg p-3 space-y-2 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                  <i className="fas fa-globe-americas text-cyan-600 dark:text-cyan-400"></i>
                  {isEs
                    ? 'Bioregión de Identificación de Especies'
                    : 'Species Identification Bioregion'}
                </span>
                <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-cyan-50 dark:bg-cyan-950/60 border border-cyan-200 dark:border-cyan-500/30 text-cyan-800 dark:text-cyan-300">
                  {regionSelection === 'auto'
                    ? isEs
                      ? `Auto: ${detectedRegionMeta.shortNameEs}`
                      : `Auto: ${detectedRegionMeta.shortNameEn}`
                    : isEs
                      ? activeRegionMeta.shortNameEs
                      : activeRegionMeta.shortNameEn}
                </span>
              </div>
              <select
                value={regionSelection}
                onChange={(e) => setRegionSelection(e.target.value as RegionSelection)}
                className="w-full bg-white dark:bg-navy-900 border border-slate-300 dark:border-navy-700 rounded px-2.5 py-1.5 text-slate-900 dark:text-white"
              >
                <option value="auto">
                  {isEs
                    ? `Auto-detectar por GPS (${detectedRegionMeta.shortNameEs})`
                    : `Auto-Detect from GPS (${detectedRegionMeta.shortNameEn})`}
                </option>
                {BIOREGIONS.map((reg) => (
                  <option key={reg.id} value={reg.id}>
                    {isEs ? reg.nameEs : reg.nameEn}
                  </option>
                ))}
              </select>
              <p className="text-[11px] text-slate-600 dark:text-slate-400 leading-snug">
                {isEs ? activeRegionMeta.subtitleEs : activeRegionMeta.subtitleEn}
                {' · '}
                <span className="font-medium text-slate-700 dark:text-slate-300">
                  {isEs
                    ? activeRegionMeta.conservationFrameworkEs
                    : activeRegionMeta.conservationFrameworkEn}
                </span>
              </p>
              {gpsSource === 'simulation' && activeRegion !== 'global' && (
                <button
                  type="button"
                  onClick={() =>
                    jumpSimulationTo(
                      activeRegionMeta.defaultCenter.lat,
                      activeRegionMeta.defaultCenter.lon
                    )
                  }
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-white hover:bg-cyan-50 dark:bg-navy-900 dark:hover:bg-cyan-950/50 border border-slate-300 dark:border-navy-700 text-[11px] font-semibold text-cyan-700 dark:text-cyan-300 transition-colors"
                >
                  <i className="fas fa-crosshairs"></i>
                  {isEs
                    ? `Mover simulación a ${activeRegionMeta.shortNameEs}`
                    : `Center Demo Map on ${activeRegionMeta.shortNameEn}`}
                </button>
              )}
            </div>
          </div>

          {/* Granular Measurement Units & Coordinate Format */}
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-cyan-700 dark:text-cyan-300">
                {isEs ? 'Unidades de Medida y Coordenadas' : 'Measurement Units & Coordinates'}
              </h3>
              <div className="flex flex-wrap items-center gap-1">
                {(
                  [
                    ['marine_nautical', isEs ? 'Náutico' : 'Nautical'],
                    ['land_metric', isEs ? 'Métrico' : 'Metric'],
                    ['imperial_us', isEs ? 'Imperial' : 'US Imp.'],
                  ] as const
                ).map(([presetKey, label]) => (
                  <button
                    key={presetKey}
                    type="button"
                    onClick={() => setUnitPreferences(UNIT_PRESETS[presetKey])}
                    className="px-2 py-0.5 rounded bg-slate-100 hover:bg-cyan-50 dark:bg-navy-800 dark:hover:bg-cyan-950/60 border border-slate-300 dark:border-navy-700 text-[10px] font-semibold text-slate-700 dark:text-slate-200 hover:text-cyan-800 dark:hover:text-cyan-300 transition-colors"
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs">
              <label className="bg-slate-50 dark:bg-navy-950/70 border border-slate-200 dark:border-navy-800 rounded-lg p-2">
                <span className="block text-[11px] text-slate-600 dark:text-slate-400 mb-1">
                  {isEs ? 'Velocidad' : 'Speed'}
                </span>
                <select
                  value={unitPreferences.speedUnit}
                  onChange={(e) =>
                    setUnitPreferences({ speedUnit: e.target.value as SpeedUnit })
                  }
                  className="w-full bg-white dark:bg-navy-900 border border-slate-300 dark:border-navy-700 rounded px-2 py-1 text-slate-900 dark:text-white font-mono"
                >
                  <option value="kts">kn (Knots)</option>
                  <option value="kmh">km/h</option>
                  <option value="mph">mph</option>
                </select>
              </label>

              <label className="bg-slate-50 dark:bg-navy-950/70 border border-slate-200 dark:border-navy-800 rounded-lg p-2">
                <span className="block text-[11px] text-slate-600 dark:text-slate-400 mb-1">
                  {isEs ? 'Distancia' : 'Distance'}
                </span>
                <select
                  value={unitPreferences.distanceUnit}
                  onChange={(e) =>
                    setUnitPreferences({ distanceUnit: e.target.value as DistanceUnit })
                  }
                  className="w-full bg-white dark:bg-navy-900 border border-slate-300 dark:border-navy-700 rounded px-2 py-1 text-slate-900 dark:text-white font-mono"
                >
                  <option value="nm">NM</option>
                  <option value="km">km</option>
                  <option value="mi">mi</option>
                </select>
              </label>

              <label className="bg-slate-50 dark:bg-navy-950/70 border border-slate-200 dark:border-navy-800 rounded-lg p-2">
                <span className="block text-[11px] text-slate-600 dark:text-slate-400 mb-1">
                  {isEs ? 'Prof. / Elev.' : 'Depth / Elev'}
                </span>
                <select
                  value={unitPreferences.depthElevationUnit}
                  onChange={(e) =>
                    setUnitPreferences({
                      depthElevationUnit: e.target.value as DepthElevationUnit,
                    })
                  }
                  className="w-full bg-white dark:bg-navy-900 border border-slate-300 dark:border-navy-700 rounded px-2 py-1 text-slate-900 dark:text-white font-mono"
                >
                  <option value="m">m (Meters)</option>
                  <option value="ft">ft (Feet)</option>
                  <option value="fm">fm (Fathoms)</option>
                </select>
              </label>

              <label className="bg-slate-50 dark:bg-navy-950/70 border border-slate-200 dark:border-navy-800 rounded-lg p-2">
                <span className="block text-[11px] text-slate-600 dark:text-slate-400 mb-1">
                  {isEs ? 'Temperatura' : 'Temperature'}
                </span>
                <select
                  value={unitPreferences.temperatureUnit}
                  onChange={(e) =>
                    setUnitPreferences({
                      temperatureUnit: e.target.value as TemperatureUnit,
                    })
                  }
                  className="w-full bg-white dark:bg-navy-900 border border-slate-300 dark:border-navy-700 rounded px-2 py-1 text-slate-900 dark:text-white font-mono"
                >
                  <option value="c">°C</option>
                  <option value="f">°F</option>
                </select>
              </label>

              <label className="bg-slate-50 dark:bg-navy-950/70 border border-slate-200 dark:border-navy-800 rounded-lg p-2">
                <span className="block text-[11px] text-slate-600 dark:text-slate-400 mb-1">
                  {isEs ? 'Combustible' : 'Fuel Volume'}
                </span>
                <select
                  value={unitPreferences.fuelUnit}
                  onChange={(e) =>
                    setUnitPreferences({ fuelUnit: e.target.value as FuelUnit })
                  }
                  className="w-full bg-white dark:bg-navy-900 border border-slate-300 dark:border-navy-700 rounded px-2 py-1 text-slate-900 dark:text-white font-mono"
                >
                  <option value="l">L (Liters)</option>
                  <option value="gal">gal (US Gal)</option>
                </select>
              </label>

              <label className="bg-slate-50 dark:bg-navy-950/70 border border-slate-200 dark:border-navy-800 rounded-lg p-2">
                <span className="block text-[11px] text-slate-600 dark:text-slate-400 mb-1">
                  {isEs ? 'Coordenadas' : 'Coords'}
                </span>
                <select
                  value={unitPreferences.coordFormat}
                  onChange={(e) =>
                    setUnitPreferences({ coordFormat: e.target.value as CoordFormat })
                  }
                  className="w-full bg-white dark:bg-navy-900 border border-slate-300 dark:border-navy-700 rounded px-2 py-1 text-slate-900 dark:text-white font-mono"
                >
                  <option value="dd">DD (24.321°)</option>
                  <option value="ddm">DDM (24°19.3&apos;)</option>
                  <option value="dms">DMS (24°19&apos;17&quot;)</option>
                </select>
              </label>
            </div>
          </div>

          {/* Vessel / Vehicle & Personal Expedition Profile */}
          <div className="space-y-2.5">
            <h3 className="text-xs font-bold uppercase tracking-wider text-cyan-700 dark:text-cyan-300">
              {isEs ? 'Perfil de Embarcación / Vehículo y Seguridad' : 'Vessel / Vehicle & Safety Profile'}
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
              <label className="bg-slate-50 dark:bg-navy-950/70 border border-slate-200 dark:border-navy-800 rounded-lg p-2.5">
                <span className="block text-[11px] text-slate-600 dark:text-slate-400 mb-1">
                  {operationMode === 'land'
                    ? isEs
                      ? 'Nombre del Vehículo'
                      : 'Vehicle Name'
                    : isEs
                      ? 'Nombre de Embarcación'
                      : 'Vessel Name'}
                </span>
                <input
                  type="text"
                  maxLength={120}
                  value={userProfile.vesselName}
                  onChange={(e) =>
                    setUserProfile((p) => ({
                      ...p,
                      vesselName: e.target.value,
                      crewDefaults: { ...p.crewDefaults, boatName: e.target.value },
                    }))
                  }
                  placeholder={operationMode === 'land' ? 'Baja Overland 4x4' : 'M/V Aura Explorer'}
                  className="w-full bg-white dark:bg-navy-900 border border-slate-300 dark:border-navy-700 rounded px-2 py-1 text-slate-900 dark:text-white"
                />
              </label>
              <label className="bg-slate-50 dark:bg-navy-950/70 border border-slate-200 dark:border-navy-800 rounded-lg p-2.5">
                <span className="block text-[11px] text-slate-600 dark:text-slate-400 mb-1">
                  {isEs ? 'MMSI / Distintivo / Placas' : 'Call Sign / MMSI / Plate'}
                </span>
                <input
                  type="text"
                  maxLength={64}
                  value={userProfile.callSignOrPlate}
                  onChange={(e) =>
                    setUserProfile((p) => ({ ...p, callSignOrPlate: e.target.value }))
                  }
                  placeholder="XABC-123 / 345000000"
                  className="w-full bg-white dark:bg-navy-900 border border-slate-300 dark:border-navy-700 rounded px-2 py-1 font-mono text-slate-900 dark:text-white"
                />
              </label>
              <label className="bg-slate-50 dark:bg-navy-950/70 border border-slate-200 dark:border-navy-800 rounded-lg p-2.5">
                <span className="block text-[11px] text-slate-600 dark:text-slate-400 mb-1">
                  {isEs ? 'Canal VHF / Radio' : 'Primary VHF / Radio Ch'}
                </span>
                <input
                  type="text"
                  maxLength={32}
                  value={userProfile.vhfChannel}
                  onChange={(e) => setUserProfile((p) => ({ ...p, vhfChannel: e.target.value }))}
                  placeholder="VHF 16 / 68"
                  className="w-full bg-white dark:bg-navy-900 border border-slate-300 dark:border-navy-700 rounded px-2 py-1 font-mono text-slate-900 dark:text-white"
                />
              </label>
              <label className="bg-slate-50 dark:bg-navy-950/70 border border-slate-200 dark:border-navy-800 rounded-lg p-2.5">
                <span className="block text-[11px] text-slate-600 dark:text-slate-400 mb-1">
                  {isEs ? 'Permiso CONANP / Parque' : 'CONANP / Park Permit ID'}
                </span>
                <input
                  type="text"
                  maxLength={80}
                  value={userProfile.conanpPermitId}
                  onChange={(e) =>
                    setUserProfile((p) => ({ ...p, conanpPermitId: e.target.value }))
                  }
                  placeholder="CONANP-BCS-..."
                  className="w-full bg-white dark:bg-navy-900 border border-slate-300 dark:border-navy-700 rounded px-2 py-1 font-mono text-slate-900 dark:text-white"
                />
              </label>
              <label className="sm:col-span-2 bg-slate-50 dark:bg-navy-950/70 border border-slate-200 dark:border-navy-800 rounded-lg p-2.5">
                <span className="block text-[11px] text-slate-600 dark:text-slate-400 mb-1">
                  {isEs ? 'Puerto Base / Base de Salida' : 'Home Port / Launch Base'}
                </span>
                <input
                  type="text"
                  maxLength={120}
                  value={userProfile.homePort}
                  onChange={(e) => setUserProfile((p) => ({ ...p, homePort: e.target.value }))}
                  placeholder="La Paz, BCS"
                  className="w-full bg-white dark:bg-navy-900 border border-slate-300 dark:border-navy-700 rounded px-2 py-1 text-slate-900 dark:text-white"
                />
              </label>
              <label className="bg-slate-50 dark:bg-navy-950/70 border border-slate-200 dark:border-navy-800 rounded-lg p-2.5">
                <span className="block text-[11px] text-slate-600 dark:text-slate-400 mb-1">
                  {isEs ? 'Contacto de Emergencia' : 'Emergency Shore Contact'}
                </span>
                <input
                  type="text"
                  maxLength={120}
                  value={userProfile.emergencyContactName}
                  onChange={(e) =>
                    setUserProfile((p) => ({ ...p, emergencyContactName: e.target.value }))
                  }
                  placeholder={isEs ? 'Nombre / Capitanía' : 'Contact Name / Harbor Master'}
                  className="w-full bg-white dark:bg-navy-900 border border-slate-300 dark:border-navy-700 rounded px-2 py-1 text-slate-900 dark:text-white"
                />
              </label>
              <label className="bg-slate-50 dark:bg-navy-950/70 border border-slate-200 dark:border-navy-800 rounded-lg p-2.5">
                <span className="block text-[11px] text-slate-600 dark:text-slate-400 mb-1">
                  {isEs ? 'Teléfono / Radio Emergencia' : 'Emergency Phone / Radio'}
                </span>
                <input
                  type="text"
                  maxLength={40}
                  value={userProfile.emergencyContactPhone}
                  onChange={(e) =>
                    setUserProfile((p) => ({ ...p, emergencyContactPhone: e.target.value }))
                  }
                  placeholder="+52 612 ..."
                  className="w-full bg-white dark:bg-navy-900 border border-slate-300 dark:border-navy-700 rounded px-2 py-1 font-mono text-slate-900 dark:text-white"
                />
              </label>
            </div>

            <NumberInput
              label={isEs ? 'Radio Fondeo Predeterminado' : 'Default Anchor Watch Radius'}
              value={userProfile.defaultAnchorRadiusMeters}
              onChange={(val) =>
                setUserProfile((p) => ({
                  ...p,
                  defaultAnchorRadiusMeters: Math.max(10, Math.min(1000, Math.round(val))),
                }))
              }
              unit="m"
              min={10}
              max={1000}
              step={5}
            />
          </div>

          {/* Crew & Citizen Science Defaults */}
          <div className="space-y-2.5">
            <h3 className="text-xs font-bold uppercase tracking-wider text-cyan-700 dark:text-cyan-300">
              {isEs ? 'Tripulación y Ciencia Ciudadana' : 'Crew & Citizen Science Defaults'}
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
              <label className="bg-slate-50 dark:bg-navy-950/70 border border-slate-200 dark:border-navy-800 rounded-lg p-2.5">
                <span className="block text-[11px] text-slate-600 dark:text-slate-400 mb-1">
                  {isEs ? 'Observador' : 'Default Observer'}
                </span>
                <input
                  type="text"
                  maxLength={100}
                  value={userProfile.crewDefaults.observerName}
                  onChange={(e) =>
                    setUserProfile((p) => ({
                      ...p,
                      crewDefaults: { ...p.crewDefaults, observerName: e.target.value },
                    }))
                  }
                  className="w-full bg-white dark:bg-navy-900 border border-slate-300 dark:border-navy-700 rounded px-2 py-1 text-slate-900 dark:text-white"
                />
              </label>
              <label className="bg-slate-50 dark:bg-navy-950/70 border border-slate-200 dark:border-navy-800 rounded-lg p-2.5">
                <span className="block text-[11px] text-slate-600 dark:text-slate-400 mb-1">
                  {isEs ? 'Capitán / Conductor' : 'Captain / Driver'}
                </span>
                <input
                  type="text"
                  maxLength={100}
                  value={userProfile.crewDefaults.captainName}
                  onChange={(e) =>
                    setUserProfile((p) => ({
                      ...p,
                      crewDefaults: { ...p.crewDefaults, captainName: e.target.value },
                    }))
                  }
                  className="w-full bg-white dark:bg-navy-900 border border-slate-300 dark:border-navy-700 rounded px-2 py-1 text-slate-900 dark:text-white"
                />
              </label>
              <label className="bg-slate-50 dark:bg-navy-950/70 border border-slate-200 dark:border-navy-800 rounded-lg p-2.5">
                <span className="block text-[11px] text-slate-600 dark:text-slate-400 mb-1">
                  {isEs ? 'Guía / Biólogo' : 'Guide / Naturalist'}
                </span>
                <input
                  type="text"
                  maxLength={100}
                  value={userProfile.crewDefaults.guideName}
                  onChange={(e) =>
                    setUserProfile((p) => ({
                      ...p,
                      crewDefaults: { ...p.crewDefaults, guideName: e.target.value },
                    }))
                  }
                  className="w-full bg-white dark:bg-navy-900 border border-slate-300 dark:border-navy-700 rounded px-2 py-1 text-slate-900 dark:text-white"
                />
              </label>
              <label className="bg-slate-50 dark:bg-navy-950/70 border border-slate-200 dark:border-navy-800 rounded-lg p-2.5">
                <span className="block text-[11px] text-slate-600 dark:text-slate-400 mb-1">
                  {isEs ? 'ID Google Sheet Vinculado' : 'Linked Google Sheet ID'}
                </span>
                <input
                  type="text"
                  maxLength={128}
                  value={userProfile.linkedSheetId}
                  onChange={(e) =>
                    setUserProfile((p) => ({ ...p, linkedSheetId: e.target.value }))
                  }
                  placeholder="1BxiMVs0XRA5nFM..."
                  className="w-full bg-white dark:bg-navy-900 border border-slate-300 dark:border-navy-700 rounded px-2 py-1 font-mono text-slate-900 dark:text-white"
                />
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

          {/* Field Ergonomics, Offline Regions & Local Backup */}
          <div className="space-y-2">
            <h3 className="text-xs font-bold uppercase tracking-wider text-cyan-700 dark:text-cyan-300">
              {isEs ? 'Ergonomía de Campo y Respaldo Local' : 'Field Ergonomics & Local Backup'}
            </h3>
            <Toggle
              label={
                isEs
                  ? 'Mantener pantalla encendida (Wake Lock)'
                  : 'Keep Screen Awake on Helm / Field'
              }
              checked={fieldErgonomics.keepScreenAwake}
              onChange={(c) => setFieldErgonomics({ keepScreenAwake: c })}
            />
            <Toggle
              label={isEs ? 'Silenciar audio de alarmas' : 'Mute Alarm Audio'}
              checked={fieldErgonomics.muteAlarmAudio}
              onChange={(c) => setFieldErgonomics({ muteAlarmAudio: c })}
            />
            <div className="flex justify-between items-center px-3 py-2.5 bg-slate-50 dark:bg-navy-950/70 border border-slate-200 dark:border-navy-800 rounded-lg">
              <label className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                {isEs ? 'Intervalo de grabación GPS Track' : 'GPS Track Recording Interval'}
              </label>
              <select
                value={fieldErgonomics.trackIntervalSec}
                onChange={(e) =>
                  setFieldErgonomics({
                    trackIntervalSec: Number(e.target.value) || 30,
                  })
                }
                className="bg-white dark:bg-navy-900 border border-slate-300 dark:border-navy-700 rounded px-2 py-1 text-xs font-mono text-slate-900 dark:text-white"
              >
                <option value={10}>10s</option>
                <option value={30}>30s</option>
                <option value={60}>60s</option>
                <option value={120}>120s</option>
              </select>
            </div>

            <div className="p-3 rounded-lg bg-slate-50 dark:bg-navy-950/70 border border-slate-200 dark:border-navy-800 space-y-2 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold text-slate-800 dark:text-slate-200">
                  <i className="fas fa-database mr-1.5 text-cyan-600 dark:text-cyan-400"></i>
                  {isEs ? 'Almacenamiento Local y Nube' : 'Device & Account Storage'}
                </span>
                <span className="text-[11px] font-mono text-slate-600 dark:text-slate-400">
                  {savedTrips.length} {isEs ? 'Viajes' : 'Trips'} · {localSightings.length}{' '}
                  {isEs ? 'Avist.' : 'Sightings'} · {userProfile.offlineRegionBookmarks.length}{' '}
                  {isEs ? 'Mapas' : 'Regions'}
                </span>
              </div>
              <p className="text-[11px] text-slate-600 dark:text-slate-400 leading-snug">
                {isEs
                  ? 'Los mapas descargados se guardan localmente en tu dispositivo (IndexedDB); tus preferencias, viajes, avistamientos y marcadores de regiones se sincronizan con tu cuenta.'
                  : 'Downloaded map tiles stay locally on your device (IndexedDB); your preferences, trips, mark sightings, and offline region bookmarks sync to your account.'}
              </p>
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => void handleDownloadBackup()}
                  className="px-2.5 py-1.5 rounded-md bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-semibold"
                >
                  <i className="fas fa-download mr-1.5"></i>
                  {isEs ? 'Exportar Respaldo (.json)' : 'Export Backup (.json)'}
                </button>
                <label className="cursor-pointer px-2.5 py-1.5 rounded-md bg-white hover:bg-slate-100 dark:bg-navy-800 dark:hover:bg-navy-700 border border-slate-300 dark:border-navy-700 text-xs font-semibold text-slate-800 dark:text-slate-200">
                  <i className="fas fa-upload mr-1.5 text-cyan-600 dark:text-cyan-400"></i>
                  {isEs ? 'Restaurar (.json)' : 'Restore Backup (.json)'}
                  <input
                    ref={backupFileInputRef}
                    type="file"
                    accept="application/json,.json"
                    onChange={(e) => void handleRestoreBackupFile(e)}
                    className="hidden"
                  />
                </label>
              </div>
              {backupFeedback && (
                <p
                  className={`text-[11px] font-medium ${
                    backupFeedback.type === 'success'
                      ? 'text-emerald-700 dark:text-emerald-300'
                      : 'text-red-700 dark:text-red-300'
                  }`}
                >
                  {backupFeedback.message}
                </p>
              )}
            </div>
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