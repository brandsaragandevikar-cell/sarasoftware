export const Colors = {
  // Brand Primary (Royal Purple from SARA logo)
  primary: '#662d91',
  primaryLight: '#853bbd',
  primaryDark: '#441a63',
  primaryMuted: 'rgba(102, 45, 145, 0.12)',
  primaryBorder: 'rgba(102, 45, 145, 0.30)',
  
  // Brand Secondary (Warm Heritage Gold from SARA logo)
  secondary: '#d09b2b',
  secondaryLight: '#f3cc7d',
  secondaryDark: '#a97a1c',
  secondaryMuted: 'rgba(208, 155, 43, 0.15)',
  secondaryBorder: 'rgba(208, 155, 43, 0.35)',

  // Luxury Gold Accents (harmonized with Secondary #d09b2b)
  gold: '#d09b2b',
  goldLight: '#f3cc7d',
  goldDark: '#d09b2b',
  goldMetallic: '#d09b2b',
  goldMuted: 'rgba(208, 155, 43, 0.15)',
  goldBorder: 'rgba(208, 155, 43, 0.35)',
  
  // Custom Royal Purple Accents (harmonized with Primary #662d91)
  purple: '#662d91',
  purpleLight: '#853bbd',
  purpleDark: '#441a63',
  purpleMuted: 'rgba(102, 45, 145, 0.15)',
  purpleBorder: 'rgba(102, 45, 145, 0.30)',

  // Deep Obsidian / Charcoal for dark backdrop surfaces
  charcoal: '#1A1815',
  charcoalDark: '#0D0C0A',

  // Background & Surfaces
  background: '#FBFBFA',
  backgroundDark: '#121212',
  surface: '#FFFFFF',
  surfaceSecondary: '#F7F6F3',
  surfaceElevated: '#FFFFFF',
  
  // Text
  text: '#1C1917',
  textSecondary: '#6B6560',
  textMuted: '#9E9892',
  textLight: '#BFB9B2',
  textInverse: '#FFFFFF',
  textGold: '#d09b2b',
  textPrimary: '#662d91',

  // Status & Utility
  border: '#E8E5DF',
  borderLight: '#F0ECE4',
  borderDark: '#3A3630',
  success: '#15803D',
  error: '#DC2626',
  warning: '#D97706',
  info: '#2563EB',
  
  // Overlay
  overlay: 'rgba(0, 0, 0, 0.5)',
  shimmer: 'rgba(255, 255, 255, 0.4)',
};

export const FontFamily = {
  regular: 'Inter_400Regular',
  medium: 'Inter_500Medium',
  semibold: 'Inter_600SemiBold',
  bold: 'Inter_700Bold',
} as const;

export const FontSize = {
  heading: 20,
  main: 14,
  caption: 12,
  inputHeight: 40,
} as const;

export const Typography = {
  display: {
    fontFamily: FontFamily.bold,
    fontSize: 20,
    fontWeight: '700' as const,
    color: Colors.text,
    letterSpacing: -0.3,
  },
  h1: {
    fontFamily: FontFamily.bold,
    fontSize: 20,
    fontWeight: '700' as const,
    color: Colors.text,
    letterSpacing: -0.2,
  },
  h2: {
    fontFamily: FontFamily.semibold,
    fontSize: 20,
    fontWeight: '600' as const,
    color: Colors.text,
    letterSpacing: -0.2,
  },
  h3: {
    fontFamily: FontFamily.semibold,
    fontSize: 16,
    fontWeight: '600' as const,
    color: Colors.text,
  },
  body: {
    fontFamily: FontFamily.regular,
    fontSize: 14,
    fontWeight: '400' as const,
    color: Colors.textSecondary,
    lineHeight: 20,
  },
  bodyBold: {
    fontFamily: FontFamily.semibold,
    fontSize: 14,
    fontWeight: '600' as const,
    color: Colors.text,
  },
  caption: {
    fontFamily: FontFamily.regular,
    fontSize: 12,
    fontWeight: '400' as const,
    color: Colors.textMuted,
  },
  captionBold: {
    fontFamily: FontFamily.semibold,
    fontSize: 12,
    fontWeight: '600' as const,
    color: Colors.secondary,
  },
  price: {
    fontFamily: FontFamily.bold,
    fontSize: 14,
    fontWeight: '700' as const,
    color: Colors.primary,
  },
};
