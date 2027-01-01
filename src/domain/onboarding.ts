export const AGE_RANGES = [
  'Under 18',
  '18–20',
  '21–24',
  '25–29',
  '30+',
] as const;

export type AgeRange = (typeof AGE_RANGES)[number];

export const PREFERRED_LANGUAGES = [
  'English',
  'Vietnamese',
  'Chinese',
  'Japanese',
  'Korean',
  'Spanish',
  'French',
  'German',
] as const;

export type PreferredLanguage = string;

export const MIN_ROOM_MEMBERS = 2;
export const MAX_ROOM_MEMBERS = 20;
export const DEFAULT_ROOM_MEMBERS = 4;

export interface OnboardingProfileData {
  fullName: string;
  ageRange: AgeRange | '';
  residenceCountry: string;
  preferredLanguage: PreferredLanguage;
  onboardingCompleted?: boolean;
}

export const COUNTRIES: readonly string[] = [
  'Afghanistan', 'Albania', 'Algeria', 'Andorra', 'Angola', 'Argentina', 'Armenia',
  'Australia', 'Austria', 'Azerbaijan', 'Bahamas', 'Bahrain', 'Bangladesh', 'Barbados',
  'Belarus', 'Belgium', 'Belize', 'Benin', 'Bhutan', 'Bolivia', 'Bosnia and Herzegovina',
  'Botswana', 'Brazil', 'Brunei', 'Bulgaria', 'Burkina Faso', 'Burundi', 'Cambodia',
  'Cameroon', 'Canada', 'Cape Verde', 'Central African Republic', 'Chad', 'Chile', 'China',
  'Colombia', 'Comoros', 'Congo', 'Costa Rica', 'Croatia', 'Cuba', 'Cyprus',
  'Czech Republic', 'Denmark', 'Djibouti', 'Dominica', 'Dominican Republic', 'Ecuador',
  'Egypt', 'El Salvador', 'Equatorial Guinea', 'Eritrea', 'Estonia', 'Eswatini',
  'Ethiopia', 'Fiji', 'Finland', 'France', 'Gabon', 'Gambia', 'Georgia', 'Germany',
  'Ghana', 'Greece', 'Grenada', 'Guatemala', 'Guinea', 'Guyana', 'Haiti', 'Honduras',
  'Hong Kong', 'Hungary', 'Iceland', 'India', 'Indonesia', 'Iran', 'Iraq', 'Ireland',
  'Israel', 'Italy', 'Jamaica', 'Japan', 'Jordan', 'Kazakhstan', 'Kenya', 'Kuwait',
  'Kyrgyzstan', 'Laos', 'Latvia', 'Lebanon', 'Lesotho', 'Liberia', 'Libya',
  'Liechtenstein', 'Lithuania', 'Luxembourg', 'Macau', 'Madagascar', 'Malawi',
  'Malaysia', 'Maldives', 'Mali', 'Malta', 'Mauritania', 'Mauritius', 'Mexico',
  'Moldova', 'Monaco', 'Mongolia', 'Montenegro', 'Morocco', 'Mozambique', 'Myanmar',
  'Namibia', 'Nepal', 'Netherlands', 'New Zealand', 'Nicaragua', 'Niger', 'Nigeria',
  'North Macedonia', 'Norway', 'Oman', 'Pakistan', 'Palestine', 'Panama',
  'Papua New Guinea', 'Paraguay', 'Peru', 'Philippines', 'Poland', 'Portugal', 'Qatar',
  'Romania', 'Russia', 'Rwanda', 'Saudi Arabia', 'Senegal', 'Serbia', 'Seychelles',
  'Sierra Leone', 'Singapore', 'Slovakia', 'Slovenia', 'Somalia', 'South Africa',
  'South Korea', 'Spain', 'Sri Lanka', 'Sudan', 'Suriname', 'Sweden', 'Switzerland',
  'Syria', 'Taiwan', 'Tajikistan', 'Tanzania', 'Thailand', 'Timor-Leste', 'Togo',
  'Trinidad and Tobago', 'Tunisia', 'Turkey', 'Turkmenistan', 'Uganda', 'Ukraine',
  'United Arab Emirates', 'United Kingdom', 'United States', 'Uruguay', 'Uzbekistan',
  'Venezuela', 'Vietnam', 'Yemen', 'Zambia', 'Zimbabwe',
];

/**
 * Formats a public shareable invitation link (does not expose internal database UUIDs).
 */
export function formatInvitationLink(code: string): string {
  return `roommatehub.app/join/${code.trim().toUpperCase()}`;
}

export function formatInvitationQrUrl(code: string): string {
  return `https://roommatehub.app/join/${code.trim().toUpperCase()}`;
}

/**
 * Extracts and normalizes an invitation code from either a raw code (e.g. "INTL4B27")
 * or a full invitation URL (e.g. "https://roommatehub.app/join/INTL4B27",
 * "roommatehub.app/join/AB12CD", or "roommatehub://join/AB12CD").
 */
export function parseInvitationInput(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) {
    throw new Error('Enter an invitation link or code.');
  }

  // Handle URLs with or without protocol
  const urlMatch = trimmed.match(
    /^(?:https?:\/\/)?(?:www\.)?roommatehub\.app\/join\/([A-Za-z0-9_-]+)\/?(?:\?.*)?$/i,
  );
  if (urlMatch) {
    const code = urlMatch[1].toUpperCase();
    if (!/^[A-Z0-9]{6,16}$/.test(code)) {
      throw new Error('Malformed invitation code in link.');
    }
    return code;
  }

  const schemeMatch = trimmed.match(/^roommatehub:\/\/join\/([A-Za-z0-9_-]+)\/?$/i);
  if (schemeMatch) {
    const code = schemeMatch[1].toUpperCase();
    if (!/^[A-Z0-9]{6,16}$/.test(code)) {
      throw new Error('Malformed invitation code in link.');
    }
    return code;
  }

  // If user pasted some other URL
  if (trimmed.includes('://') || trimmed.includes('/')) {
    throw new Error(
      'Invalid invitation link. Use a roommatehub.app/join/<code> link or enter the code directly.',
    );
  }

  const normalizedCode = trimmed.toUpperCase();
  if (!/^[A-Z0-9]{6,16}$/.test(normalizedCode)) {
    throw new Error('Invitation code must be 6–16 letters or numbers.');
  }

  return normalizedCode;
}

export function validateStep1Profile(data: OnboardingProfileData): string | null {
  if (!data.fullName.trim()) {
    return 'Please enter your full name.';
  }
  if (!data.ageRange) {
    return 'Please select your age range.';
  }
  return null;
}

export function validateStep1Password(
  password: string,
  confirmPassword: string,
): { passwordError: string | null; confirmPasswordError: string | null } {
  let passwordError: string | null = null;
  let confirmPasswordError: string | null = null;

  if (!password) {
    passwordError = 'Please enter a password.';
  } else if (password.length < 6) {
    passwordError = 'Password must be at least 6 characters.';
  }

  if (!confirmPassword) {
    confirmPasswordError = 'Please re-enter your password.';
  } else if (password !== confirmPassword) {
    confirmPasswordError = 'Passwords do not match.';
  }

  return { passwordError, confirmPasswordError };
}
