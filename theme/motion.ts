import type { MotionPreferences } from "@/services/motionPreferencesStore";

export const motion = {
  duration: {
    press: 90,
    fast: 150,
    normal: 250,
    entrance: 320,
    slow: 400,
  },
  scale: {
    pressed: 0.96,
    iconPressed: 1.08,
    activeIcon: 1.1,
    entrance: 0.96,
  },
  translation: {
    pressedY: 2,
    entranceY: 18,
    headerCollapse: 80,
    scrollRevealY: 10,
  },
  stagger: {
    card: 45,
    section: 60,
    maxDelay: 250,
  },
  spring: {
    responsive: {
      damping: 18,
      stiffness: 250,
      mass: 0.8,
      overshootClamping: true,
    },
    tab: {
      damping: 22,
      stiffness: 220,
      mass: 0.8,
    },
  },
  featureIcon: {
    radio: { duration: 500 },
    music: { duration: 400 },
    mediaTools: { duration: 400 },
    calendar: { duration: 450 },
    sensors: { duration: 500 },
    device: { duration: 450 },
    weather: { duration: 600 },
    everyday: { duration: 500 },
    health: { duration: 500 },
    settings: { duration: 300 },
  },
  scroll: {
    collapseDistance: 80,
    scrollToTopThreshold: 420,
    navigationHideThreshold: 24,
  },
  layout: {
    transition: 240,
    miniPlayerEntrance: 260,
    artworkCrossfade: 240,
  },
  music: {
    trackPressScale: 0.975,
    playbackPressScale: 0.9,
    artworkBreathingScale: 1.04,
    artworkFloatDistance: 5,
    favouritePopScale: 1.25,
    trackHighlightDuration: 200,
    artworkCrossfadeDuration: 250,
    playerExpansionDuration: 400,
    playerCollapseDuration: 300,
    sliderTooltipDuration: 150,
    playlistTransitionDuration: 250,
    emptyStateDuration: 500,
    vinylRotationDuration: 10_000,
    statisticRevealDuration: 600,
    staggerDelay: 40,
    maximumStaggerDelay: 250,
    playerSpring: {
      damping: 24,
      stiffness: 220,
      mass: 0.9,
    },
  },
} as const;

export type FeatureIconId =
  | "radio"
  | "music"
  | "media-tools"
  | "calendar"
  | "sensor"
  | "utilities"
  | "weather-astronomy"
  | "everyday-tools"
  | "health-lifestyle"
  | "settings";

export type FeatureIconAnimation =
  | "signal"
  | "bounce"
  | "slide"
  | "page-flip"
  | "compass"
  | "gear"
  | "sun-cloud"
  | "clock"
  | "heartbeat";

export type FeatureIconAnimationPreset = {
  animation: FeatureIconAnimation;
  duration: number;
};

export const featureIconPresets: Readonly<
  Record<FeatureIconId, FeatureIconAnimationPreset>
> = {
  radio: { animation: "signal", duration: motion.featureIcon.radio.duration },
  music: { animation: "bounce", duration: motion.featureIcon.music.duration },
  "media-tools": {
    animation: "slide",
    duration: motion.featureIcon.mediaTools.duration,
  },
  calendar: {
    animation: "page-flip",
    duration: motion.featureIcon.calendar.duration,
  },
  sensor: {
    animation: "compass",
    duration: motion.featureIcon.sensors.duration,
  },
  utilities: {
    animation: "gear",
    duration: motion.featureIcon.device.duration,
  },
  "weather-astronomy": {
    animation: "sun-cloud",
    duration: motion.featureIcon.weather.duration,
  },
  "everyday-tools": {
    animation: "clock",
    duration: motion.featureIcon.everyday.duration,
  },
  "health-lifestyle": {
    animation: "heartbeat",
    duration: motion.featureIcon.health.duration,
  },
  settings: {
    animation: "gear",
    duration: motion.featureIcon.settings.duration,
  },
};

function isFeatureIconId(value: string): value is FeatureIconId {
  return Object.prototype.hasOwnProperty.call(featureIconPresets, value);
}

export function getFeatureIconAnimationPreset(
  featureId: string,
): FeatureIconAnimationPreset | undefined {
  if (isFeatureIconId(featureId)) return featureIconPresets[featureId];
  if (featureId.startsWith("sensor-")) return featureIconPresets.sensor;
  if (featureId.startsWith("utility-")) return featureIconPresets.utilities;
  return undefined;
}

export type ResolvedMotionPreferences = {
  pressAnimations: boolean;
  expressiveIcons: boolean;
  entranceAnimations: boolean;
  featureIconAnimations: boolean;
  scrollRevealAnimations: boolean;
  collapsingHeader: boolean;
  autoHideBottomNavigation: boolean;
  playbackIndicator: boolean;
  transitionDuration: number;
};

export type ResolvedMusicMotionPreferences = {
  enabled: boolean;
  entranceAnimations: boolean;
  activeTrackTransitions: boolean;
  playbackIndicator: boolean;
  artworkAnimations: boolean;
  expressiveArtwork: boolean;
  transitionDuration: number;
};

export function resolveMotionPreferences(
  preferences: MotionPreferences,
  reducedMotion: boolean,
): ResolvedMotionPreferences {
  const enabled = !reducedMotion && preferences.mode !== "none";
  const supportsDecorativeMotion =
    enabled &&
    (preferences.mode === "balanced" || preferences.mode === "expressive");

  return {
    pressAnimations: enabled,
    expressiveIcons:
      supportsDecorativeMotion && preferences.mode === "expressive",
    entranceAnimations:
      supportsDecorativeMotion && preferences.entranceAnimations,
    featureIconAnimations:
      supportsDecorativeMotion && preferences.featureIconAnimations,
    scrollRevealAnimations:
      supportsDecorativeMotion && preferences.scrollRevealAnimations,
    collapsingHeader: enabled && preferences.collapsingHeader,
    autoHideBottomNavigation: enabled && preferences.autoHideBottomNavigation,
    playbackIndicator:
      supportsDecorativeMotion && preferences.playbackIndicator,
    transitionDuration: !enabled
      ? 0
      : preferences.mode === "performance"
        ? 90
        : preferences.mode === "expressive"
          ? 280
          : 200,
  };
}

export function resolveMusicMotionPreferences(
  preferences: MotionPreferences,
  reducedMotion: boolean,
): ResolvedMusicMotionPreferences {
  const resolved = resolveMotionPreferences(preferences, reducedMotion);
  const enabled = resolved.pressAnimations;
  const supportsDecorativeMotion =
    enabled &&
    (preferences.mode === "balanced" || preferences.mode === "expressive");

  return {
    enabled,
    entranceAnimations: resolved.entranceAnimations,
    activeTrackTransitions: enabled && preferences.mode !== "performance",
    playbackIndicator:
      supportsDecorativeMotion && preferences.playbackIndicator,
    artworkAnimations: supportsDecorativeMotion,
    expressiveArtwork: enabled && preferences.mode === "expressive",
    transitionDuration: resolved.transitionDuration,
  };
}

export function getStaggerDelay(index: number): number {
  return Math.min(
    Math.max(0, index) * motion.stagger.card,
    motion.stagger.maxDelay,
  );
}
