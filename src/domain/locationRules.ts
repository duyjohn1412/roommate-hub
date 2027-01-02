import type {
  LocationPreset,
  LocationPrivacyMode,
  SharedLocation,
} from '../types/domain';

export const LOCATION_DURATION_OPTIONS = [30, 120, 480, 1440] as const;
export type LocationDurationMinutes = (typeof LOCATION_DURATION_OPTIONS)[number];

export const LOCATION_PRESET_DEFAULTS: Record<LocationPreset, string> = {
  at_dorm: 'At dorm / room',
  on_campus: 'On campus / library',
  grocery: 'Grocery shopping',
  commuting: 'On the way home',
  custom: '',
};

/**
 * Returns true only when a shared location exists and has not passed `expiresAt`.
 */
export function isSharedLocationActive(
  loc: SharedLocation | null | undefined,
  nowMs: number = Date.now(),
): loc is SharedLocation {
  if (!loc) return false;
  const expiresMs = Date.parse(loc.expiresAt);
  return Number.isFinite(expiresMs) && expiresMs > nowMs;
}

/**
 * Human-readable remaining time until auto-expiry (e.g., "45m", "2h 15m", "< 1m", "Expired").
 */
export function formatRemainingLocationTime(
  expiresAt: string,
  nowMs: number = Date.now(),
): string {
  const diffMs = Date.parse(expiresAt) - nowMs;
  if (!Number.isFinite(diffMs) || diffMs <= 0) return 'Expired';
  const totalMinutes = Math.floor(diffMs / 60_000);
  if (totalMinutes < 1) return '< 1m';
  if (totalMinutes < 60) return `${totalMinutes}m`;
  const hours = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;
  return mins > 0 ? `${hours}h ${mins}m` : `${hours}h`;
}

/**
 * Haversine distance in kilometers between two WGS-84 coordinates.
 */
export function calculateDistanceKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number,
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const earthRadiusKm = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return earthRadiusKm * c;
}

export function formatDistanceLabel(km: number): string {
  if (!Number.isFinite(km) || km < 0) return '';
  if (km < 0.1) return '< 100 m';
  if (km < 1) return `${Math.round(km * 1000)} m`;
  return `${km.toFixed(1)} km`;
}

export interface BuildSharedLocationInput {
  label: string;
  preset: LocationPreset;
  privacyMode: LocationPrivacyMode;
  latitude?: number | null;
  longitude?: number | null;
  note?: string | null;
  durationMinutes: number;
  nowIso?: string;
}

/**
 * Validates and sanitizes a roommate location check-in.
 * Enforces privacy: in `approximate` mode, coordinates are ALWAYS stripped to null.
 */
export function buildSanitizedSharedLocation(
  input: BuildSharedLocationInput,
): SharedLocation {
  const label = input.label.trim();
  if (label.length < 1 || label.length > 120) {
    throw new Error('Location label must be between 1 and 120 characters.');
  }

  const rawNote = input.note?.trim() ?? '';
  if (rawNote.length > 160) {
    throw new Error('Location note must be 160 characters or fewer.');
  }
  const note = rawNote.length > 0 ? rawNote : null;

  if (
    !Number.isInteger(input.durationMinutes) ||
    input.durationMinutes < 15 ||
    input.durationMinutes > 1440
  ) {
    throw new Error('Duration must be an integer between 15 and 1440 minutes.');
  }

  let latitude: number | null = null;
  let longitude: number | null = null;

  if (input.privacyMode === 'exact') {
    if (
      typeof input.latitude !== 'number' ||
      typeof input.longitude !== 'number' ||
      !Number.isFinite(input.latitude) ||
      !Number.isFinite(input.longitude)
    ) {
      throw new Error('Capture GPS coordinates or switch to Area-only mode');
    }
    if (input.latitude < -90 || input.latitude > 90) {
      throw new Error('Latitude must be between -90 and 90.');
    }
    if (input.longitude < -180 || input.longitude > 180) {
      throw new Error('Longitude must be between -180 and 180.');
    }
    latitude = Number(input.latitude.toFixed(6));
    longitude = Number(input.longitude.toFixed(6));
  }

  const sharedAt = input.nowIso ?? new Date().toISOString();
  const sharedMs = Date.parse(sharedAt);
  if (!Number.isFinite(sharedMs)) {
    throw new Error('Invalid timestamp.');
  }
  const expiresAt = new Date(sharedMs + input.durationMinutes * 60_000).toISOString();

  return {
    label,
    preset: input.preset,
    privacyMode: input.privacyMode,
    latitude,
    longitude,
    note,
    sharedAt,
    expiresAt,
  };
}

export function buildExternalMapsUrl(latitude: number, longitude: number): string {
  return `https://www.google.com/maps/search/?api=1&query=${latitude.toFixed(6)},${longitude.toFixed(6)}`;
}
