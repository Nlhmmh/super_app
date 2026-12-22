import {
  DarkTheme as NativeDarkTheme,
  DefaultTheme,
} from "@react-navigation/native";

export type ColorPalette = {
  primary: string;
  surfaceTint: string;
  onPrimary: string;
  primaryContainer: string;
  onPrimaryContainer: string;
  secondary: string;
  onSecondary: string;
  secondaryContainer: string;
  onSecondaryContainer: string;
  tertiary: string;
  onTertiary: string;
  tertiaryContainer: string;
  onTertiaryContainer: string;
  error: string;
  onError: string;
  errorContainer: string;
  onErrorContainer: string;
  background: string;
  onBackground: string;
  surface: string;
  onSurface: string;
  surfaceVariant: string;
  onSurfaceVariant: string;
  outline: string;
  outlineVariant: string;
  shadow: string;
  scrim: string;
  inverseSurface: string;
  inverseOnSurface: string;
  inversePrimary: string;
  text: string;
  textTint: string;
  accentBlue: string;
  // Floating mini-player surface: deliberately distinct from library cards
  // in every palette (dark contrasting card in light themes, elevated card
  // in dark themes).
  miniPlayerBackground: string;
  miniPlayerForeground: string;
  miniPlayerSecondaryText: string;
  miniPlayerAccent: string;
  miniPlayerOnAccent: string;
  miniPlayerProgressTrack: string;
  miniPlayerHandle: string;
  // Home Discover accents: warm heritage amber (Myanmar Calendar) and muted
  // lavender (Offline AI). Radio uses tertiary (sage), Media Tools the
  // primary gold containers, Music Player the mini-player charcoal.
  homeAmberContainer: string;
  onHomeAmberContainer: string;
  homeLavenderContainer: string;
  onHomeLavenderContainer: string;
};

export type LightTheme = Omit<typeof DefaultTheme, "colors"> & ColorPalette;

export type DarkTheme = Omit<typeof NativeDarkTheme, "colors"> & ColorPalette;

export type Theme = LightTheme | DarkTheme;
