import { MD3LightTheme, configureFonts } from 'react-native-paper';


const PALETTE = {
  primary: '#1e293b',
  primaryDark: '#0f172a',
  primaryAccent: '#0a9c5a',   // green dùng cho link / icon / nhấn
  bg: '#f1f5f9',
  heroOverlay: 'rgba(15, 23, 42, 0.78)',
  authOverlay: 'rgba(15, 23, 42, 0.82)',
};

export const colors = {
  primary: PALETTE.primary,
  primaryDark: PALETTE.primaryDark,
  primaryAccent: PALETTE.primaryAccent,
  primaryLight: '#eaf9f1',
  primaryLighter: '#d7f2eb',
  primaryFaintest: '#eaf7f0',

  bg: PALETTE.bg,
  surface: '#ffffff',
  surfaceMuted: '#fbfdfc',

  text: '#17312c',
  textSecondary: '#527067',
  textMuted: '#78908a',
  textLabel: '#8a9a95',
  textSubtle: '#84958f',
  textOnPrimary: '#ffffff',
  textDark: '#26473e',

  border: '#e5eeeb',
  borderMuted: '#dfece6',
  borderLight: '#dceae4',
  borderDate: '#d8e8e1',

  success: '#16a34a',
  successBg: '#dcfce7',
  successDark: '#166534',
  warning: '#ea580c',
  warningBg: '#ffedd5',
  warningText: '#9a3412',
  danger: '#dc2626',
  dangerBg: '#fee2e2',
  dangerText: '#991b1b',
  dangerLightBg: '#fff1f1',
  pending: '#f59e0b',
  pendingBg: '#fef3c7',

  shadowColor: '#183730',
  cardShadow: 'rgba(24, 55, 48, 0.07)',
  cardShadowStrong: 'rgba(24, 55, 48, 0.12)',
  heroOverlay: PALETTE.heroOverlay,
  authOverlay: PALETTE.authOverlay,
};

export const FONT = {
  400: 'BeVietnamPro_400Regular',
  500: 'BeVietnamPro_500Medium',
  600: 'BeVietnamPro_600SemiBold',
  700: 'BeVietnamPro_700Bold',
  800: 'BeVietnamPro_800ExtraBold',
  900: 'BeVietnamPro_900Black',
};

export const fontSize = {
  eyebrow: 10,
  caption: 11,
  small: 11,
  body: 12,
  bodyLg: 13,
  subtitle: 14,
  section: 16,
  titleSm: 20,
  title: 22,
  display: 27,
};

export const text = (weight = '400', size = 14, color = colors.text, opts = {}) => ({
  fontFamily: FONT[weight] || FONT[400],
  fontSize: size,
  color,
  fontWeight: String(weight),
  ...opts,
});

export const shadow = (offsetY = 2, opacity = 0.07, blur = 8) => {
  const color = colors.shadowColor;
  offsetY = Math.min(offsetY, 2);
  opacity = Math.min(opacity, 0.06);
  blur = Math.min(blur, 8);
  const r = parseInt(color.slice(1, 3), 16);
  const g = parseInt(color.slice(3, 5), 16);
  const b = parseInt(color.slice(5, 7), 16);
  return {
    shadowColor: color,
    shadowOffset: { width: 0, height: offsetY },
    shadowOpacity: opacity,
    shadowRadius: blur,
    elevation: 1,
    boxShadow: `0px ${offsetY}px ${blur}px rgba(${r}, ${g}, ${b}, ${opacity})`,
  };
};

export const typography = {
  fontFamily: FONT[400],
  eyebrow: { fontFamily: FONT[700], fontSize: 11, lineHeight: 14, fontWeight: '700' },
  label: { fontFamily: FONT[600], fontSize: 11, lineHeight: 15, fontWeight: '600' },
  body: { fontFamily: FONT[400], fontSize: 12, lineHeight: 17, fontWeight: '400' },
  bodyStrong: { fontFamily: FONT[700], fontSize: 12, lineHeight: 17, fontWeight: '700' },
  section: { fontFamily: FONT[700], fontSize: 16, lineHeight: 20, fontWeight: '700' },
  title: { fontFamily: FONT[700], fontSize: 22, lineHeight: 27, fontWeight: '700' },
};

export const HERO_IMAGE = 'https://images.unsplash.com/photo-1503376780353-7e6692767b70?auto=format&fit=crop&w=900&q=85';

export const paperTheme = {
  ...MD3LightTheme,
  colors: {
    ...MD3LightTheme.colors,
    primary: colors.primary,
    onPrimary: colors.textOnPrimary,
    secondary: colors.primaryAccent,
    background: colors.bg,
    surface: colors.surface,
    error: colors.danger,
  },
  fonts: configureFonts({
    config: {
      displayLarge: { fontFamily: FONT[400] },
      displayMedium: { fontFamily: FONT[400] },
      displaySmall: { fontFamily: FONT[400] },
      headlineLarge: { fontFamily: FONT[400] },
      headlineMedium: { fontFamily: FONT[400] },
      headlineSmall: { fontFamily: FONT[400] },
      titleLarge: { fontFamily: FONT[400] },
      titleMedium: { fontFamily: FONT[500] },
      titleSmall: { fontFamily: FONT[500] },
      labelLarge: { fontFamily: FONT[500] },
      labelMedium: { fontFamily: FONT[500] },
      labelSmall: { fontFamily: FONT[500] },
      bodyLarge: { fontFamily: FONT[400] },
      bodyMedium: { fontFamily: FONT[400] },
      bodySmall: { fontFamily: FONT[400] },
    },
  }),
};

export const accent = {
  blue: '#2563eb',
  violet: '#475569',
  amber: '#f59e0b',
  cyan: '#0891b2',
  orange: '#ea580c',
  green: '#0a9c5a',
  red: '#dc2626',
};

export const radius = { sm: 8, md: 12, lg: 14, pill: 999 };
