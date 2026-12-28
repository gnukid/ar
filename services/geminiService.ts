import { Waypoint, OwnShipData, AisTarget, Route, WeatherData } from '../types';

export async function getRouteAdvice(waypoints: Waypoint[]): Promise<string> {
  if (waypoints.length < 2) {
    return "Please plan a route with at least two waypoints to get advice.";
  }

  try {
    const response = await fetch('/api/gemini/route-advice', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ waypoints }),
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
    console.error("Error fetching route advice:", error);
    return "Could not retrieve AI-powered advice at this time. Please check your connection.";
  }
}

export async function getDynamicNavAdvice(
  ownShip: OwnShipData,
  aisTargets: AisTarget[],
  activeRoute: Route | null,
  weather: WeatherData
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
    console.error("Error fetching dynamic advice:", error);
    return "Could not retrieve AI advice.";
  }
}
