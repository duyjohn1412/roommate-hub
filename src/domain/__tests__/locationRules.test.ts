import { describe, expect, it } from 'vitest';
import {
  buildExternalMapsUrl,
  buildSanitizedSharedLocation,
  calculateDistanceKm,
  formatDistanceLabel,
  formatRemainingLocationTime,
  isSharedLocationActive,
} from '../locationRules';

describe('locationRules', () => {
  const fixedNow = '2027-01-03T10:00:00.000Z';
  const fixedNowMs = Date.parse(fixedNow);

  it('strips latitude and longitude in approximate mode even if coordinates are provided', () => {
    const loc = buildSanitizedSharedLocation({
      label: '  Main Library  ',
      preset: 'on_campus',
      privacyMode: 'approximate',
      latitude: 41.8902,
      longitude: -87.6244,
      note: '  Quiet floor 3  ',
      durationMinutes: 120,
      nowIso: fixedNow,
    });

    expect(loc.label).toBe('Main Library');
    expect(loc.note).toBe('Quiet floor 3');
    expect(loc.privacyMode).toBe('approximate');
    expect(loc.latitude).toBeNull();
    expect(loc.longitude).toBeNull();
    expect(loc.sharedAt).toBe(fixedNow);
    expect(loc.expiresAt).toBe('2027-01-03T12:00:00.000Z');
  });

  it('accepts valid coordinates in exact mode and rejects missing or out-of-range coordinates', () => {
    const loc = buildSanitizedSharedLocation({
      label: 'Trader Joe’s',
      preset: 'grocery',
      privacyMode: 'exact',
      latitude: 41.89023456,
      longitude: -87.62441234,
      durationMinutes: 30,
      nowIso: fixedNow,
    });

    expect(loc.latitude).toBe(41.890235);
    expect(loc.longitude).toBe(-87.624412);

    expect(() =>
      buildSanitizedSharedLocation({
        label: 'No GPS',
        preset: 'custom',
        privacyMode: 'exact',
        durationMinutes: 30,
        nowIso: fixedNow,
      }),
    ).toThrow(/Capture GPS coordinates/);

    expect(() =>
      buildSanitizedSharedLocation({
        label: 'Bad Lat',
        preset: 'custom',
        privacyMode: 'exact',
        latitude: 95,
        longitude: 0,
        durationMinutes: 30,
        nowIso: fixedNow,
      }),
    ).toThrow(/Latitude/);
  });

  it('validates active status and formats remaining expiry countdown', () => {
    const active = buildSanitizedSharedLocation({
      label: 'Dorm',
      preset: 'at_dorm',
      privacyMode: 'approximate',
      durationMinutes: 135,
      nowIso: fixedNow,
    });

    expect(isSharedLocationActive(null, fixedNowMs)).toBe(false);
    expect(isSharedLocationActive(active, fixedNowMs)).toBe(true);
    expect(isSharedLocationActive(active, fixedNowMs + 136 * 60_000)).toBe(false);

    expect(formatRemainingLocationTime(active.expiresAt, fixedNowMs)).toBe('2h 15m');
    expect(formatRemainingLocationTime(active.expiresAt, fixedNowMs + 90 * 60_000)).toBe('45m');
    expect(
      formatRemainingLocationTime(active.expiresAt, fixedNowMs + 134 * 60_000 + 30_000),
    ).toBe('< 1m');
    expect(formatRemainingLocationTime(active.expiresAt, fixedNowMs + 135 * 60_000)).toBe(
      'Expired',
    );
  });

  it('calculates Haversine distance and formats readable labels', () => {
    const same = calculateDistanceKm(41.8902, -87.6244, 41.8902, -87.6244);
    expect(formatDistanceLabel(same)).toBe('< 100 m');

    const near = calculateDistanceKm(41.8902, -87.6244, 41.8942, -87.6244);
    expect(near).toBeGreaterThan(0.4);
    expect(near).toBeLessThan(0.5);
    expect(formatDistanceLabel(near)).toMatch(/^\d+ m$/);

    const far = calculateDistanceKm(41.8902, -87.6244, 41.9802, -87.6244);
    expect(far).toBeGreaterThan(9.5);
    expect(far).toBeLessThan(10.5);
    expect(formatDistanceLabel(far)).toMatch(/^\d+\.\d km$/);
  });

  it('builds a properly formatted Google Maps URL', () => {
    expect(buildExternalMapsUrl(41.8902, -87.6244)).toBe(
      'https://www.google.com/maps/search/?api=1&query=41.890200,-87.624400',
    );
  });
});
