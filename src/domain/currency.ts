export interface CurrencyMeta {
  code: string;
  name: string;
  symbol: string;
  exponent: number; // ISO 4217 minor unit digits
}

export const SUPPORTED_CURRENCIES: readonly CurrencyMeta[] = [
  { code: 'USD', name: 'US Dollar', symbol: '$', exponent: 2 },
  { code: 'EUR', name: 'Euro', symbol: '€', exponent: 2 },
  { code: 'GBP', name: 'British Pound', symbol: '£', exponent: 2 },
  { code: 'JPY', name: 'Japanese Yen', symbol: '¥', exponent: 0 },
  { code: 'KRW', name: 'South Korean Won', symbol: '₩', exponent: 0 },
  { code: 'VND', name: 'Vietnamese Dong', symbol: '₫', exponent: 0 },
  { code: 'CAD', name: 'Canadian Dollar', symbol: 'CA$', exponent: 2 },
  { code: 'AUD', name: 'Australian Dollar', symbol: 'A$', exponent: 2 },
  { code: 'SGD', name: 'Singapore Dollar', symbol: 'S$', exponent: 2 },
  { code: 'CHF', name: 'Swiss Franc', symbol: 'CHF ', exponent: 2 },
  { code: 'CNY', name: 'Chinese Yuan', symbol: 'CN¥', exponent: 2 },
  { code: 'INR', name: 'Indian Rupee', symbol: '₹', exponent: 2 },
  { code: 'THB', name: 'Thai Baht', symbol: '฿', exponent: 2 },
  { code: 'MYR', name: 'Malaysian Ringgit', symbol: 'RM', exponent: 2 },
  { code: 'PHP', name: 'Philippine Peso', symbol: '₱', exponent: 2 },
  { code: 'IDR', name: 'Indonesian Rupiah', symbol: 'Rp', exponent: 0 },
  { code: 'KWD', name: 'Kuwaiti Dinar', symbol: 'KD ', exponent: 3 },
  { code: 'BHD', name: 'Bahraini Dinar', symbol: 'BD ', exponent: 3 },
] as const;

const CURRENCY_MAP = new Map<string, CurrencyMeta>(
  SUPPORTED_CURRENCIES.map((c) => [c.code, c]),
);

export function isSupportedCurrency(code: string | null | undefined): boolean {
  if (!code) return false;
  return CURRENCY_MAP.has(code.toUpperCase());
}

export function getCurrencyMeta(code: string): CurrencyMeta {
  const normalized = code.toUpperCase();
  return (
    CURRENCY_MAP.get(normalized) ?? {
      code: normalized,
      name: normalized,
      symbol: `${normalized} `,
      exponent: 2,
    }
  );
}

export function getCurrencyExponent(code: string): number {
  return getCurrencyMeta(code).exponent;
}

/**
 * Formats an integer minor-unit amount without floating-point arithmetic.
 */
export function formatMinorUnits(
  amountMinor: number,
  currencyCode: string,
): string {
  if (!Number.isInteger(amountMinor)) {
    throw new Error(`Amount must be an integer in minor units, received ${amountMinor}`);
  }
  const meta = getCurrencyMeta(currencyCode);
  const negative = amountMinor < 0;
  const abs = Math.abs(amountMinor);

  if (meta.exponent === 0) {
    const grouped = abs.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    return `${negative ? '-' : ''}${meta.symbol}${grouped}`;
  }

  const divisor = 10 ** meta.exponent;
  const whole = Math.floor(abs / divisor);
  const fraction = (abs % divisor).toString().padStart(meta.exponent, '0');
  const groupedWhole = whole.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return `${negative ? '-' : ''}${meta.symbol}${groupedWhole}.${fraction}`;
}

/**
 * Converts integer minor units to an editable decimal string (no floating point).
 */
export function minorToInputString(
  amountMinor: number,
  currencyCode: string,
): string {
  if (!Number.isInteger(amountMinor)) {
    throw new Error('Amount must be an integer in minor units');
  }
  const exponent = getCurrencyExponent(currencyCode);
  const negative = amountMinor < 0;
  const abs = Math.abs(amountMinor);

  if (exponent === 0) {
    return `${negative ? '-' : ''}${abs}`;
  }

  const divisor = 10 ** exponent;
  const whole = Math.floor(abs / divisor);
  const fraction = (abs % divisor).toString().padStart(exponent, '0');
  return `${negative ? '-' : ''}${whole}.${fraction}`;
}

/**
 * Parses a user-entered major-unit string strictly into integer minor units.
 * Rejects floating-point rounding drift and excess decimal digits.
 */
export function parseMajorToMinor(
  rawInput: string,
  currencyCode: string,
): number {
  const exponent = getCurrencyExponent(currencyCode);
  const cleaned = rawInput.trim().replace(/,/g, '');

  if (cleaned.length === 0) {
    throw new Error('Amount is required');
  }
  if (!/^\d+(\.\d+)?$/.test(cleaned)) {
    throw new Error('Enter a valid non-negative number');
  }

  const [wholePart, fracPart = ''] = cleaned.split('.');
  if (exponent === 0 && fracPart.length > 0 && !/^0+$/.test(fracPart)) {
    throw new Error(`${currencyCode.toUpperCase()} does not use decimal places`);
  }
  if (fracPart.length > exponent) {
    throw new Error(
      `${currencyCode.toUpperCase()} supports at most ${exponent} decimal place${exponent === 1 ? '' : 's'}`,
    );
  }

  const paddedFrac = exponent === 0 ? '' : fracPart.padEnd(exponent, '0');
  const minorStr = `${wholePart}${paddedFrac}`;
  const value = Number.parseInt(minorStr, 10);

  if (!Number.isSafeInteger(value)) {
    throw new Error('Amount is too large');
  }
  return value;
}
