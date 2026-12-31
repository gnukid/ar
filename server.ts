import 'dotenv/config';
import crypto from 'node:crypto';
import express, { type Request, type Response, type NextFunction } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';
import { sendEmail } from './src/server/email.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const ROUTE_ADVICE_MODEL = 'gemini-4-hydrogen';
const DYNAMIC_ADVICE_MODEL = 'gemini-3.5-flash-lite';
const VISION_ID_MODEL = 'gemini-helium';

interface WaypointInput {
  name: string;
  lat: number;
  lon: number;
}

interface OwnShipInput {
  lat: number;
  lon: number;
  sog: number;
  cog: number;
}

interface AisTargetInput {
  name: string;
  sog: number;
  cog: number;
  cpa: number;
  tcpa: number;
}

interface WeatherInput {
  windSpeed: number;
  windDirection: number;
  currentSpeed: number;
  currentDirection: number;
}

interface RouteInput {
  waypoints?: Array<{ name?: unknown }>;
}

interface CachedWeatherEntry {
  expiresAt: number;
  payload: Record<string, unknown>;
}

const WEATHER_CACHE_TTL_MS = 10 * 60 * 1000;
const weatherCache = new Map<string, CachedWeatherEntry>();

const ALLOWED_IMAGE_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_BASE64_LENGTH = 8 * 1024 * 1024; // ~6MB decoded image

const SPECIES_ID_SCHEMA = {
  type: 'object',
  properties: {
    category: {
      type: 'string',
      enum: ['marine_fauna', 'terrestrial_fauna', 'coastal_flora', 'terrestrial_flora'],
    },
    group: { type: 'string' },
    commonNameEn: { type: 'string' },
    commonNameEs: { type: 'string' },
    scientificName: { type: 'string' },
    confidence: { type: 'string', enum: ['high', 'medium', 'low'] },
    suggestedActionOrPhenology: { type: 'string' },
    bcsNotes: { type: 'string' },
    conservationNote: { type: 'string' },
  },
  required: [
    'category',
    'group',
    'commonNameEn',
    'commonNameEs',
    'scientificName',
    'confidence',
    'suggestedActionOrPhenology',
    'bcsNotes',
  ],
};

let cachedAi: GoogleGenAI | null = null;
let cachedKey: string | undefined;

function getAiClient(): GoogleGenAI {
  const apiKey =
    process.env.AURANAV_GEMINI_API_KEY?.trim() ||
    process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured on the server.');
  }
  if (!cachedAi || cachedKey !== apiKey) {
    cachedAi = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
    cachedKey = apiKey;
  }
  return cachedAi;
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

type ServerRegionId =
  | 'baja_sur'
  | 'pacific_california'
  | 'gulf_caribbean'
  | 'us_atlantic'
  | 'alaska_pnw'
  | 'global';

interface ServerRegionPromptContext {
  id: ServerRegionId;
  label: string;
  ecosystems: string;
  conservationLaws: string;
  windExamples: string;
}

const SERVER_REGION_CONTEXTS: Record<ServerRegionId, ServerRegionPromptContext> = {
  baja_sur: {
    id: 'baja_sur',
    label: 'Baja California Sur & Sea of Cortez, Mexico',
    ecosystems: 'Sea of Cortez reefs, mangrove lagoons, Pacific whale sanctuaries, cardón desert, oasis canyons, sierra oak-pine',
    conservationLaws: 'CONANP marine/biosphere park rules, NOM-059-SEMARNAT, NOM-131-SEMARNAT, and CITES',
    windExamples: 'Coromuel or northerly breezes',
  },
  pacific_california: {
    id: 'pacific_california',
    label: 'California & US Pacific Coast',
    ecosystems: 'kelp forests, coastal upwelling zones, Channel Islands, estuaries, coastal chaparral, and Pacific beaches',
    conservationLaws: 'NOAA National Marine Sanctuaries, US MMPA, Endangered Species Act (ESA), CDFW, and CITES',
    windExamples: 'northwest afternoon sea breezes and Pacific groundswell',
  },
  gulf_caribbean: {
    id: 'gulf_caribbean',
    label: 'Gulf of Mexico, Florida & Caribbean',
    ecosystems: 'coral reefs, seagrass meadows, mangrove estuaries, barrier islands, and tropical coastal flats',
    conservationLaws: 'NOAA marine sanctuary rules, US MMPA, ESA, FWC manatee/turtle zones, and CITES',
    windExamples: 'trade winds, afternoon squalls, and Gulf chop',
  },
  us_atlantic: {
    id: 'us_atlantic',
    label: 'US Atlantic & New England Coast',
    ecosystems: 'North Atlantic shelf waters, salt marshes, barrier beaches, rocky coasts, and coastal forests',
    conservationLaws: 'NOAA Right Whale speed zones, US MMPA, ESA, and CITES',
    windExamples: 'coastal sea breezes, nor’easters, and tidal currents',
  },
  alaska_pnw: {
    id: 'alaska_pnw',
    label: 'Alaska & Pacific Northwest',
    ecosystems: 'Inside Passage fjords, bull kelp beds, cold-water estuaries, and temperate coastal rainforest',
    conservationLaws: 'NOAA / USFWS marine mammal viewing guidelines, US MMPA, ESA, and CITES',
    windExamples: 'katabatic fjord winds, tidal rips, and Pacific swell',
  },
  global: {
    id: 'global',
    label: 'Global / Worldwide',
    ecosystems: 'local marine, coastal, wetland, pelagic, or terrestrial habitats at the reported coordinates',
    conservationLaws: 'IUCN Red List status, CITES, and applicable regional wildlife/marine park protections',
    windExamples: 'local thermal winds, swell, and tidal currents',
  },
};

function resolveServerRegionContext(
  rawRegion: unknown,
  lat?: unknown,
  lon?: unknown
): ServerRegionPromptContext {
  if (typeof rawRegion === 'string' && rawRegion in SERVER_REGION_CONTEXTS) {
    return SERVER_REGION_CONTEXTS[rawRegion as ServerRegionId];
  }
  if (isFiniteNumber(lat) && isFiniteNumber(lon)) {
    if (lat >= 22.3 && lat <= 28.2 && lon >= -115.8 && lon <= -108.6) {
      return SERVER_REGION_CONTEXTS.baja_sur;
    }
    if (lat >= 28.2 && lat <= 49.2 && lon >= -126.5 && lon <= -114.0) {
      return SERVER_REGION_CONTEXTS.pacific_california;
    }
    if (lat >= 9.5 && lat <= 31.5 && lon >= -98.5 && lon <= -59.0) {
      return SERVER_REGION_CONTEXTS.gulf_caribbean;
    }
    if (lat >= 31.5 && lat <= 47.0 && lon >= -82.0 && lon <= -64.5) {
      return SERVER_REGION_CONTEXTS.us_atlantic;
    }
    if (lat >= 49.2 && lat <= 71.5 && lon >= -172.0 && lon <= -122.0) {
      return SERVER_REGION_CONTEXTS.alaska_pnw;
    }
    return SERVER_REGION_CONTEXTS.global;
  }
  return SERVER_REGION_CONTEXTS.baja_sur;
}

function mapWmoCodeToLabel(code: unknown): string {
  const n = typeof code === 'number' ? code : -1;
  if (n === 0) return 'Clear Sky';
  if (n === 1 || n === 2) return 'Partly Cloudy';
  if (n === 3) return 'Overcast';
  if (n === 45 || n === 48) return 'Coastal Fog';
  if (n >= 51 && n <= 57) return 'Light Drizzle';
  if (n >= 61 && n <= 65) return 'Rain';
  if (n >= 80 && n <= 82) return 'Rain Showers';
  if (n >= 95) return 'Thunderstorm';
  return 'Fair Conditions';
}

function getErrorStatus(error: unknown): number {
  if (typeof error === 'object' && error !== null) {
    const maybeStatus = (error as { status?: unknown }).status;
    if (typeof maybeStatus === 'number' && maybeStatus >= 400 && maybeStatus < 600) {
      return maybeStatus;
    }
    const msg = (error as { message?: unknown }).message;
    if (typeof msg === 'string') {
      if (msg.includes('RESOURCE_EXHAUSTED') || msg.includes('"code":429')) {
        return 429;
      }
      if (
        msg.includes('UNAUTHENTICATED') ||
        msg.includes('ACCESS_TOKEN_TYPE_UNSUPPORTED') ||
        msg.includes('"code":401')
      ) {
        return 401;
      }
      if (msg.includes('PERMISSION_DENIED') || msg.includes('"code":403')) {
        return 403;
      }
    }
  }
  return 500;
}

async function generateTextWithRetry(
  prompt: string,
  model: string,
  maxRetries = 1
): Promise<string> {
  const ai = getAiClient();
  let lastError: unknown;

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      const response = await ai.models.generateContent({
        model,
        contents: prompt,
      });
      return response.text ?? '';
    } catch (error) {
      lastError = error;
      const status = getErrorStatus(error);
      const isRetryable = status === 500 || status === 503;
      if (!isRetryable || attempt === maxRetries) {
        throw error;
      }
      const delayMs = 500 * Math.pow(2, attempt);
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  }

  throw lastError;
}

function formatApiErrorMessage(error: unknown, fallback: string): { status: number; message: string } {
  const status = getErrorStatus(error);
  if (status === 429) {
    return {
      status: 429,
      message: 'AI quota limit reached. Select a billing-enabled API key in Settings > Secrets or try again later.',
    };
  }
  if (status === 401) {
    return {
      status: 401,
      message: 'Gemini API key was rejected (401). Please check or re-select your GEMINI_API_KEY in Settings > Secrets and verify Generative Language API is enabled.',
    };
  }
  if (status === 403) {
    return { status: 403, message: 'AI service access denied. Please check your API key in Settings > Secrets.' };
  }
  if (status === 400) {
    return { status: 400, message: fallback };
  }
  return { status: status >= 500 ? status : 500, message: fallback };
}

async function startServer() {
  const app = express();
  const port = Number(process.env.PORT) || 3000;

  const CANONICAL_BASE_URL = (process.env.CANONICAL_URL?.trim() || 'https://ootoout.com').replace(/\/+$/, '');

  app.set('trust proxy', 1);
  app.use(express.json({ limit: '10mb' }));

  // Consolidate subdomain/www aliases to canonical https://ootoout.com/
  app.use((req: Request, res: Response, next: NextFunction) => {
    const host = (req.hostname || '').toLowerCase();
    if (
      (req.method === 'GET' || req.method === 'HEAD') &&
      (host === 'auranav.ootoout.com' || host === 'www.ootoout.com')
    ) {
      const safePath = req.originalUrl.startsWith('/') && !req.originalUrl.startsWith('//')
        ? req.originalUrl
        : '/';
      res.redirect(301, `${CANONICAL_BASE_URL}${safePath}`);
      return;
    }
    next();
  });

  // Keep /ar legacy paths working cleanly while canonical points to root /
  app.use((req: Request, _res: Response, next: NextFunction) => {
    if (req.url === '/ar') {
      req.url = '/';
    } else if (req.url.startsWith('/ar?')) {
      req.url = '/' + req.url.slice(3);
    } else if (req.url.startsWith('/ar/')) {
      req.url = req.url.slice(3) || '/';
    }
    next();
  });

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ status: 'ok' });
  });

  app.get('/api/config', (_req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      googleMapsApiKey:
        process.env.VITE_GOOGLE_MAPS_API_KEY?.trim() ||
        process.env.GOOGLE_MAPS_API_KEY?.trim() ||
        '',
    });
  });

  const addMinutesToLocalIso = (isoHour: string, deltaMinutes: number): string => {
    const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(isoHour);
    if (!match) return isoHour;
    const utcMs =
      Date.UTC(
        Number(match[1]),
        Number(match[2]) - 1,
        Number(match[3]),
        Number(match[4]),
        Number(match[5])
      ) +
      deltaMinutes * 60000;
    const d = new Date(utcMs);
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}T${pad(
      d.getUTCHours()
    )}:${pad(d.getUTCMinutes())}`;
  };

  const numOrNull = (val: unknown, decimals?: number): number | null => {
    if (typeof val !== 'number' || !Number.isFinite(val)) return null;
    return typeof decimals === 'number' ? Number(val.toFixed(decimals)) : val;
  };

  const extractTideExtremes = (
    times: string[],
    heights: Array<number | null | undefined>,
    startIdx: number,
    endIdx: number
  ): Array<{ time: string; heightM: number; type: 'high' | 'low' }> => {
    const extremes: Array<{ time: string; heightM: number; type: 'high' | 'low'; hourIdx: number }> = [];
    const from = Math.max(1, startIdx);
    const to = Math.min(heights.length - 2, endIdx);

    for (let i = from; i <= to; i++) {
      const yPrev = heights[i - 1];
      const yCurr = heights[i];
      const yNext = heights[i + 1];
      if (
        typeof yPrev !== 'number' ||
        typeof yCurr !== 'number' ||
        typeof yNext !== 'number' ||
        !Number.isFinite(yPrev) ||
        !Number.isFinite(yCurr) ||
        !Number.isFinite(yNext)
      ) {
        continue;
      }

      let type: 'high' | 'low' | null = null;
      if (yCurr >= yPrev && yCurr > yNext) {
        type = 'high';
      } else if (yCurr <= yPrev && yCurr < yNext) {
        type = 'low';
      }
      if (!type) continue;

      const last = extremes[extremes.length - 1];
      if (last && last.type === type && i - last.hourIdx < 3) {
        // Keep the more extreme peak/trough within a 3-hour ripple window
        if ((type === 'high' && yCurr > last.heightM) || (type === 'low' && yCurr < last.heightM)) {
          extremes.pop();
        } else {
          continue;
        }
      }

      // 3-point parabolic vertex refinement for sub-hour tide timing
      const denom = yPrev - 2 * yCurr + yNext;
      let deltaHours = 0;
      let refinedHeight = yCurr;
      if (Math.abs(denom) > 1e-6) {
        deltaHours = Math.max(-0.5, Math.min(0.5, (0.5 * (yPrev - yNext)) / denom));
        refinedHeight = yCurr - 0.25 * (yPrev - yNext) * deltaHours;
      }

      const timeStr = typeof times[i] === 'string' ? addMinutesToLocalIso(times[i], Math.round(deltaHours * 60)) : '';
      if (!timeStr) continue;

      extremes.push({
        time: timeStr,
        heightM: Number(refinedHeight.toFixed(2)),
        type,
        hourIdx: i,
      });
    }

    return extremes.map(({ time, heightM, type }) => ({ time, heightM, type }));
  };

  // Live Weather, Tides & 72h Forecast Proxy (Open-Meteo, allowlisted hostnames only)
  app.get('/api/weather', async (req: Request, res: Response) => {
    const lat = Number(req.query.lat);
    const lon = Number(req.query.lon);
    const mode = req.query.mode === 'land' ? 'land' : 'marine';

    if (!Number.isFinite(lat) || !Number.isFinite(lon) || lat < -90 || lat > 90 || lon < -180 || lon > 180) {
      res.status(400).json({ error: 'Valid lat (-90..90) and lon (-180..180) query parameters are required.' });
      return;
    }

    const cacheKey = `v2:${mode}:${lat.toFixed(2)}:${lon.toFixed(2)}`;
    const cached = weatherCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      res.json(cached.payload);
      return;
    }

    try {
      const forecastUrl = new URL('https://api.open-meteo.com/v1/forecast');
      forecastUrl.searchParams.set('latitude', lat.toFixed(4));
      forecastUrl.searchParams.set('longitude', lon.toFixed(4));
      forecastUrl.searchParams.set(
        'current',
        'temperature_2m,apparent_temperature,relative_humidity_2m,pressure_msl,wind_speed_10m,wind_direction_10m,wind_gusts_10m,weather_code,uv_index,visibility'
      );
      forecastUrl.searchParams.set(
        'hourly',
        'temperature_2m,relative_humidity_2m,pressure_msl,precipitation_probability,wind_speed_10m,wind_direction_10m,wind_gusts_10m,weather_code'
      );
      forecastUrl.searchParams.set(
        'daily',
        'weather_code,temperature_2m_max,temperature_2m_min,sunrise,sunset,uv_index_max,precipitation_probability_max,wind_speed_10m_max'
      );
      forecastUrl.searchParams.set('forecast_days', '4');
      forecastUrl.searchParams.set('wind_speed_unit', 'kn');
      forecastUrl.searchParams.set('timezone', 'auto');

      const forecastPromise = fetch(forecastUrl.toString(), {
        signal: AbortSignal.timeout(6500),
      }).then((r) => (r.ok ? r.json() : Promise.reject(new Error(`Forecast HTTP ${r.status}`))));

      // Fetch marine tides, swell & SST in parallel for both marine and coastal land users;
      // Open-Meteo Marine returns nulls gracefully for inland coordinates.
      const marineUrl = new URL('https://marine-api.open-meteo.com/v1/marine');
      marineUrl.searchParams.set('latitude', lat.toFixed(4));
      marineUrl.searchParams.set('longitude', lon.toFixed(4));
      marineUrl.searchParams.set(
        'current',
        'wave_height,wave_period,ocean_current_velocity,ocean_current_direction,sea_surface_temperature'
      );
      marineUrl.searchParams.set('hourly', 'wave_height,wave_period,sea_level_height_msl');
      marineUrl.searchParams.set('forecast_days', '4');
      marineUrl.searchParams.set('timezone', 'auto');

      const marinePromise = fetch(marineUrl.toString(), {
        signal: AbortSignal.timeout(6500),
      })
        .then((r) => (r.ok ? r.json() : null))
        .catch(() => null);

      const [forecastRaw, marineRaw] = await Promise.all([forecastPromise, marinePromise]);
      const forecastData = forecastRaw as {
        timezone?: string;
        utc_offset_seconds?: number;
        current?: Record<string, unknown>;
        hourly?: Record<string, unknown[]>;
        daily?: Record<string, unknown[]>;
      };
      const marineData = (marineRaw ?? null) as {
        current?: Record<string, unknown>;
        hourly?: Record<string, unknown[]>;
      } | null;

      const cur = forecastData?.current ?? {};
      const mar = marineData?.current ?? {};
      const fHourly = forecastData?.hourly ?? {};
      const fDaily = forecastData?.daily ?? {};
      const mHourly = marineData?.hourly ?? {};

      const windSpeed = numOrNull(cur.wind_speed_10m, 1) ?? 10;
      const windGusts = numOrNull(cur.wind_gusts_10m, 1) ?? undefined;
      const windDirection =
        typeof cur.wind_direction_10m === 'number' && Number.isFinite(cur.wind_direction_10m)
          ? Math.round(cur.wind_direction_10m)
          : 270;
      const temperatureC = numOrNull(cur.temperature_2m, 1) ?? undefined;
      const apparentTempC = numOrNull(cur.apparent_temperature, 1);
      const humidityPct =
        typeof cur.relative_humidity_2m === 'number' && Number.isFinite(cur.relative_humidity_2m)
          ? Math.round(cur.relative_humidity_2m)
          : null;
      const pressureHpa = numOrNull(cur.pressure_msl, 1);
      const visibilityKm =
        typeof cur.visibility === 'number' && Number.isFinite(cur.visibility)
          ? Number((cur.visibility / 1000).toFixed(1))
          : null;
      const uvIndex = numOrNull(cur.uv_index, 1);
      const waveHeightM = numOrNull(mar.wave_height, 2);
      const wavePeriodSec = numOrNull(mar.wave_period, 1);
      const seaSurfaceTempC = numOrNull(mar.sea_surface_temperature, 1);

      // Open-Meteo ocean_current_velocity is km/h; convert to knots (1 kn = 1.852 km/h)
      const currentSpeed =
        mode === 'marine' &&
        typeof mar.ocean_current_velocity === 'number' &&
        Number.isFinite(mar.ocean_current_velocity)
          ? Number((mar.ocean_current_velocity / 1.852).toFixed(2))
          : 0;
      const currentDirection =
        mode === 'marine' &&
        typeof mar.ocean_current_direction === 'number' &&
        Number.isFinite(mar.ocean_current_direction)
          ? Math.round(mar.ocean_current_direction)
          : 0;

      // Index marine hourly series by local ISO timestamp for exact alignment
      const mTimes = Array.isArray(mHourly.time) ? (mHourly.time as string[]) : [];
      const mWaveHeights = Array.isArray(mHourly.wave_height) ? mHourly.wave_height : [];
      const mWavePeriods = Array.isArray(mHourly.wave_period) ? mHourly.wave_period : [];
      const mTideLevels = Array.isArray(mHourly.sea_level_height_msl)
        ? (mHourly.sea_level_height_msl as Array<number | null>)
        : [];
      const marineIdxByTime = new Map<string, number>();
      mTimes.forEach((t, idx) => {
        if (typeof t === 'string') marineIdxByTime.set(t, idx);
      });

      const fTimes = Array.isArray(fHourly.time) ? (fHourly.time as string[]) : [];
      const fTemp = Array.isArray(fHourly.temperature_2m) ? fHourly.temperature_2m : [];
      const fHumidity = Array.isArray(fHourly.relative_humidity_2m) ? fHourly.relative_humidity_2m : [];
      const fPressure = Array.isArray(fHourly.pressure_msl) ? fHourly.pressure_msl : [];
      const fPrecip = Array.isArray(fHourly.precipitation_probability)
        ? fHourly.precipitation_probability
        : [];
      const fWind = Array.isArray(fHourly.wind_speed_10m) ? fHourly.wind_speed_10m : [];
      const fGusts = Array.isArray(fHourly.wind_gusts_10m) ? fHourly.wind_gusts_10m : [];
      const fWindDir = Array.isArray(fHourly.wind_direction_10m) ? fHourly.wind_direction_10m : [];
      const fCodes = Array.isArray(fHourly.weather_code) ? fHourly.weather_code : [];

      const curHourPrefix = typeof cur.time === 'string' ? cur.time.slice(0, 13) : '';
      const matchedStartIdx = curHourPrefix
        ? fTimes.findIndex((t) => typeof t === 'string' && t.startsWith(curHourPrefix))
        : -1;
      const startIdx = matchedStartIdx >= 0 ? matchedStartIdx : 0;

      // Compute 3-hour barometric pressure trend (rising / steady / falling)
      let pressureTrend: 'rising' | 'steady' | 'falling' | null = null;
      const pNow = numOrNull(fPressure[startIdx]);
      const pRef =
        startIdx >= 3 ? numOrNull(fPressure[startIdx - 3]) : numOrNull(fPressure[startIdx + 3]);
      if (pNow !== null && pRef !== null) {
        const delta = startIdx >= 3 ? pNow - pRef : pRef - pNow;
        if (delta >= 0.8) pressureTrend = 'rising';
        else if (delta <= -0.8) pressureTrend = 'falling';
        else pressureTrend = 'steady';
      }

      const hourlyEndIdx = Math.min(fTimes.length, startIdx + 72);
      const hourlyForecast = [];
      for (let i = startIdx; i < hourlyEndIdx; i++) {
        const timeStr = fTimes[i];
        if (typeof timeStr !== 'string') continue;
        const mIdx = marineIdxByTime.get(timeStr);
        const wCode = typeof fCodes[i] === 'number' && Number.isFinite(fCodes[i]) ? (fCodes[i] as number) : null;
        hourlyForecast.push({
          time: timeStr,
          temperatureC: numOrNull(fTemp[i], 1),
          windSpeedKn: numOrNull(fWind[i], 1),
          windGustsKn: numOrNull(fGusts[i], 1),
          windDirection:
            typeof fWindDir[i] === 'number' && Number.isFinite(fWindDir[i])
              ? Math.round(fWindDir[i] as number)
              : null,
          humidityPct:
            typeof fHumidity[i] === 'number' && Number.isFinite(fHumidity[i])
              ? Math.round(fHumidity[i] as number)
              : null,
          pressureHpa: numOrNull(fPressure[i], 1),
          precipProbPct:
            typeof fPrecip[i] === 'number' && Number.isFinite(fPrecip[i])
              ? Math.round(fPrecip[i] as number)
              : null,
          waveHeightM: mIdx !== undefined ? numOrNull(mWaveHeights[mIdx], 2) : null,
          wavePeriodSec: mIdx !== undefined ? numOrNull(mWavePeriods[mIdx], 1) : null,
          tideHeightM: mIdx !== undefined ? numOrNull(mTideLevels[mIdx], 2) : null,
          conditionLabel: mapWmoCodeToLabel(wCode),
          weatherCode: wCode,
        });
      }

      // Extract refined High & Low tide extremes across the 72h forecast window
      const marineStartIdx =
        curHourPrefix && mTimes.length > 0
          ? Math.max(0, mTimes.findIndex((t) => typeof t === 'string' && t.startsWith(curHourPrefix)))
          : 0;
      const tideExtremes =
        mTideLevels.length > 2
          ? extractTideExtremes(mTimes, mTideLevels, marineStartIdx, marineStartIdx + 72)
          : [];

      // Build daily forecast summary (3-4 days)
      const dDates = Array.isArray(fDaily.time) ? (fDaily.time as string[]) : [];
      const dTempMax = Array.isArray(fDaily.temperature_2m_max) ? fDaily.temperature_2m_max : [];
      const dTempMin = Array.isArray(fDaily.temperature_2m_min) ? fDaily.temperature_2m_min : [];
      const dWindMax = Array.isArray(fDaily.wind_speed_10m_max) ? fDaily.wind_speed_10m_max : [];
      const dPrecipMax = Array.isArray(fDaily.precipitation_probability_max)
        ? fDaily.precipitation_probability_max
        : [];
      const dUvMax = Array.isArray(fDaily.uv_index_max) ? fDaily.uv_index_max : [];
      const dSunrise = Array.isArray(fDaily.sunrise) ? fDaily.sunrise : [];
      const dSunset = Array.isArray(fDaily.sunset) ? fDaily.sunset : [];
      const dCodes = Array.isArray(fDaily.weather_code) ? fDaily.weather_code : [];

      const dailyForecast = dDates.slice(0, 4).map((dateStr, idx) => {
        const wCode = typeof dCodes[idx] === 'number' && Number.isFinite(dCodes[idx]) ? (dCodes[idx] as number) : null;
        return {
          date: dateStr,
          tempMaxC: numOrNull(dTempMax[idx], 1),
          tempMinC: numOrNull(dTempMin[idx], 1),
          windMaxKn: numOrNull(dWindMax[idx], 1),
          precipProbMaxPct:
            typeof dPrecipMax[idx] === 'number' && Number.isFinite(dPrecipMax[idx])
              ? Math.round(dPrecipMax[idx] as number)
              : null,
          uvMax: numOrNull(dUvMax[idx], 1),
          sunrise: typeof dSunrise[idx] === 'string' ? (dSunrise[idx] as string) : null,
          sunset: typeof dSunset[idx] === 'string' ? (dSunset[idx] as string) : null,
          conditionLabel: mapWmoCodeToLabel(wCode),
          weatherCode: wCode,
        };
      });

      const payload = {
        windSpeed,
        windGusts,
        windDirection,
        currentSpeed,
        currentDirection,
        temperatureC,
        apparentTempC,
        humidityPct,
        pressureHpa,
        pressureTrend,
        visibilityKm,
        waveHeightM,
        wavePeriodSec,
        seaSurfaceTempC,
        uvIndex,
        conditionLabel: mapWmoCodeToLabel(cur.weather_code),
        timezone: typeof forecastData?.timezone === 'string' ? forecastData.timezone : undefined,
        utcOffsetSeconds:
          typeof forecastData?.utc_offset_seconds === 'number' &&
          Number.isFinite(forecastData.utc_offset_seconds)
            ? forecastData.utc_offset_seconds
            : undefined,
        hourlyForecast,
        dailyForecast,
        tideExtremes,
        source: 'live',
        lastUpdated: Date.now(),
      };

      if (weatherCache.size > 200) {
        weatherCache.clear();
      }
      weatherCache.set(cacheKey, {
        expiresAt: Date.now() + WEATHER_CACHE_TTL_MS,
        payload,
      });

      res.json(payload);
    } catch (error) {
      console.warn('Weather proxy fetch failed:', error instanceof Error ? error.message : error);
      res.status(502).json({ error: 'Unable to fetch live weather conditions right now.' });
    }
  });

  app.post('/api/gemini/route-advice', async (req: Request, res: Response) => {
    const rawWaypoints = req.body?.waypoints;
    const mode = req.body?.mode === 'land' ? 'land' : 'marine';
    const language = req.body?.language === 'es' ? 'es' : 'en';

    if (!Array.isArray(rawWaypoints)) {
      res.status(400).json({ error: 'Invalid waypoints payload.' });
      return;
    }

    if (rawWaypoints.length < 2) {
      res.json({
        advice:
          language === 'es'
            ? 'Planifica una ruta con al menos dos puntos de ruta para recibir recomendaciones.'
            : 'Please plan a route with at least two waypoints to get advice.',
      });
      return;
    }

    if (rawWaypoints.length > 200) {
      res.status(400).json({ error: 'Too many waypoints provided.' });
      return;
    }

    const waypoints: WaypointInput[] = [];
    for (const wp of rawWaypoints) {
      if (
        typeof wp !== 'object' ||
        wp === null ||
        typeof wp.name !== 'string' ||
        !isFiniteNumber(wp.lat) ||
        !isFiniteNumber(wp.lon)
      ) {
        res.status(400).json({ error: 'Each waypoint must include a valid name, lat, and lon.' });
        return;
      }
      waypoints.push({
        name: wp.name.slice(0, 120),
        lat: wp.lat,
        lon: wp.lon,
      });
    }

    const routeRegion = resolveServerRegionContext(
      req.body?.regionId,
      waypoints[0]?.lat,
      waypoints[0]?.lon
    );

    const routeDescription = waypoints
      .map((wp, index) => `  ${index + 1}. ${wp.name} (Lat: ${wp.lat.toFixed(4)}, Lon: ${wp.lon.toFixed(4)})`)
      .join('\n');

    const langDirective =
      language === 'es'
        ? 'Respond completely in clear Spanish. Start your response with "Análisis de Ruta:"'
        : 'Respond in clear English. Start your response with "Route Analysis:"';

    const prompt =
      mode === 'land'
        ? `
    You are an expert overland touring, field safety, and Citizen Science guide for ${routeRegion.label}.
    Analyze the following planned land vehicle route and provide a concise briefing for drivers and wildlife observers.

    Waypoints:
    ${routeDescription}

    Cover briefly:
    1. **Road & Terrain Hazards:** Unpaved tracks, washouts, remote cell coverage gaps, fuel/water planning.
    2. **Weather & Exposure:** Heat, UV, wind, or elevation considerations for this region.
    3. **Flora & Fauna Observation Highlights:** Notable habitats (${routeRegion.ecosystems}) and conservation etiquette (${routeRegion.conservationLaws}).

    ${langDirective}
  `
        : `
    You are an expert marine navigator and Citizen Science expedition advisor for ${routeRegion.label}.
    Analyze the following planned sea route and provide a concise briefing for captains, crew, and wildlife observers.

    Waypoints:
    ${routeDescription}

    Cover briefly:
    1. **Navigational Hazards:** Reefs, shallow channels, swell exposure, local winds (e.g., ${routeRegion.windExamples}), or boat traffic.
    2. **Sea & Weather Patterns:** Typical wind/swell patterns and safe weather window reminders for this area.
    3. **Protected Areas & Wildlife:** Relevant protections (${routeRegion.conservationLaws}) and notable observation spots or anchorages.

    ${langDirective}
  `;

    try {
      const advice = await generateTextWithRetry(prompt, ROUTE_ADVICE_MODEL);
      res.json({ advice });
    } catch (error) {
      const { status, message } = formatApiErrorMessage(
        error,
        'Could not retrieve AI-powered advice at this time. Please try again later.'
      );
      if (status === 429 || status === 401 || status === 403) {
        console.warn(`Route advice Gemini API rejected (${status}).`);
      } else {
        console.error('Error fetching route advice from Gemini API:', error);
      }
      res.status(status).json({ error: message });
    }
  });

  app.post('/api/gemini/dynamic-advice', async (req: Request, res: Response) => {
    const rawOwnShip = req.body?.ownShip;
    const rawAisTargets = req.body?.aisTargets;
    const rawActiveRoute = req.body?.activeRoute as RouteInput | null | undefined;
    const rawWeather = req.body?.weather;
    const mode = req.body?.mode === 'land' ? 'land' : 'marine';
    const language = req.body?.language === 'es' ? 'es' : 'en';

    if (
      typeof rawOwnShip !== 'object' ||
      rawOwnShip === null ||
      !isFiniteNumber(rawOwnShip.lat) ||
      !isFiniteNumber(rawOwnShip.lon) ||
      !isFiniteNumber(rawOwnShip.sog) ||
      !isFiniteNumber(rawOwnShip.cog)
    ) {
      res.status(400).json({ error: 'Invalid ownShip telemetry payload.' });
      return;
    }

    if (
      typeof rawWeather !== 'object' ||
      rawWeather === null ||
      !isFiniteNumber(rawWeather.windSpeed) ||
      !isFiniteNumber(rawWeather.windDirection) ||
      !isFiniteNumber(rawWeather.currentSpeed) ||
      !isFiniteNumber(rawWeather.currentDirection)
    ) {
      res.status(400).json({ error: 'Invalid weather payload.' });
      return;
    }

    if (!Array.isArray(rawAisTargets) || rawAisTargets.length > 200) {
      res.status(400).json({ error: 'Invalid aisTargets payload.' });
      return;
    }

    const aisTargets: AisTargetInput[] = [];
    for (const target of rawAisTargets) {
      if (
        typeof target !== 'object' ||
        target === null ||
        typeof target.name !== 'string' ||
        !isFiniteNumber(target.sog) ||
        !isFiniteNumber(target.cog) ||
        !isFiniteNumber(target.cpa) ||
        !isFiniteNumber(target.tcpa)
      ) {
        res.status(400).json({ error: 'Invalid AIS target entry.' });
        return;
      }
      aisTargets.push({
        name: target.name.slice(0, 120),
        sog: target.sog,
        cog: target.cog,
        cpa: target.cpa,
        tcpa: target.tcpa,
      });
    }

    const ownShip: OwnShipInput = {
      lat: rawOwnShip.lat,
      lon: rawOwnShip.lon,
      sog: rawOwnShip.sog,
      cog: rawOwnShip.cog,
    };

    const weather: WeatherInput = {
      windSpeed: rawWeather.windSpeed,
      windDirection: rawWeather.windDirection,
      currentSpeed: rawWeather.currentSpeed,
      currentDirection: rawWeather.currentDirection,
    };

    const firstWaypointName =
      rawActiveRoute &&
      Array.isArray(rawActiveRoute.waypoints) &&
      typeof rawActiveRoute.waypoints[0]?.name === 'string'
        ? rawActiveRoute.waypoints[0].name.slice(0, 120)
        : null;

    const routeData = firstWaypointName
      ? ` approaching waypoint "${firstWaypointName}".`
      : ' not following a specific route.';

    const langLine =
      language === 'es'
        ? 'Reply in Spanish in 1 short sentence (max 18 words). No preamble.'
        : 'Reply in English in 1 short sentence (max 18 words). No preamble.';

    const navRegion = resolveServerRegionContext(req.body?.regionId, ownShip.lat, ownShip.lon);

    let prompt = '';
    if (mode === 'land') {
      const speedKmh = ownShip.sog * 1.852;
      const windKmh = weather.windSpeed * 1.852;
      prompt = `
    You are a concise field co-driver assisting an overland citizen science vehicle in ${navRegion.label}.
    Situation: Position (${ownShip.lat.toFixed(4)}, ${ownShip.lon.toFixed(4)}), Speed ${speedKmh.toFixed(0)} km/h, Heading ${ownShip.cog.toFixed(0)}°${routeData}
    Wind: ${windKmh.toFixed(0)} km/h from ${weather.windDirection.toFixed(0)}°.
    Provide one brief safety or field-touring cue (e.g., dust/wind caution, wildlife crossing, fuel/water check, or all clear).
    ${langLine}
      `;
    } else {
      const aisData =
        aisTargets.length > 0
          ? aisTargets
              .map(
                (t) =>
                  `  - ${t.name}: SOG ${t.sog.toFixed(1)}kn, COG ${t.cog.toFixed(0)}°, CPA ${t.cpa.toFixed(1)}NM, TCPA ${t.tcpa.toFixed(0)}min.`
              )
              .join('\n')
          : '  - No targets in range.';

      prompt = `
    You are an AI First Mate providing real-time, concise marine navigation advice in ${navRegion.label}.
    Focus on immediate safety (collision avoidance CPA < 1.0 NM & TCPA < 10 min), then wind/sea changes, then route efficiency.
    If there are no immediate issues, state "${language === 'es' ? 'Despejado. Mantener vigilancia y rumbo.' : 'All clear. Monitor conditions.'}"

    Current Situation:
    - Own Ship: Position (${ownShip.lat.toFixed(4)}, ${ownShip.lon.toFixed(4)}), SOG ${ownShip.sog.toFixed(1)}kn, COG ${ownShip.cog.toFixed(0)}°${routeData}
    - Weather: Wind ${weather.windSpeed.toFixed(0)}kn from ${weather.windDirection.toFixed(0)}°. Sea current ${weather.currentSpeed.toFixed(1)}kn from ${weather.currentDirection.toFixed(0)}°.
    - Nearby Vessels (AIS):
${aisData}

    ${langLine}
      `;
    }

    try {
      const advice = (await generateTextWithRetry(prompt, DYNAMIC_ADVICE_MODEL)).trim();
      res.json({ advice });
    } catch (error) {
      const { status, message } = formatApiErrorMessage(error, 'Could not retrieve AI advice.');
      if (status === 429 || status === 401 || status === 403) {
        console.warn(`Dynamic nav advice Gemini API rejected (${status}).`);
      } else {
        console.error('Error fetching dynamic advice from Gemini API:', error);
      }
      res.status(status).json({ error: message });
    }
  });

  // Optional AI-Assisted Flora & Fauna Photo Identification (Gemini Vision via Interactions API)
  app.post('/api/gemini/identify-species', async (req: Request, res: Response) => {
    const rawBase64 = req.body?.imageBase64;
    const mimeType = req.body?.mimeType;
    const operationMode = req.body?.operationMode === 'land' ? 'land' : 'marine';
    const language = req.body?.language === 'es' ? 'es' : 'en';
    const lat = req.body?.lat;
    const lon = req.body?.lon;

    if (typeof mimeType !== 'string' || !ALLOWED_IMAGE_MIMES.has(mimeType)) {
      res.status(400).json({ error: 'Unsupported image type. Use JPEG, PNG, or WebP.' });
      return;
    }

    if (typeof rawBase64 !== 'string' || rawBase64.trim().length < 64) {
      res.status(400).json({ error: 'A valid base64-encoded image is required.' });
      return;
    }

    const cleanBase64 = rawBase64.replace(/^data:image\/[a-zA-Z+]+;base64,/, '').trim();
    if (cleanBase64.length > MAX_BASE64_LENGTH || !/^[A-Za-z0-9+/=]+$/.test(cleanBase64)) {
      res.status(400).json({ error: 'Image payload is too large or malformed.' });
      return;
    }

    const speciesRegion = resolveServerRegionContext(req.body?.regionId, lat, lon);

    const coordHint =
      isFiniteNumber(lat) && isFiniteNumber(lon)
        ? `GPS location: ${lat.toFixed(4)}, ${lon.toFixed(4)} (Bioregion: ${speciesRegion.label}).`
        : `Bioregion: ${speciesRegion.label} (${speciesRegion.ecosystems}).`;

    const promptText = `You are a field biologist assisting Citizen Science observers in ${speciesRegion.label}.
Analyze this field photograph and suggest the most likely Flora or Fauna identification for human verification.
Context: ${operationMode === 'marine' ? 'Marine / coastal expedition' : 'Overland / terrestrial expedition'}. ${coordHint}
Write bcsNotes and conservationNote in ${language === 'es' ? 'Spanish' : 'English'}.
Rules:
- Pick category strictly from: marine_fauna, terrestrial_fauna, coastal_flora, terrestrial_flora.
- Provide concise group name (e.g., Whale, Sea Turtle, Cactus / Succulent, Mangrove, Kelp / Macroalgae, Raptor / Bird).
- Provide both English and Spanish common names and binomial scientificName (or genus/family if uncertain).
- Set confidence honestly ("high", "medium", or "low")—use "low" if blurry, distant, or not clearly an organism.
- Provide suggestedActionOrPhenology (e.g., "Breaching / Surface Active", "Flowering / Blooming", "Perching / Resting").
- Keep bcsNotes to 1-2 brief sentences on distinguishing field marks and range in ${speciesRegion.label}.
- Include conservationNote if protected under ${speciesRegion.conservationLaws} (or empty string if none).`;

    try {
      const ai = getAiClient();
      const interaction = await ai.interactions.create({
        model: VISION_ID_MODEL,
        store: false,
        input: [
          {
            type: 'image',
            mime_type: mimeType as 'image/jpeg' | 'image/png' | 'image/webp',
            data: cleanBase64,
          },
          {
            type: 'text',
            text: promptText,
          },
        ],
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: SPECIES_ID_SCHEMA,
        },
      });

      const rawText =
        typeof (interaction as { output_text?: unknown }).output_text === 'string'
          ? (interaction as { output_text: string }).output_text
          : '';

      if (!rawText) {
        res.status(502).json({ error: 'AI identification returned an empty response.' });
        return;
      }

      const parsed = JSON.parse(rawText);
      res.json({ suggestion: parsed });
    } catch (error) {
      const { status, message } = formatApiErrorMessage(
        error,
        'Could not identify species from this photo right now. Please enter details manually.'
      );
      if (status === 429 || status === 401 || status === 403) {
        console.warn(`Species photo ID Gemini API rejected (${status}).`);
      } else {
        console.error('Error identifying species with Gemini Vision:', error);
      }
      res.status(status).json({ error: message });
    }
  });

  // Validated, rate-limited Nodemailer SMTP feedback & request endpoint -> ootoout@gmail.com
  const cleanEnvValue = (value: string | undefined): string => {
    const trimmed = (value ?? '').trim();
    if (
      trimmed.length >= 2 &&
      ((trimmed.startsWith('"') && trimmed.endsWith('"') && trimmed.slice(1, -1).indexOf('"') === -1) ||
        (trimmed.startsWith("'") && trimmed.endsWith("'") && trimmed.slice(1, -1).indexOf("'") === -1))
    ) {
      return trimmed.slice(1, -1).trim();
    }
    return trimmed;
  };

  const stripHeaderBreaks = (val: string): string => val.replace(/[\r\n]+/g, ' ').trim();

  const escapeHtml = (value: string): string =>
    value
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');

  const getContactFormRecipient = (): string | null => {
    const raw = cleanEnvValue(
      process.env.CONTACT_FORM_RECIPIENT_EMAIL || process.env.ADMIN_AUDIT_EMAIL
    );
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(raw) ? raw : null;
  };

  const FEEDBACK_CATEGORIES: Record<string, string> = {
    bug: 'Issue Report',
    feedback: 'General Feedback',
    suggestion: 'Suggestion',
    update_request: 'Update Request',
  };

  interface FeedbackEmailDelivery {
    status: 'sent' | 'smtp-not-configured' | 'failed';
    messageId?: string;
    detail: string;
  }

  interface FeedbackSubmissionRecord {
    ticketId: string;
    category: string;
    categoryLabel: string;
    senderName: string;
    senderEmail: string;
    senderAffiliation: string;
    recipientName: string;
    recipientEmail: string;
    subject: string;
    message: string;
    diagnostics: string;
    createdAt: string;
  }

  const dispatchFeedbackEmail = async (
    record: FeedbackSubmissionRecord
  ): Promise<FeedbackEmailDelivery> => {
    const subjectLine = `[AuraNav ${record.categoryLabel}] ${record.subject} (${record.ticketId})`;
    const textBody = [
      'AURANAV BY OOTO — FEEDBACK & REQUEST SUBMISSION',
      '================================================',
      `Ticket ID:     ${record.ticketId}`,
      `Category:      ${record.categoryLabel}`,
      `Recipient:     ${record.recipientName} <${record.recipientEmail}>`,
      `Sender Name:   ${record.senderName}`,
      `Sender Email:  ${record.senderEmail}`,
      record.senderAffiliation ? `Vessel / Org:  ${record.senderAffiliation}` : null,
      `Submitted UTC: ${record.createdAt}`,
      '',
      `Subject: ${record.subject}`,
      '',
      'Details / Comments:',
      record.message,
      record.diagnostics ? `\n---\nApp Diagnostics:\n${record.diagnostics}` : null,
    ]
      .filter((line): line is string => line !== null)
      .join('\n');

    const htmlBody = `
      <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; color: #0f172a; max-width: 640px; margin: 0 auto; border: 1px solid #e2e8f0; border-radius: 10px; overflow: hidden;">
        <div style="background: #082f49; color: #ffffff; padding: 18px 22px;">
          <div style="font-size: 11px; letter-spacing: 0.08em; text-transform: uppercase; color: #7dd3fc;">AuraNav by Ooto · ${escapeHtml(record.categoryLabel)}</div>
          <h2 style="margin: 6px 0 0; font-size: 18px; font-weight: 700;">${escapeHtml(record.subject)}</h2>
        </div>
        <div style="padding: 20px 22px; background: #ffffff;">
          <table style="width: 100%; border-collapse: collapse; font-size: 13px; margin-bottom: 16px;">
            <tr><td style="padding: 6px 0; color: #64748b; width: 130px;">Ticket ID</td><td style="padding: 6px 0; font-family: monospace; font-weight: 700;">${escapeHtml(record.ticketId)}</td></tr>
            <tr><td style="padding: 6px 0; color: #64748b;">Desk</td><td style="padding: 6px 0;">${escapeHtml(record.recipientName)} (${escapeHtml(record.recipientEmail)})</td></tr>
            <tr><td style="padding: 6px 0; color: #64748b;">From</td><td style="padding: 6px 0;">${escapeHtml(record.senderName)} &lt;${escapeHtml(record.senderEmail)}&gt;</td></tr>
            ${record.senderAffiliation ? `<tr><td style="padding: 6px 0; color: #64748b;">Vessel / Role</td><td style="padding: 6px 0;">${escapeHtml(record.senderAffiliation)}</td></tr>` : ''}
            <tr><td style="padding: 6px 0; color: #64748b;">Submitted (UTC)</td><td style="padding: 6px 0;">${escapeHtml(record.createdAt)}</td></tr>
          </table>
          <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 14px; font-size: 14px; line-height: 1.55; white-space: pre-wrap;">${escapeHtml(record.message)}</div>
          ${
            record.diagnostics
              ? `<div style="margin-top: 14px; padding: 10px 12px; background: #f1f5f9; border-radius: 6px; font-family: monospace; font-size: 11px; color: #475569; white-space: pre-wrap;">${escapeHtml(record.diagnostics)}</div>`
              : ''
          }
        </div>
      </div>
    `.trim();

    // Send via GoDaddy Node.js Hosting loopback email gateway (src/server/email.ts).
    // Omit `from` so the platform gateway applies its verified canonical sender identity.
    try {
      const { messageId } = await sendEmail({
        to: record.recipientEmail,
        replyTo: record.senderEmail,
        subject: subjectLine,
        text: textBody,
        html: htmlBody,
      });
      console.log('email.send.ok', { messageId });
      return {
        status: 'sent',
        messageId,
        detail: `Delivered to ${record.recipientEmail}.`,
      };
    } catch (error) {
      // Log full gateway error server-side only; never echo raw gateway errors to end-users.
      console.error('email.send.failed', error);
      return {
        status: 'failed',
        detail:
          "We couldn't send your message right now — please try again, or use Open Email App or Copy Text below.",
      };
    }
  };

  const feedbackRateLimits = new Map<string, number[]>();
  const feedbackSubmissions: FeedbackSubmissionRecord[] = [];

  app.post('/api/feedback', async (req: Request, res: Response) => {
    const clientIp = (req.ip || req.socket.remoteAddress || 'unknown').slice(0, 64);
    const now = Date.now();
    const windowMs = 15 * 60 * 1000;
    const recent = (feedbackRateLimits.get(clientIp) ?? []).filter((ts) => now - ts < windowMs);
    if (recent.length >= 5) {
      res.status(429).json({
        error: 'Too many feedback submissions from this device. Please wait a few minutes and try again.',
      });
      return;
    }
    recent.push(now);
    if (feedbackRateLimits.size > 500) {
      feedbackRateLimits.clear();
    }
    feedbackRateLimits.set(clientIp, recent);

    const recipientEmail = getContactFormRecipient();
    if (!recipientEmail) {
      // Fail closed — never send to a hardcoded fallback or silently drop submissions.
      console.error('email.contact_form.recipient_unset');
      res.status(500).json({ error: 'Email recipient not configured' });
      return;
    }

    const body = (req.body ?? {}) as Record<string, unknown>;

    // Silent honeypot drop for automated bots
    if (typeof body.website === 'string' && body.website.trim().length > 0) {
      const dummyId = `AURANAV-MSG-${crypto.randomBytes(6).toString('hex').toUpperCase()}`;
      res.status(201).json({
        ok: true,
        delivered: false,
        ticketId: dummyId,
        recipientEmail,
        createdAt: new Date().toISOString(),
        verifiedByServer: false,
        emailDelivery: {
          status: 'smtp-not-configured',
          detail: 'Submission recorded.',
        },
      });
      return;
    }

    const rawCategory = typeof body.category === 'string' ? body.category.trim() : '';
    const categoryLabel = FEEDBACK_CATEGORIES[rawCategory];
    if (!categoryLabel) {
      res.status(400).json({ error: 'Invalid feedback category.' });
      return;
    }

    const rawSenderName =
      typeof body.senderName === 'string'
        ? body.senderName
        : typeof body.name === 'string'
          ? body.name
          : '';
    const rawSenderEmail =
      typeof body.senderEmail === 'string'
        ? body.senderEmail
        : typeof body.email === 'string'
          ? body.email
          : '';

    const cleanSenderName = stripHeaderBreaks(rawSenderName).slice(0, 120);
    const cleanSenderEmail = stripHeaderBreaks(rawSenderEmail).slice(0, 200);
    const cleanAffiliation =
      typeof body.senderAffiliation === 'string'
        ? stripHeaderBreaks(body.senderAffiliation).slice(0, 140)
        : '';
    const cleanRecipientName =
      typeof body.recipientName === 'string' && body.recipientName.trim().length > 0
        ? stripHeaderBreaks(body.recipientName).slice(0, 120)
        : 'AuraNav Support & Ooto Team';
    const cleanSubject =
      typeof body.subject === 'string' ? stripHeaderBreaks(body.subject).slice(0, 160) : '';
    const cleanMessage =
      typeof body.message === 'string' ? body.message.trim().slice(0, 4000) : '';
    const cleanDiagnostics =
      typeof body.diagnostics === 'string' ? body.diagnostics.trim().slice(0, 600) : '';

    if (cleanSenderName.length < 2) {
      res.status(400).json({ error: 'Please enter your name (at least 2 characters).' });
      return;
    }
    if (!cleanSenderEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanSenderEmail)) {
      res.status(400).json({ error: 'Please enter a valid reply email address.' });
      return;
    }
    if (cleanSubject.length < 3) {
      res.status(400).json({ error: 'Subject must be at least 3 characters.' });
      return;
    }
    if (cleanMessage.length < 10) {
      res.status(400).json({ error: 'Message must be at least 10 characters.' });
      return;
    }

    const record: FeedbackSubmissionRecord = {
      ticketId: `AURANAV-MSG-${crypto.randomBytes(6).toString('hex').toUpperCase()}`,
      category: rawCategory,
      categoryLabel,
      senderName: cleanSenderName,
      senderEmail: cleanSenderEmail,
      senderAffiliation: cleanAffiliation,
      recipientName: cleanRecipientName,
      recipientEmail,
      subject: cleanSubject,
      message: cleanMessage,
      diagnostics: cleanDiagnostics,
      createdAt: new Date().toISOString(),
    };

    feedbackSubmissions.unshift(record);
    if (feedbackSubmissions.length > 200) {
      feedbackSubmissions.length = 200;
    }

    const emailDelivery = await dispatchFeedbackEmail(record);
    res.status(201).json({
      ok: true,
      delivered: emailDelivery.status === 'sent',
      ...record,
      verifiedByServer: true,
      emailDelivery,
    });
  });

  // Serve standalone, crawler-readable HTML for /privacy, /terms, and /limited-use (Google OAuth & Play/Web review)
  const resolveStaticLegalFile = (doc: 'privacy' | 'terms' | 'limited-use'): string | null => {
    const candidates = [
      path.resolve(__dirname, 'dist', doc, 'index.html'),
      path.resolve(__dirname, '..', 'dist', doc, 'index.html'),
      path.resolve(process.cwd(), 'dist', doc, 'index.html'),
      path.resolve(__dirname, 'public', doc, 'index.html'),
      path.resolve(process.cwd(), 'public', doc, 'index.html'),
    ];
    return candidates.find((p) => fs.existsSync(p)) ?? null;
  };

  app.get(['/privacy', '/privacy/', '/privacy-policy', '/privacy.html'], (_req: Request, res: Response, next: NextFunction) => {
    const filePath = resolveStaticLegalFile('privacy');
    if (filePath) {
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      res.setHeader('Link', `<${CANONICAL_BASE_URL}/privacy/>; rel="canonical"`);
      res.sendFile(filePath);
      return;
    }
    next();
  });

  app.get(['/terms', '/terms/', '/terms-of-service', '/terms.html'], (_req: Request, res: Response, next: NextFunction) => {
    const filePath = resolveStaticLegalFile('terms');
    if (filePath) {
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      res.setHeader('Link', `<${CANONICAL_BASE_URL}/terms/>; rel="canonical"`);
      res.sendFile(filePath);
      return;
    }
    next();
  });

  app.get(['/limited-use', '/limited-use/', '/google-limited-use', '/limited-use.html'], (_req: Request, res: Response, next: NextFunction) => {
    const filePath = resolveStaticLegalFile('limited-use');
    if (filePath) {
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      res.setHeader('Link', `<${CANONICAL_BASE_URL}/limited-use/>; rel="canonical"`);
      res.sendFile(filePath);
      return;
    }
    next();
  });

  app.use((err: Error & { status?: number }, _req: Request, res: Response, next: NextFunction) => {
    if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
      res.status(400).json({ error: 'Invalid JSON payload.' });
      return;
    }
    next(err);
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false, ws: false },
      appType: 'spa',
    });
    app.get('/@vite/client', async (_req: Request, res: Response, next: NextFunction) => {
      try {
        const result = await vite.transformRequest('/@vite/client');
        if (!result) {
          next();
          return;
        }
        const patched = result.code
          .replace(
            'transport.connect(createHMRHandler(handleMessage));',
            '/* HMR WebSocket disabled when server.hmr is false */'
          )
          .replace('throw new Error("send was called before connect");', 'return;')
          .replace('throw new Error("invoke was called before connect");', 'return;');
        res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
        res.send(patched);
      } catch (err) {
        next(err);
      }
    });
    app.use(vite.middlewares);
  } else {
    const candidateDistPaths = [
      path.resolve(__dirname, 'dist'),
      path.resolve(__dirname, '..', 'dist'),
      path.resolve(process.cwd(), 'dist'),
    ];
    const distPath = candidateDistPaths.find((p) => fs.existsSync(p)) ?? candidateDistPaths[2];
    app.use(express.static(distPath));
    app.use((req: Request, res: Response, next: NextFunction) => {
      if (req.method === 'GET' && !req.path.startsWith('/api/')) {
        res.setHeader('Link', `<${CANONICAL_BASE_URL}/>; rel="canonical"`);
        res.sendFile(path.join(distPath, 'index.html'));
        return;
      }
      next();
    });
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`Server running on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
