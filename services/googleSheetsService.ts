import {
  CitizenScienceObservation,
  ObservationCategory,
  SheetTabInfo,
  SpreadsheetSummary,
} from '../types';

// Preserves original A:N columns for full backward compatibility with existing sheets,
// and appends O:T for Flora & Fauna taxonomy, abundance, habitat, condition, and weather.
export const OBSERVATION_HEADERS = [
  'Timestamp',
  'Fauna Type',
  'Identification',
  'Action',
  'Notes',
  'Latitude',
  'Longitude',
  'GPS Coordinates',
  'Observer Name',
  'Boat Name',
  'Captain Name',
  'Guide Name',
  'Photo URL',
  'Photo File Name',
  'Category',
  'Scientific Name',
  'Count',
  'Habitat',
  'Life Stage / Condition',
  'Weather Snapshot',
];

const LAST_COL = 'T';
const PHOTOS_FOLDER_NAME = 'AuraNav Citizen Science Photos';

export class WorkspaceApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = 'WorkspaceApiError';
    this.status = status;
  }
}

function quoteSheetTitle(sheetTitle: string): string {
  return `'${sheetTitle.replace(/'/g, "''")}'`;
}

export function parseSpreadsheetId(input: string): string {
  const trimmed = input.trim();
  const urlMatch = trimmed.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
  if (urlMatch?.[1]) {
    return urlMatch[1];
  }
  return trimmed;
}

async function parseErrorResponse(res: Response, fallback: string): Promise<never> {
  let message = fallback;
  try {
    const data = await res.json();
    if (data?.error?.message) {
      message = data.error.message;
    }
  } catch {
    // ignore JSON parse failure
  }
  throw new WorkspaceApiError(message, res.status);
}

export async function listUserSpreadsheets(
  accessToken: string
): Promise<SpreadsheetSummary[]> {
  const params = new URLSearchParams({
    q: "mimeType='application/vnd.google-apps.spreadsheet' and trashed=false",
    fields: 'files(id,name,modifiedTime,webViewLink)',
    orderBy: 'modifiedTime desc',
    pageSize: '30',
  });

  const res = await fetch(`https://www.googleapis.com/drive/v3/files?${params.toString()}`, {
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
  });

  if (!res.ok) {
    await parseErrorResponse(res, 'Failed to list Google Sheets from Drive.');
  }

  const data = await res.json();
  return Array.isArray(data.files) ? data.files : [];
}

export interface SpreadsheetMetadata {
  spreadsheetId: string;
  title: string;
  spreadsheetUrl: string;
  sheets: SheetTabInfo[];
}

export async function getSpreadsheetMetadata(
  accessToken: string,
  spreadsheetId: string
): Promise<SpreadsheetMetadata> {
  const fields = 'spreadsheetId,properties.title,spreadsheetUrl,sheets(properties(sheetId,title))';
  const res = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}?fields=${encodeURIComponent(fields)}`,
    {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    }
  );

  if (!res.ok) {
    await parseErrorResponse(res, 'Failed to load spreadsheet details.');
  }

  const data = await res.json();
  const sheets: SheetTabInfo[] = (data.sheets ?? []).map(
    (s: { properties?: { sheetId?: number; title?: string } }) => ({
      sheetId: s.properties?.sheetId ?? 0,
      title: s.properties?.title ?? 'Sightings',
    })
  );

  return {
    spreadsheetId: data.spreadsheetId,
    title: data.properties?.title ?? 'Untitled Spreadsheet',
    spreadsheetUrl:
      data.spreadsheetUrl ?? `https://docs.google.com/spreadsheets/d/${data.spreadsheetId}/edit`,
    sheets,
  };
}

export async function createSightingsSpreadsheet(
  accessToken: string,
  title: string
): Promise<SpreadsheetMetadata> {
  const createRes = await fetch('https://sheets.googleapis.com/v4/spreadsheets', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      properties: {
        title: title.trim() || 'AuraNav Baja Sur Citizen Science Log',
      },
      sheets: [
        {
          properties: {
            title: 'Sightings',
            gridProperties: {
              frozenRowCount: 1,
            },
          },
        },
      ],
    }),
  });

  if (!createRes.ok) {
    await parseErrorResponse(createRes, 'Failed to create Google Sheet.');
  }

  const created = await createRes.json();
  const spreadsheetId: string = created.spreadsheetId;
  const firstSheetId: number = created.sheets?.[0]?.properties?.sheetId ?? 0;
  const firstSheetTitle: string = created.sheets?.[0]?.properties?.title ?? 'Sightings';

  const headerRange = `${quoteSheetTitle(firstSheetTitle)}!A1:${LAST_COL}1`;
  const headerRes = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(headerRange)}?valueInputOption=USER_ENTERED`,
    {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        values: [OBSERVATION_HEADERS],
      }),
    }
  );

  if (!headerRes.ok) {
    await parseErrorResponse(headerRes, 'Created sheet, but failed to initialize header row.');
  }

  await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}:batchUpdate`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        requests: [
          {
            repeatCell: {
              range: {
                sheetId: firstSheetId,
                startRowIndex: 0,
                endRowIndex: 1,
                startColumnIndex: 0,
                endColumnIndex: OBSERVATION_HEADERS.length,
              },
              cell: {
                userEnteredFormat: {
                  backgroundColor: { red: 0.06, green: 0.24, blue: 0.36 },
                  textFormat: {
                    bold: true,
                    foregroundColor: { red: 1, green: 1, blue: 1 },
                  },
                },
              },
              fields: 'userEnteredFormat(backgroundColor,textFormat)',
            },
          },
        ],
      }),
    }
  ).catch(() => undefined);

  return {
    spreadsheetId,
    title: created.properties?.title ?? title,
    spreadsheetUrl:
      created.spreadsheetUrl ?? `https://docs.google.com/spreadsheets/d/${spreadsheetId}/edit`,
    sheets: [{ sheetId: firstSheetId, title: firstSheetTitle }],
  };
}

function normalizeCategory(raw: string | undefined): ObservationCategory {
  if (
    raw === 'marine_fauna' ||
    raw === 'terrestrial_fauna' ||
    raw === 'coastal_flora' ||
    raw === 'terrestrial_flora'
  ) {
    return raw;
  }
  return 'marine_fauna';
}

function rowToObservation(row: string[], rowNumber: number): CitizenScienceObservation {
  const latVal = row[5] !== undefined && row[5] !== '' ? Number(row[5]) : null;
  const lonVal = row[6] !== undefined && row[6] !== '' ? Number(row[6]) : null;
  const countVal = row[16] !== undefined && row[16] !== '' ? Number(row[16]) : 1;

  return {
    id: `sheet-row-${rowNumber}`,
    rowNumber,
    timestamp: row[0] ?? '',
    faunaType: row[1] ?? '',
    identification: row[2] ?? '',
    action: row[3] ?? '',
    notes: row[4] ?? '',
    lat: latVal !== null && Number.isFinite(latVal) ? latVal : null,
    lon: lonVal !== null && Number.isFinite(lonVal) ? lonVal : null,
    gpsCoordinates: row[7] ?? '',
    observerName: row[8] ?? '',
    boatName: row[9] ?? '',
    captainName: row[10] ?? '',
    guideName: row[11] ?? '',
    photoUrl: row[12] ?? '',
    photoFileName: row[13] ?? '',
    category: normalizeCategory(row[14]),
    scientificName: row[15] ?? '',
    count: Number.isFinite(countVal) && countVal > 0 ? Math.round(countVal) : 1,
    habitat: row[17] ?? '',
    lifeStageOrCondition: row[18] ?? '',
    weatherSnapshot: row[19] ?? '',
    syncStatus: 'synced',
  };
}

function observationToRow(obs: CitizenScienceObservation): string[] {
  const latStr = obs.lat !== null && Number.isFinite(obs.lat) ? obs.lat.toFixed(6) : '';
  const lonStr = obs.lon !== null && Number.isFinite(obs.lon) ? obs.lon.toFixed(6) : '';
  const gpsStr =
    obs.gpsCoordinates ||
    (latStr && lonStr ? `${latStr}, ${lonStr}` : '');

  return [
    obs.timestamp,
    obs.faunaType,
    obs.identification,
    obs.action,
    obs.notes,
    latStr,
    lonStr,
    gpsStr,
    obs.observerName,
    obs.boatName,
    obs.captainName,
    obs.guideName,
    obs.photoUrl,
    obs.photoFileName,
    obs.category ?? 'marine_fauna',
    obs.scientificName ?? '',
    String(obs.count && obs.count > 0 ? Math.round(obs.count) : 1),
    obs.habitat ?? '',
    obs.lifeStageOrCondition ?? '',
    obs.weatherSnapshot ?? '',
  ];
}

export async function fetchObservations(
  accessToken: string,
  spreadsheetId: string,
  sheetTitle: string
): Promise<{ observations: CitizenScienceObservation[]; hasHeaderRow: boolean }> {
  const range = `${quoteSheetTitle(sheetTitle)}!A1:${LAST_COL}1000`;
  const res = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(range)}`,
    {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    }
  );

  if (!res.ok) {
    await parseErrorResponse(res, 'Failed to read sightings from Google Sheet.');
  }

  const data = await res.json();
  const rows: string[][] = Array.isArray(data.values) ? data.values : [];

  if (rows.length === 0) {
    return { observations: [], hasHeaderRow: false };
  }

  const firstRowLower = (rows[0] ?? []).map((cell) => String(cell).trim().toLowerCase());
  const looksLikeHeader =
    firstRowLower.includes('fauna type') ||
    firstRowLower.includes('timestamp') ||
    firstRowLower.includes('identification') ||
    firstRowLower.includes('observer name');

  const startIdx = looksLikeHeader ? 1 : 0;
  const observations: CitizenScienceObservation[] = [];

  for (let i = startIdx; i < rows.length; i++) {
    const row = rows[i];
    if (!row || row.every((cell) => !String(cell ?? '').trim())) continue;
    observations.push(rowToObservation(row, i + 1));
  }

  return {
    observations: observations.reverse(),
    hasHeaderRow: looksLikeHeader,
  };
}

async function getOrCreatePhotosFolder(accessToken: string): Promise<string | null> {
  const searchParams = new URLSearchParams({
    q: `name='${PHOTOS_FOLDER_NAME}' and mimeType='application/vnd.google-apps.folder' and trashed=false`,
    fields: 'files(id,name)',
    pageSize: '1',
  });

  const searchRes = await fetch(
    `https://www.googleapis.com/drive/v3/files?${searchParams.toString()}`,
    {
      headers: { Authorization: `Bearer ${accessToken}` },
    }
  );

  if (searchRes.ok) {
    const searchData = await searchRes.json();
    if (searchData.files?.[0]?.id) {
      return searchData.files[0].id as string;
    }
  }

  const createRes = await fetch('https://www.googleapis.com/drive/v3/files?fields=id', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      name: PHOTOS_FOLDER_NAME,
      mimeType: 'application/vnd.google-apps.folder',
    }),
  });

  if (!createRes.ok) {
    return null;
  }

  const created = await createRes.json();
  return (created.id as string) ?? null;
}

export async function uploadObservationPhoto(
  accessToken: string,
  file: Blob,
  contextLabel: string,
  originalFileName = 'photo.jpg'
): Promise<{ id: string; name: string; webViewLink: string }> {
  const folderId = await getOrCreatePhotosFolder(accessToken).catch(() => null);
  const safeStamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
  const cleanLabel = contextLabel.replace(/[^a-zA-Z0-9_-]+/g, '_').slice(0, 40) || 'sighting';
  const ext = originalFileName.includes('.')
    ? originalFileName.slice(originalFileName.lastIndexOf('.'))
    : '.jpg';
  const uploadName = `${safeStamp}_${cleanLabel}${ext}`;

  const metadata: Record<string, unknown> = {
    name: uploadName,
    mimeType: file.type || 'image/jpeg',
  };
  if (folderId) {
    metadata.parents = [folderId];
  }

  const formData = new FormData();
  formData.append(
    'metadata',
    new Blob([JSON.stringify(metadata)], { type: 'application/json' })
  );
  formData.append('file', file);

  const res = await fetch(
    'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,webViewLink',
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
      body: formData,
    }
  );

  if (!res.ok) {
    await parseErrorResponse(res, 'Failed to upload observation photo to Google Drive.');
  }

  const data = await res.json();
  return {
    id: data.id,
    name: data.name ?? uploadName,
    webViewLink: data.webViewLink ?? `https://drive.google.com/file/d/${data.id}/view`,
  };
}

export async function appendObservationRow(
  accessToken: string,
  spreadsheetId: string,
  sheetTitle: string,
  observation: CitizenScienceObservation,
  needsHeaderRow: boolean
): Promise<void> {
  if (needsHeaderRow) {
    const headerRange = `${quoteSheetTitle(sheetTitle)}!A1:${LAST_COL}1`;
    const headerRes = await fetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(headerRange)}?valueInputOption=USER_ENTERED`,
      {
        method: 'PUT',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          values: [OBSERVATION_HEADERS],
        }),
      }
    );
    if (!headerRes.ok) {
      await parseErrorResponse(headerRes, 'Failed to initialize sheet headers.');
    }
  }

  const appendRange = `${quoteSheetTitle(sheetTitle)}!A:${LAST_COL}`;
  const res = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(appendRange)}:append?valueInputOption=USER_ENTERED&insertDataOption=INSERT_ROWS`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        values: [observationToRow(observation)],
      }),
    }
  );

  if (!res.ok) {
    await parseErrorResponse(res, 'Failed to append sighting to Google Sheet.');
  }
}

export async function updateObservationRow(
  accessToken: string,
  spreadsheetId: string,
  sheetTitle: string,
  rowNumber: number,
  observation: CitizenScienceObservation
): Promise<void> {
  const range = `${quoteSheetTitle(sheetTitle)}!A${rowNumber}:${LAST_COL}${rowNumber}`;
  const res = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(range)}?valueInputOption=USER_ENTERED`,
    {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        values: [observationToRow(observation)],
      }),
    }
  );

  if (!res.ok) {
    await parseErrorResponse(res, 'Failed to update sighting in Google Sheet.');
  }
}

export async function deleteObservationRow(
  accessToken: string,
  spreadsheetId: string,
  sheetId: number,
  rowNumber: number
): Promise<void> {
  const res = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}:batchUpdate`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        requests: [
          {
            deleteDimension: {
              range: {
                sheetId,
                dimension: 'ROWS',
                startIndex: rowNumber - 1,
                endIndex: rowNumber,
              },
            },
          },
        ],
      }),
    }
  );

  if (!res.ok) {
    await parseErrorResponse(res, 'Failed to delete sighting row from Google Sheet.');
  }
}
