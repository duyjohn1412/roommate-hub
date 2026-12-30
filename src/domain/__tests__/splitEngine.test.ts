import { describe, expect, it } from 'vitest';
import {
  formatMinorUnits,
  getCurrencyExponent,
  minorToInputString,
  parseMajorToMinor,
} from '../currency';
import {
  calculateEqualSplit,
  calculateItemBasedSplit,
  calculatePercentageSplit,
  sumAllocations,
  validateAndBuildCustomSplit,
} from '../splitEngine';

describe('currency helpers (ISO 4217 minor units)', () => {
  it('handles 2-decimal, 0-decimal, and 3-decimal currencies accurately', () => {
    expect(getCurrencyExponent('USD')).toBe(2);
    expect(getCurrencyExponent('JPY')).toBe(0);
    expect(getCurrencyExponent('VND')).toBe(0);
    expect(getCurrencyExponent('KWD')).toBe(3);

    expect(formatMinorUnits(1050, 'USD')).toBe('$10.50');
    expect(formatMinorUnits(3200, 'JPY')).toBe('¥3,200');
    expect(formatMinorUnits(250000, 'VND')).toBe('₫250,000');
    expect(formatMinorUnits(12345, 'KWD')).toBe('KD 12.345');
  });

  it('parses major units strictly without floating-point drift', () => {
    expect(parseMajorToMinor('19.99', 'USD')).toBe(1999);
    expect(parseMajorToMinor('0.10', 'EUR')).toBe(10);
    expect(parseMajorToMinor('3200', 'JPY')).toBe(3200);
    expect(parseMajorToMinor('1,250.50', 'USD')).toBe(125050);
    expect(minorToInputString(1999, 'USD')).toBe('19.99');
    expect(minorToInputString(3200, 'JPY')).toBe('3200');

    expect(() => parseMajorToMinor('3200.5', 'JPY')).toThrow(/decimal/i);
    expect(() => parseMajorToMinor('12.345', 'USD')).toThrow(/decimal/i);
    expect(() => parseMajorToMinor('-10', 'USD')).toThrow();
  });
});

describe('splitEngine', () => {
  it('splits equal amounts with deterministic minor-unit remainder distribution (USD & JPY)', () => {
    // $10.00 (1000 cents) split across 3 roommates -> 334, 333, 333
    const usdShares = calculateEqualSplit(1000, ['user-c', 'user-a', 'user-b']);
    expect(usdShares).toEqual([
      { userId: 'user-a', shareMinor: 334 },
      { userId: 'user-b', shareMinor: 333 },
      { userId: 'user-c', shareMinor: 333 },
    ]);
    expect(sumAllocations(usdShares)).toBe(1000);

    // ¥100 split across 3 roommates -> 34, 33, 33
    const jpyShares = calculateEqualSplit(100, ['kenji', 'alex', 'mia']);
    expect(jpyShares).toEqual([
      { userId: 'alex', shareMinor: 34 },
      { userId: 'kenji', shareMinor: 33 },
      { userId: 'mia', shareMinor: 33 },
    ]);
    expect(sumAllocations(jpyShares)).toBe(100);
  });

  it('excludes unselected room members from an expense', () => {
    const shares = calculateEqualSplit(6000, ['alex', 'mia', 'kenji']);
    expect(shares.find((s) => s.userId === 'an')).toBeUndefined();
    expect(sumAllocations(shares)).toBe(6000);
  });

  it('validates custom shares that sum correctly and rejects mismatches', () => {
    const valid = validateAndBuildCustomSplit(5000, [
      { userId: 'alex', shareMinor: 2000 },
      { userId: 'mia', shareMinor: 1500 },
      { userId: 'kenji', shareMinor: 1500 },
    ]);
    expect(sumAllocations(valid)).toBe(5000);

    expect(() =>
      validateAndBuildCustomSplit(5000, [
        { userId: 'alex', shareMinor: 2000 },
        { userId: 'mia', shareMinor: 1500 },
        { userId: 'kenji', shareMinor: 1400 },
      ]),
    ).toThrow(/difference/i);
  });

  it('supports P1 percentage split with exact remainder reconciliation', () => {
    const shares = calculatePercentageSplit(1000, [
      { userId: 'alex', percentage: 50 },
      { userId: 'mia', percentage: 25 },
      { userId: 'kenji', percentage: 25 },
    ]);
    expect(shares).toEqual([
      { userId: 'alex', shareMinor: 500 },
      { userId: 'kenji', shareMinor: 250 },
      { userId: 'mia', shareMinor: 250 },
    ]);

    expect(() =>
      calculatePercentageSplit(1000, [
        { userId: 'alex', percentage: 50 },
        { userId: 'mia', percentage: 40 },
      ]),
    ).toThrow(/100%/);
  });

  it('supports P1 item-based split with proportional tax/rounding distribution', () => {
    const shares = calculateItemBasedSplit(1100, [
      { id: 'item-1', lineTotalMinor: 600, assignedUserIds: ['alex', 'mia'] },
      { id: 'item-2', lineTotalMinor: 400, assignedUserIds: ['kenji'] },
    ]);
    expect(shares).toEqual([
      { userId: 'alex', shareMinor: 330 },
      { userId: 'kenji', shareMinor: 440 },
      { userId: 'mia', shareMinor: 330 },
    ]);
    expect(sumAllocations(shares)).toBe(1100);
  });
});
