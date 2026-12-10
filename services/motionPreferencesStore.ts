import AsyncStorage from "@react-native-async-storage/async-storage";

export type MotionMode = "performance" | "balanced" | "expressive" | "none";

export type MotionPreferences = {
  mode: MotionMode;
  entranceAnimations: boolean;
  featureIconAnimations: boolean;
  scrollRevealAnimations: boolean;
  collapsingHeader: boolean;
  autoHideBottomNavigation: boolean;
  playbackIndicator: boolean;
};

export const MOTION_PREFERENCES_KEY = "super_app_motion_preferences_v1";

export const DEFAULT_MOTION_PREFERENCES: MotionPreferences = {
  mode: "balanced",
  entranceAnimations: true,
  featureIconAnimations: true,
  scrollRevealAnimations: true,
  collapsingHeader: true,
  autoHideBottomNavigation: false,
  playbackIndicator: true,
};

const MOTION_MODES: readonly MotionMode[] = [
  "performance",
  "balanced",
  "expressive",
  "none",
];

export function parseMotionPreferences(value: unknown): MotionPreferences {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return { ...DEFAULT_MOTION_PREFERENCES };
  }
  const stored = value as Partial<MotionPreferences>;
  const mode = MOTION_MODES.includes(stored.mode as MotionMode)
    ? (stored.mode as MotionMode)
    : DEFAULT_MOTION_PREFERENCES.mode;

  return {
    mode,
    entranceAnimations:
      typeof stored.entranceAnimations === "boolean"
        ? stored.entranceAnimations
        : DEFAULT_MOTION_PREFERENCES.entranceAnimations,
    featureIconAnimations:
      typeof stored.featureIconAnimations === "boolean"
        ? stored.featureIconAnimations
        : DEFAULT_MOTION_PREFERENCES.featureIconAnimations,
    scrollRevealAnimations:
      typeof stored.scrollRevealAnimations === "boolean"
        ? stored.scrollRevealAnimations
        : DEFAULT_MOTION_PREFERENCES.scrollRevealAnimations,
    collapsingHeader:
      typeof stored.collapsingHeader === "boolean"
        ? stored.collapsingHeader
        : DEFAULT_MOTION_PREFERENCES.collapsingHeader,
    autoHideBottomNavigation:
      typeof stored.autoHideBottomNavigation === "boolean"
        ? stored.autoHideBottomNavigation
        : DEFAULT_MOTION_PREFERENCES.autoHideBottomNavigation,
    playbackIndicator:
      typeof stored.playbackIndicator === "boolean"
        ? stored.playbackIndicator
        : DEFAULT_MOTION_PREFERENCES.playbackIndicator,
  };
}

export async function loadMotionPreferences(): Promise<MotionPreferences> {
  const value = await AsyncStorage.getItem(MOTION_PREFERENCES_KEY);
  if (value === null) return { ...DEFAULT_MOTION_PREFERENCES };
  try {
    return parseMotionPreferences(JSON.parse(value));
  } catch (error) {
    console.warn("Invalid saved motion preferences; using defaults.", error);
    return { ...DEFAULT_MOTION_PREFERENCES };
  }
}

export async function saveMotionPreferences(
  preferences: MotionPreferences,
): Promise<void> {
  await AsyncStorage.setItem(
    MOTION_PREFERENCES_KEY,
    serializeMotionPreferences(preferences),
  );
}

export function serializeMotionPreferences(
  preferences: MotionPreferences,
): string {
  return JSON.stringify(parseMotionPreferences(preferences));
}
