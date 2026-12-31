import React, { useContext, useMemo, useState } from 'react';
import { NavigationContext } from '../App';
import {
  CitizenScienceObservation,
  ObservationCategory,
  QuickSightingDraftCoord,
  RegionId,
  RegionSelection,
  SpeciesAiSuggestion,
} from '../types';
import {
  FAUNA_ACTIONS,
  FLORA_PHENOLOGY,
  HABITAT_OPTIONS,
  OBSERVATION_CATEGORIES,
  TAXON_GROUPS_BY_CATEGORY,
} from '../data/bajaSurData';
import {
  BIOREGIONS,
  detectRegionFromCoords,
  getRegionMeta,
  getSpeciesPresetsForRegion,
} from '../data/regionsData';
import { saveOfflinePhotoBlob } from '../services/offlineStore';
import { identifySpeciesFromPhoto } from '../services/geminiService';
import { formatCoordinates } from '../utils/unitFormat';

interface QuickSightingModalProps {
  coord: QuickSightingDraftCoord;
  onClose: () => void;
}

function formatLocalDateTimeInput(date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function readCrewDefaults(): { observerName: string; boatName: string; captainName: string; guideName: string } {
  try {
    const raw = localStorage.getItem('auranav_citizen_science_crew_defaults');
    if (!raw) return { observerName: '', boatName: '', captainName: '', guideName: '' };
    const p = JSON.parse(raw);
    return {
      observerName: typeof p.observerName === 'string' ? p.observerName : '',
      boatName: typeof p.boatName === 'string' ? p.boatName : '',
      captainName: typeof p.captainName === 'string' ? p.captainName : '',
      guideName: typeof p.guideName === 'string' ? p.guideName : '',
    };
  } catch {
    return { observerName: '', boatName: '', captainName: '', guideName: '' };
  }
}

const QuickSightingModal: React.FC<QuickSightingModalProps> = ({ coord, onClose }) => {
  const nav = useContext(NavigationContext);
  if (!nav) return null;

  const {
    operationMode,
    language,
    weather,
    isOnline,
    upsertLocalSighting,
    startMapPick,
    openCitizenScienceAtCoord,
    authUser,
    unitPreferences,
    regionSelection,
    setRegionSelection,
  } = nav;
  const isEs = language === 'es';

  const initialCat: ObservationCategory =
    operationMode === 'land' ? 'terrestrial_flora' : 'marine_fauna';

  const [category, setCategory] = useState<ObservationCategory>(initialCat);
  const [faunaType, setFaunaType] = useState<string>(TAXON_GROUPS_BY_CATEGORY[initialCat][0]);
  const [identification, setIdentification] = useState<string>('');
  const [scientificName, setScientificName] = useState<string>('');
  const [count, setCount] = useState<number>(1);
  const [action, setAction] = useState<string>(
    initialCat.includes('flora') ? FLORA_PHENOLOGY[0] : FAUNA_ACTIONS[0]
  );
  const [notes, setNotes] = useState<string>('');
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [isIdentifying, setIsIdentifying] = useState(false);
  const [aiSuggestion, setAiSuggestion] = useState<SpeciesAiSuggestion | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const isFlora = category === 'coastal_flora' || category === 'terrestrial_flora';
  const effectiveRegion: RegionId = useMemo(
    () =>
      regionSelection === 'auto'
        ? detectRegionFromCoords(coord.lat, coord.lon)
        : regionSelection,
    [regionSelection, coord.lat, coord.lon]
  );
  const effectiveRegionMeta = useMemo(
    () => getRegionMeta(effectiveRegion),
    [effectiveRegion]
  );
  const presets = useMemo(
    () => getSpeciesPresetsForRegion(effectiveRegion, category),
    [effectiveRegion, category]
  );

  const handleCatChange = (next: ObservationCategory) => {
    setCategory(next);
    setFaunaType(TAXON_GROUPS_BY_CATEGORY[next][0]);
    setAction(
      next === 'coastal_flora' || next === 'terrestrial_flora'
        ? FLORA_PHENOLOGY[0]
        : FAUNA_ACTIONS[0]
    );
  };

  const handleAiPhotoId = async () => {
    if (!photoFile || !isOnline) return;
    setIsIdentifying(true);
    setErrorMsg(null);
    try {
      const suggestion = await identifySpeciesFromPhoto(
        photoFile,
        operationMode,
        language,
        coord,
        effectiveRegion
      );
      setAiSuggestion(suggestion);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'AI identification unavailable.');
    } finally {
      setIsIdentifying(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!identification.trim()) {
      setErrorMsg(isEs ? 'Ingresa una especie o identificación.' : 'Please enter a species name.');
      return;
    }

    setIsSaving(true);
    setErrorMsg(null);
    try {
      const id = `local-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      let localPhotoBlobKey: string | undefined;
      if (photoFile) {
        localPhotoBlobKey = `photo-${id}`;
        await saveOfflinePhotoBlob(localPhotoBlobKey, photoFile);
      }

      const crew = readCrewDefaults();
      const weatherParts: string[] = [];
      if (weather.conditionLabel) weatherParts.push(weather.conditionLabel);
      if (weather.temperatureC != null) weatherParts.push(`${weather.temperatureC.toFixed(0)}°C`);
      weatherParts.push(`Wind ${weather.windSpeed.toFixed(0)}kn @ ${weather.windDirection.toFixed(0)}°`);

      const obs: CitizenScienceObservation = {
        id,
        timestamp: formatLocalDateTimeInput(),
        category,
        faunaType,
        identification: identification.trim(),
        scientificName: scientificName.trim(),
        count: Math.max(1, Math.round(count || 1)),
        action,
        habitat: operationMode === 'land' ? HABITAT_OPTIONS[5] : HABITAT_OPTIONS[0],
        lifeStageOrCondition: 'Unknown',
        notes: notes.trim(),
        lat: coord.lat,
        lon: coord.lon,
        gpsCoordinates: `${coord.lat.toFixed(6)}, ${coord.lon.toFixed(6)}`,
        observerName: crew.observerName,
        boatName: crew.boatName,
        captainName: crew.captainName,
        guideName: crew.guideName,
        photoUrl: '',
        photoFileName: photoFile?.name ?? '',
        weatherSnapshot: weatherParts.join(' · '),
        operationMode,
        syncStatus: 'pending_sync',
        localPhotoBlobKey,
      };

      await upsertLocalSighting(obs);
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save sighting.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div
      onClick={onClose}
      className="fixed top-12 right-0 bottom-0 left-14 sm:left-16 z-50 bg-slate-900/50 dark:bg-navy-950/80 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg max-h-full bg-white dark:bg-navy-900 border border-slate-200 dark:border-navy-700 rounded-xl shadow-2xl overflow-hidden flex flex-col text-slate-900 dark:text-slate-100"
      >
        <div className="px-3.5 sm:px-4 py-3 bg-slate-50 dark:bg-navy-950 border-b border-slate-200 dark:border-navy-800 flex items-center justify-between gap-2 shrink-0">
          <div className="min-w-0">
            <h3 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2 truncate">
              <i className="fas fa-binoculars text-cyan-600 dark:text-cyan-400 shrink-0"></i>
              <span className="truncate">
                {isEs ? 'Marcador Rápido de Avistamiento' : 'Quick-Mark Field Sighting'}
              </span>
            </h3>
            <div className="flex flex-wrap items-center gap-2 mt-0.5">
              <p className="text-[10px] sm:text-[11px] font-mono text-cyan-700 dark:text-cyan-300 truncate">
                WGS-84: {formatCoordinates(coord.lat, coord.lon, unitPreferences.coordFormat)}
              </p>
              <button
                type="button"
                onClick={() => startMapPick('quick_sighting')}
                className="px-2 py-0.5 rounded bg-amber-50 hover:bg-amber-100 dark:bg-amber-600/20 dark:hover:bg-amber-600/35 border border-amber-300 dark:border-amber-500/40 text-[10px] sm:text-[11px] font-semibold text-amber-900 dark:text-amber-200 transition-colors shrink-0"
                title={
                  isEs
                    ? 'Apuntar en el mapa para cambiar la posición GPS'
                    : 'Point on map to assign sighting GPS coordinates'
                }
              >
                <i className="fas fa-pen-nib mr-1 text-amber-600 dark:text-amber-400"></i>
                {isEs ? 'Elegir en Mapa' : 'Pick on Map'}
              </button>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white text-xl leading-none px-1.5 py-0.5 shrink-0"
            aria-label="Close"
          >
            &times;
          </button>
        </div>

        <form onSubmit={handleSave} className="p-3 sm:p-4 space-y-2.5 sm:space-y-3 flex-1 min-h-0 overflow-y-auto">
          <div className="grid grid-cols-2 gap-1.5">
            {OBSERVATION_CATEGORIES.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => handleCatChange(c.id)}
                className={`px-2 py-1.5 rounded-lg border text-[11px] sm:text-xs font-semibold text-left flex items-center gap-1.5 min-w-0 ${
                  category === c.id
                    ? 'bg-cyan-50 dark:bg-navy-800 border-cyan-500 dark:border-cyan-400 text-cyan-950 dark:text-white'
                    : 'bg-slate-50 dark:bg-navy-950 border-slate-200 dark:border-navy-800 text-slate-600 dark:text-slate-400'
                }`}
              >
                <i className={`fas ${c.icon} shrink-0`} style={{ color: c.color }}></i>
                <span className="truncate">{isEs ? c.labelEs : c.labelEn}</span>
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1.5">
            <span className="text-[10px] font-semibold text-cyan-700 dark:text-cyan-300 shrink-0">
              <i className="fas fa-globe-americas mr-1"></i>
              {isEs ? 'Región:' : 'Region:'}
            </span>
            <select
              value={regionSelection}
              onChange={(e) => setRegionSelection(e.target.value as RegionSelection)}
              className="flex-1 min-w-0 bg-slate-50 dark:bg-navy-950 border border-slate-300 dark:border-navy-700 rounded-md px-2 py-1 text-[11px] text-slate-900 dark:text-white"
            >
              <option value="auto">
                {isEs
                  ? `Auto (${effectiveRegionMeta.shortNameEs})`
                  : `Auto-Detect (${effectiveRegionMeta.shortNameEn})`}
              </option>
              {BIOREGIONS.map((r) => (
                <option key={r.id} value={r.id}>
                  {isEs ? r.nameEs : r.nameEn}
                </option>
              ))}
            </select>
          </div>

          <select
            value=""
            onChange={(e) => {
              const p = presets.find((sp) => sp.scientificName === e.target.value);
              if (p) {
                setFaunaType(p.group);
                setIdentification(isEs ? p.nameEs : p.nameEn);
                setScientificName(p.scientificName);
              }
            }}
            className="w-full bg-white dark:bg-navy-950 border border-slate-300 dark:border-navy-700 rounded-md px-2.5 py-2 text-xs text-slate-900 dark:text-white"
          >
            <option value="">
              {isEs
                ? `— Selección rápida (${effectiveRegionMeta.shortNameEs}) —`
                : `— Quick-select ${effectiveRegionMeta.shortNameEn} species —`}
            </option>
            {presets.map((p) => (
              <option key={p.scientificName} value={p.scientificName}>
                {isEs ? p.nameEs : p.nameEn} ({p.scientificName})
              </option>
            ))}
          </select>

          <div className="grid grid-cols-3 gap-2">
            <div className="col-span-2 min-w-0">
              <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                {isEs ? 'Especie / ID' : 'Species / ID'} *
              </label>
              <input
                type="text"
                value={identification}
                onChange={(e) => setIdentification(e.target.value)}
                required
                placeholder={isFlora ? 'Cardón / Mangrove' : 'Humpback Whale / Osprey'}
                className="w-full bg-white dark:bg-navy-950 border border-slate-300 dark:border-navy-700 rounded-md px-2.5 py-1.5 text-xs text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-slate-500"
              />
            </div>
            <div className="min-w-0">
              <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                {isEs ? 'Cant.' : 'Count'}
              </label>
              <input
                type="number"
                min={1}
                value={count}
                onChange={(e) => setCount(Math.max(1, Number(e.target.value) || 1))}
                className="w-full bg-white dark:bg-navy-950 border border-slate-300 dark:border-navy-700 rounded-md px-2.5 py-1.5 text-xs font-mono text-slate-900 dark:text-white"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <div className="min-w-0">
              <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                {isFlora ? (isEs ? 'Fenología' : 'Phenology') : isEs ? 'Comportamiento' : 'Behavior'}
              </label>
              <select
                value={action}
                onChange={(e) => setAction(e.target.value)}
                className="w-full bg-white dark:bg-navy-950 border border-slate-300 dark:border-navy-700 rounded-md px-2.5 py-1.5 text-xs text-slate-900 dark:text-white"
              >
                {(isFlora ? FLORA_PHENOLOGY : FAUNA_ACTIONS).map((a) => (
                  <option key={a} value={a}>
                    {a}
                  </option>
                ))}
              </select>
            </div>
            <div className="min-w-0">
              <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                {isEs ? 'Nombre Científico' : 'Scientific Name'}
              </label>
              <input
                type="text"
                value={scientificName}
                onChange={(e) => setScientificName(e.target.value)}
                className="w-full bg-white dark:bg-navy-950 border border-slate-300 dark:border-navy-700 rounded-md px-2.5 py-1.5 text-xs italic text-slate-900 dark:text-white"
              />
            </div>
          </div>

          <textarea
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder={isEs ? 'Notas rápidas de campo...' : 'Quick field notes...'}
            className="w-full bg-white dark:bg-navy-950 border border-slate-300 dark:border-navy-700 rounded-md px-2.5 py-1.5 text-xs text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-slate-500"
          />

          <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-50 dark:bg-navy-950 border border-slate-200 dark:border-navy-800 rounded-lg p-2.5">
            <label className="cursor-pointer text-xs text-slate-800 dark:text-slate-200 font-medium min-w-0 truncate">
              <i className="fas fa-camera text-cyan-600 dark:text-cyan-400 mr-1.5"></i>
              {photoFile ? photoFile.name : isEs ? 'Adjuntar foto (opcional)' : 'Attach photo (optional)'}
              <input
                type="file"
                accept="image/*"
                capture="environment"
                onChange={(e) => {
                  const f = e.target.files?.[0] ?? null;
                  setPhotoFile(f);
                  setAiSuggestion(null);
                }}
                className="hidden"
              />
            </label>
            {photoFile && isOnline && (
              <button
                type="button"
                onClick={handleAiPhotoId}
                disabled={isIdentifying}
                className="px-2.5 py-1 rounded bg-cyan-50 dark:bg-cyan-600/20 border border-cyan-300 dark:border-cyan-500/40 text-xs font-semibold text-cyan-800 dark:text-cyan-300 shrink-0"
              >
                <i className={`fas ${isIdentifying ? 'fa-spinner fa-spin' : 'fa-magic'} mr-1`}></i>
                {isEs ? 'Sugerir con IA' : 'AI Identify'}
              </button>
            )}
          </div>

          {aiSuggestion && (
            <div className="p-2.5 rounded-lg bg-cyan-50 dark:bg-cyan-950/50 border border-cyan-300 dark:border-cyan-500/40 text-xs space-y-1">
              <p className="font-semibold text-slate-900 dark:text-white">
                {isEs ? aiSuggestion.commonNameEs : aiSuggestion.commonNameEn}{' '}
                <span className="italic text-cyan-700 dark:text-cyan-300">({aiSuggestion.scientificName})</span>
              </p>
              <p className="text-slate-700 dark:text-slate-300">{aiSuggestion.bcsNotes}</p>
              <button
                type="button"
                onClick={() => {
                  setCategory(aiSuggestion.category);
                  setFaunaType(aiSuggestion.group);
                  setIdentification(isEs ? aiSuggestion.commonNameEs : aiSuggestion.commonNameEn);
                  setScientificName(aiSuggestion.scientificName);
                  setAiSuggestion(null);
                }}
                className="px-2.5 py-1 rounded bg-cyan-600 text-white font-semibold text-xs"
              >
                {isEs ? 'Aplicar' : 'Apply'}
              </button>
            </div>
          )}

          {errorMsg && <p className="text-xs text-red-700 dark:text-red-300">{errorMsg}</p>}

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200 dark:border-navy-800">
            <div className="flex flex-col gap-0.5">
              <button
                type="button"
                onClick={() => {
                  onClose();
                  openCitizenScienceAtCoord(coord);
                }}
                className="text-left text-[11px] sm:text-xs text-cyan-700 dark:text-cyan-300 hover:underline"
              >
                {isEs ? 'Registro completo →' : 'Full Science Log →'}
              </button>
              <span className="text-[10px] text-slate-500 dark:text-slate-400">
                <i
                  className={`fas ${
                    authUser ? 'fa-cloud text-emerald-600 dark:text-emerald-400' : 'fa-hdd'
                  } mr-1`}
                ></i>
                {authUser
                  ? isEs
                    ? 'Se guarda y sincroniza en tu cuenta'
                    : 'Saves locally & syncs to your account'
                  : isEs
                    ? 'Se guarda localmente en el dispositivo'
                    : 'Saves locally on device'}
              </span>
            </div>
            <div className="flex items-center gap-2 ml-auto">
              <button
                type="button"
                onClick={onClose}
                className="px-3 py-2 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-navy-800 dark:hover:bg-navy-700 text-xs font-semibold text-slate-800 dark:text-slate-200"
              >
                {isEs ? 'Cancelar' : 'Cancel'}
              </button>
              <button
                type="submit"
                disabled={isSaving}
                className="px-3.5 sm:px-4 py-2 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-xs font-bold text-white"
              >
                <i className="fas fa-check mr-1.5"></i>
                {isEs ? 'Guardar' : 'Save Sighting'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};

export default QuickSightingModal;
