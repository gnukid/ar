import React, { useContext, useEffect, useState, useRef, useMemo } from 'react';
import type { User } from 'firebase/auth';
import { NavigationContext } from '../App';
import {
  CitizenScienceObservation,
  ObservationCategory,
  RegionId,
  RegionSelection,
  SheetTabInfo,
  SpeciesAiSuggestion,
  SpreadsheetSummary,
} from '../types';
import {
  initAuth,
  googleSignIn,
  clearAccessToken,
} from '../services/googleWorkspaceAuth';
import {
  appendObservationRow,
  createSightingsSpreadsheet,
  deleteObservationRow,
  fetchObservations,
  getSpreadsheetMetadata,
  listUserSpreadsheets,
  parseSpreadsheetId,
  updateObservationRow,
  uploadObservationPhoto,
  WorkspaceApiError,
  type SpreadsheetMetadata,
} from '../services/googleSheetsService';
import {
  deleteOfflinePhotoBlob,
  getOfflinePhotoBlob,
  saveOfflinePhotoBlob,
} from '../services/offlineStore';
import { identifySpeciesFromPhoto } from '../services/geminiService';
import {
  exportObservationsCSV,
  exportObservationsGeoJSON,
  exportObservationsGPX,
  exportObservationsINaturalistCSV,
} from '../services/exportService';
import {
  FAUNA_ACTIONS,
  FLORA_PHENOLOGY,
  HABITAT_OPTIONS,
  LIFE_STAGE_OPTIONS,
  OBSERVATION_CATEGORIES,
  TAXON_GROUPS_BY_CATEGORY,
} from '../data/bajaSurData';
import {
  BIOREGIONS,
  detectRegionFromCoords,
  getRegionMeta,
  getSpeciesPresetsForRegion,
} from '../data/regionsData';
import {
  DEFAULT_UNIT_PREFERENCES,
  formatCoordinates,
  formatTemperature,
} from '../utils/unitFormat';

const CREW_DEFAULTS_KEY = 'auranav_citizen_science_crew_defaults';
const LAST_SHEET_ID_KEY = 'auranav_citizen_science_sheet_id';

interface CrewDefaults {
  observerName: string;
  boatName: string;
  captainName: string;
  guideName: string;
}

interface ConfirmDialogState {
  title: string;
  description: string;
  details: { label: string; value: string }[];
  confirmLabel: string;
  variant: 'primary' | 'danger';
  onConfirm: () => Promise<void>;
}

function loadCrewDefaults(): CrewDefaults {
  try {
    const raw = localStorage.getItem(CREW_DEFAULTS_KEY);
    if (!raw) return { observerName: '', boatName: '', captainName: '', guideName: '' };
    const parsed = JSON.parse(raw);
    return {
      observerName: typeof parsed.observerName === 'string' ? parsed.observerName : '',
      boatName: typeof parsed.boatName === 'string' ? parsed.boatName : '',
      captainName: typeof parsed.captainName === 'string' ? parsed.captainName : '',
      guideName: typeof parsed.guideName === 'string' ? parsed.guideName : '',
    };
  } catch {
    return { observerName: '', boatName: '', captainName: '', guideName: '' };
  }
}

function formatLocalDateTimeInput(date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

const GoogleSignInButton: React.FC<{ onClick: () => void; disabled?: boolean; label?: string }> = ({
  onClick,
  disabled,
  label = 'Sign in with Google',
}) => (
  <button
    type="button"
    onClick={onClick}
    disabled={disabled}
    className="inline-flex items-center justify-center gap-2.5 bg-white hover:bg-gray-100 active:bg-gray-200 text-gray-800 font-medium text-xs sm:text-sm px-4 py-2 rounded-md border border-gray-300 shadow-sm transition-colors disabled:opacity-60 disabled:cursor-not-allowed whitespace-nowrap"
  >
    <svg
      version="1.1"
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 48 48"
      className="w-4 h-4 block shrink-0"
      aria-hidden="true"
    >
      <path
        fill="#EA4335"
        d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
      />
      <path
        fill="#4285F4"
        d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
      />
      <path
        fill="#FBBC05"
        d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
      />
      <path
        fill="#34A853"
        d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
      />
      <path fill="none" d="M0 0h48v48H0z" />
    </svg>
    <span>{disabled ? 'Signing in...' : label}</span>
  </button>
);

const CitizenSciencePanel: React.FC = () => {
  const navData = useContext(NavigationContext);
  const ownShip = navData?.ownShip;
  const operationMode = navData?.operationMode ?? 'marine';
  const language = navData?.language ?? 'en';
  const isOnline = navData?.isOnline ?? true;
  const weather = navData?.weather;
  const localSightings = navData?.localSightings ?? [];
  const syncedSightings = navData?.syncedSightings ?? [];
  const allSightings = navData?.allSightings ?? [];
  const setSyncedSightings = navData?.setSyncedSightings;
  const upsertLocalSighting = navData?.upsertLocalSighting;
  const removeLocalSighting = navData?.removeLocalSighting;
  const startMapPick = navData?.startMapPick;
  const citizenSciencePickedCoord = navData?.citizenSciencePickedCoord ?? null;
  const clearCitizenSciencePickedCoord = navData?.clearCitizenSciencePickedCoord;
  const authUser = navData?.authUser ?? null;
  const unitPreferences = navData?.unitPreferences ?? DEFAULT_UNIT_PREFERENCES;
  const regionSelection: RegionSelection = navData?.regionSelection ?? 'auto';
  const setRegionSelection = navData?.setRegionSelection;
  const activeRegion: RegionId = navData?.activeRegion ?? 'baja_sur';

  const isEs = language === 'es';

  // --- AUTH STATE ---
  const [isCheckingAuth, setIsCheckingAuth] = useState(true);
  const [needsAuth, setNeedsAuth] = useState(true);
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const [authNotice, setAuthNotice] = useState<string | null>(null);

  // --- GOOGLE SHEETS CONNECTION STATE ---
  const [spreadsheets, setSpreadsheets] = useState<SpreadsheetSummary[]>([]);
  const [isLoadingSheetsList, setIsLoadingSheetsList] = useState(false);
  const [sheetInput, setSheetInput] = useState('');
  const [newSheetTitle, setNewSheetTitle] = useState('AuraNav Baja Sur Citizen Science Log');
  const [showCreateSheetInput, setShowCreateSheetInput] = useState(false);

  const [activeSpreadsheet, setActiveSpreadsheet] = useState<SpreadsheetMetadata | null>(null);
  const [activeSheetTab, setActiveSheetTab] = useState<SheetTabInfo | null>(null);
  const [hasHeaderRow, setHasHeaderRow] = useState(true);

  const [isLoadingObservations, setIsLoadingObservations] = useState(false);
  const [workspaceError, setWorkspaceError] = useState<string | null>(null);
  const [statusBanner, setStatusBanner] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // --- CONFIRMATION MODAL ---
  const [confirmDialog, setConfirmDialog] = useState<ConfirmDialogState | null>(null);

  // --- FORM STATE ---
  const crewDefaults = useMemo(() => loadCrewDefaults(), []);
  const [editingRowNumber, setEditingRowNumber] = useState<number | null>(null);
  const [editingLocalId, setEditingLocalId] = useState<string | null>(null);

  const defaultCategory: ObservationCategory =
    operationMode === 'land' ? 'terrestrial_flora' : 'marine_fauna';

  const [category, setCategory] = useState<ObservationCategory>(defaultCategory);
  const [timestamp, setTimestamp] = useState<string>(() => formatLocalDateTimeInput());
  const [faunaType, setFaunaType] = useState<string>(TAXON_GROUPS_BY_CATEGORY[defaultCategory][0]);
  const [customFaunaType, setCustomFaunaType] = useState<string>('');
  const [identification, setIdentification] = useState<string>('');
  const [scientificName, setScientificName] = useState<string>('');
  const [count, setCount] = useState<number>(1);
  const [action, setAction] = useState<string>(
    defaultCategory.includes('flora') ? FLORA_PHENOLOGY[0] : FAUNA_ACTIONS[0]
  );
  const [customAction, setCustomAction] = useState<string>('');
  const [habitat, setHabitat] = useState<string>(
    operationMode === 'land' ? 'Sarcocaulescent Desert Scrub' : 'Open Pelagic Water'
  );
  const [lifeStageOrCondition, setLifeStageOrCondition] = useState<string>(LIFE_STAGE_OPTIONS[0]);
  const [notes, setNotes] = useState<string>('');
  const [attachWeatherStamp, setAttachWeatherStamp] = useState<boolean>(true);
  const [latInput, setLatInput] = useState<string>(() =>
    citizenSciencePickedCoord
      ? citizenSciencePickedCoord.lat.toFixed(6)
      : ownShip
        ? ownShip.lat.toFixed(6)
        : ''
  );
  const [lonInput, setLonInput] = useState<string>(() =>
    citizenSciencePickedCoord
      ? citizenSciencePickedCoord.lon.toFixed(6)
      : ownShip
        ? ownShip.lon.toFixed(6)
        : ''
  );
  const [gpsStatus, setGpsStatus] = useState<string | null>(null);

  const [observerName, setObserverName] = useState<string>(crewDefaults.observerName);
  const [boatName, setBoatName] = useState<string>(crewDefaults.boatName);
  const [captainName, setCaptainName] = useState<string>(crewDefaults.captainName);
  const [guideName, setGuideName] = useState<string>(crewDefaults.guideName);

  // Optional Academic / Government Standard Fields (Darwin Core / CONANP)
  const [showAcademicFields, setShowAcademicFields] = useState<boolean>(false);
  const [coordUncertaintyInput, setCoordUncertaintyInput] = useState<string>('');
  const [seaStateInput, setSeaStateInput] = useState<string>('');
  const [waterTempInput, setWaterTempInput] = useState<string>('');
  const [effortMinutesInput, setEffortMinutesInput] = useState<string>('');
  const [samplingProtocolInput, setSamplingProtocolInput] = useState<string>('');
  const [editingCloudSynced, setEditingCloudSynced] = useState<boolean>(false);

  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoPreviewUrl, setPhotoPreviewUrl] = useState<string | null>(null);
  const [existingPhotoUrl, setExistingPhotoUrl] = useState<string>('');
  const [existingPhotoFileName, setExistingPhotoFileName] = useState<string>('');
  const [existingLocalPhotoKey, setExistingLocalPhotoKey] = useState<string | undefined>(undefined);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // --- AI VISION PHOTO ID STATE ---
  const [isIdentifyingPhoto, setIsIdentifyingPhoto] = useState(false);
  const [aiSuggestion, setAiSuggestion] = useState<SpeciesAiSuggestion | null>(null);
  const [aiError, setAiError] = useState<string | null>(null);

  // --- FILTER STATE ---
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [filterCategory, setFilterCategory] = useState<string>('ALL');
  const [filterSyncStatus, setFilterSyncStatus] = useState<'ALL' | 'pending' | 'synced'>('ALL');

  const isFloraCategory = category === 'coastal_flora' || category === 'terrestrial_flora';
  const groupOptions = TAXON_GROUPS_BY_CATEGORY[category];
  const actionOptions = isFloraCategory ? FLORA_PHENOLOGY : FAUNA_ACTIONS;

  const effectiveRegion: RegionId = useMemo(() => {
    if (regionSelection !== 'auto') return regionSelection;
    const parsedLat = latInput.trim() !== '' ? Number(latInput) : null;
    const parsedLon = lonInput.trim() !== '' ? Number(lonInput) : null;
    if (
      parsedLat !== null &&
      parsedLon !== null &&
      Number.isFinite(parsedLat) &&
      Number.isFinite(parsedLon)
    ) {
      return detectRegionFromCoords(parsedLat, parsedLon);
    }
    return activeRegion;
  }, [regionSelection, latInput, lonInput, activeRegion]);

  const effectiveRegionMeta = useMemo(
    () => getRegionMeta(effectiveRegion),
    [effectiveRegion]
  );

  const speciesPresetsForRegion = useMemo(
    () => getSpeciesPresetsForRegion(effectiveRegion),
    [effectiveRegion]
  );
  const speciesPresetsForCategory = useMemo(
    () => speciesPresetsForRegion.filter((sp) => sp.category === category),
    [speciesPresetsForRegion, category]
  );

  const pendingLocalSightings = useMemo(
    () => localSightings.filter((o) => o.syncStatus !== 'synced'),
    [localSightings]
  );

  // Cleanup preview blob URL
  useEffect(() => {
    return () => {
      if (photoPreviewUrl) {
        URL.revokeObjectURL(photoPreviewUrl);
      }
    };
  }, [photoPreviewUrl]);

  // Apply coordinates picked from the interactive Map Pointer tool
  useEffect(() => {
    if (!citizenSciencePickedCoord) return;
    setLatInput(citizenSciencePickedCoord.lat.toFixed(6));
    setLonInput(citizenSciencePickedCoord.lon.toFixed(6));
    setGpsStatus(
      isEs
        ? `Punto seleccionado en mapa: ${citizenSciencePickedCoord.lat.toFixed(5)}, ${citizenSciencePickedCoord.lon.toFixed(5)}`
        : `Map point assigned: ${citizenSciencePickedCoord.lat.toFixed(5)}, ${citizenSciencePickedCoord.lon.toFixed(5)}`
    );
    clearCitizenSciencePickedCoord?.();
  }, [citizenSciencePickedCoord, clearCitizenSciencePickedCoord, isEs]);

  // Persist crew defaults (non-sensitive UI convenience only)
  useEffect(() => {
    try {
      localStorage.setItem(
        CREW_DEFAULTS_KEY,
        JSON.stringify({ observerName, boatName, captainName, guideName })
      );
    } catch {
      // ignore storage quota errors
    }
  }, [observerName, boatName, captainName, guideName]);

  // Initialize Firebase Auth listener
  useEffect(() => {
    const unsubscribe = initAuth(
      (signedInUser, accessToken) => {
        setUser(signedInUser);
        setToken(accessToken);
        setNeedsAuth(false);
        setIsCheckingAuth(false);
      },
      () => {
        setUser(null);
        setToken(null);
        setNeedsAuth(true);
        setIsCheckingAuth(false);
      }
    );
    return unsubscribe;
  }, []);

  const handleCategorySwitch = (nextCat: ObservationCategory) => {
    setCategory(nextCat);
    const nextGroups = TAXON_GROUPS_BY_CATEGORY[nextCat];
    if (!nextGroups.includes(faunaType)) {
      setFaunaType(nextGroups[0]);
      setCustomFaunaType('');
    }
    const nextActions =
      nextCat === 'coastal_flora' || nextCat === 'terrestrial_flora'
        ? FLORA_PHENOLOGY
        : FAUNA_ACTIONS;
    if (!nextActions.includes(action)) {
      setAction(nextActions[0]);
      setCustomAction('');
    }
  };

  const handleSelectSpeciesPreset = (presetScientific: string) => {
    if (!presetScientific) return;
    const preset = speciesPresetsForRegion.find((p) => p.scientificName === presetScientific);
    if (!preset) return;
    setCategory(preset.category);
    setFaunaType(preset.group);
    setCustomFaunaType('');
    setIdentification(isEs ? preset.nameEs : preset.nameEn);
    setScientificName(preset.scientificName);
  };

  const buildWeatherSnapshotString = (): string => {
    if (!attachWeatherStamp || !weather) return '';
    const parts: string[] = [];
    if (weather.conditionLabel) parts.push(weather.conditionLabel);
    if (weather.temperatureC != null) parts.push(`${weather.temperatureC.toFixed(0)}°C`);
    parts.push(`Wind ${weather.windSpeed.toFixed(0)}kn @ ${weather.windDirection.toFixed(0)}°`);
    if (operationMode === 'marine' && weather.waveHeightM != null) {
      parts.push(`Swell ${weather.waveHeightM.toFixed(1)}m`);
    }
    return parts.join(' · ');
  };

  const handleApiError = (err: unknown, fallbackMessage: string) => {
    if (err instanceof WorkspaceApiError && err.status === 401) {
      clearAccessToken();
      setToken(null);
      setNeedsAuth(true);
      setAuthNotice(
        isEs
          ? 'Tu sesión de Google expiró. Inicia sesión nuevamente para sincronizar.'
          : 'Your Google session expired. Please sign in again to continue syncing.'
      );
      return;
    }
    const message = err instanceof Error ? err.message : fallbackMessage;
    setWorkspaceError(message);
  };

  const loadObservationsForTab = async (
    accessToken: string,
    spreadsheetId: string,
    tab: SheetTabInfo
  ) => {
    setIsLoadingObservations(true);
    setWorkspaceError(null);
    try {
      const result = await fetchObservations(accessToken, spreadsheetId, tab.title);
      setSyncedSightings?.(result.observations);
      setHasHeaderRow(result.hasHeaderRow);
    } catch (err) {
      handleApiError(err, 'Unable to read sightings from this sheet tab.');
      setSyncedSightings?.([]);
    } finally {
      setIsLoadingObservations(false);
    }
  };

  const connectSpreadsheetById = async (accessToken: string, rawInput: string) => {
    const spreadsheetId = parseSpreadsheetId(rawInput);
    if (!spreadsheetId) {
      setWorkspaceError('Please enter a valid Google Sheet URL or ID.');
      return;
    }
    setIsLoadingObservations(true);
    setWorkspaceError(null);
    try {
      const meta = await getSpreadsheetMetadata(accessToken, spreadsheetId);
      setActiveSpreadsheet(meta);
      const firstTab = meta.sheets[0] ?? { sheetId: 0, title: 'Sightings' };
      setActiveSheetTab(firstTab);
      try {
        localStorage.setItem(LAST_SHEET_ID_KEY, meta.spreadsheetId);
      } catch {
        // ignore
      }
      await loadObservationsForTab(accessToken, meta.spreadsheetId, firstTab);
    } catch (err) {
      handleApiError(
        err,
        isEs
          ? 'No se pudo abrir esa hoja. Con permisos privados (drive.file), AuraNav solo puede acceder a hojas creadas con "Nueva Hoja" dentro de AuraNav.'
          : 'Could not open that sheet. For privacy (drive.file), AuraNav can only access spreadsheets created with "New Sheet" inside AuraNav.'
      );
    } finally {
      setIsLoadingObservations(false);
    }
  };

  const loadDriveSpreadsheets = async (accessToken: string) => {
    setIsLoadingSheetsList(true);
    setWorkspaceError(null);
    try {
      const files = await listUserSpreadsheets(accessToken);
      setSpreadsheets(files);

      let savedId: string | null = null;
      try {
        savedId = localStorage.getItem(LAST_SHEET_ID_KEY);
      } catch {
        savedId = null;
      }

      if (savedId) {
        await connectSpreadsheetById(accessToken, savedId);
      }
    } catch (err) {
      handleApiError(err, 'Unable to load your Google Sheets list.');
    } finally {
      setIsLoadingSheetsList(false);
    }
  };

  useEffect(() => {
    if (!needsAuth && token && isOnline) {
      void loadDriveSpreadsheets(token);
    }
  }, [needsAuth, token, isOnline]);

  const handleLogin = async () => {
    setIsLoggingIn(true);
    setAuthNotice(null);
    setWorkspaceError(null);
    try {
      const result = await googleSignIn(authUser?.email);
      if (result.status === 'success') {
        setToken(result.accessToken);
        setUser(result.user);
        setNeedsAuth(false);
        if (!observerName && result.user.displayName) {
          setObserverName(result.user.displayName);
        }
      } else if (result.status === 'cancelled') {
        setAuthNotice(
          isEs
            ? 'La ventana de Google se cerró antes de completar. Haz clic nuevamente para conectar Sheets.'
            : 'Google popup was closed before completing. Click again to connect Sheets.'
        );
      } else {
        setAuthNotice(result.message);
      }
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleDisconnectSheets = () => {
    clearAccessToken();
    setToken(null);
    setNeedsAuth(true);
    setActiveSpreadsheet(null);
    setActiveSheetTab(null);
    setSyncedSightings?.([]);
    setSpreadsheets([]);
    setStatusBanner(null);
    setWorkspaceError(null);
  };

  // --- GPS CAPTURE HELPERS ---
  const captureShipGps = () => {
    if (!ownShip) {
      setGpsStatus('Navigation GPS telemetry unavailable.');
      return;
    }
    setLatInput(ownShip.lat.toFixed(6));
    setLonInput(ownShip.lon.toFixed(6));
    setGpsStatus(
      isEs
        ? `Posición GPS capturada (${ownShip.gpsSource === 'live' ? 'Real' : 'Simulación'}).`
        : `Captured ${ownShip.gpsSource === 'live' ? 'live' : 'simulated'} GPS position.`
    );
  };

  const captureBrowserGps = () => {
    if (!navigator.geolocation) {
      setGpsStatus('Browser geolocation is not supported on this device.');
      return;
    }
    setGpsStatus(isEs ? 'Adquiriendo señal GPS...' : 'Acquiring device GPS fix...');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLatInput(pos.coords.latitude.toFixed(6));
        setLonInput(pos.coords.longitude.toFixed(6));
        setGpsStatus(`Device GPS (±${Math.round(pos.coords.accuracy)}m).`);
      },
      () => {
        setGpsStatus('Could not access device GPS. Using current coordinates.');
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  };

  // --- PHOTO & AI ID HANDLERS ---
  const handlePhotoChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setStatusBanner({ type: 'error', message: 'Please select a valid image file.' });
      return;
    }
    if (file.size > 15 * 1024 * 1024) {
      setStatusBanner({ type: 'error', message: 'Photo must be smaller than 15 MB.' });
      return;
    }
    if (photoPreviewUrl) {
      URL.revokeObjectURL(photoPreviewUrl);
    }
    setPhotoFile(file);
    setPhotoPreviewUrl(URL.createObjectURL(file));
    setAiSuggestion(null);
    setAiError(null);
    setStatusBanner(null);
  };

  const clearSelectedPhoto = () => {
    if (photoPreviewUrl) {
      URL.revokeObjectURL(photoPreviewUrl);
    }
    setPhotoFile(null);
    setPhotoPreviewUrl(null);
    setExistingPhotoUrl('');
    setExistingPhotoFileName('');
    setExistingLocalPhotoKey(undefined);
    setAiSuggestion(null);
    setAiError(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleIdentifyWithAI = async () => {
    if (!photoFile) return;
    if (!isOnline) {
      setAiError(
        isEs
          ? 'La identificación por IA requiere conexión a internet. Guarda tu borrador sin conexión.'
          : 'AI photo identification requires an internet connection. Save offline and verify later.'
      );
      return;
    }
    setIsIdentifyingPhoto(true);
    setAiError(null);
    setAiSuggestion(null);
    try {
      const latNum = latInput.trim() !== '' ? Number(latInput) : null;
      const lonNum = lonInput.trim() !== '' ? Number(lonInput) : null;
      const suggestion = await identifySpeciesFromPhoto(
        photoFile,
        operationMode,
        language,
        {
          lat: latNum !== null && Number.isFinite(latNum) ? latNum : null,
          lon: lonNum !== null && Number.isFinite(lonNum) ? lonNum : null,
        },
        effectiveRegion
      );
      setAiSuggestion(suggestion);
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'Unable to identify photo.');
    } finally {
      setIsIdentifyingPhoto(false);
    }
  };

  const applyAiSuggestion = () => {
    if (!aiSuggestion) return;
    setCategory(aiSuggestion.category);
    const groups = TAXON_GROUPS_BY_CATEGORY[aiSuggestion.category];
    if (groups.includes(aiSuggestion.group)) {
      setFaunaType(aiSuggestion.group);
      setCustomFaunaType('');
    } else {
      setFaunaType('Other');
      setCustomFaunaType(aiSuggestion.group);
    }
    setIdentification(isEs ? aiSuggestion.commonNameEs : aiSuggestion.commonNameEn);
    setScientificName(aiSuggestion.scientificName);

    const actions =
      aiSuggestion.category === 'coastal_flora' || aiSuggestion.category === 'terrestrial_flora'
        ? FLORA_PHENOLOGY
        : FAUNA_ACTIONS;
    if (actions.includes(aiSuggestion.suggestedActionOrPhenology)) {
      setAction(aiSuggestion.suggestedActionOrPhenology);
      setCustomAction('');
    } else if (aiSuggestion.suggestedActionOrPhenology) {
      setAction('Other');
      setCustomAction(aiSuggestion.suggestedActionOrPhenology);
    }

    if (!notes.trim() && aiSuggestion.bcsNotes) {
      setNotes(aiSuggestion.bcsNotes);
    }
    setAiSuggestion(null);
  };

  const resetObservationForm = () => {
    setEditingRowNumber(null);
    setEditingLocalId(null);
    setEditingCloudSynced(false);
    setTimestamp(formatLocalDateTimeInput());
    setFaunaType(TAXON_GROUPS_BY_CATEGORY[category][0]);
    setCustomFaunaType('');
    setIdentification('');
    setScientificName('');
    setCount(1);
    setAction(isFloraCategory ? FLORA_PHENOLOGY[0] : FAUNA_ACTIONS[0]);
    setCustomAction('');
    setNotes('');
    setCoordUncertaintyInput('');
    setSeaStateInput('');
    setWaterTempInput('');
    setEffortMinutesInput('');
    setSamplingProtocolInput('');
    if (ownShip) {
      setLatInput(ownShip.lat.toFixed(6));
      setLonInput(ownShip.lon.toFixed(6));
    }
    setGpsStatus(null);
    clearSelectedPhoto();
  };

  const startEditObservation = (obs: CitizenScienceObservation) => {
    if (obs.syncStatus === 'synced' && obs.rowNumber) {
      setEditingRowNumber(obs.rowNumber);
      setEditingLocalId(null);
      setEditingCloudSynced(false);
    } else {
      setEditingRowNumber(null);
      setEditingLocalId(obs.id);
      setEditingCloudSynced(Boolean(obs.cloudSynced));
    }

    const cat = obs.category || 'marine_fauna';
    setCategory(cat);
    setTimestamp(obs.timestamp || formatLocalDateTimeInput());

    const validGroups = TAXON_GROUPS_BY_CATEGORY[cat];
    if (validGroups.includes(obs.faunaType)) {
      setFaunaType(obs.faunaType);
      setCustomFaunaType('');
    } else {
      setFaunaType('Other');
      setCustomFaunaType(obs.faunaType);
    }

    setIdentification(obs.identification);
    setScientificName(obs.scientificName || '');
    setCount(obs.count || 1);

    const validActions =
      cat === 'coastal_flora' || cat === 'terrestrial_flora' ? FLORA_PHENOLOGY : FAUNA_ACTIONS;
    if (validActions.includes(obs.action)) {
      setAction(obs.action);
      setCustomAction('');
    } else {
      setAction('Other');
      setCustomAction(obs.action);
    }

    if (obs.habitat) setHabitat(obs.habitat);
    if (obs.lifeStageOrCondition) setLifeStageOrCondition(obs.lifeStageOrCondition);
    setNotes(obs.notes);
    setLatInput(obs.lat !== null ? obs.lat.toFixed(6) : '');
    setLonInput(obs.lon !== null ? obs.lon.toFixed(6) : '');
    setObserverName(obs.observerName || observerName);
    setBoatName(obs.boatName || boatName);
    setCaptainName(obs.captainName || captainName);
    setGuideName(obs.guideName || guideName);

    const hasAcademic =
      obs.coordinateUncertaintyM != null ||
      obs.seaStateBeaufort != null ||
      obs.waterTempC != null ||
      obs.effortMinutes != null ||
      Boolean(obs.samplingProtocol);
    setCoordUncertaintyInput(
      obs.coordinateUncertaintyM != null ? String(obs.coordinateUncertaintyM) : ''
    );
    setSeaStateInput(obs.seaStateBeaufort != null ? String(obs.seaStateBeaufort) : '');
    setWaterTempInput(obs.waterTempC != null ? String(obs.waterTempC) : '');
    setEffortMinutesInput(obs.effortMinutes != null ? String(obs.effortMinutes) : '');
    setSamplingProtocolInput(obs.samplingProtocol || '');
    if (hasAcademic) {
      setShowAcademicFields(true);
    }

    setPhotoFile(null);
    if (photoPreviewUrl) {
      URL.revokeObjectURL(photoPreviewUrl);
      setPhotoPreviewUrl(null);
    }
    setExistingPhotoUrl(obs.photoUrl);
    setExistingPhotoFileName(obs.photoFileName);
    setExistingLocalPhotoKey(obs.localPhotoBlobKey);
    setStatusBanner(null);
  };

  const validateAndBuildDraft = (): CitizenScienceObservation | null => {
    const resolvedFaunaType = faunaType === 'Other' ? customFaunaType.trim() : faunaType;
    const resolvedAction = action === 'Other' ? customAction.trim() : action;
    const resolvedId = identification.trim();

    if (!resolvedFaunaType) {
      setStatusBanner({
        type: 'error',
        message: isEs ? 'Especifica el grupo taxonómico.' : 'Please specify the species group.',
      });
      return null;
    }
    if (!resolvedId) {
      setStatusBanner({
        type: 'error',
        message: isEs ? 'Ingresa el nombre común o identificación.' : 'Please enter the species identification.',
      });
      return null;
    }

    const parsedLat = latInput.trim() !== '' ? Number(latInput) : null;
    const parsedLon = lonInput.trim() !== '' ? Number(lonInput) : null;
    if (
      (parsedLat !== null && (!Number.isFinite(parsedLat) || parsedLat < -90 || parsedLat > 90)) ||
      (parsedLon !== null && (!Number.isFinite(parsedLon) || parsedLon < -180 || parsedLon > 180))
    ) {
      setStatusBanner({
        type: 'error',
        message: 'Please enter valid WGS-84 coordinates (Lat -90..90, Lon -180..180).',
      });
      return null;
    }

    const parseOptNum = (raw: string, min: number, max: number): number | undefined => {
      if (!raw.trim()) return undefined;
      const n = Number(raw);
      if (!Number.isFinite(n)) return undefined;
      return Math.max(min, Math.min(max, n));
    };

    const id = editingLocalId || `local-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

    return {
      id,
      rowNumber: editingRowNumber ?? undefined,
      timestamp: timestamp.trim() || formatLocalDateTimeInput(),
      category,
      faunaType: resolvedFaunaType,
      identification: resolvedId,
      scientificName: scientificName.trim(),
      count: Math.max(1, Math.round(Number(count) || 1)),
      action: resolvedAction,
      habitat,
      lifeStageOrCondition,
      notes: notes.trim(),
      lat: parsedLat,
      lon: parsedLon,
      gpsCoordinates:
        parsedLat !== null && parsedLon !== null
          ? `${parsedLat.toFixed(6)}, ${parsedLon.toFixed(6)}`
          : '',
      observerName: observerName.trim(),
      boatName: boatName.trim(),
      captainName: captainName.trim(),
      guideName: guideName.trim(),
      photoUrl: existingPhotoUrl,
      photoFileName: photoFile ? photoFile.name : existingPhotoFileName,
      weatherSnapshot: buildWeatherSnapshotString(),
      operationMode,
      syncStatus: 'pending_sync',
      cloudSynced: editingCloudSynced || undefined,
      updatedAtMs: Date.now(),
      localPhotoBlobKey: existingLocalPhotoKey,
      coordinateUncertaintyM: parseOptNum(coordUncertaintyInput, 0, 100000),
      seaStateBeaufort: seaStateInput.trim() || undefined,
      waterTempC: parseOptNum(waterTempInput, -5, 50),
      effortMinutes: parseOptNum(effortMinutesInput, 0, 10000),
      samplingProtocol: samplingProtocolInput.trim() || undefined,
    };
  };

  // --- SAVE TO OFFLINE INDEXEDDB + USER CLOUD ACCOUNT ---
  const handleSaveOfflineDraft = async () => {
    const draft = validateAndBuildDraft();
    if (!draft || !upsertLocalSighting) return;

    setIsSubmitting(true);
    setStatusBanner(null);
    try {
      let photoKey = draft.localPhotoBlobKey;
      if (photoFile) {
        photoKey = `photo-${draft.id}`;
        await saveOfflinePhotoBlob(photoKey, photoFile);
      }

      const finalObs: CitizenScienceObservation = {
        ...draft,
        localPhotoBlobKey: photoKey,
        syncStatus: 'pending_sync',
      };

      const wasEditing = Boolean(editingLocalId);
      await upsertLocalSighting(finalObs);
      resetObservationForm();
      setStatusBanner({
        type: 'success',
        message: authUser
          ? isEs
            ? wasEditing
              ? 'Observación actualizada localmente y sincronizada en tu cuenta.'
              : 'Observación guardada localmente y sincronizada en tu cuenta.'
            : wasEditing
              ? 'Observation updated locally and synced to your account.'
              : 'Observation saved locally and synced to your account.'
          : isEs
            ? 'Observación guardada en almacenamiento local sin conexión. Lista para exportar o sincronizar.'
            : 'Observation saved to offline field queue. Ready to export or sync.',
      });
    } catch (err) {
      setStatusBanner({
        type: 'error',
        message: err instanceof Error ? err.message : 'Failed to save local observation.',
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  // --- CREATE SPREADSHEET (WITH EXPLICIT CONFIRMATION) ---
  const requestCreateSpreadsheet = () => {
    if (!token) return;
    const title = newSheetTitle.trim() || 'AuraNav Baja Sur Citizen Science Log';
    setConfirmDialog({
      title: isEs ? '¿Crear nueva Hoja de Google?' : 'Create New Google Sheet?',
      description: isEs
        ? 'Se creará una nueva hoja de cálculo en tu Google Drive con las 20 columnas de Flora y Fauna de Baja California Sur.'
        : 'This will create a new spreadsheet in your Google Drive with 20 pre-configured Flora & Fauna Citizen Science columns.',
      details: [
        { label: 'Spreadsheet Title', value: title },
        { label: 'Initial Tab', value: 'Sightings' },
        {
          label: 'Schema',
          value: 'Timestamp, Group, ID, Scientific Name, Category, Count, Behavior/Phenology, Habitat, Stage, GPS, Weather, Crew, Photo',
        },
      ],
      confirmLabel: isEs ? 'Crear Hoja de Google' : 'Create Google Sheet',
      variant: 'primary',
      onConfirm: async () => {
        setIsSubmitting(true);
        setWorkspaceError(null);
        setStatusBanner(null);
        try {
          const created = await createSightingsSpreadsheet(token, title);
          setActiveSpreadsheet(created);
          setActiveSheetTab(created.sheets[0]);
          setHasHeaderRow(true);
          setSyncedSightings?.([]);
          setShowCreateSheetInput(false);
          setSpreadsheets((prev) => [
            {
              id: created.spreadsheetId,
              name: created.title,
              webViewLink: created.spreadsheetUrl,
              modifiedTime: new Date().toISOString(),
            },
            ...prev,
          ]);
          try {
            localStorage.setItem(LAST_SHEET_ID_KEY, created.spreadsheetId);
          } catch {
            // ignore
          }
          setStatusBanner({
            type: 'success',
            message: `Created "${created.title}" and connected it to Citizen Science.`,
          });
        } catch (err) {
          handleApiError(err, 'Failed to create Google Sheet.');
        } finally {
          setIsSubmitting(false);
        }
      },
    });
  };

  // --- SUBMIT / UPDATE DIRECTLY TO GOOGLE SHEET (WITH EXPLICIT CONFIRMATION) ---
  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const draft = validateAndBuildDraft();
    if (!draft) return;

    // If offline, signed out, or no Google Sheet selected (and not editing a synced row), save to offline queue
    if (!isOnline || !token || !activeSpreadsheet || !activeSheetTab) {
      if (editingRowNumber !== null) {
        setStatusBanner({
          type: 'error',
          message: 'Connect to Google Sheets while online to update a synced spreadsheet row.',
        });
        return;
      }
      void handleSaveOfflineDraft();
      return;
    }

    const isEditingSyncedRow = editingRowNumber !== null;
    const catMeta = OBSERVATION_CATEGORIES.find((c) => c.id === draft.category);

    setConfirmDialog({
      title: isEditingSyncedRow
        ? `Update Sighting in Row ${editingRowNumber}?`
        : 'Log Sighting to Google Sheet?',
      description: isEditingSyncedRow
        ? `This will overwrite row ${editingRowNumber} in "${activeSpreadsheet.title}" (${activeSheetTab.title}).`
        : `This will append a new Flora/Fauna row to "${activeSpreadsheet.title}" (${activeSheetTab.title})${
            photoFile ? ' and upload the attached photo to your Google Drive' : ''
          }.`,
      details: [
        { label: 'Target Sheet', value: `${activeSpreadsheet.title} → ${activeSheetTab.title}` },
        {
          label: 'Category & Species',
          value: `${catMeta?.labelEn ?? draft.category} · ${draft.identification}${
            draft.scientificName ? ` (${draft.scientificName})` : ''
          } ×${draft.count}`,
        },
        { label: isFloraCategory ? 'Phenology' : 'Behavior', value: draft.action || '—' },
        { label: 'GPS (WGS-84)', value: draft.gpsCoordinates || 'Not recorded' },
        {
          label: operationMode === 'land' ? 'Observer / Vehicle' : 'Observer / Vessel',
          value: `${draft.observerName || '—'} / ${draft.boatName || '—'}`,
        },
        ...(photoFile
          ? [{ label: 'Photo Upload', value: `${photoFile.name} (to Google Drive)` }]
          : existingPhotoFileName
            ? [{ label: 'Attached Photo', value: existingPhotoFileName }]
            : []),
      ],
      confirmLabel: isEditingSyncedRow ? 'Confirm Update' : 'Confirm & Save to Sheet',
      variant: 'primary',
      onConfirm: async () => {
        setIsSubmitting(true);
        setWorkspaceError(null);
        setStatusBanner(null);
        try {
          let finalPhotoUrl = existingPhotoUrl;
          let finalPhotoFileName = existingPhotoFileName;

          if (photoFile) {
            const uploaded = await uploadObservationPhoto(
              token,
              photoFile,
              `${draft.faunaType}_${draft.identification}`,
              photoFile.name
            );
            finalPhotoUrl = uploaded.webViewLink;
            finalPhotoFileName = uploaded.name;
          }

          const finalObservation: CitizenScienceObservation = {
            ...draft,
            photoUrl: finalPhotoUrl,
            photoFileName: finalPhotoFileName,
            syncStatus: 'synced',
          };

          if (isEditingSyncedRow && editingRowNumber !== null) {
            await updateObservationRow(
              token,
              activeSpreadsheet.spreadsheetId,
              activeSheetTab.title,
              editingRowNumber,
              finalObservation
            );
            setStatusBanner({
              type: 'success',
              message: `Updated row ${editingRowNumber} in "${activeSpreadsheet.title}".`,
            });
          } else {
            await appendObservationRow(
              token,
              activeSpreadsheet.spreadsheetId,
              activeSheetTab.title,
              finalObservation,
              !hasHeaderRow && syncedSightings.length === 0
            );
            // If we were editing a local draft and chose to sync it directly, clear the local draft
            if (editingLocalId && removeLocalSighting) {
              if (existingLocalPhotoKey) await deleteOfflinePhotoBlob(existingLocalPhotoKey);
              await removeLocalSighting(editingLocalId);
            }
            setStatusBanner({
              type: 'success',
              message: `Observation logged to "${activeSpreadsheet.title}" (${activeSheetTab.title}).`,
            });
          }

          resetObservationForm();
          await loadObservationsForTab(token, activeSpreadsheet.spreadsheetId, activeSheetTab);
        } catch (err) {
          handleApiError(err, 'Failed to save observation to Google Sheet.');
        } finally {
          setIsSubmitting(false);
        }
      },
    });
  };

  // --- SYNC PENDING OFFLINE QUEUE TO GOOGLE SHEETS (WITH EXPLICIT CONFIRMATION) ---
  const requestSyncPendingQueue = () => {
    if (!token || !activeSpreadsheet || !activeSheetTab || pendingLocalSightings.length === 0) return;

    const previewItems = pendingLocalSightings.slice(0, 6).map((obs, i) => ({
      label: `#${i + 1} ${obs.identification}`,
      value: `${obs.gpsCoordinates || 'No GPS'}${obs.localPhotoBlobKey ? ' · +Photo' : ''}`,
    }));
    if (pendingLocalSightings.length > 6) {
      previewItems.push({
        label: 'Additional drafts',
        value: `+${pendingLocalSightings.length - 6} more observations`,
      });
    }

    setConfirmDialog({
      title: isEs
        ? `¿Sincronizar ${pendingLocalSightings.length} observaciones pendientes?`
        : `Sync ${pendingLocalSightings.length} Pending Field Observation(s)?`,
      description: `This will append ${pendingLocalSightings.length} offline draft(s) to "${activeSpreadsheet.title}" (${activeSheetTab.title}) and upload any queued field photos to Google Drive.`,
      details: [
        { label: 'Target Sheet', value: `${activeSpreadsheet.title} → ${activeSheetTab.title}` },
        ...previewItems,
      ],
      confirmLabel: isEs ? 'Confirmar y Sincronizar' : 'Confirm & Sync All',
      variant: 'primary',
      onConfirm: async () => {
        setIsSubmitting(true);
        setWorkspaceError(null);
        setStatusBanner(null);
        let syncedCount = 0;
        let needsHeader = !hasHeaderRow && syncedSightings.length === 0;
        try {
          for (const draft of pendingLocalSightings) {
            let photoUrl = draft.photoUrl;
            let photoFileName = draft.photoFileName;

            if (draft.localPhotoBlobKey) {
              const storedPhoto = await getOfflinePhotoBlob(draft.localPhotoBlobKey);
              if (storedPhoto) {
                const uploaded = await uploadObservationPhoto(
                  token,
                  storedPhoto.blob,
                  `${draft.faunaType}_${draft.identification}`,
                  storedPhoto.fileName
                );
                photoUrl = uploaded.webViewLink;
                photoFileName = uploaded.name;
              }
            }

            await appendObservationRow(
              token,
              activeSpreadsheet.spreadsheetId,
              activeSheetTab.title,
              {
                ...draft,
                photoUrl,
                photoFileName,
                syncStatus: 'synced',
              },
              needsHeader
            );
            needsHeader = false;

            if (draft.localPhotoBlobKey) {
              await deleteOfflinePhotoBlob(draft.localPhotoBlobKey);
            }
            if (removeLocalSighting) {
              await removeLocalSighting(draft.id);
            }
            syncedCount++;
          }

          setStatusBanner({
            type: 'success',
            message: `Synced ${syncedCount} field observation(s) to "${activeSpreadsheet.title}".`,
          });
          await loadObservationsForTab(token, activeSpreadsheet.spreadsheetId, activeSheetTab);
        } catch (err) {
          handleApiError(
            err,
            `Synced ${syncedCount} of ${pendingLocalSightings.length} observations before an error occurred.`
          );
          if (syncedCount > 0) {
            await loadObservationsForTab(token, activeSpreadsheet.spreadsheetId, activeSheetTab);
          }
        } finally {
          setIsSubmitting(false);
        }
      },
    });
  };

  // --- DELETE SIGHTING (SYNCED OR LOCAL, WITH EXPLICIT CONFIRMATION) ---
  const requestDeleteObservation = (obs: CitizenScienceObservation) => {
    if (obs.syncStatus !== 'synced') {
      setConfirmDialog({
        title: isEs ? '¿Eliminar borrador local?' : 'Delete Local Field Draft?',
        description: 'This removes the unsynced observation from this device’s offline storage.',
        details: [
          { label: 'Species', value: `${obs.identification} (${obs.faunaType})` },
          { label: 'Timestamp', value: obs.timestamp || '—' },
        ],
        confirmLabel: isEs ? 'Eliminar' : 'Delete Draft',
        variant: 'danger',
        onConfirm: async () => {
          if (obs.localPhotoBlobKey) await deleteOfflinePhotoBlob(obs.localPhotoBlobKey);
          if (removeLocalSighting) await removeLocalSighting(obs.id);
          if (editingLocalId === obs.id) resetObservationForm();
          setStatusBanner({ type: 'success', message: 'Removed local draft from device.' });
        },
      });
      return;
    }

    if (!token || !activeSpreadsheet || !activeSheetTab || !obs.rowNumber) return;
    const rowNumber = obs.rowNumber;

    setConfirmDialog({
      title: `Delete Row ${rowNumber} from Google Sheet?`,
      description: `This will permanently delete this sighting row from "${activeSpreadsheet.title}" (${activeSheetTab.title}).`,
      details: [
        { label: 'Row Number', value: `Row ${rowNumber}` },
        { label: 'Species', value: `${obs.faunaType || '—'} — ${obs.identification || '—'}` },
        { label: 'Timestamp', value: obs.timestamp || '—' },
        { label: 'Observer', value: obs.observerName || '—' },
      ],
      confirmLabel: 'Delete Row',
      variant: 'danger',
      onConfirm: async () => {
        setIsSubmitting(true);
        setWorkspaceError(null);
        setStatusBanner(null);
        try {
          await deleteObservationRow(
            token,
            activeSpreadsheet.spreadsheetId,
            activeSheetTab.sheetId,
            rowNumber
          );
          if (editingRowNumber === rowNumber) {
            resetObservationForm();
          }
          setStatusBanner({
            type: 'success',
            message: `Deleted row ${rowNumber} from "${activeSpreadsheet.title}".`,
          });
          await loadObservationsForTab(token, activeSpreadsheet.spreadsheetId, activeSheetTab);
        } catch (err) {
          handleApiError(err, 'Failed to delete sighting row.');
        } finally {
          setIsSubmitting(false);
        }
      },
    });
  };

  const filteredObservations = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allSightings.filter((obs) => {
      if (filterCategory !== 'ALL' && obs.category !== filterCategory) return false;
      const isSyncedAny = obs.syncStatus === 'synced' || Boolean(obs.cloudSynced);
      if (filterSyncStatus === 'pending' && isSyncedAny) return false;
      if (filterSyncStatus === 'synced' && !isSyncedAny) return false;
      if (!q) return true;
      return [
        obs.faunaType,
        obs.identification,
        obs.scientificName,
        obs.action,
        obs.habitat,
        obs.notes,
        obs.observerName,
        obs.boatName,
        obs.captainName,
        obs.guideName,
        obs.gpsCoordinates,
        obs.samplingProtocol ?? '',
      ]
        .join(' ')
        .toLowerCase()
        .includes(q);
    });
  }, [allSightings, searchQuery, filterCategory, filterSyncStatus]);

  const cloudSyncedLocalCount = useMemo(
    () => localSightings.filter((o) => Boolean(o.cloudSynced)).length,
    [localSightings]
  );

  const canWriteToCloud = Boolean(isOnline && !needsAuth && token && activeSpreadsheet && activeSheetTab);

  return (
    <div className="h-full w-full flex flex-col bg-white dark:bg-navy-900 text-slate-900 dark:text-slate-100 overflow-y-auto lg:overflow-hidden transition-colors">
      {/* Header */}
      <header className="px-3 sm:px-5 py-3 bg-white/95 dark:bg-navy-900/95 border-b border-slate-200 dark:border-navy-800 flex flex-wrap items-center justify-between gap-2.5 sm:gap-3 shrink-0">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-lg bg-cyan-50 dark:bg-cyan-600/15 border border-cyan-200 dark:border-cyan-500/30 flex items-center justify-center text-cyan-700 dark:text-cyan-300">
            <i className="fas fa-binoculars"></i>
          </div>
          <div>
            <h1 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white leading-tight">
              {isEs
                ? `Ciencia Ciudadana — ${effectiveRegionMeta.shortNameEs}`
                : `Citizen Science — ${effectiveRegionMeta.shortNameEn} Flora & Fauna`}
            </h1>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              {isEs
                ? 'Registro sin conexión · Identificación regional de especies · Sincronización en la nube y Sheets'
                : 'Offline-first field log · Region-aware species ID · Cloud & optional Google Sheets sync'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {pendingLocalSightings.length > 0 && canWriteToCloud && (
            <button
              type="button"
              onClick={requestSyncPendingQueue}
              disabled={isSubmitting}
              className="px-3 py-1.5 rounded-md bg-emerald-600 hover:bg-emerald-500 text-xs font-semibold text-white transition-colors whitespace-nowrap"
            >
              <i className="fas fa-cloud-upload-alt mr-1.5"></i>
              {isEs
                ? `Sincronizar pendientes (${pendingLocalSightings.length})`
                : `Sync Pending (${pendingLocalSightings.length})`}
            </button>
          )}

          {!isCheckingAuth && needsAuth && (
            authUser ? (
              <button
                type="button"
                onClick={handleLogin}
                disabled={isLoggingIn || !isOnline}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold shadow-sm transition-colors disabled:opacity-50 whitespace-nowrap"
              >
                <i className={`fas ${isLoggingIn ? 'fa-spinner fa-spin' : 'fa-table'}`}></i>
                <span>
                  {isLoggingIn
                    ? isEs
                      ? 'Conectando...'
                      : 'Connecting...'
                    : isEs
                      ? 'Conectar Google Sheets'
                      : 'Connect Google Sheets'}
                </span>
              </button>
            ) : (
              <GoogleSignInButton
                onClick={handleLogin}
                disabled={isLoggingIn || !isOnline}
                label={isEs ? 'Iniciar sesión con Google' : 'Sign in with Google'}
              />
            )
          )}

          {!isCheckingAuth && !needsAuth && user && (
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-500/40 text-[11px] font-semibold text-emerald-800 dark:text-emerald-300">
                <i className="fas fa-check-circle"></i>
                {isEs ? 'Sheets Conectado' : 'Sheets Connected'}
              </span>
              <button
                type="button"
                onClick={handleDisconnectSheets}
                className="px-2 py-1 rounded-md bg-slate-100 hover:bg-slate-200 dark:bg-navy-800 dark:hover:bg-navy-700 border border-slate-300 dark:border-navy-700 text-[11px] font-medium text-slate-700 dark:text-slate-300 transition-colors"
                title={isEs ? 'Desconectar sincronización de Sheets sin cerrar sesión' : 'Disconnect Sheets sync without signing out'}
              >
                {isEs ? 'Desconectar Sheets' : 'Disconnect Sheets'}
              </button>
            </div>
          )}
        </div>
      </header>

      {/* Google Sheets Cloud Sync Strip (Only real Google Drive/Sheets data when signed in) */}
      <section className="px-4 sm:px-5 py-2.5 bg-slate-50 dark:bg-navy-950/60 border-b border-slate-200 dark:border-navy-800 shrink-0 space-y-2">
        {needsAuth ? (
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-400">
            <div className="flex items-center gap-2">
              <i
                className={`fas ${
                  authUser
                    ? 'fa-check-circle text-emerald-600 dark:text-emerald-400'
                    : 'fa-database text-cyan-600 dark:text-cyan-400'
                }`}
              ></i>
              <span>
                {authUser
                  ? isEs
                    ? `Sesión activa (${authUser.email}): tus avistamientos se sincronizan automáticamente en la nube de AuraNav. Usa "Conectar Google Sheets" si también deseas exportar a una hoja de cálculo.`
                    : `Signed in as ${authUser.email}: your sightings auto-sync to your AuraNav Cloud account. Click "Connect Google Sheets" only if you also want live spreadsheet sync in this session.`
                  : isEs
                    ? 'Modo local activo: registra observaciones y fotos sin conexión ahora; inicia sesión con Google arriba para sincronizar a la nube y Sheets.'
                    : 'Offline mode active: log sightings & photos on-device now, or sign in with Google once to sync with AuraNav Cloud and Sheets.'}
              </span>
            </div>
            {authNotice && <span className="text-amber-700 dark:text-amber-300">{authNotice}</span>}
          </div>
        ) : (
          <>
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-2 flex-1 min-w-0 w-full sm:w-auto">
                <label className="text-xs font-semibold text-slate-600 dark:text-slate-400 whitespace-nowrap">
                  <i className="fas fa-table text-emerald-600 dark:text-emerald-400 mr-1"></i>Sheet:
                </label>
                <select
                  value={activeSpreadsheet?.spreadsheetId ?? ''}
                  onChange={(e) => {
                    if (e.target.value && token) {
                      void connectSpreadsheetById(token, e.target.value);
                    }
                  }}
                  disabled={isLoadingSheetsList || !isOnline}
                  className="flex-1 bg-white dark:bg-navy-900 border border-slate-300 dark:border-navy-700 rounded-md px-2.5 py-1.5 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-cyan-500"
                >
                  <option value="">
                    {isLoadingSheetsList
                      ? isEs
                        ? 'Cargando hojas de AuraNav...'
                        : 'Loading AuraNav Sheets...'
                      : spreadsheets.length > 0
                        ? isEs
                          ? '— Seleccionar hoja de AuraNav —'
                          : '— Select AuraNav Google Sheet —'
                        : isEs
                          ? '— Sin hojas aún (haz clic en Nueva Hoja) —'
                          : '— No AuraNav Sheets yet (click New Sheet) —'}
                  </option>
                  {spreadsheets.map((sheet) => (
                    <option key={sheet.id} value={sheet.id}>
                      {sheet.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-center gap-1.5 flex-1 min-w-0 w-full sm:w-auto">
                <input
                  type="text"
                  value={sheetInput}
                  onChange={(e) => setSheetInput(e.target.value)}
                  placeholder={
                    isEs
                      ? 'URL o ID de hoja creada en AuraNav...'
                      : 'Paste AuraNav Sheet URL or ID...'
                  }
                  className="flex-1 bg-white dark:bg-navy-900 border border-slate-300 dark:border-navy-700 rounded-md px-2.5 py-1.5 text-xs text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-slate-500 focus:outline-none focus:border-cyan-500"
                />
                <button
                  type="button"
                  onClick={() => token && void connectSpreadsheetById(token, sheetInput)}
                  disabled={!sheetInput.trim() || isLoadingObservations || !isOnline}
                  className="px-3 py-1.5 rounded-md bg-slate-100 hover:bg-slate-200 dark:bg-navy-800 dark:hover:bg-navy-700 border border-slate-300 dark:border-navy-700 text-xs font-semibold text-slate-800 dark:text-white disabled:opacity-40"
                >
                  {isEs ? 'Conectar' : 'Connect'}
                </button>
              </div>

              <button
                type="button"
                onClick={() => setShowCreateSheetInput((v) => !v)}
                disabled={!isOnline}
                className="px-3 py-1.5 rounded-md bg-emerald-600/90 hover:bg-emerald-500 text-xs font-semibold text-white disabled:opacity-40 whitespace-nowrap"
              >
                <i className="fas fa-plus mr-1"></i>
                {isEs ? 'Nueva Hoja' : 'New Sheet'}
              </button>
            </div>

            {showCreateSheetInput && (
              <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-200 dark:border-navy-800">
                <input
                  type="text"
                  value={newSheetTitle}
                  onChange={(e) => setNewSheetTitle(e.target.value)}
                  placeholder="New spreadsheet title"
                  className="flex-1 min-w-0 bg-white dark:bg-navy-900 border border-slate-300 dark:border-navy-700 rounded-md px-2.5 py-1.5 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-emerald-500"
                />
                <button
                  type="button"
                  onClick={requestCreateSpreadsheet}
                  disabled={isSubmitting}
                  className="px-3 py-1.5 rounded-md bg-emerald-600 hover:bg-emerald-500 text-xs font-semibold text-white"
                >
                  Create &amp; Connect
                </button>
                <button
                  type="button"
                  onClick={() => setShowCreateSheetInput(false)}
                  className="px-2.5 py-1.5 rounded-md bg-slate-200 hover:bg-slate-300 dark:bg-navy-800 dark:hover:bg-navy-700 text-xs text-slate-700 dark:text-slate-300"
                >
                  Cancel
                </button>
              </div>
            )}

            {activeSpreadsheet && activeSheetTab && (
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex flex-wrap items-center gap-3">
                  <span className="text-emerald-700 dark:text-emerald-300 font-semibold">
                    <i className="fas fa-check-circle mr-1"></i>
                    {activeSpreadsheet.title}
                  </span>
                  <span className="text-slate-400 dark:text-slate-500">·</span>
                  <div className="flex items-center gap-1.5">
                    <span className="text-slate-600 dark:text-slate-400">Tab:</span>
                    <select
                      value={activeSheetTab.title}
                      onChange={(e) => {
                        const selected = activeSpreadsheet.sheets.find((s) => s.title === e.target.value);
                        if (selected && token) {
                          setActiveSheetTab(selected);
                          void loadObservationsForTab(token, activeSpreadsheet.spreadsheetId, selected);
                        }
                      }}
                      className="bg-white dark:bg-navy-900 border border-slate-300 dark:border-navy-700 rounded px-2 py-0.5 text-xs text-slate-900 dark:text-white"
                    >
                      {activeSpreadsheet.sheets.map((tab) => (
                        <option key={tab.sheetId} value={tab.title}>
                          {tab.title}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() =>
                      token &&
                      loadObservationsForTab(token, activeSpreadsheet.spreadsheetId, activeSheetTab)
                    }
                    disabled={isLoadingObservations || !isOnline}
                    className="text-cyan-700 hover:text-cyan-800 dark:text-cyan-300 dark:hover:text-cyan-200 disabled:opacity-50"
                  >
                    <i className={`fas fa-sync mr-1 ${isLoadingObservations ? 'fa-spin' : ''}`}></i>
                    Refresh
                  </button>
                  <a
                    href={activeSpreadsheet.spreadsheetUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-cyan-700 hover:text-cyan-800 dark:text-cyan-300 dark:hover:text-cyan-200 underline"
                  >
                    Open Sheet <i className="fas fa-external-link-alt ml-1 text-[10px]"></i>
                  </a>
                </div>
              </div>
            )}
          </>
        )}
      </section>

      {/* Status Banners */}
      {(workspaceError || statusBanner) && (
        <div className="px-4 sm:px-5 pt-2.5 shrink-0 space-y-2">
          {workspaceError && (
            <div className="p-2.5 rounded-lg bg-red-50 dark:bg-red-950/60 border border-red-300 dark:border-red-500/50 text-red-900 dark:text-red-200 text-xs flex items-center justify-between gap-3">
              <span>
                <i className="fas fa-exclamation-circle text-red-600 dark:text-red-400 mr-2"></i>
                {workspaceError}
              </span>
              <button
                type="button"
                onClick={() => setWorkspaceError(null)}
                className="text-red-700 dark:text-red-300 hover:text-red-950 dark:hover:text-white font-bold"
              >
                &times;
              </button>
            </div>
          )}
          {statusBanner && (
            <div
              className={`p-2.5 rounded-lg border text-xs flex items-center justify-between gap-3 ${
                statusBanner.type === 'success'
                  ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-300 dark:border-emerald-500/40 text-emerald-900 dark:text-emerald-200'
                  : 'bg-red-50 dark:bg-red-950/60 border-red-300 dark:border-red-500/50 text-red-900 dark:text-red-200'
              }`}
            >
              <span>
                <i
                  className={`fas mr-2 ${
                    statusBanner.type === 'success'
                      ? 'fa-check-circle text-emerald-600 dark:text-emerald-400'
                      : 'fa-exclamation-triangle text-red-600 dark:text-red-400'
                  }`}
                ></i>
                {statusBanner.message}
              </span>
              <button
                type="button"
                onClick={() => setStatusBanner(null)}
                className="opacity-75 hover:opacity-100 font-bold"
              >
                &times;
              </button>
            </div>
          )}
        </div>
      )}

      {/* Main Split Workspace */}
      <div className="flex-grow min-h-0 grid grid-cols-1 lg:grid-cols-12 overflow-y-auto lg:overflow-hidden">
        {/* Left: Observation Entry Form */}
        <div className="lg:col-span-5 border-b lg:border-b-0 lg:border-r border-slate-200 dark:border-navy-800 p-4 sm:p-5 lg:overflow-y-auto">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <i
                className={`fas ${
                  editingRowNumber || editingLocalId
                    ? 'fa-edit text-amber-600 dark:text-amber-400'
                    : 'fa-plus-circle text-cyan-600 dark:text-cyan-400'
                }`}
              ></i>
              {editingRowNumber
                ? `Editing Sheet Row ${editingRowNumber}`
                : editingLocalId
                  ? editingCloudSynced
                    ? isEs
                      ? 'Editando Avistamiento (Cuenta)'
                      : 'Editing Synced Sighting'
                    : isEs
                      ? 'Editando Borrador Local'
                      : 'Editing Local Draft'
                  : isEs
                    ? 'Nueva Observación de Campo'
                    : 'Log Field Observation'}
            </h2>
            {(editingRowNumber || editingLocalId) && (
              <button
                type="button"
                onClick={resetObservationForm}
                className="text-xs text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white underline"
              >
                {isEs ? 'Cancelar' : 'Cancel Edit'}
              </button>
            )}
          </div>

          <form onSubmit={handleFormSubmit} className="space-y-3.5">
            {/* 4-Category Selector */}
            <div className="grid grid-cols-2 gap-1.5">
              {OBSERVATION_CATEGORIES.map((cat) => {
                const active = category === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => handleCategorySwitch(cat.id)}
                    className={`px-2.5 py-2 rounded-lg border text-left text-xs font-semibold transition-colors flex items-center gap-2 ${
                      active
                        ? 'bg-cyan-50 dark:bg-navy-800 border-cyan-500 dark:border-cyan-400 text-cyan-950 dark:text-white'
                        : 'bg-slate-50 dark:bg-navy-950/50 border-slate-200 dark:border-navy-800 text-slate-600 dark:text-slate-400 hover:border-slate-300 dark:hover:border-navy-700 hover:text-slate-900 dark:hover:text-slate-200'
                    }`}
                  >
                    <i className={`fas ${cat.icon}`} style={{ color: cat.color }}></i>
                    <span className="truncate">{isEs ? cat.labelEs : cat.labelEn}</span>
                  </button>
                );
              })}
            </div>

            {/* Bioregion Auto-Detect Selector + Regional Species Quick-Select */}
            <div className="bg-slate-50 dark:bg-navy-950/60 border border-slate-200 dark:border-navy-800 rounded-lg p-2.5 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-1.5">
                <label className="text-[11px] font-semibold text-cyan-700 dark:text-cyan-300 flex items-center gap-1">
                  <i className="fas fa-globe-americas"></i>
                  <span>
                    {isEs ? 'Bioregión de Identificación' : 'Species ID Bioregion'}
                  </span>
                </label>
                <span className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-cyan-50 dark:bg-cyan-950/50 border border-cyan-200 dark:border-cyan-500/30 text-cyan-800 dark:text-cyan-300">
                  {regionSelection === 'auto'
                    ? isEs
                      ? `Auto: ${effectiveRegionMeta.shortNameEs}`
                      : `Auto: ${effectiveRegionMeta.shortNameEn}`
                    : isEs
                      ? effectiveRegionMeta.shortNameEs
                      : effectiveRegionMeta.shortNameEn}
                </span>
              </div>

              {setRegionSelection && (
                <select
                  value={regionSelection}
                  onChange={(e) => setRegionSelection(e.target.value as RegionSelection)}
                  aria-label={isEs ? 'Seleccionar bioregión' : 'Select bioregion'}
                  className="w-full bg-white dark:bg-navy-900 border border-slate-300 dark:border-navy-700 rounded-md px-2.5 py-1.5 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-cyan-500"
                >
                  <option value="auto">
                    {isEs
                      ? `Auto-detectar por GPS (${effectiveRegionMeta.shortNameEs})`
                      : `Auto-Detect from GPS (${effectiveRegionMeta.shortNameEn})`}
                  </option>
                  {BIOREGIONS.map((reg) => (
                    <option key={reg.id} value={reg.id}>
                      {isEs ? reg.nameEs : reg.nameEn}
                    </option>
                  ))}
                </select>
              )}

              <div>
                <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  <i className="fas fa-book-open mr-1 text-cyan-600 dark:text-cyan-400"></i>
                  {isEs
                    ? `Catálogo rápido — ${effectiveRegionMeta.shortNameEs}`
                    : `${effectiveRegionMeta.shortNameEn} Species Quick-Fill`}
                </label>
                <select
                  value=""
                  onChange={(e) => handleSelectSpeciesPreset(e.target.value)}
                  className="w-full bg-white dark:bg-navy-900 border border-slate-300 dark:border-navy-700 rounded-md px-2.5 py-1.5 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-cyan-500"
                >
                  <option value="">
                    {isEs
                      ? `— Elegir especie común (${speciesPresetsForCategory.length}) —`
                      : `— Select common species (${speciesPresetsForCategory.length}) —`}
                  </option>
                  {speciesPresetsForCategory.map((sp) => (
                    <option key={sp.scientificName} value={sp.scientificName}>
                      {isEs ? `${sp.nameEs} (${sp.nameEn})` : `${sp.nameEn} (${sp.nameEs})`} — {sp.scientificName}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Timestamp & Count */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  {isEs ? 'Fecha y Hora' : 'Date & Time'}
                </label>
                <div className="flex gap-1.5">
                  <input
                    type="datetime-local"
                    value={timestamp}
                    onChange={(e) => setTimestamp(e.target.value)}
                    className="flex-1 bg-white dark:bg-navy-950 border border-slate-300 dark:border-navy-700 rounded-md px-2.5 py-1.5 text-xs font-mono text-slate-900 dark:text-white focus:outline-none focus:border-cyan-500"
                  />
                  <button
                    type="button"
                    onClick={() => setTimestamp(formatLocalDateTimeInput())}
                    className="px-2.5 py-1.5 rounded-md bg-slate-100 hover:bg-slate-200 dark:bg-navy-800 dark:hover:bg-navy-700 border border-slate-300 dark:border-navy-700 text-xs text-cyan-700 dark:text-cyan-300"
                  >
                    {isEs ? 'Ahora' : 'Now'}
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  {isEs ? 'Cantidad' : 'Count'}
                </label>
                <input
                  type="number"
                  min={1}
                  max={100000}
                  value={count}
                  onChange={(e) => setCount(Math.max(1, Number(e.target.value) || 1))}
                  className="w-full bg-white dark:bg-navy-950 border border-slate-300 dark:border-navy-700 rounded-md px-2.5 py-1.5 text-xs font-mono text-slate-900 dark:text-white focus:outline-none focus:border-cyan-500"
                />
              </div>
            </div>

            {/* Group & Common Name */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  {isEs ? 'Grupo' : 'Taxon Group'} <span className="text-red-600 dark:text-red-400">*</span>
                </label>
                <select
                  value={faunaType}
                  onChange={(e) => setFaunaType(e.target.value)}
                  className="w-full bg-white dark:bg-navy-950 border border-slate-300 dark:border-navy-700 rounded-md px-2.5 py-2 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-cyan-500"
                >
                  {groupOptions.map((g) => (
                    <option key={g} value={g}>
                      {g}
                    </option>
                  ))}
                </select>
                {faunaType === 'Other' && (
                  <input
                    type="text"
                    value={customFaunaType}
                    onChange={(e) => setCustomFaunaType(e.target.value)}
                    placeholder={isEs ? 'Especificar grupo' : 'Specify group'}
                    className="mt-1.5 w-full bg-white dark:bg-navy-950 border border-slate-300 dark:border-navy-700 rounded-md px-2.5 py-1.5 text-xs text-slate-900 dark:text-white"
                  />
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  {isEs ? 'Identificación (Nombre común)' : 'Species / Common Name'}{' '}
                  <span className="text-red-600 dark:text-red-400">*</span>
                </label>
                <input
                  type="text"
                  value={identification}
                  onChange={(e) => setIdentification(e.target.value)}
                  placeholder={isFloraCategory ? 'e.g., Giant Cardón Cactus' : 'e.g., Humpback Whale'}
                  required
                  className="w-full bg-white dark:bg-navy-950 border border-slate-300 dark:border-navy-700 rounded-md px-2.5 py-2 text-xs text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-slate-500 focus:outline-none focus:border-cyan-500"
                />
              </div>
            </div>

            {/* Scientific Name & Behavior/Phenology */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  {isEs ? 'Nombre Científico' : 'Scientific Name'}
                </label>
                <input
                  type="text"
                  value={scientificName}
                  onChange={(e) => setScientificName(e.target.value)}
                  placeholder="e.g., Pachycereus pringlei"
                  className="w-full bg-white dark:bg-navy-950 border border-slate-300 dark:border-navy-700 rounded-md px-2.5 py-2 text-xs italic text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-slate-500 focus:outline-none focus:border-cyan-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  {isFloraCategory
                    ? isEs
                      ? 'Fenología / Estado'
                      : 'Phenology / Condition'
                    : isEs
                      ? 'Comportamiento'
                      : 'Observed Behavior'}
                </label>
                <select
                  value={action}
                  onChange={(e) => setAction(e.target.value)}
                  className="w-full bg-white dark:bg-navy-950 border border-slate-300 dark:border-navy-700 rounded-md px-2.5 py-2 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-cyan-500"
                >
                  {actionOptions.map((a) => (
                    <option key={a} value={a}>
                      {a}
                    </option>
                  ))}
                </select>
                {action === 'Other' && (
                  <input
                    type="text"
                    value={customAction}
                    onChange={(e) => setCustomAction(e.target.value)}
                    placeholder="Describe..."
                    className="mt-1.5 w-full bg-white dark:bg-navy-950 border border-slate-300 dark:border-navy-700 rounded-md px-2.5 py-1.5 text-xs text-slate-900 dark:text-white"
                  />
                )}
              </div>
            </div>

            {/* Habitat & Life Stage */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  {isEs ? 'Hábitat' : 'Habitat'}
                </label>
                <select
                  value={habitat}
                  onChange={(e) => setHabitat(e.target.value)}
                  className="w-full bg-white dark:bg-navy-950 border border-slate-300 dark:border-navy-700 rounded-md px-2.5 py-1.5 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-cyan-500"
                >
                  {HABITAT_OPTIONS.map((h) => (
                    <option key={h} value={h}>
                      {h}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  {isEs ? 'Etapa / Colonia' : 'Life Stage / Stand'}
                </label>
                <select
                  value={lifeStageOrCondition}
                  onChange={(e) => setLifeStageOrCondition(e.target.value)}
                  className="w-full bg-white dark:bg-navy-950 border border-slate-300 dark:border-navy-700 rounded-md px-2.5 py-1.5 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-cyan-500"
                >
                  {LIFE_STAGE_OPTIONS.map((ls) => (
                    <option key={ls} value={ls}>
                      {ls}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Field Notes */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                {isEs ? 'Notas de Campo' : 'Field Notes'}
              </label>
              <textarea
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder={
                  isEs
                    ? 'Marcas distintivas, dirección de desplazamiento, sustrato, amenaza o disturbio...'
                    : 'Distinctive markings, heading, substrate, bloom density, threats or disturbance...'
                }
                className="w-full bg-white dark:bg-navy-950 border border-slate-300 dark:border-navy-700 rounded-md px-2.5 py-2 text-xs text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-slate-500 focus:outline-none focus:border-cyan-500"
              />
            </div>

            {/* Photo Upload + Optional AI Species Assist */}
            <div className="bg-slate-50 dark:bg-navy-950/60 border border-slate-200 dark:border-navy-800 rounded-lg p-3 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold text-cyan-700 dark:text-cyan-300">
                  <i className="fas fa-camera mr-1.5"></i>
                  {isEs ? 'Fotografía de Campo + IA opcional' : 'Field Photo & Optional AI ID'}
                </span>
                <div className="flex items-center gap-1.5">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    capture="environment"
                    onChange={handlePhotoChange}
                    className="hidden"
                    id="cs-photo-input"
                  />
                  <label
                    htmlFor="cs-photo-input"
                    className="cursor-pointer px-2.5 py-1 rounded bg-white hover:bg-slate-100 dark:bg-navy-800 dark:hover:bg-navy-700 border border-slate-300 dark:border-navy-700 text-xs font-semibold text-slate-800 dark:text-slate-200"
                  >
                    <i className="fas fa-upload mr-1"></i>
                    {photoFile ? (isEs ? 'Cambiar' : 'Change') : isEs ? 'Elegir Foto' : 'Add Photo'}
                  </label>

                  {photoFile && (
                    <button
                      type="button"
                      onClick={handleIdentifyWithAI}
                      disabled={isIdentifyingPhoto || !isOnline}
                      className="px-2.5 py-1 rounded bg-cyan-50 hover:bg-cyan-100 dark:bg-cyan-600/20 dark:hover:bg-cyan-600/35 border border-cyan-300 dark:border-cyan-500/40 text-xs font-semibold text-cyan-800 dark:text-cyan-300 disabled:opacity-40"
                    >
                      <i className={`fas ${isIdentifyingPhoto ? 'fa-spinner fa-spin' : 'fa-magic'} mr-1`}></i>
                      {isIdentifyingPhoto
                        ? isEs
                          ? 'Analizando...'
                          : 'Analyzing...'
                        : isEs
                          ? 'Sugerir con IA'
                          : 'Identify with AI'}
                    </button>
                  )}

                  {(photoFile || existingPhotoUrl) && (
                    <button
                      type="button"
                      onClick={clearSelectedPhoto}
                      className="px-2 py-1 rounded bg-slate-200 hover:bg-red-100 dark:bg-navy-800 dark:hover:bg-red-900/50 text-xs text-slate-600 dark:text-slate-400 hover:text-red-700 dark:hover:text-red-300"
                      title="Remove photo"
                    >
                      <i className="fas fa-times"></i>
                    </button>
                  )}
                </div>
              </div>

              {photoPreviewUrl && (
                <div className="flex items-center gap-3">
                  <img
                    src={photoPreviewUrl}
                    alt="Observation preview"
                    className="w-16 h-16 rounded-md object-cover border border-slate-300 dark:border-navy-700"
                  />
                  <div className="text-xs text-slate-600 dark:text-slate-400 min-w-0">
                    <p className="text-slate-900 dark:text-slate-200 font-medium truncate">{photoFile?.name}</p>
                    <p className="text-[11px]">
                      {isEs
                        ? 'Se guarda localmente si no hay red y se sube a Drive al sincronizar.'
                        : 'Stored offline on-device; uploads to Google Drive on sync.'}
                    </p>
                  </div>
                </div>
              )}

              {!photoPreviewUrl && existingPhotoUrl && (
                <p className="text-xs text-slate-600 dark:text-slate-400">
                  Attached:{' '}
                  <a
                    href={existingPhotoUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-cyan-700 dark:text-cyan-300 underline"
                  >
                    {existingPhotoFileName || 'View Drive Photo'}
                  </a>
                </p>
              )}

              {aiError && <p className="text-xs text-amber-700 dark:text-amber-300">{aiError}</p>}

              {aiSuggestion && (
                <div className="p-2.5 rounded-md bg-cyan-50 dark:bg-cyan-950/50 border border-cyan-300 dark:border-cyan-500/40 space-y-1.5 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-slate-900 dark:text-white">
                      {isEs ? aiSuggestion.commonNameEs : aiSuggestion.commonNameEn}{' '}
                      <span className="italic font-normal text-cyan-700 dark:text-cyan-300">
                        ({aiSuggestion.scientificName})
                      </span>
                    </span>
                    <span className="uppercase font-mono text-[10px] px-1.5 py-0.5 rounded bg-white dark:bg-navy-900 border border-cyan-200 dark:border-navy-700 text-cyan-800 dark:text-cyan-300">
                      {aiSuggestion.confidence}
                    </span>
                  </div>
                  <p className="text-slate-700 dark:text-slate-300">{aiSuggestion.bcsNotes}</p>
                  {aiSuggestion.conservationNote && (
                    <p className="text-amber-800 dark:text-amber-300 text-[11px]">
                      <i className="fas fa-shield-alt mr-1"></i>
                      {aiSuggestion.conservationNote}
                    </p>
                  )}
                  <div className="flex items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={applyAiSuggestion}
                      className="px-2.5 py-1 rounded bg-cyan-600 hover:bg-cyan-500 text-xs font-semibold text-white"
                    >
                      {isEs ? 'Aplicar Sugerencia' : 'Apply Suggestion'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setAiSuggestion(null)}
                      className="px-2 py-1 rounded bg-slate-200 hover:bg-slate-300 dark:bg-navy-800 dark:hover:bg-navy-700 text-xs text-slate-700 dark:text-slate-300"
                    >
                      {isEs ? 'Descartar' : 'Dismiss'}
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* GPS Location & Weather Stamp */}
            <div className="bg-slate-50 dark:bg-navy-950/60 border border-slate-200 dark:border-navy-800 rounded-lg p-3 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold text-cyan-700 dark:text-cyan-300">
                  <i className="fas fa-map-marker-alt mr-1.5"></i>GPS (WGS-84)
                </span>
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => startMapPick?.('citizen_science')}
                    className="px-2 py-1 rounded bg-amber-50 hover:bg-amber-100 dark:bg-amber-600/20 dark:hover:bg-amber-600/35 border border-amber-300 dark:border-amber-500/40 text-[11px] font-semibold text-amber-900 dark:text-amber-200"
                    title={
                      isEs
                        ? 'Apuntar en el mapa para asignar coordenadas GPS'
                        : 'Point on map to assign GPS coordinates'
                    }
                  >
                    <i className="fas fa-pen-nib mr-1 text-amber-600 dark:text-amber-400"></i>
                    {isEs ? 'Elegir en Mapa' : 'Pick on Map'}
                  </button>
                  <button
                    type="button"
                    onClick={captureShipGps}
                    className="px-2 py-1 rounded bg-cyan-50 hover:bg-cyan-100 dark:bg-cyan-600/20 dark:hover:bg-cyan-600/35 border border-cyan-300 dark:border-cyan-500/40 text-[11px] font-semibold text-cyan-800 dark:text-cyan-300"
                  >
                    <i className={`fas ${operationMode === 'land' ? 'fa-truck-pickup' : 'fa-ship'} mr-1`}></i>
                    {isEs ? 'GPS Actual' : 'Current GPS'}
                  </button>
                  <button
                    type="button"
                    onClick={captureBrowserGps}
                    className="px-2 py-1 rounded bg-white hover:bg-slate-100 dark:bg-navy-800 dark:hover:bg-navy-700 border border-slate-300 dark:border-navy-700 text-[11px] font-semibold text-slate-800 dark:text-slate-200"
                  >
                    <i className="fas fa-crosshairs mr-1"></i>
                    {isEs ? 'Dispositivo' : 'Device Fix'}
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] text-slate-600 dark:text-slate-400 mb-0.5">Latitude</label>
                  <input
                    type="number"
                    step="any"
                    value={latInput}
                    onChange={(e) => setLatInput(e.target.value)}
                    placeholder="24.321500"
                    className="w-full bg-white dark:bg-navy-900 border border-slate-300 dark:border-navy-700 rounded px-2 py-1.5 text-xs font-mono text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-600 dark:text-slate-400 mb-0.5">Longitude</label>
                  <input
                    type="number"
                    step="any"
                    value={lonInput}
                    onChange={(e) => setLonInput(e.target.value)}
                    placeholder="-110.325000"
                    className="w-full bg-white dark:bg-navy-900 border border-slate-300 dark:border-navy-700 rounded px-2 py-1.5 text-xs font-mono text-slate-900 dark:text-white"
                  />
                </div>
              </div>
              {gpsStatus && <p className="text-[11px] text-cyan-700 dark:text-cyan-300">{gpsStatus}</p>}

              <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 pt-1 cursor-pointer">
                <input
                  type="checkbox"
                  checked={attachWeatherStamp}
                  onChange={(e) => setAttachWeatherStamp(e.target.checked)}
                  className="rounded border-slate-400 dark:border-navy-600 bg-white dark:bg-navy-900 text-cyan-600 dark:text-cyan-500"
                />
                <span>
                  {isEs ? 'Adjuntar clima actual:' : 'Auto-stamp weather:'}{' '}
                  <span className="font-mono text-[11px] text-slate-600 dark:text-slate-400">
                    {buildWeatherSnapshotString() || '—'}
                  </span>
                </span>
              </label>
            </div>

            {/* Optional Academic & Government Standard Fields (Darwin Core / CONANP) */}
            <div className="bg-slate-50 dark:bg-navy-950/60 border border-slate-200 dark:border-navy-800 rounded-lg overflow-hidden">
              <button
                type="button"
                onClick={() => setShowAcademicFields((open) => !open)}
                className="w-full px-3 py-2 flex items-center justify-between text-xs font-semibold text-cyan-800 dark:text-cyan-300 hover:bg-slate-100 dark:hover:bg-navy-900/80 transition-colors"
              >
                <span>
                  <i className="fas fa-microscope mr-1.5"></i>
                  {isEs
                    ? 'Datos Científicos / Gobierno (Darwin Core · CONANP)'
                    : 'Academic & Government Metadata (Darwin Core · CONANP)'}
                </span>
                <i className={`fas fa-chevron-${showAcademicFields ? 'up' : 'down'} text-[10px]`}></i>
              </button>
              {showAcademicFields && (
                <div className="px-3 pb-3 pt-1 border-t border-slate-200 dark:border-navy-800 grid grid-cols-2 gap-2 text-xs">
                  <div>
                    <label className="block text-[11px] text-slate-600 dark:text-slate-400 mb-0.5">
                      {isEs ? 'Incertidumbre GPS (m)' : 'GPS Uncertainty (m)'}
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={100000}
                      step={1}
                      value={coordUncertaintyInput}
                      onChange={(e) => setCoordUncertaintyInput(e.target.value)}
                      placeholder="e.g. 15"
                      className="w-full bg-white dark:bg-navy-900 border border-slate-300 dark:border-navy-700 rounded px-2 py-1 font-mono text-slate-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-600 dark:text-slate-400 mb-0.5">
                      {isEs ? 'Estado del Mar (Beaufort 0-12)' : 'Sea State (Beaufort 0-12)'}
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={12}
                      step={1}
                      value={seaStateInput}
                      onChange={(e) => setSeaStateInput(e.target.value)}
                      placeholder="0–12"
                      className="w-full bg-white dark:bg-navy-900 border border-slate-300 dark:border-navy-700 rounded px-2 py-1 font-mono text-slate-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-600 dark:text-slate-400 mb-0.5">
                      {isEs ? 'Temp. Agua Superficial (°C)' : 'Sea Surface Temp (°C)'}
                    </label>
                    <input
                      type="number"
                      min={-5}
                      max={50}
                      step={0.1}
                      value={waterTempInput}
                      onChange={(e) => setWaterTempInput(e.target.value)}
                      placeholder="e.g. 24.5"
                      className="w-full bg-white dark:bg-navy-900 border border-slate-300 dark:border-navy-700 rounded px-2 py-1 font-mono text-slate-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-600 dark:text-slate-400 mb-0.5">
                      {isEs ? 'Esfuerzo de Muestreo (min)' : 'Survey Effort (min)'}
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={10000}
                      step={1}
                      value={effortMinutesInput}
                      onChange={(e) => setEffortMinutesInput(e.target.value)}
                      placeholder="e.g. 30"
                      className="w-full bg-white dark:bg-navy-900 border border-slate-300 dark:border-navy-700 rounded px-2 py-1 font-mono text-slate-900 dark:text-white"
                    />
                  </div>
                  <div className="col-span-2">
                    <label className="block text-[11px] text-slate-600 dark:text-slate-400 mb-0.5">
                      {isEs ? 'Protocolo de Muestreo' : 'Sampling Protocol'}
                    </label>
                    <input
                      type="text"
                      maxLength={120}
                      value={samplingProtocolInput}
                      onChange={(e) => setSamplingProtocolInput(e.target.value)}
                      placeholder={
                        isEs
                          ? 'ej. Transecto lineal 500m / Avistamiento incidental NOM-131'
                          : 'e.g. Line transect / Opportunistic visual survey (NOM-131)'
                      }
                      className="w-full bg-white dark:bg-navy-900 border border-slate-300 dark:border-navy-700 rounded px-2 py-1 text-slate-900 dark:text-white"
                    />
                  </div>
                </div>
              )}
            </div>

            {/* Expedition Crew Details */}
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                  {isEs ? 'Observador' : 'Observer Name'}
                </label>
                <input
                  type="text"
                  value={observerName}
                  onChange={(e) => setObserverName(e.target.value)}
                  className="w-full bg-white dark:bg-navy-950 border border-slate-300 dark:border-navy-700 rounded-md px-2.5 py-1.5 text-xs text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                  {operationMode === 'land'
                    ? isEs
                      ? 'Vehículo'
                      : 'Vehicle Name'
                    : isEs
                      ? 'Embarcación'
                      : 'Vessel Name'}
                </label>
                <input
                  type="text"
                  value={boatName}
                  onChange={(e) => setBoatName(e.target.value)}
                  className="w-full bg-white dark:bg-navy-950 border border-slate-300 dark:border-navy-700 rounded-md px-2.5 py-1.5 text-xs text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                  {operationMode === 'land'
                    ? isEs
                      ? 'Conductor'
                      : 'Driver Name'
                    : isEs
                      ? 'Capitán'
                      : 'Captain Name'}
                </label>
                <input
                  type="text"
                  value={captainName}
                  onChange={(e) => setCaptainName(e.target.value)}
                  className="w-full bg-white dark:bg-navy-950 border border-slate-300 dark:border-navy-700 rounded-md px-2.5 py-1.5 text-xs text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                  {isEs ? 'Guía / Biólogo' : 'Guide / Naturalist'}
                </label>
                <input
                  type="text"
                  value={guideName}
                  onChange={(e) => setGuideName(e.target.value)}
                  className="w-full bg-white dark:bg-navy-950 border border-slate-300 dark:border-navy-700 rounded-md px-2.5 py-1.5 text-xs text-slate-900 dark:text-white"
                />
              </div>
            </div>

            {/* Submit Actions */}
            <div className="flex flex-wrap gap-2 pt-1">
              {canWriteToCloud && (
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="flex-1 min-w-0 py-2.5 px-4 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-xs sm:text-sm font-bold text-white transition-colors disabled:opacity-50"
                >
                  <i className="fas fa-cloud-upload-alt mr-1.5"></i>
                  {editingRowNumber
                    ? isEs
                      ? 'Actualizar en Sheet'
                      : 'Update Sheet Row'
                    : isEs
                      ? 'Guardar en Google Sheet'
                      : 'Log to Google Sheet'}
                </button>
              )}

              {editingRowNumber === null && (
                <button
                  type="button"
                  onClick={handleSaveOfflineDraft}
                  disabled={isSubmitting}
                  className={`${
                    canWriteToCloud
                      ? 'bg-slate-100 hover:bg-slate-200 dark:bg-navy-800 dark:hover:bg-navy-700 border border-slate-300 dark:border-navy-700 text-slate-900 dark:text-slate-100'
                      : 'flex-1 bg-cyan-600 hover:bg-cyan-500 text-white'
                  } py-2.5 px-4 rounded-lg text-xs sm:text-sm font-bold transition-colors disabled:opacity-50`}
                >
                  <i className={`fas ${authUser ? 'fa-cloud-upload-alt' : 'fa-save'} mr-1.5`}></i>
                  {editingLocalId
                    ? authUser
                      ? isEs
                        ? 'Actualizar y Sincronizar'
                        : 'Update & Sync Sighting'
                      : isEs
                        ? 'Guardar Borrador'
                        : 'Update Local Draft'
                    : authUser
                      ? isEs
                        ? 'Guardar en Cuenta'
                        : 'Save & Sync to Account'
                      : isEs
                        ? 'Guardar Sin Conexión'
                        : 'Save Offline Draft'}
                </button>
              )}
            </div>
          </form>
        </div>

        {/* Right: Unified Sightings Table + Scientific Exports */}
        <div className="lg:col-span-7 p-4 sm:p-5 flex flex-col min-h-0 lg:overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3 shrink-0">
            <div>
              <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
                {isEs ? 'Observaciones Registradas' : 'Recorded Field Observations'}{' '}
                <span className="font-mono text-xs text-cyan-700 dark:text-cyan-300">({filteredObservations.length})</span>
              </h2>
              <p className="text-[11px] text-slate-600 dark:text-slate-400">
                {cloudSyncedLocalCount} {isEs ? 'en tu cuenta' : 'in account cloud'} ·{' '}
                {Math.max(0, pendingLocalSightings.length - cloudSyncedLocalCount)}{' '}
                {isEs ? 'solo locales' : 'device-only'} · {syncedSightings.length}{' '}
                {isEs ? 'en Sheets' : 'in Sheets'}
              </p>
            </div>

            {/* Scientific Export Toolbar */}
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => exportObservationsCSV(filteredObservations)}
                disabled={filteredObservations.length === 0}
                className="px-2.5 py-1.5 rounded bg-slate-100 hover:bg-slate-200 dark:bg-navy-800 dark:hover:bg-navy-700 border border-slate-300 dark:border-navy-700 text-[11px] font-semibold text-slate-800 dark:text-slate-200 disabled:opacity-40"
                title="Standard CSV"
              >
                <i className="fas fa-file-csv text-emerald-600 dark:text-emerald-400 mr-1"></i>CSV
              </button>
              <button
                type="button"
                onClick={() => exportObservationsINaturalistCSV(filteredObservations)}
                disabled={filteredObservations.length === 0}
                className="px-2.5 py-1.5 rounded bg-slate-100 hover:bg-slate-200 dark:bg-navy-800 dark:hover:bg-navy-700 border border-slate-300 dark:border-navy-700 text-[11px] font-semibold text-slate-800 dark:text-slate-200 disabled:opacity-40"
                title="iNaturalist bulk import CSV"
              >
                <i className="fas fa-leaf text-lime-600 dark:text-lime-400 mr-1"></i>iNaturalist
              </button>
              <button
                type="button"
                onClick={() => exportObservationsGeoJSON(filteredObservations)}
                disabled={filteredObservations.length === 0}
                className="px-2.5 py-1.5 rounded bg-slate-100 hover:bg-slate-200 dark:bg-navy-800 dark:hover:bg-navy-700 border border-slate-300 dark:border-navy-700 text-[11px] font-semibold text-slate-800 dark:text-slate-200 disabled:opacity-40"
                title="GeoJSON for QGIS / GIS"
              >
                <i className="fas fa-globe text-cyan-600 dark:text-cyan-400 mr-1"></i>GeoJSON
              </button>
              <button
                type="button"
                onClick={() => exportObservationsGPX(filteredObservations)}
                disabled={filteredObservations.length === 0}
                className="px-2.5 py-1.5 rounded bg-slate-100 hover:bg-slate-200 dark:bg-navy-800 dark:hover:bg-navy-700 border border-slate-300 dark:border-navy-700 text-[11px] font-semibold text-slate-800 dark:text-slate-200 disabled:opacity-40"
                title="GPX Waypoints"
              >
                <i className="fas fa-route text-amber-600 dark:text-amber-400 mr-1"></i>GPX
              </button>
            </div>
          </div>

          {/* Filters */}
          <div className="flex flex-wrap items-center gap-2 mb-3 shrink-0">
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={isEs ? 'Buscar especie, hábitat, observador...' : 'Search species, habitat, observer...'}
              className="flex-1 min-w-0 bg-white dark:bg-navy-950 border border-slate-300 dark:border-navy-700 rounded-md px-3 py-1.5 text-xs text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-slate-500 focus:outline-none focus:border-cyan-500"
            />
            <select
              value={filterCategory}
              onChange={(e) => setFilterCategory(e.target.value)}
              className="bg-white dark:bg-navy-950 border border-slate-300 dark:border-navy-700 rounded-md px-2.5 py-1.5 text-xs text-slate-900 dark:text-white"
            >
              <option value="ALL">{isEs ? 'Todas las categorías' : 'All Categories'}</option>
              {OBSERVATION_CATEGORIES.map((c) => (
                <option key={c.id} value={c.id}>
                  {isEs ? c.labelEs : c.labelEn}
                </option>
              ))}
            </select>
            <select
              value={filterSyncStatus}
              onChange={(e) => setFilterSyncStatus(e.target.value as 'ALL' | 'pending' | 'synced')}
              className="bg-white dark:bg-navy-950 border border-slate-300 dark:border-navy-700 rounded-md px-2.5 py-1.5 text-xs text-slate-900 dark:text-white"
            >
              <option value="ALL">{isEs ? 'Todos los estados' : 'All Status'}</option>
              <option value="pending">{isEs ? 'Pendientes / Locales' : 'Pending / Offline'}</option>
              <option value="synced">{isEs ? 'Sincronizados' : 'Synced'}</option>
            </select>
          </div>

          {/* Observations List */}
          <div className="flex-grow min-h-0 overflow-y-auto space-y-2.5 pr-1">
            {filteredObservations.length === 0 ? (
              <div className="h-48 flex flex-col items-center justify-center text-slate-500 border border-dashed border-slate-300 dark:border-navy-800 rounded-lg p-6 text-center">
                <i className="fas fa-binoculars text-2xl mb-2 opacity-60"></i>
                <p className="text-sm font-medium text-slate-600 dark:text-slate-400">
                  {isEs ? 'Aún no hay observaciones registradas.' : 'No field observations logged yet.'}
                </p>
                <p className="text-xs mt-1 max-w-sm">
                  {isEs
                    ? 'Registra flora o fauna en el formulario de la izquierda o usa "Marcar Avistamiento" desde el mapa.'
                    : 'Log Baja Sur flora or fauna on the left, or tap "Mark Sighting" directly from the navigation chart.'}
                </p>
              </div>
            ) : (
              filteredObservations.map((obs) => {
                const catMeta = OBSERVATION_CATEGORIES.find((c) => c.id === obs.category);
                return (
                  <article
                    key={obs.id}
                    className="p-3 rounded-lg bg-slate-50 dark:bg-navy-950/70 border border-slate-200 dark:border-navy-800 hover:border-slate-300 dark:hover:border-navy-700 transition-colors space-y-1.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className="inline-flex items-center gap-1 text-[11px] font-semibold"
                            style={{ color: catMeta?.color ?? '#0891b2' }}
                          >
                            <i className={`fas ${catMeta?.icon ?? 'fa-circle'}`}></i>
                            {isEs ? catMeta?.labelEs : catMeta?.labelEn}
                          </span>
                          <span className="text-slate-400 dark:text-slate-600">·</span>
                          <span className="text-sm font-bold text-slate-900 dark:text-white">{obs.identification}</span>
                          {obs.scientificName && (
                            <span className="text-xs italic text-slate-600 dark:text-slate-400">({obs.scientificName})</span>
                          )}
                          <span className="font-mono text-xs text-cyan-700 dark:text-cyan-300">×{obs.count || 1}</span>
                        </div>

                        <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                          {obs.faunaType}
                          {obs.action ? ` · ${obs.action}` : ''}
                          {obs.habitat ? ` · ${obs.habitat}` : ''}
                        </p>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <span
                          className={`text-[10px] font-mono uppercase px-1.5 py-0.5 rounded ${
                            obs.syncStatus === 'synced'
                              ? 'bg-emerald-50 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-700/50'
                              : obs.cloudSynced
                                ? 'bg-cyan-50 dark:bg-cyan-950 text-cyan-800 dark:text-cyan-300 border border-cyan-300 dark:border-cyan-700/50'
                                : 'bg-amber-50 dark:bg-amber-950 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-700/50'
                          }`}
                        >
                          {obs.syncStatus === 'synced'
                            ? 'Sheet'
                            : obs.cloudSynced
                              ? 'Cloud'
                              : 'Local'}
                        </span>
                        <button
                          type="button"
                          onClick={() => startEditObservation(obs)}
                          className="p-1.5 rounded bg-white hover:bg-slate-100 dark:bg-navy-800 dark:hover:bg-navy-700 border border-slate-200 dark:border-navy-700 text-slate-700 dark:text-slate-300 text-xs"
                          title="Edit"
                        >
                          <i className="fas fa-pen"></i>
                        </button>
                        <button
                          type="button"
                          onClick={() => requestDeleteObservation(obs)}
                          className="p-1.5 rounded bg-white hover:bg-red-50 dark:bg-navy-800 dark:hover:bg-red-900/60 border border-slate-200 dark:border-navy-700 text-slate-700 dark:text-slate-300 hover:text-red-700 dark:hover:text-red-300 text-xs"
                          title="Delete"
                        >
                          <i className="fas fa-trash"></i>
                        </button>
                      </div>
                    </div>

                    {obs.notes && <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">{obs.notes}</p>}

                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-500 font-mono">
                      <span>{obs.timestamp}</span>
                      {(obs.lat !== null && obs.lon !== null) || obs.gpsCoordinates ? (
                        <span>
                          <i className="fas fa-map-pin mr-1 text-cyan-600 dark:text-cyan-500"></i>
                          {obs.lat !== null && obs.lon !== null
                            ? formatCoordinates(obs.lat, obs.lon, unitPreferences.coordFormat)
                            : obs.gpsCoordinates}
                        </span>
                      ) : null}
                      {obs.coordinateUncertaintyM != null && (
                        <span>±{Math.round(obs.coordinateUncertaintyM)}m</span>
                      )}
                      {obs.seaStateBeaufort != null && <span>Bft {obs.seaStateBeaufort}</span>}
                      {obs.waterTempC != null && (
                        <span>
                          SST {formatTemperature(obs.waterTempC, unitPreferences.temperatureUnit, 1)}
                        </span>
                      )}
                      {obs.effortMinutes != null && <span>{obs.effortMinutes}m effort</span>}
                      {obs.samplingProtocol && (
                        <span className="font-sans text-cyan-700 dark:text-cyan-300">
                          {obs.samplingProtocol}
                        </span>
                      )}
                      {obs.observerName && <span className="font-sans">By: {obs.observerName}</span>}
                      {obs.weatherSnapshot && <span className="font-sans text-slate-600 dark:text-slate-400">{obs.weatherSnapshot}</span>}
                      {obs.photoUrl && (
                        <a
                          href={obs.photoUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="font-sans text-cyan-700 dark:text-cyan-400 hover:underline"
                        >
                          <i className="fas fa-image mr-1"></i>Photo
                        </a>
                      )}
                      {!obs.photoUrl && obs.localPhotoBlobKey && (
                        <span className="font-sans text-amber-700 dark:text-amber-300">
                          <i className="fas fa-image mr-1"></i>Local photo queued
                        </span>
                      )}
                    </div>
                  </article>
                );
              })
            )}
          </div>
        </div>
      </div>

      {/* Explicit Confirmation Modal for Google Sheets/Drive & Deletes */}
      {confirmDialog && (
        <div
          onClick={() => !isSubmitting && setConfirmDialog(null)}
          className="fixed top-12 right-0 bottom-0 left-14 sm:left-16 z-50 bg-slate-900/50 dark:bg-navy-950/80 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="max-w-md w-full max-h-full overflow-y-auto bg-white dark:bg-navy-900 border border-slate-200 dark:border-navy-700 rounded-xl shadow-2xl p-4 sm:p-5 space-y-4"
          >
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">{confirmDialog.title}</h3>
              <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">{confirmDialog.description}</p>
            </div>

            <dl className="bg-slate-50 dark:bg-navy-950 border border-slate-200 dark:border-navy-800 rounded-lg p-3 space-y-1.5 text-xs">
              {confirmDialog.details.map((d, idx) => (
                <div key={idx} className="flex justify-between gap-3">
                  <dt className="text-slate-600 dark:text-slate-400 shrink-0">{d.label}</dt>
                  <dd className="text-slate-900 dark:text-slate-100 text-right font-medium truncate">{d.value}</dd>
                </div>
              ))}
            </dl>

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setConfirmDialog(null)}
                disabled={isSubmitting}
                className="px-3.5 py-2 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-navy-800 dark:hover:bg-navy-700 text-xs font-semibold text-slate-800 dark:text-slate-200"
              >
                {isEs ? 'Cancelar' : 'Cancel'}
              </button>
              <button
                type="button"
                disabled={isSubmitting}
                onClick={async () => {
                  const fn = confirmDialog.onConfirm;
                  setConfirmDialog(null);
                  await fn();
                }}
                className={`px-4 py-2 rounded-lg text-xs font-bold text-white ${
                  confirmDialog.variant === 'danger'
                    ? 'bg-red-600 hover:bg-red-500'
                    : 'bg-cyan-600 hover:bg-cyan-500'
                }`}
              >
                {confirmDialog.confirmLabel}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default CitizenSciencePanel;
