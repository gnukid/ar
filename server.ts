import 'dotenv/config';
import crypto from 'node:crypto';
import express, { type Request, type Response, type NextFunction } from 'express';
import fs from 'fs';
import nodemailer from 'nodemailer';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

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

  app.set('trust proxy', 1);
  app.use(express.json({ limit: '10mb' }));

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

  // Live Weather & Marine Conditions Proxy (Open-Meteo, allowlisted hostnames only)
  app.get('/api/weather', async (req: Request, res: Response) => {
    const lat = Number(req.query.lat);
    const lon = Number(req.query.lon);
    const mode = req.query.mode === 'land' ? 'land' : 'marine';

    if (!Number.isFinite(lat) || !Number.isFinite(lon) || lat < -90 || lat > 90 || lon < -180 || lon > 180) {
      res.status(400).json({ error: 'Valid lat (-90..90) and lon (-180..180) query parameters are required.' });
      return;
    }

    const cacheKey = `${mode}:${lat.toFixed(2)}:${lon.toFixed(2)}`;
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
        'temperature_2m,wind_speed_10m,wind_direction_10m,wind_gusts_10m,weather_code,uv_index'
      );
      forecastUrl.searchParams.set('wind_speed_unit', 'kn');
      forecastUrl.searchParams.set('timezone', 'auto');

      const forecastPromise = fetch(forecastUrl.toString(), {
        signal: AbortSignal.timeout(5000),
      }).then((r) => (r.ok ? r.json() : Promise.reject(new Error(`Forecast HTTP ${r.status}`))));

      const marinePromise =
        mode === 'marine'
          ? (() => {
              const marineUrl = new URL('https://marine-api.open-meteo.com/v1/marine');
              marineUrl.searchParams.set('latitude', lat.toFixed(4));
              marineUrl.searchParams.set('longitude', lon.toFixed(4));
              marineUrl.searchParams.set('current', 'wave_height,ocean_current_velocity,ocean_current_direction');
              marineUrl.searchParams.set('timezone', 'auto');
              return fetch(marineUrl.toString(), {
                signal: AbortSignal.timeout(5000),
              })
                .then((r) => (r.ok ? r.json() : null))
                .catch(() => null);
            })()
          : Promise.resolve(null);

      const [forecastData, marineData] = await Promise.all([forecastPromise, marinePromise]);
      const cur = (forecastData as { current?: Record<string, unknown> })?.current ?? {};
      const mar = (marineData as { current?: Record<string, unknown> } | null)?.current ?? {};

      const windSpeed = typeof cur.wind_speed_10m === 'number' && Number.isFinite(cur.wind_speed_10m)
        ? Number(cur.wind_speed_10m.toFixed(1))
        : 10;
      const windGusts = typeof cur.wind_gusts_10m === 'number' && Number.isFinite(cur.wind_gusts_10m)
        ? Number(cur.wind_gusts_10m.toFixed(1))
        : undefined;
      const windDirection = typeof cur.wind_direction_10m === 'number' && Number.isFinite(cur.wind_direction_10m)
        ? Math.round(cur.wind_direction_10m)
        : 270;
      const temperatureC = typeof cur.temperature_2m === 'number' && Number.isFinite(cur.temperature_2m)
        ? Number(cur.temperature_2m.toFixed(1))
        : undefined;
      const uvIndex = typeof cur.uv_index === 'number' && Number.isFinite(cur.uv_index)
        ? Number(cur.uv_index.toFixed(1))
        : null;
      const waveHeightM =
        mode === 'marine' && typeof mar.wave_height === 'number' && Number.isFinite(mar.wave_height)
          ? Number(mar.wave_height.toFixed(2))
          : null;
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

      const payload = {
        windSpeed,
        windGusts,
        windDirection,
        currentSpeed,
        currentDirection,
        temperatureC,
        waveHeightM,
        uvIndex,
        conditionLabel: mapWmoCodeToLabel(cur.weather_code),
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
    You are an expert Baja California Sur overland touring, desert safety, and Citizen Science field guide.
    Analyze the following planned land vehicle route and provide a concise briefing for drivers and wildlife observers.

    Waypoints:
    ${routeDescription}

    Cover briefly:
    1. **Road & Terrain Hazards:** Unpaved/brecha tracks, arroyo/flash-flood washouts, remote cell coverage gaps, fuel/water planning.
    2. **Weather & Exposure:** Heat, UV, desert wind, or mountain elevation considerations for this region.
    3. **Flora & Fauna Observation Highlights:** Notable habitats (cardón desert, oasis, sierra oak-pine, coastal dunes) and CONANP conservation etiquette.

    ${langDirective}
  `
        : `
    You are an expert Baja California Sur marine navigator and Citizen Science expedition advisor.
    Analyze the following planned sea route and provide a concise briefing for captains, crew, and wildlife observers.

    Waypoints:
    ${routeDescription}

    Cover briefly:
    1. **Navigational Hazards:** Reefs, shallow channels, swell exposure, local winds (e.g., Coromuel or northerly breezes), or boat traffic.
    2. **Sea & Weather Patterns:** Typical wind/swell patterns and safe weather window reminders for this area.
    3. **Protected Areas & Wildlife:** Relevant CONANP marine parks, NOM-131-SEMARNAT whale/wildlife distance reminders, and notable observation spots or anchorages.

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

    let prompt = '';
    if (mode === 'land') {
      const speedKmh = ownShip.sog * 1.852;
      const windKmh = weather.windSpeed * 1.852;
      prompt = `
    You are a concise field co-driver assisting an overland citizen science vehicle in Baja California Sur.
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
    You are an AI First Mate providing real-time, concise marine navigation advice in Baja California Sur.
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

    const coordHint =
      isFiniteNumber(lat) && isFiniteNumber(lon)
        ? `GPS location: ${lat.toFixed(4)}, ${lon.toFixed(4)} (Baja California Sur, Mexico region).`
        : 'Region: Baja California Sur, Mexico (Sea of Cortez / Pacific coast / Sonoran desert).';

    const promptText = `You are a field biologist assisting Citizen Science observers in Baja California Sur, Mexico.
Analyze this field photograph and suggest the most likely Flora or Fauna identification for human verification.
Context: ${operationMode === 'marine' ? 'Marine / coastal expedition' : 'Overland / terrestrial expedition'}. ${coordHint}
Write bcsNotes and conservationNote in ${language === 'es' ? 'Spanish' : 'English'}.
Rules:
- Pick category strictly from: marine_fauna, terrestrial_fauna, coastal_flora, terrestrial_flora.
- Provide concise group name (e.g., Whale, Sea Turtle, Cactus / Succulent, Mangrove, Raptor / Desert Bird).
- Provide both English and Spanish common names and binomial scientificName (or genus/family if uncertain).
- Set confidence honestly ("high", "medium", or "low")—use "low" if blurry, distant, or not clearly an organism.
- Provide suggestedActionOrPhenology (e.g., "Breaching / Surface Active", "Flowering / Blooming", "Perching / Resting").
- Keep bcsNotes to 1-2 brief sentences on distinguishing field marks in Baja California Sur.
- Include conservationNote if protected under NOM-059-SEMARNAT, NOM-131-SEMARNAT, or CITES (or empty string if none).`;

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

  const rawAdminAuditEmail = cleanEnvValue(process.env.ADMIN_AUDIT_EMAIL);
  const ADMIN_AUDIT_EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(rawAdminAuditEmail)
    ? rawAdminAuditEmail
    : 'ootoout@gmail.com';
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

  interface SmtpConfig {
    host: string;
    port: number;
    secure: boolean;
    user: string;
    pass: string;
    from: { name: string; address: string };
  }

  const normalizeSmtpFrom = (
    rawFrom: string | undefined,
    fallbackAddress: string
  ): { name: string; address: string } => {
    const cleaned = stripHeaderBreaks(cleanEnvValue(rawFrom));
    if (!cleaned) {
      return { name: 'AuraNav by Ooto', address: fallbackAddress };
    }

    // Extract angle-bracketed email if present: e.g. `"AuraNav by Ooto" <ootoout@gmail.com>`
    const angleMatch = cleaned.match(/^(.*?)<\s*([^\s<>@]+@[^\s<>@]+\.[^\s<>@]+)\s*>$/);
    if (angleMatch) {
      const displayName = angleMatch[1].replace(/^["'\s]+|["'\s]+$/g, '') || 'AuraNav by Ooto';
      return { name: displayName, address: angleMatch[2].trim() };
    }

    // Bare email address
    if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleaned)) {
      return { name: 'AuraNav by Ooto', address: cleaned };
    }

    // Display name only (e.g., when a secrets parser stripped `<email>` after quotes)
    const displayName = cleaned.replace(/^["'\s]+|["'\s]+$/g, '') || 'AuraNav by Ooto';
    return { name: displayName, address: fallbackAddress };
  };

  const getSmtpConfig = (): SmtpConfig | null => {
    const user = cleanEnvValue(process.env.SMTP_USER);
    const rawPass = cleanEnvValue(process.env.SMTP_PASS);
    let host = cleanEnvValue(process.env.SMTP_HOST);

    // Auto-infer Gmail SMTP when a Gmail address is provided without an explicit host
    if (!host && /@(gmail|googlemail)\.com$/i.test(user)) {
      host = 'smtp.gmail.com';
    }

    if (!host || !user || !rawPass) {
      return null;
    }

    const isGmailHost = /gmail\.com$/i.test(host);
    // Strip spaces from 16-character Gmail App Passwords if pasted with spaces
    const pass = isGmailHost ? rawPass.replace(/\s+/g, '') : rawPass;

    const rawPort = cleanEnvValue(process.env.SMTP_PORT);
    const parsedPort = Number(rawPort);
    const port = Number.isFinite(parsedPort) && parsedPort > 0 ? parsedPort : 465;

    const rawSecure = cleanEnvValue(process.env.SMTP_SECURE).toLowerCase();
    const secure =
      rawSecure === 'true' || rawSecure === '1'
        ? true
        : rawSecure === 'false' || rawSecure === '0'
          ? false
          : port === 465;

    const from = normalizeSmtpFrom(process.env.SMTP_FROM, user);
    return { host, port, secure, user, pass, from };
  };

  const dispatchFeedbackEmail = async (
    record: FeedbackSubmissionRecord
  ): Promise<FeedbackEmailDelivery> => {
    const smtp = getSmtpConfig();
    if (!smtp) {
      return {
        status: 'smtp-not-configured',
        detail:
          'SMTP delivery is not configured on this server (set SMTP_HOST, SMTP_USER, and SMTP_PASS). Use the email client button or receipt export below.',
      };
    }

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

    const mailOptions = {
      from: smtp.from,
      to: record.recipientEmail,
      envelope: {
        from: smtp.user,
        to: record.recipientEmail,
      },
      replyTo: {
        name: record.senderName,
        address: record.senderEmail,
      },
      subject: subjectLine,
      text: textBody,
      html: htmlBody,
    };

    const attempts: Array<{ port: number; secure: boolean }> = [
      { port: smtp.port, secure: smtp.secure },
    ];
    if (smtp.port === 465) {
      attempts.push({ port: 587, secure: false });
    } else if (smtp.port === 587) {
      attempts.push({ port: 465, secure: true });
    }

    let lastError: unknown = null;
    for (const attempt of attempts) {
      try {
        const transporter = nodemailer.createTransport({
          host: smtp.host,
          port: attempt.port,
          secure: attempt.secure,
          requireTLS: !attempt.secure && attempt.port === 587,
          auth: {
            user: smtp.user,
            pass: smtp.pass,
          },
          connectionTimeout: 12000,
          greetingTimeout: 12000,
          socketTimeout: 15000,
        });

        const info = await transporter.sendMail(mailOptions);
        return {
          status: 'sent',
          messageId: info.messageId,
          detail: `Delivered via SMTP (${smtp.host}:${attempt.port}) to ${record.recipientEmail}.`,
        };
      } catch (err) {
        lastError = err;
        const mailErr = err as { code?: string; responseCode?: number };
        // Do not retry alternate port on authentication or envelope rejection
        if (
          mailErr?.code === 'EAUTH' ||
          mailErr?.code === 'EENVELOPE' ||
          mailErr?.responseCode === 535
        ) {
          break;
        }
      }
    }

    const errObj = lastError as {
      code?: string;
      responseCode?: number;
      command?: string;
      message?: string;
    };
    console.warn(
      'Feedback SMTP delivery failed; returning ticket for mailto fallback:',
      JSON.stringify({
        code: errObj?.code ?? null,
        responseCode: errObj?.responseCode ?? null,
        command: errObj?.command ?? null,
      })
    );
    const isAuthError = errObj?.code === 'EAUTH' || errObj?.responseCode === 535;
    const isEnvelopeError =
      errObj?.code === 'EENVELOPE' ||
      (typeof errObj?.responseCode === 'number' &&
        errObj.responseCode >= 550 &&
        errObj.responseCode <= 559);
    return {
      status: 'failed',
      detail: isAuthError
        ? 'SMTP authentication failed on the server. Your ticket is saved below — use Open Email App or Copy Receipt to send directly.'
        : isEnvelopeError
          ? 'SMTP sender or recipient address was rejected by the mail server. Your ticket is saved below — use Open Email App or Copy Receipt to send directly.'
          : 'Could not reach the SMTP mail server right now. Your ticket is saved below — use Open Email App or Copy Receipt to send directly.',
    };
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

    const body = (req.body ?? {}) as Record<string, unknown>;

    // Silent honeypot drop for automated bots
    if (typeof body.website === 'string' && body.website.trim().length > 0) {
      const dummyId = `AURANAV-MSG-${crypto.randomBytes(6).toString('hex').toUpperCase()}`;
      res.status(201).json({
        ok: true,
        delivered: false,
        ticketId: dummyId,
        recipientEmail: ADMIN_AUDIT_EMAIL,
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
      recipientEmail: ADMIN_AUDIT_EMAIL,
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

  // Serve standalone, crawler-readable HTML for /privacy and /terms (Google OAuth & Play/Web review)
  const resolveStaticLegalFile = (doc: 'privacy' | 'terms'): string | null => {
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
      res.sendFile(filePath);
      return;
    }
    next();
  });

  app.get(['/terms', '/terms/', '/terms-of-service', '/terms.html'], (_req: Request, res: Response, next: NextFunction) => {
    const filePath = resolveStaticLegalFile('terms');
    if (filePath) {
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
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
