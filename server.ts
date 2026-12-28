import 'dotenv/config';
import express, { type Request, type Response, type NextFunction } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const ROUTE_ADVICE_MODEL = 'gemini-4-hydrogen';
const DYNAMIC_ADVICE_MODEL = 'gemini-3.5-flash-lite';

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

let cachedAi: GoogleGenAI | null = null;
let cachedKey: string | undefined;

function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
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

function getErrorStatus(error: unknown): number {
  if (typeof error === 'object' && error !== null) {
    const maybeStatus = (error as { status?: unknown }).status;
    if (typeof maybeStatus === 'number' && maybeStatus >= 400 && maybeStatus < 600) {
      return maybeStatus;
    }
    const msg = (error as { message?: unknown }).message;
    if (typeof msg === 'string' && (msg.includes('RESOURCE_EXHAUSTED') || msg.includes('"code":429'))) {
      return 429;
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
      // Do not retry 429 quota exhaustion; only retry transient server errors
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
  app.use(express.json({ limit: '1mb' }));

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

  app.post('/api/gemini/route-advice', async (req: Request, res: Response) => {
    const rawWaypoints = req.body?.waypoints;

    if (!Array.isArray(rawWaypoints)) {
      res.status(400).json({ error: 'Invalid waypoints payload.' });
      return;
    }

    if (rawWaypoints.length < 2) {
      res.json({ advice: 'Please plan a route with at least two waypoints to get advice.' });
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

    const prompt = `
    You are an expert marine navigator AI assistant providing advice for recreational boaters.
    Analyze the following planned sea route and provide a concise summary of potential navigational considerations.

    The route consists of the following waypoints:
    ${routeDescription}

    Based on this route, provide brief advice covering:
    1.  **Potential Navigational Hazards:** Mention any well-known shoals, reefs, high-traffic areas, or tricky currents based on general maritime knowledge of these coordinates.
    2.  **General Weather Patterns:** Briefly describe typical wind and sea conditions for this general area, if identifiable (e.g., "This area is known for strong afternoon sea breezes").
    3.  **Points of Interest:** Suggest one or two notable landmarks, scenic spots, or good anchorages along the way.

    Keep the response clear, concise, and easy for a non-professional to understand. Start your response with "Route Analysis:"
  `;

    try {
      const advice = await generateTextWithRetry(prompt, ROUTE_ADVICE_MODEL);
      res.json({ advice });
    } catch (error) {
      const { status, message } = formatApiErrorMessage(
        error,
        'Could not retrieve AI-powered advice at this time. Please try again later.'
      );
      if (status === 429) {
        console.warn('Route advice quota limit reached (429).');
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

    const aisData =
      aisTargets.length > 0
        ? aisTargets
            .map(
              (t) =>
                `  - ${t.name}: SOG ${t.sog.toFixed(1)}kn, COG ${t.cog.toFixed(0)}°, CPA ${t.cpa.toFixed(1)}NM, TCPA ${t.tcpa.toFixed(0)}min.`
            )
            .join('\n')
        : '  - No targets in range.';

    const firstWaypointName =
      rawActiveRoute &&
      Array.isArray(rawActiveRoute.waypoints) &&
      typeof rawActiveRoute.waypoints[0]?.name === 'string'
        ? rawActiveRoute.waypoints[0].name.slice(0, 120)
        : null;

    const routeData = firstWaypointName
      ? ` approaching waypoint "${firstWaypointName}".`
      : ' not following a specific route.';

    const prompt = `
    You are an AI First Mate providing real-time, concise navigation advice for a vessel.
    Analyze the current situation and provide the single most critical, actionable hint for the captain.
    Focus on immediate safety (collision avoidance), then significant weather changes, then route efficiency.
    If there are no immediate issues, state "All clear. Monitor conditions."

    Current Situation:
    - Own Ship: Position (${ownShip.lat.toFixed(4)}, ${ownShip.lon.toFixed(4)}), SOG ${ownShip.sog.toFixed(1)}kn, COG ${ownShip.cog.toFixed(0)}°${routeData}
    - Weather: Wind ${weather.windSpeed.toFixed(0)}kn from ${weather.windDirection.toFixed(0)}°. Sea current ${weather.currentSpeed.toFixed(1)}kn from ${weather.currentDirection.toFixed(0)}°.
    - Nearby Vessels (AIS):
${aisData}

    Prioritize warnings for vessels with CPA (Closest Point of Approach) under 1.0 NM and TCPA (Time to CPA) under 10 minutes.
    Keep the advice extremely brief, like a verbal command from a crew member. No preamble.

    Example outputs:
    - "Collision risk with OCEAN DREAM. Advise turn to starboard."
    - "Wind shifting to port bow. Expect increased heeling."
    - "Cross-current increasing. Adjust heading to maintain course."
    - "All clear. Monitor conditions."

    Your advice:
  `;

    try {
      const advice = (await generateTextWithRetry(prompt, DYNAMIC_ADVICE_MODEL)).trim();
      res.json({ advice });
    } catch (error) {
      const { status, message } = formatApiErrorMessage(error, 'Could not retrieve AI advice.');
      if (status === 429) {
        console.warn('Dynamic nav advice quota limit reached (429).');
      } else {
        console.error('Error fetching dynamic advice from Gemini API:', error);
      }
      res.status(status).json({ error: message });
    }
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
      server: { middlewareMode: true },
      appType: 'spa',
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
