export interface MoonPhaseInfo {
  phase: number; // 0 = New Moon, 0.25 = First Quarter, 0.5 = Full Moon, 0.75 = Last Quarter
  illuminationPct: number; // 0..100
  nameEn: string;
  nameEs: string;
}

export interface SunMoonAlmanac {
  sunrise: string | null; // HH:MM in target timezone
  sunset: string | null;
  moonrise: string | null;
  moonset: string | null;
  moonPhase: MoonPhaseInfo;
}

const RAD = Math.PI / 180;
const DAY_MS = 86400000;
const J1970 = 2440588;
const J2000 = 2451545;
const OBLIQUITY = RAD * 23.4397;

function toJulian(ms: number): number {
  return ms / DAY_MS - 0.5 + J1970;
}

function toDays(ms: number): number {
  return toJulian(ms) - J2000;
}

function rightAscension(l: number, b: number): number {
  return Math.atan2(
    Math.sin(l) * Math.cos(OBLIQUITY) - Math.tan(b) * Math.sin(OBLIQUITY),
    Math.cos(l)
  );
}

function declination(l: number, b: number): number {
  return Math.asin(
    Math.sin(b) * Math.cos(OBLIQUITY) +
      Math.cos(b) * Math.sin(OBLIQUITY) * Math.sin(l)
  );
}

function siderealTime(d: number, lw: number): number {
  return RAD * (280.16 + 360.9856235 * d) - lw;
}

function altitude(H: number, phi: number, dec: number): number {
  return Math.asin(
    Math.sin(phi) * Math.sin(dec) + Math.cos(phi) * Math.cos(dec) * Math.cos(H)
  );
}

function solarMeanAnomaly(d: number): number {
  return RAD * (357.5291 + 0.98560028 * d);
}

function eclipticLongitude(M: number): number {
  const C =
    RAD *
    (1.9148 * Math.sin(M) +
      0.02 * Math.sin(2 * M) +
      0.0003 * Math.sin(3 * M));
  const P = RAD * 102.9372;
  return M + C + P + Math.PI;
}

function sunCoords(d: number): { ra: number; dec: number } {
  const M = solarMeanAnomaly(d);
  const L = eclipticLongitude(M);
  return {
    dec: declination(L, 0),
    ra: rightAscension(L, 0),
  };
}

function moonCoords(d: number): { ra: number; dec: number; dist: number } {
  const L = RAD * (218.316 + 13.176396 * d);
  const M = RAD * (134.963 + 13.064993 * d);
  const F = RAD * (93.272 + 13.22935 * d);

  const l = L + RAD * 6.289 * Math.sin(M);
  const b = RAD * 5.128 * Math.sin(F);
  const dt = 385001 - 20905 * Math.cos(M);

  return {
    ra: rightAscension(l, b),
    dec: declination(l, b),
    dist: dt,
  };
}

function sunAltitudeDeg(ms: number, lat: number, lon: number): number {
  const lw = -lon * RAD;
  const phi = lat * RAD;
  const d = toDays(ms);
  const c = sunCoords(d);
  const H = siderealTime(d, lw) - c.ra;
  return altitude(H, phi, c.dec) / RAD;
}

function moonAltitudeDeg(ms: number, lat: number, lon: number): number {
  const lw = -lon * RAD;
  const phi = lat * RAD;
  const d = toDays(ms);
  const c = moonCoords(d);
  const H = siderealTime(d, lw) - c.ra;
  let h = altitude(H, phi, c.dec);
  // Atmospheric refraction adjustment near horizon
  h = h + 0.0002967 / Math.tan(h + 0.00312536 / (h + 0.08901179));
  return h / RAD;
}

export function getMoonPhaseInfo(date: Date = new Date()): MoonPhaseInfo {
  const d = toDays(date.getTime());
  const s = sunCoords(d);
  const m = moonCoords(d);
  const sdist = 149598000;

  const phi = Math.acos(
    Math.max(
      -1,
      Math.min(
        1,
        Math.sin(s.dec) * Math.sin(m.dec) +
          Math.cos(s.dec) * Math.cos(m.dec) * Math.cos(s.ra - m.ra)
      )
    )
  );
  const inc = Math.atan2(sdist * Math.sin(phi), m.dist - sdist * Math.cos(phi));
  const angle = Math.atan2(
    Math.cos(s.dec) * Math.sin(s.ra - m.ra),
    Math.sin(s.dec) * Math.cos(m.dec) -
      Math.cos(s.dec) * Math.sin(m.dec) * Math.cos(s.ra - m.ra)
  );

  const fraction = (1 + Math.cos(inc)) / 2;
  const phase = 0.5 + (0.5 * inc * (angle < 0 ? -1 : 1)) / Math.PI;
  const illuminationPct = Math.round(fraction * 100);

  let nameEn = 'Full Moon';
  let nameEs = 'Luna Llena';
  if (phase < 0.03 || phase >= 0.97) {
    nameEn = 'New Moon';
    nameEs = 'Luna Nueva';
  } else if (phase < 0.22) {
    nameEn = 'Waxing Crescent';
    nameEs = 'Creciente Iluminante';
  } else if (phase < 0.28) {
    nameEn = 'First Quarter';
    nameEs = 'Cuarto Creciente';
  } else if (phase < 0.47) {
    nameEn = 'Waxing Gibbous';
    nameEs = 'Gibosa Creciente';
  } else if (phase < 0.53) {
    nameEn = 'Full Moon';
    nameEs = 'Luna Llena';
  } else if (phase < 0.72) {
    nameEn = 'Waning Gibbous';
    nameEs = 'Gibosa Menguante';
  } else if (phase < 0.78) {
    nameEn = 'Last Quarter';
    nameEs = 'Cuarto Menguante';
  } else {
    nameEn = 'Waning Crescent';
    nameEs = 'Menguante';
  }

  return { phase, illuminationPct, nameEn, nameEs };
}

function formatMinutesOfDay(minutesFromMidnight: number): string {
  const clamped = ((Math.round(minutesFromMidnight) % 1440) + 1440) % 1440;
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

function findCrossings(
  startOfLocalDayUtcMs: number,
  horizonDeg: number,
  evalAltDeg: (utcMs: number) => number
): { rise: string | null; set: string | null } {
  const stepMin = 10;
  let rise: string | null = null;
  let set: string | null = null;

  let prevAlt = evalAltDeg(startOfLocalDayUtcMs) - horizonDeg;
  for (let min = stepMin; min <= 1440; min += stepMin) {
    const currAlt = evalAltDeg(startOfLocalDayUtcMs + min * 60000) - horizonDeg;
    if (prevAlt <= 0 && currAlt > 0 && rise === null) {
      const frac = -prevAlt / (currAlt - prevAlt);
      rise = formatMinutesOfDay(min - stepMin + frac * stepMin);
    } else if (prevAlt >= 0 && currAlt < 0 && set === null) {
      const frac = prevAlt / (prevAlt - currAlt);
      set = formatMinutesOfDay(min - stepMin + frac * stepMin);
    }
    prevAlt = currAlt;
  }

  return { rise, set };
}

/**
 * Computes local sunrise, sunset, moonrise, moonset, and moon phase for any coordinates.
 * Works completely offline and respects the target location's UTC offset when available.
 */
export function getSunMoonAlmanac(
  lat: number,
  lon: number,
  date: Date = new Date(),
  utcOffsetSeconds?: number
): SunMoonAlmanac {
  const offsetSec =
    typeof utcOffsetSeconds === 'number' && Number.isFinite(utcOffsetSeconds)
      ? utcOffsetSeconds
      : -date.getTimezoneOffset() * 60;

  // Determine midnight (00:00) in the target location's timezone
  const localMs = date.getTime() + offsetSec * 1000;
  const localDate = new Date(localMs);
  const startOfLocalDayUtcMs =
    Date.UTC(localDate.getUTCFullYear(), localDate.getUTCMonth(), localDate.getUTCDate()) -
    offsetSec * 1000;

  const sun = findCrossings(startOfLocalDayUtcMs, -0.833, (ms) =>
    sunAltitudeDeg(ms, lat, lon)
  );
  const moon = findCrossings(startOfLocalDayUtcMs, 0.125, (ms) =>
    moonAltitudeDeg(ms, lat, lon)
  );

  return {
    sunrise: sun.rise,
    sunset: sun.set,
    moonrise: moon.rise,
    moonset: moon.set,
    moonPhase: getMoonPhaseInfo(date),
  };
}

/**
 * Extracts HH:MM from an Open-Meteo local ISO timestamp like "2026-12-31T06:58"
 */
export function extractTimeHHMM(isoLocal: string | null | undefined): string | null {
  if (!isoLocal || typeof isoLocal !== 'string') return null;
  const idx = isoLocal.indexOf('T');
  if (idx === -1) return null;
  return isoLocal.slice(idx + 1, idx + 6);
}
