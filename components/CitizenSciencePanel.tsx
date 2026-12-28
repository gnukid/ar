import React, { useContext, useEffect, useState, useRef, useMemo } from 'react';
import type { User } from 'firebase/auth';
import { NavigationContext } from '../App';
import {
  CitizenScienceObservation,
  SheetTabInfo,
  SpreadsheetSummary,
} from '../types';
import {
  initAuth,
  googleSignIn,
  logout,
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

const FAUNA_TYPES = [
  'Whale',
  'Dolphin / Porpoise',
  'Sea Turtle',
  'Shark',
  'Ray / Manta',
  'Pinniped (Seal / Sea Lion)',
  'Seabird',
  'Schooling Fish',
  'Jellyfish / Invertebrate',
  'Coral / Benthic',
  'Other',
];

const FAUNA_ACTIONS = [
  'Traveling',
  'Feeding',
  'Breaching / Surface Active',
  'Resting / Logging',
  'Socializing / Mating',
  'Mother & Calf / Nursing',
  'Bow-Riding',
  'Diving / Fluking',
  'Entangled / Distressed',
  'Stranded',
  'Other',
];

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

const GoogleSignInButton: React.FC<{ onClick: () => void; disabled?: boolean }> = ({
  onClick,
  disabled,
}) => (
  <button
    type="button"
    onClick={onClick}
    disabled={disabled}
    className="inline-flex items-center justify-center gap-3 bg-white hover:bg-gray-100 active:bg-gray-200 text-gray-800 font-medium text-sm px-5 py-2.5 rounded-md border border-gray-300 shadow-sm transition-colors disabled:opacity-60 disabled:cursor-not-allowed"
  >
    <svg
      version="1.1"
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 48 48"
      className="w-5 h-5 block shrink-0"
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
    <span>{disabled ? 'Signing in...' : 'Sign in with Google'}</span>
  </button>
);

const CitizenSciencePanel: React.FC = () => {
  const navData = useContext(NavigationContext);
  const ownShip = navData?.ownShip;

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
  const [newSheetTitle, setNewSheetTitle] = useState('AuraNav Citizen Science Marine Sightings');
  const [showCreateSheetInput, setShowCreateSheetInput] = useState(false);

  const [activeSpreadsheet, setActiveSpreadsheet] = useState<SpreadsheetMetadata | null>(null);
  const [activeSheetTab, setActiveSheetTab] = useState<SheetTabInfo | null>(null);
  const [hasHeaderRow, setHasHeaderRow] = useState(true);

  const [observations, setObservations] = useState<CitizenScienceObservation[]>([]);
  const [isLoadingObservations, setIsLoadingObservations] = useState(false);
  const [workspaceError, setWorkspaceError] = useState<string | null>(null);
  const [statusBanner, setStatusBanner] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // --- CONFIRMATION MODAL ---
  const [confirmDialog, setConfirmDialog] = useState<ConfirmDialogState | null>(null);

  // --- FORM STATE ---
  const crewDefaults = useMemo(() => loadCrewDefaults(), []);
  const [editingRowNumber, setEditingRowNumber] = useState<number | null>(null);
  const [timestamp, setTimestamp] = useState<string>(() => formatLocalDateTimeInput());
  const [faunaType, setFaunaType] = useState<string>(FAUNA_TYPES[0]);
  const [customFaunaType, setCustomFaunaType] = useState<string>('');
  const [identification, setIdentification] = useState<string>('');
  const [action, setAction] = useState<string>(FAUNA_ACTIONS[0]);
  const [customAction, setCustomAction] = useState<string>('');
  const [notes, setNotes] = useState<string>('');
  const [latInput, setLatInput] = useState<string>(() => (ownShip ? ownShip.lat.toFixed(6) : ''));
  const [lonInput, setLonInput] = useState<string>(() => (ownShip ? ownShip.lon.toFixed(6) : ''));
  const [gpsStatus, setGpsStatus] = useState<string | null>(null);

  const [observerName, setObserverName] = useState<string>(crewDefaults.observerName);
  const [boatName, setBoatName] = useState<string>(crewDefaults.boatName);
  const [captainName, setCaptainName] = useState<string>(crewDefaults.captainName);
  const [guideName, setGuideName] = useState<string>(crewDefaults.guideName);

  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoPreviewUrl, setPhotoPreviewUrl] = useState<string | null>(null);
  const [existingPhotoUrl, setExistingPhotoUrl] = useState<string>('');
  const [existingPhotoFileName, setExistingPhotoFileName] = useState<string>('');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // --- FILTER STATE ---
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [filterFaunaType, setFilterFaunaType] = useState<string>('ALL');

  // Cleanup object URL for preview
  useEffect(() => {
    return () => {
      if (photoPreviewUrl) {
        URL.revokeObjectURL(photoPreviewUrl);
      }
    };
  }, [photoPreviewUrl]);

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

  const handleApiError = (err: unknown, fallbackMessage: string) => {
    if (err instanceof WorkspaceApiError && err.status === 401) {
      clearAccessToken();
      setToken(null);
      setNeedsAuth(true);
      setAuthNotice('Your Google session expired. Please sign in again to continue.');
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
      setObservations(result.observations);
      setHasHeaderRow(result.hasHeaderRow);
    } catch (err) {
      handleApiError(err, 'Unable to read sightings from this sheet tab.');
      setObservations([]);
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
      handleApiError(err, 'Could not connect to that Google Sheet. Verify the ID and access permissions.');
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
    if (!needsAuth && token) {
      void loadDriveSpreadsheets(token);
    }
  }, [needsAuth, token]);

  const handleLogin = async () => {
    setIsLoggingIn(true);
    setAuthNotice(null);
    setWorkspaceError(null);
    try {
      const result = await googleSignIn();
      if (result.status === 'success') {
        setToken(result.accessToken);
        setUser(result.user);
        setNeedsAuth(false);
        if (!observerName && result.user.displayName) {
          setObserverName(result.user.displayName);
        }
      } else if (result.status === 'cancelled') {
        setAuthNotice('Sign-in popup was closed before completing. Click "Sign in with Google" to try again.');
      } else {
        setAuthNotice(result.message);
      }
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleLogout = async () => {
    await logout();
    setUser(null);
    setToken(null);
    setNeedsAuth(true);
    setActiveSpreadsheet(null);
    setActiveSheetTab(null);
    setObservations([]);
    setSpreadsheets([]);
    setStatusBanner(null);
    setWorkspaceError(null);
  };

  // --- GPS CAPTURE HELPERS ---
  const captureShipGps = () => {
    if (!ownShip) {
      setGpsStatus('Vessel GPS telemetry unavailable.');
      return;
    }
    setLatInput(ownShip.lat.toFixed(6));
    setLonInput(ownShip.lon.toFixed(6));
    setGpsStatus('Captured live vessel GPS position.');
  };

  const captureBrowserGps = () => {
    if (!navigator.geolocation) {
      setGpsStatus('Browser geolocation is not supported on this device.');
      return;
    }
    setGpsStatus('Acquiring device GPS fix...');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLatInput(pos.coords.latitude.toFixed(6));
        setLonInput(pos.coords.longitude.toFixed(6));
        setGpsStatus(`Captured device GPS (±${Math.round(pos.coords.accuracy)}m).`);
      },
      () => {
        setGpsStatus('Could not access device GPS. Using vessel or manual coordinates.');
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  };

  // --- PHOTO HANDLERS ---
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
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const resetObservationForm = () => {
    setEditingRowNumber(null);
    setTimestamp(formatLocalDateTimeInput());
    setFaunaType(FAUNA_TYPES[0]);
    setCustomFaunaType('');
    setIdentification('');
    setAction(FAUNA_ACTIONS[0]);
    setCustomAction('');
    setNotes('');
    if (ownShip) {
      setLatInput(ownShip.lat.toFixed(6));
      setLonInput(ownShip.lon.toFixed(6));
    }
    setGpsStatus(null);
    clearSelectedPhoto();
  };

  const startEditObservation = (obs: CitizenScienceObservation) => {
    if (!obs.rowNumber) return;
    setEditingRowNumber(obs.rowNumber);
    setTimestamp(obs.timestamp || formatLocalDateTimeInput());

    if (FAUNA_TYPES.includes(obs.faunaType)) {
      setFaunaType(obs.faunaType);
      setCustomFaunaType('');
    } else {
      setFaunaType('Other');
      setCustomFaunaType(obs.faunaType);
    }

    setIdentification(obs.identification);

    if (FAUNA_ACTIONS.includes(obs.action)) {
      setAction(obs.action);
      setCustomAction('');
    } else {
      setAction('Other');
      setCustomAction(obs.action);
    }

    setNotes(obs.notes);
    setLatInput(obs.lat !== null ? obs.lat.toFixed(6) : '');
    setLonInput(obs.lon !== null ? obs.lon.toFixed(6) : '');
    setObserverName(obs.observerName || observerName);
    setBoatName(obs.boatName || boatName);
    setCaptainName(obs.captainName || captainName);
    setGuideName(obs.guideName || guideName);
    setPhotoFile(null);
    if (photoPreviewUrl) {
      URL.revokeObjectURL(photoPreviewUrl);
      setPhotoPreviewUrl(null);
    }
    setExistingPhotoUrl(obs.photoUrl);
    setExistingPhotoFileName(obs.photoFileName);
    setStatusBanner(null);
  };

  // --- CREATE SPREADSHEET (WITH EXPLICIT CONFIRMATION) ---
  const requestCreateSpreadsheet = () => {
    if (!token) return;
    const title = newSheetTitle.trim() || 'AuraNav Citizen Science Marine Sightings';
    setConfirmDialog({
      title: 'Create New Google Sheet?',
      description: 'This will create a new spreadsheet in your Google Drive with pre-configured Citizen Science observation columns.',
      details: [
        { label: 'Spreadsheet Title', value: title },
        { label: 'Initial Tab', value: 'Sightings' },
        { label: 'Columns', value: 'Timestamp, Fauna Type, Identification, Action, Notes, GPS, Observer, Boat, Captain, Guide, Photo' },
      ],
      confirmLabel: 'Create Google Sheet',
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
          setObservations([]);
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

  // --- SUBMIT / UPDATE SIGHTING (WITH EXPLICIT CONFIRMATION) ---
  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !activeSpreadsheet || !activeSheetTab) {
      setStatusBanner({
        type: 'error',
        message: 'Please select or create a Google Sheet before saving an observation.',
      });
      return;
    }

    const resolvedFaunaType = faunaType === 'Other' ? customFaunaType.trim() : faunaType;
    const resolvedAction = action === 'Other' ? customAction.trim() : action;
    const resolvedId = identification.trim();

    if (!resolvedFaunaType) {
      setStatusBanner({ type: 'error', message: 'Please specify the fauna type.' });
      return;
    }
    if (!resolvedId) {
      setStatusBanner({ type: 'error', message: 'Please enter the fauna identification.' });
      return;
    }

    const parsedLat = latInput.trim() !== '' ? Number(latInput) : null;
    const parsedLon = lonInput.trim() !== '' ? Number(lonInput) : null;
    if (
      (parsedLat !== null && (!Number.isFinite(parsedLat) || parsedLat < -90 || parsedLat > 90)) ||
      (parsedLon !== null && (!Number.isFinite(parsedLon) || parsedLon < -180 || parsedLon > 180))
    ) {
      setStatusBanner({ type: 'error', message: 'Please enter valid GPS coordinates (Lat -90..90, Lon -180..180).' });
      return;
    }

    const gpsText =
      parsedLat !== null && parsedLon !== null
        ? `${parsedLat.toFixed(6)}, ${parsedLon.toFixed(6)}`
        : 'Not recorded';

    const isEditing = editingRowNumber !== null;

    setConfirmDialog({
      title: isEditing
        ? `Update Sighting in Row ${editingRowNumber}?`
        : 'Log Sighting to Google Sheet?',
      description: isEditing
        ? `This will overwrite row ${editingRowNumber} in "${activeSpreadsheet.title}" (${activeSheetTab.title}).`
        : `This will append a new observation row to "${activeSpreadsheet.title}" (${activeSheetTab.title})${
            photoFile ? ' and upload the attached photo to your Google Drive' : ''
          }.`,
      details: [
        { label: 'Target Sheet', value: `${activeSpreadsheet.title} → ${activeSheetTab.title}` },
        { label: 'Fauna & ID', value: `${resolvedFaunaType} — ${resolvedId}` },
        { label: 'Action', value: resolvedAction || 'Not specified' },
        { label: 'GPS Location', value: gpsText },
        { label: 'Observer / Boat', value: `${observerName || '—'} / ${boatName || '—'}` },
        { label: 'Captain / Guide', value: `${captainName || '—'} / ${guideName || '—'}` },
        ...(photoFile
          ? [{ label: 'Photo Upload', value: `${photoFile.name} (to Google Drive)` }]
          : existingPhotoFileName
            ? [{ label: 'Attached Photo', value: existingPhotoFileName }]
            : []),
      ],
      confirmLabel: isEditing ? 'Confirm Update' : 'Confirm & Save to Sheet',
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
              `${resolvedFaunaType}_${resolvedId}`
            );
            finalPhotoUrl = uploaded.webViewLink;
            finalPhotoFileName = uploaded.name;
          }

          const observation: CitizenScienceObservation = {
            timestamp: timestamp.trim() || formatLocalDateTimeInput(),
            faunaType: resolvedFaunaType,
            identification: resolvedId,
            action: resolvedAction,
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
            photoUrl: finalPhotoUrl,
            photoFileName: finalPhotoFileName,
          };

          if (isEditing && editingRowNumber !== null) {
            await updateObservationRow(
              token,
              activeSpreadsheet.spreadsheetId,
              activeSheetTab.title,
              editingRowNumber,
              observation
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
              observation,
              !hasHeaderRow && observations.length === 0
            );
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

  // --- DELETE SIGHTING (WITH EXPLICIT CONFIRMATION) ---
  const requestDeleteObservation = (obs: CitizenScienceObservation) => {
    if (!token || !activeSpreadsheet || !activeSheetTab || !obs.rowNumber) return;
    const rowNumber = obs.rowNumber;

    setConfirmDialog({
      title: `Delete Row ${rowNumber} from Google Sheet?`,
      description: `This will permanently delete this sighting row from "${activeSpreadsheet.title}" (${activeSheetTab.title}). This action cannot be undone from AuraNav.`,
      details: [
        { label: 'Row Number', value: `Row ${rowNumber}` },
        { label: 'Fauna & ID', value: `${obs.faunaType || '—'} — ${obs.identification || '—'}` },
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
    return observations.filter((obs) => {
      if (filterFaunaType !== 'ALL' && obs.faunaType !== filterFaunaType) {
        return false;
      }
      if (!q) return true;
      return [
        obs.faunaType,
        obs.identification,
        obs.action,
        obs.notes,
        obs.observerName,
        obs.boatName,
        obs.captainName,
        obs.guideName,
        obs.gpsCoordinates,
      ]
        .join(' ')
        .toLowerCase()
        .includes(q);
    });
  }, [observations, searchQuery, filterFaunaType]);

  // --- LOADING AUTH STATE ---
  if (isCheckingAuth) {
    return (
      <div className="h-full w-full flex flex-col items-center justify-center bg-gray-900 text-gray-300 gap-3">
        <i className="fas fa-spinner fa-spin text-3xl text-cyan-400"></i>
        <p className="text-sm text-gray-400">Checking Google Workspace connection...</p>
      </div>
    );
  }

  // --- SIGNED-OUT CONNECT SCREEN (NO FAKE DATA) ---
  if (needsAuth) {
    return (
      <div className="h-full w-full flex items-center justify-center bg-gray-900 p-6 overflow-y-auto">
        <div className="max-w-lg w-full bg-gray-800/90 border border-gray-700 rounded-xl shadow-2xl p-8 space-y-6">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-lg bg-cyan-600/20 border border-cyan-500/40 flex items-center justify-center text-cyan-300 text-2xl">
              <i className="fas fa-binoculars"></i>
            </div>
            <div>
              <h1 className="text-2xl font-bold text-white">Citizen Science Marine Log</h1>
              <p className="text-xs text-cyan-300">Google Sheets &amp; Google Drive Integration</p>
            </div>
          </div>

          <p className="text-sm text-gray-300 leading-relaxed">
            Connect your Google account to log marine fauna sightings directly to a Google Sheet and upload field photos to Google Drive.
          </p>

          <ul className="space-y-2 text-sm text-gray-300 bg-gray-900/60 border border-gray-700/80 rounded-lg p-4">
            <li className="flex items-start gap-2.5">
              <i className="fas fa-table text-cyan-400 mt-1"></i>
              <span>Record fauna type, species ID, behavior, field notes, live vessel GPS, observer, boat, captain, and guide details into Google Sheets.</span>
            </li>
            <li className="flex items-start gap-2.5">
              <i className="fas fa-camera text-cyan-400 mt-1"></i>
              <span>Upload observation photos directly to Google Drive and link them automatically to each spreadsheet row.</span>
            </li>
            <li className="flex items-start gap-2.5">
              <i className="fas fa-shield-alt text-cyan-400 mt-1"></i>
              <span>Every spreadsheet creation, edit, or deletion asks for your confirmation before writing changes.</span>
            </li>
          </ul>

          {authNotice && (
            <div className="p-3 rounded-lg bg-amber-900/40 border border-amber-500/50 text-amber-200 text-xs flex items-start gap-2">
              <i className="fas fa-exclamation-triangle mt-0.5"></i>
              <span>{authNotice}</span>
            </div>
          )}

          <div className="pt-2 flex flex-col sm:flex-row items-center justify-between gap-4">
            <GoogleSignInButton onClick={handleLogin} disabled={isLoggingIn} />
            <span className="text-xs text-gray-400">Accesses Google Sheets &amp; Drive</span>
          </div>
        </div>
      </div>
    );
  }

  // --- AUTHENTICATED WORKSPACE ---
  return (
    <div className="h-full w-full flex flex-col bg-gray-900 text-gray-200 overflow-hidden">
      {/* Header */}
      <header className="px-5 py-3.5 bg-gray-900/95 border-b border-gray-700 flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-lg bg-cyan-600/20 border border-cyan-500/40 flex items-center justify-center text-cyan-300">
            <i className="fas fa-binoculars"></i>
          </div>
          <div>
            <h1 className="text-lg font-bold text-cyan-300 leading-tight">
              Citizen Science — Marine Fauna Notation
            </h1>
            <p className="text-xs text-gray-400">
              Synced live with Google Sheets &amp; Google Drive
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          {user && (
            <div className="text-right hidden sm:block">
              <p className="text-xs font-semibold text-white">{user.displayName || 'Observer'}</p>
              <p className="text-[11px] text-gray-400">{user.email}</p>
            </div>
          )}
          <button
            type="button"
            onClick={handleLogout}
            className="px-3 py-1.5 rounded-lg bg-gray-800 hover:bg-gray-700 border border-gray-600 text-xs font-semibold text-gray-200 transition-colors"
          >
            <i className="fas fa-sign-out-alt mr-1.5"></i>Sign Out
          </button>
        </div>
      </header>

      {/* Google Sheet Selector Strip */}
      <section className="px-5 py-3 bg-gray-800/80 border-b border-gray-700 shrink-0 space-y-2.5">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-2 flex-1 min-w-[240px]">
            <label className="text-xs font-semibold text-gray-400 whitespace-nowrap">
              <i className="fas fa-file-excel text-emerald-400 mr-1.5"></i>Google Sheet:
            </label>
            <select
              value={activeSpreadsheet?.spreadsheetId ?? ''}
              onChange={(e) => {
                if (e.target.value && token) {
                  void connectSpreadsheetById(token, e.target.value);
                }
              }}
              disabled={isLoadingSheetsList}
              className="flex-1 bg-gray-900 border border-gray-600 rounded-md px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-cyan-500"
            >
              <option value="">
                {isLoadingSheetsList
                  ? 'Loading your Google Sheets...'
                  : spreadsheets.length > 0
                    ? '— Select an existing Google Sheet —'
                    : '— No Google Sheets found yet —'}
              </option>
              {spreadsheets.map((sheet) => (
                <option key={sheet.id} value={sheet.id}>
                  {sheet.name}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-1.5 flex-1 min-w-[240px]">
            <input
              type="text"
              value={sheetInput}
              onChange={(e) => setSheetInput(e.target.value)}
              placeholder="Or paste Google Sheet URL or ID..."
              className="flex-1 bg-gray-900 border border-gray-600 rounded-md px-2.5 py-1.5 text-xs text-white placeholder-gray-500 focus:outline-none focus:border-cyan-500"
            />
            <button
              type="button"
              onClick={() => token && void connectSpreadsheetById(token, sheetInput)}
              disabled={!sheetInput.trim() || isLoadingObservations}
              className="px-3 py-1.5 rounded-md bg-gray-700 hover:bg-gray-600 text-xs font-semibold text-white disabled:opacity-40 transition-colors"
            >
              Connect
            </button>
          </div>

          <button
            type="button"
            onClick={() => setShowCreateSheetInput((v) => !v)}
            className="px-3 py-1.5 rounded-md bg-emerald-600 hover:bg-emerald-500 text-xs font-semibold text-white transition-colors"
          >
            <i className="fas fa-plus mr-1.5"></i>New Sheet
          </button>
        </div>

        {showCreateSheetInput && (
          <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-gray-700/80">
            <input
              type="text"
              value={newSheetTitle}
              onChange={(e) => setNewSheetTitle(e.target.value)}
              placeholder="New spreadsheet title"
              className="flex-1 min-w-[220px] bg-gray-900 border border-gray-600 rounded-md px-3 py-1.5 text-xs text-white focus:outline-none focus:border-emerald-500"
            />
            <button
              type="button"
              onClick={requestCreateSpreadsheet}
              disabled={isSubmitting}
              className="px-3 py-1.5 rounded-md bg-emerald-600 hover:bg-emerald-500 text-xs font-semibold text-white disabled:opacity-50"
            >
              Create &amp; Connect
            </button>
            <button
              type="button"
              onClick={() => setShowCreateSheetInput(false)}
              className="px-2.5 py-1.5 rounded-md bg-gray-700 hover:bg-gray-600 text-xs text-gray-300"
            >
              Cancel
            </button>
          </div>
        )}

        {activeSpreadsheet && activeSheetTab && (
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs">
            <div className="flex flex-wrap items-center gap-3">
              <span className="text-emerald-300 font-semibold flex items-center gap-1.5">
                <i className="fas fa-check-circle"></i>
                {activeSpreadsheet.title}
              </span>

              <div className="flex items-center gap-1.5">
                <span className="text-gray-400">Tab:</span>
                <select
                  value={activeSheetTab.title}
                  onChange={(e) => {
                    const selected = activeSpreadsheet.sheets.find((s) => s.title === e.target.value);
                    if (selected && token) {
                      setActiveSheetTab(selected);
                      void loadObservationsForTab(token, activeSpreadsheet.spreadsheetId, selected);
                    }
                  }}
                  className="bg-gray-900 border border-gray-600 rounded px-2 py-0.5 text-xs text-white"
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
                disabled={isLoadingObservations}
                className="text-cyan-300 hover:text-cyan-200 disabled:opacity-50"
              >
                <i className={`fas fa-sync mr-1 ${isLoadingObservations ? 'fa-spin' : ''}`}></i>
                Refresh
              </button>
              <a
                href={activeSpreadsheet.spreadsheetUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="text-cyan-300 hover:text-cyan-200 underline"
              >
                Open in Google Sheets <i className="fas fa-external-link-alt ml-1 text-[10px]"></i>
              </a>
            </div>
          </div>
        )}
      </section>

      {/* Banners */}
      {(workspaceError || statusBanner) && (
        <div className="px-5 pt-3 shrink-0 space-y-2">
          {workspaceError && (
            <div className="p-3 rounded-lg bg-red-900/40 border border-red-500/60 text-red-200 text-xs flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <i className="fas fa-exclamation-circle text-red-400"></i>
                <span>{workspaceError}</span>
              </div>
              <button
                type="button"
                onClick={() => setWorkspaceError(null)}
                className="text-red-300 hover:text-white font-bold"
              >
                &times;
              </button>
            </div>
          )}
          {statusBanner && (
            <div
              className={`p-3 rounded-lg border text-xs flex items-center justify-between gap-3 ${
                statusBanner.type === 'success'
                  ? 'bg-emerald-900/35 border-emerald-500/50 text-emerald-200'
                  : 'bg-red-900/40 border-red-500/60 text-red-200'
              }`}
            >
              <div className="flex items-center gap-2">
                <i
                  className={`fas ${
                    statusBanner.type === 'success'
                      ? 'fa-check-circle text-emerald-400'
                      : 'fa-exclamation-triangle text-red-400'
                  }`}
                ></i>
                <span>{statusBanner.message}</span>
              </div>
              <button
                type="button"
                onClick={() => setStatusBanner(null)}
                className="opacity-70 hover:opacity-100 font-bold"
              >
                &times;
              </button>
            </div>
          )}
        </div>
      )}

      {/* Main Content Split */}
      <div className="flex-grow min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-0 overflow-y-auto lg:overflow-hidden">
        {/* Left: Observation Notation Form */}
        <div className="lg:col-span-5 xl:col-span-5 border-b lg:border-b-0 lg:border-r border-gray-700 p-5 lg:overflow-y-auto">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-bold text-white flex items-center gap-2">
              <i className={`fas ${editingRowNumber ? 'fa-edit text-amber-400' : 'fa-plus-circle text-cyan-400'}`}></i>
              {editingRowNumber ? `Editing Sighting (Row ${editingRowNumber})` : 'Log Fauna Observation'}
            </h2>
            {editingRowNumber && (
              <button
                type="button"
                onClick={resetObservationForm}
                className="text-xs text-gray-400 hover:text-white underline"
              >
                Cancel Edit
              </button>
            )}
          </div>

          <form onSubmit={handleFormSubmit} className="space-y-4">
            {/* Timestamp */}
            <div>
              <label className="block text-xs font-semibold text-gray-300 mb-1">
                Observation Date &amp; Time
              </label>
              <div className="flex gap-2">
                <input
                  type="datetime-local"
                  value={timestamp}
                  onChange={(e) => setTimestamp(e.target.value)}
                  className="flex-1 bg-gray-800 border border-gray-600 rounded-md px-3 py-1.5 text-sm text-white focus:outline-none focus:border-cyan-500"
                />
                <button
                  type="button"
                  onClick={() => setTimestamp(formatLocalDateTimeInput())}
                  className="px-2.5 py-1.5 rounded-md bg-gray-800 hover:bg-gray-700 border border-gray-600 text-xs text-cyan-300"
                  title="Set to current time"
                >
                  Now
                </button>
              </div>
            </div>

            {/* Fauna Type & Identification */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-gray-300 mb-1">
                  Fauna Type <span className="text-red-400">*</span>
                </label>
                <select
                  value={faunaType}
                  onChange={(e) => setFaunaType(e.target.value)}
                  className="w-full bg-gray-800 border border-gray-600 rounded-md px-3 py-2 text-sm text-white focus:outline-none focus:border-cyan-500"
                >
                  {FAUNA_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
                {faunaType === 'Other' && (
                  <input
                    type="text"
                    value={customFaunaType}
                    onChange={(e) => setCustomFaunaType(e.target.value)}
                    placeholder="Specify fauna type"
                    className="mt-2 w-full bg-gray-800 border border-gray-600 rounded-md px-3 py-1.5 text-sm text-white focus:outline-none focus:border-cyan-500"
                  />
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-300 mb-1">
                  Identification <span className="text-red-400">*</span>
                </label>
                <input
                  type="text"
                  value={identification}
                  onChange={(e) => setIdentification(e.target.value)}
                  placeholder="e.g., Humpback Whale, Green Turtle"
                  required
                  className="w-full bg-gray-800 border border-gray-600 rounded-md px-3 py-2 text-sm text-white placeholder-gray-500 focus:outline-none focus:border-cyan-500"
                />
              </div>
            </div>

            {/* Action / Behavior */}
            <div>
              <label className="block text-xs font-semibold text-gray-300 mb-1">
                Observed Action / Behavior
              </label>
              <select
                value={action}
                onChange={(e) => setAction(e.target.value)}
                className="w-full bg-gray-800 border border-gray-600 rounded-md px-3 py-2 text-sm text-white focus:outline-none focus:border-cyan-500"
              >
                {FAUNA_ACTIONS.map((a) => (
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
                  placeholder="Describe behavior or action"
                  className="mt-2 w-full bg-gray-800 border border-gray-600 rounded-md px-3 py-1.5 text-sm text-white focus:outline-none focus:border-cyan-500"
                />
              )}
            </div>

            {/* Field Notes */}
            <div>
              <label className="block text-xs font-semibold text-gray-300 mb-1">
                Notes About Observed Fauna
              </label>
              <textarea
                rows={3}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Pod size, direction of travel, scars/markings, sea state, environmental notes..."
                className="w-full bg-gray-800 border border-gray-600 rounded-md px-3 py-2 text-sm text-white placeholder-gray-500 focus:outline-none focus:border-cyan-500"
              />
            </div>

            {/* Location (GPS) */}
            <div className="bg-gray-800/60 border border-gray-700 rounded-lg p-3 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold text-cyan-300">
                  <i className="fas fa-map-marker-alt mr-1.5"></i>Location (GPS)
                </span>
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={captureShipGps}
                    className="px-2 py-1 rounded bg-cyan-600/20 hover:bg-cyan-600/40 border border-cyan-500/40 text-[11px] font-semibold text-cyan-300 transition-colors"
                  >
                    <i className="fas fa-ship mr-1"></i>Ship GPS
                  </button>
                  <button
                    type="button"
                    onClick={captureBrowserGps}
                    className="px-2 py-1 rounded bg-gray-700 hover:bg-gray-600 border border-gray-600 text-[11px] font-semibold text-gray-200 transition-colors"
                  >
                    <i className="fas fa-crosshairs mr-1"></i>Device GPS
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] text-gray-400 mb-0.5">Latitude</label>
                  <input
                    type="number"
                    step="any"
                    value={latInput}
                    onChange={(e) => setLatInput(e.target.value)}
                    placeholder="23.980344"
                    className="w-full bg-gray-900 border border-gray-600 rounded px-2.5 py-1.5 text-xs font-mono text-white focus:outline-none focus:border-cyan-500"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-gray-400 mb-0.5">Longitude</label>
                  <input
                    type="number"
                    step="any"
                    value={lonInput}
                    onChange={(e) => setLonInput(e.target.value)}
                    placeholder="-109.737428"
                    className="w-full bg-gray-900 border border-gray-600 rounded px-2.5 py-1.5 text-xs font-mono text-white focus:outline-none focus:border-cyan-500"
                  />
                </div>
              </div>
              {gpsStatus && <p className="text-[11px] text-cyan-300/90">{gpsStatus}</p>}
            </div>

            {/* Observer, Boat, Captain, Guide */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-gray-300 mb-1">
                  Observer Name
                </label>
                <input
                  type="text"
                  value={observerName}
                  onChange={(e) => setObserverName(e.target.value)}
                  placeholder="Marine observer"
                  className="w-full bg-gray-800 border border-gray-600 rounded-md px-3 py-1.5 text-sm text-white placeholder-gray-500 focus:outline-none focus:border-cyan-500"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-gray-300 mb-1">
                  Boat Name
                </label>
                <input
                  type="text"
                  value={boatName}
                  onChange={(e) => setBoatName(e.target.value)}
                  placeholder="Vessel name"
                  className="w-full bg-gray-800 border border-gray-600 rounded-md px-3 py-1.5 text-sm text-white placeholder-gray-500 focus:outline-none focus:border-cyan-500"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-gray-300 mb-1">
                  Captain Name
                </label>
                <input
                  type="text"
                  value={captainName}
                  onChange={(e) => setCaptainName(e.target.value)}
                  placeholder="Captain"
                  className="w-full bg-gray-800 border border-gray-600 rounded-md px-3 py-1.5 text-sm text-white placeholder-gray-500 focus:outline-none focus:border-cyan-500"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-gray-300 mb-1">
                  Guide Name
                </label>
                <input
                  type="text"
                  value={guideName}
                  onChange={(e) => setGuideName(e.target.value)}
                  placeholder="Naturalist / guide"
                  className="w-full bg-gray-800 border border-gray-600 rounded-md px-3 py-1.5 text-sm text-white placeholder-gray-500 focus:outline-none focus:border-cyan-500"
                />
              </div>
            </div>

            {/* Upload Photo */}
            <div>
              <label className="block text-xs font-semibold text-gray-300 mb-1">
                Upload Photo (Saved to Google Drive)
              </label>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={handlePhotoChange}
                className="hidden"
              />

              {photoPreviewUrl ? (
                <div className="bg-gray-800 border border-gray-600 rounded-lg p-2.5 flex items-center gap-3">
                  <img
                    src={photoPreviewUrl}
                    alt="Observation preview"
                    className="w-16 h-16 object-cover rounded border border-gray-600"
                  />
                  <div className="flex-1 min-w-0">
                    <p className="text-xs font-semibold text-white truncate">{photoFile?.name}</p>
                    <p className="text-[11px] text-gray-400">
                      {photoFile ? `${(photoFile.size / 1024).toFixed(0)} KB` : ''} — will upload on save
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={clearSelectedPhoto}
                    className="text-xs text-red-400 hover:text-red-300 px-2 py-1"
                    title="Remove photo"
                  >
                    <i className="fas fa-trash"></i>
                  </button>
                </div>
              ) : existingPhotoUrl ? (
                <div className="bg-gray-800 border border-gray-600 rounded-lg p-2.5 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-xs text-emerald-300 font-semibold truncate">
                      <i className="fas fa-image mr-1.5"></i>
                      {existingPhotoFileName || 'Linked Drive Photo'}
                    </p>
                    <a
                      href={existingPhotoUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-[11px] text-cyan-300 underline"
                    >
                      View current photo
                    </a>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="px-2.5 py-1 rounded bg-gray-700 hover:bg-gray-600 text-xs text-white"
                    >
                      Replace
                    </button>
                    <button
                      type="button"
                      onClick={clearSelectedPhoto}
                      className="text-xs text-red-400 hover:text-red-300"
                      title="Remove linked photo"
                    >
                      <i className="fas fa-times"></i>
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="w-full border-2 border-dashed border-gray-600 hover:border-cyan-500 rounded-lg p-4 text-center text-xs text-gray-400 hover:text-cyan-300 transition-colors"
                >
                  <i className="fas fa-cloud-upload-alt text-xl mb-1 block"></i>
                  Click to select or take a fauna photo (JPG, PNG, WebP up to 15 MB)
                </button>
              )}
            </div>

            {/* Submit Actions */}
            <div className="pt-2 flex gap-2">
              <button
                type="submit"
                disabled={isSubmitting || !activeSpreadsheet}
                className="flex-1 bg-cyan-600 hover:bg-cyan-500 disabled:bg-gray-600 disabled:cursor-not-allowed text-white font-bold py-2.5 px-4 rounded-lg transition-colors flex items-center justify-center gap-2 text-sm"
              >
                {isSubmitting ? (
                  <>
                    <i className="fas fa-spinner fa-spin"></i>
                    <span>Saving...</span>
                  </>
                ) : (
                  <>
                    <i className={`fas ${editingRowNumber ? 'fa-save' : 'fa-paper-plane'}`}></i>
                    <span>
                      {editingRowNumber ? 'Save Changes to Sheet' : 'Log Observation to Sheet'}
                    </span>
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={resetObservationForm}
                disabled={isSubmitting}
                className="px-3.5 py-2.5 rounded-lg bg-gray-800 hover:bg-gray-700 border border-gray-600 text-xs font-semibold text-gray-300"
              >
                Reset
              </button>
            </div>
            {!activeSpreadsheet && (
              <p className="text-[11px] text-amber-300 text-center">
                Select, connect, or create a Google Sheet above to enable saving.
              </p>
            )}
          </form>
        </div>

        {/* Right: Logged Observations Table / Feed */}
        <div className="lg:col-span-7 xl:col-span-7 p-5 flex flex-col min-h-0 lg:overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2.5 mb-4 shrink-0">
            <h2 className="text-base font-bold text-white flex items-center gap-2">
              <i className="fas fa-list-alt text-cyan-400"></i>
              Logged Sightings
              {activeSpreadsheet && (
                <span className="text-xs font-normal text-gray-400">
                  ({filteredObservations.length})
                </span>
              )}
            </h2>

            <div className="flex flex-wrap items-center gap-2">
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search species, observer, boat..."
                className="bg-gray-800 border border-gray-600 rounded-md px-2.5 py-1.5 text-xs text-white placeholder-gray-500 focus:outline-none focus:border-cyan-500 w-48"
              />
              <select
                value={filterFaunaType}
                onChange={(e) => setFilterFaunaType(e.target.value)}
                className="bg-gray-800 border border-gray-600 rounded-md px-2 py-1.5 text-xs text-white focus:outline-none focus:border-cyan-500"
              >
                <option value="ALL">All Fauna Types</option>
                {FAUNA_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex-grow overflow-y-auto space-y-3 pr-1">
            {!activeSpreadsheet ? (
              <div className="h-full min-h-[240px] flex flex-col items-center justify-center text-center text-gray-400 border border-dashed border-gray-700 rounded-xl p-8">
                <i className="fas fa-table text-4xl text-gray-600 mb-3"></i>
                <p className="font-semibold text-gray-300">No Google Sheet Connected</p>
                <p className="text-xs text-gray-400 mt-1 max-w-sm">
                  Choose an existing spreadsheet from the dropdown above, paste a Google Sheet URL, or click &ldquo;New Sheet&rdquo; to start logging sightings.
                </p>
              </div>
            ) : isLoadingObservations ? (
              <div className="space-y-3">
                {[1, 2, 3].map((n) => (
                  <div
                    key={n}
                    className="bg-gray-800/70 border border-gray-700 rounded-lg p-4 animate-pulse space-y-2.5"
                  >
                    <div className="flex justify-between">
                      <div className="h-4 bg-gray-700 rounded w-1/3"></div>
                      <div className="h-3 bg-gray-700 rounded w-24"></div>
                    </div>
                    <div className="h-3 bg-gray-700/80 rounded w-2/3"></div>
                    <div className="h-3 bg-gray-700/60 rounded w-1/2"></div>
                  </div>
                ))}
              </div>
            ) : filteredObservations.length === 0 ? (
              <div className="h-full min-h-[240px] flex flex-col items-center justify-center text-center text-gray-400 border border-dashed border-gray-700 rounded-xl p-8">
                <i className="fas fa-water text-4xl text-gray-600 mb-3"></i>
                <p className="font-semibold text-gray-300">
                  {observations.length === 0
                    ? 'No Sightings Logged Yet'
                    : 'No Sightings Match Your Filter'}
                </p>
                <p className="text-xs text-gray-400 mt-1 max-w-sm">
                  {observations.length === 0
                    ? 'Use the notation form on the left to record your first marine fauna observation to this Google Sheet.'
                    : 'Try clearing your search text or fauna type filter.'}
                </p>
              </div>
            ) : (
              filteredObservations.map((obs) => (
                <article
                  key={`${obs.rowNumber}-${obs.timestamp}-${obs.identification}`}
                  className={`bg-gray-800/80 border rounded-lg p-4 space-y-2.5 transition-colors ${
                    editingRowNumber === obs.rowNumber
                      ? 'border-amber-400/80'
                      : 'border-gray-700 hover:border-gray-600'
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="px-2 py-0.5 rounded bg-cyan-900/70 border border-cyan-500/40 text-cyan-200 text-[11px] font-semibold">
                          {obs.faunaType || 'Unspecified'}
                        </span>
                        <h3 className="text-sm font-bold text-white">
                          {obs.identification || 'Unidentified'}
                        </h3>
                        {obs.action && (
                          <span className="px-2 py-0.5 rounded bg-indigo-900/60 border border-indigo-500/40 text-indigo-200 text-[11px]">
                            {obs.action}
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-gray-400 mt-1 font-mono">
                        {obs.timestamp}
                        {obs.rowNumber ? ` · Row ${obs.rowNumber}` : ''}
                      </p>
                    </div>

                    <div className="flex items-center gap-1.5">
                      {obs.rowNumber && (
                        <>
                          <button
                            type="button"
                            onClick={() => startEditObservation(obs)}
                            className="px-2 py-1 rounded bg-gray-700 hover:bg-gray-600 text-xs text-gray-200"
                            title="Edit sighting row"
                          >
                            <i className="fas fa-edit"></i>
                          </button>
                          <button
                            type="button"
                            onClick={() => requestDeleteObservation(obs)}
                            className="px-2 py-1 rounded bg-gray-700 hover:bg-red-700 text-xs text-red-300 hover:text-white"
                            title="Delete sighting row"
                          >
                            <i className="fas fa-trash"></i>
                          </button>
                        </>
                      )}
                    </div>
                  </div>

                  {obs.notes && (
                    <p className="text-xs text-gray-200 leading-relaxed whitespace-pre-wrap bg-gray-900/50 rounded p-2.5 border border-gray-700/60">
                      {obs.notes}
                    </p>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1 text-[11px] text-gray-300 pt-1">
                    <p>
                      <span className="text-gray-400">GPS:</span>{' '}
                      <span className="font-mono text-cyan-300">
                        {obs.gpsCoordinates ||
                          (obs.lat !== null && obs.lon !== null
                            ? `${obs.lat.toFixed(5)}, ${obs.lon.toFixed(5)}`
                            : '—')}
                      </span>
                    </p>
                    <p>
                      <span className="text-gray-400">Observer:</span> {obs.observerName || '—'}
                    </p>
                    <p>
                      <span className="text-gray-400">Boat:</span> {obs.boatName || '—'}
                    </p>
                    <p>
                      <span className="text-gray-400">Captain:</span> {obs.captainName || '—'}
                    </p>
                    <p>
                      <span className="text-gray-400">Guide:</span> {obs.guideName || '—'}
                    </p>
                    {obs.photoUrl && (
                      <p>
                        <span className="text-gray-400">Photo:</span>{' '}
                        <a
                          href={obs.photoUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-cyan-300 hover:text-cyan-200 underline"
                        >
                          <i className="fas fa-image mr-1"></i>
                          {obs.photoFileName || 'View Photo in Drive'}
                        </a>
                      </p>
                    )}
                  </div>
                </article>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Explicit Confirmation Modal for all Mutating Google Workspace Operations */}
      {confirmDialog && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-gray-800 border border-gray-600 rounded-xl shadow-2xl max-w-md w-full overflow-hidden">
            <div className="p-4 border-b border-gray-700 flex items-center justify-between">
              <h3 className="text-base font-bold text-white flex items-center gap-2">
                <i
                  className={`fas ${
                    confirmDialog.variant === 'danger'
                      ? 'fa-exclamation-triangle text-red-400'
                      : 'fa-check-circle text-cyan-400'
                  }`}
                ></i>
                {confirmDialog.title}
              </h3>
              <button
                type="button"
                onClick={() => setConfirmDialog(null)}
                disabled={isSubmitting}
                className="text-gray-400 hover:text-white text-xl leading-none"
              >
                &times;
              </button>
            </div>

            <div className="p-4 space-y-3">
              <p className="text-xs text-gray-300 leading-relaxed">{confirmDialog.description}</p>
              <div className="bg-gray-900/70 border border-gray-700 rounded-lg p-3 space-y-1.5 text-xs">
                {confirmDialog.details.map((item) => (
                  <div key={item.label} className="flex justify-between gap-3">
                    <span className="text-gray-400 shrink-0">{item.label}:</span>
                    <span className="text-gray-100 text-right break-words">{item.value}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="p-4 bg-gray-900/60 border-t border-gray-700 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmDialog(null)}
                disabled={isSubmitting}
                className="px-4 py-2 rounded-lg bg-gray-700 hover:bg-gray-600 text-xs font-semibold text-gray-200 disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isSubmitting}
                onClick={async () => {
                  const actionFn = confirmDialog.onConfirm;
                  setConfirmDialog(null);
                  await actionFn();
                }}
                className={`px-4 py-2 rounded-lg text-xs font-bold text-white transition-colors disabled:opacity-50 ${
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
