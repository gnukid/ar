import {
  Waypoint,
  OwnShipData,
  AisTarget,
  Route,
  WeatherData,
  OperationMode,
  Language,
  RegionId,
  SpeciesAiSuggestion,
} from '../types';

export async function getRouteAdvice(
  waypoints: Waypoint[],
  mode: OperationMode = 'marine',
  language: Language = 'en',
  regionId?: RegionId
): Promise<string> {
  if (waypoints.length < 2) {
    return language === 'es'
      ? 'Planifica una ruta con al menos dos puntos para recibir análisis.'
      : 'Please plan a route with at least two waypoints to get advice.';
  }

  try {
    const response = await fetch('/api/gemini/route-advice', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ waypoints, mode, language, regionId }),
    });

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
      return typeof data.error === 'string' && data.error
        ? data.error
        : 'Could not retrieve AI-powered advice at this time. Please try again later.';
    }

    return typeof data.advice === 'string'
      ? data.advice
      : 'Could not retrieve AI-powered advice at this time.';
  } catch (error) {
    console.error('Error fetching route advice:', error);
    return language === 'es'
      ? 'Sin conexión para obtener análisis de ruta en este momento.'
      : 'Could not retrieve AI-powered advice at this time. Please check your connection.';
  }
}

export async function getDynamicNavAdvice(
  ownShip: OwnShipData,
  aisTargets: AisTarget[],
  activeRoute: Route | null,
  weather: WeatherData,
  mode: OperationMode = 'marine',
  language: Language = 'en',
  regionId?: RegionId
): Promise<string> {
  try {
    const response = await fetch('/api/gemini/dynamic-advice', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        ownShip,
        aisTargets,
        activeRoute,
        weather,
        mode,
        language,
        regionId,
      }),
    });

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
      return typeof data.error === 'string' && data.error
        ? data.error
        : 'Could not retrieve AI advice.';
    }

    return typeof data.advice === 'string' && data.advice.trim()
      ? data.advice.trim()
      : 'Could not retrieve AI advice.';
  } catch (error) {
    console.error('Error fetching dynamic advice:', error);
    return language === 'es'
      ? 'Modo sin conexión — manteniendo vigilancia local.'
      : 'Offline mode — continue local visual watch.';
  }
}

async function compressImageToBase64(file: File): Promise<{ base64: string; mimeType: string }> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error('Could not decode image file.'));
      image.src = objectUrl;
    });

    const maxDim = 1024;
    let { width, height } = img;
    if (width > maxDim || height > maxDim) {
      if (width >= height) {
        height = Math.round((height / width) * maxDim);
        width = maxDim;
      } else {
        width = Math.round((width / height) * maxDim);
        height = maxDim;
      }
    }

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Canvas 2D context unavailable.');
    }
    ctx.drawImage(img, 0, 0, width, height);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.84);
    const base64 = dataUrl.replace(/^data:image\/jpeg;base64,/, '');
    return { base64, mimeType: 'image/jpeg' };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export async function identifySpeciesFromPhoto(
  file: File,
  operationMode: OperationMode,
  language: Language,
  coords?: { lat: number | null; lon: number | null },
  regionId?: RegionId
): Promise<SpeciesAiSuggestion> {
  const { base64, mimeType } = await compressImageToBase64(file);

  const response = await fetch('/api/gemini/identify-species', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      imageBase64: base64,
      mimeType,
      operationMode,
      language,
      lat: coords?.lat ?? undefined,
      lon: coords?.lon ?? undefined,
      regionId,
    }),
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok || !data?.suggestion) {
    throw new Error(
      typeof data?.error === 'string' && data.error
        ? data.error
        : 'AI species identification is unavailable right now.'
    );
  }

  return data.suggestion as SpeciesAiSuggestion;
}
