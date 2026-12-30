export const colors = {
  primary: '#0F4C5C',
  primaryDark: '#09323D',
  primarySoft: '#E6F2F5',
  accent: '#D96B27',
  accentSoft: '#FDF0E7',
  canvas: '#F4F7F9',
  surface: '#FFFFFF',
  surfaceMuted: '#EDF2F5',
  border: '#DAE3E9',
  textPrimary: '#11222B',
  textSecondary: '#4E626E',
  textMuted: '#788B96',
  white: '#FFFFFF',

  success: '#13795B',
  successBg: '#E6F5F0',
  info: '#1D5B9E',
  infoBg: '#E9F1FB',
  warning: '#A35C0A',
  warningBg: '#FEF4E5',
  danger: '#B42318',
  dangerBg: '#FEECEB',
  purple: '#5B4B9E',
  purpleBg: '#F1EEFB',
} as const;

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
} as const;

export const radii = {
  sm: 8,
  md: 12,
  lg: 16,
  xl: 22,
  pill: 999,
} as const;

export const shadows = {
  card: {
    shadowColor: '#0A2530',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 8,
    elevation: 2,
  },
} as const;
