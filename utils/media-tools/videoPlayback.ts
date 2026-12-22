// Pure helpers for the offline Video Player. No React Native imports so they
// can be unit-tested in Node.
import type { MediaDownload } from "../../services/media-tools/mediaDatabase.ts";
import { getLibraryItems } from "./downloadsView.ts";

/** Saved positions shorter than this are not worth resuming. */
export const MIN_RESUME_SECONDS = 3;
/** Positions this close to the end restart from the beginning. */
export const END_MARGIN_SECONDS = 5;
export const SEEK_STEP_SECONDS = 10;
export const PLAYBACK_RATES = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75, 2] as const;
export type PlaybackRate = (typeof PLAYBACK_RATES)[number];

const isFiniteNumber = (value: unknown): value is number =>
  typeof value === "number" && Number.isFinite(value);

/**
 * Where to start playback from a saved position. Returns 0 (start) when the
 * saved value is missing, too short, or near/after the end. With an unknown
 * duration a plausible saved position is still honoured.
 */
export function getResumePosition(
  savedSeconds: number | null | undefined,
  durationSeconds: number | null | undefined,
): number {
  if (!isFiniteNumber(savedSeconds) || savedSeconds < MIN_RESUME_SECONDS) {
    return 0;
  }
  if (!isFiniteNumber(durationSeconds) || durationSeconds <= 0) {
    return savedSeconds;
  }
  return savedSeconds >= durationSeconds - END_MARGIN_SECONDS
    ? 0
    : savedSeconds;
}

/** Keeps a seek target inside [0, duration] (duration unknown → ≥ 0 only). */
export function clampSeek(
  targetSeconds: number,
  durationSeconds: number | null | undefined,
): number {
  if (!isFiniteNumber(targetSeconds)) return 0;
  const lower = Math.max(0, targetSeconds);
  return isFiniteNumber(durationSeconds) && durationSeconds > 0
    ? Math.min(lower, durationSeconds)
    : lower;
}

/** Fraction in [0, 1] for progress/buffer bars; 0 when duration unknown. */
export function getPlaybackRatio(
  seconds: number,
  durationSeconds: number | null | undefined,
): number {
  if (
    !isFiniteNumber(seconds) ||
    !isFiniteNumber(durationSeconds) ||
    durationSeconds <= 0
  ) {
    return 0;
  }
  return Math.min(1, Math.max(0, seconds / durationSeconds));
}

const MIN_ASPECT = 9 / 16;
const MAX_ASPECT = 21 / 9;
const DEFAULT_ASPECT = 16 / 9;

/** Width/height of the video track, clamped; 16:9 when unknown. */
export function getVideoAspectRatio(
  size: { width: number; height: number } | null | undefined,
): number {
  if (
    !size ||
    !isFiniteNumber(size.width) ||
    !isFiniteNumber(size.height) ||
    size.width <= 0 ||
    size.height <= 0
  ) {
    return DEFAULT_ASPECT;
  }
  return Math.min(MAX_ASPECT, Math.max(MIN_ASPECT, size.width / size.height));
}

/** Inline (portrait) video height: full width, capped to part of the window. */
export function getInlineVideoHeight(
  containerWidth: number,
  aspectRatio: number,
  windowHeight: number,
  maxWindowFraction = 0.6,
): number {
  const natural = containerWidth / (aspectRatio > 0 ? aspectRatio : DEFAULT_ASPECT);
  return Math.max(0, Math.min(natural, windowHeight * maxWindowFraction));
}

/** "1080p"-style label from the track size, or null when unknown. */
export function getResolutionLabel(
  size: { width: number; height: number } | null | undefined,
): string | null {
  if (!size || !isFiniteNumber(size.width) || !isFiniteNumber(size.height)) {
    return null;
  }
  const lines = Math.min(size.width, size.height);
  return lines > 0 ? `${Math.round(lines)}p` : null;
}

/** m:ss below an hour, h:mm:ss otherwise. Invalid values read 0:00. */
export function formatPlaybackTime(seconds: number): string {
  const total = isFiniteNumber(seconds) && seconds > 0 ? Math.floor(seconds) : 0;
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const secs = String(total % 60).padStart(2, "0");
  return hours > 0
    ? `${hours}:${String(minutes).padStart(2, "0")}:${secs}`
    : `${minutes}:${secs}`;
}

export function parsePlaybackRate(raw: string | null): PlaybackRate {
  const value = raw === null ? NaN : Number(raw);
  return (PLAYBACK_RATES as readonly number[]).includes(value)
    ? (value as PlaybackRate)
    : 1;
}

/** Remaining time with a leading minus, e.g. "−1:05". */
export function formatRemainingTime(
  positionSeconds: number,
  durationSeconds: number,
): string {
  const position = isFiniteNumber(positionSeconds) ? positionSeconds : 0;
  const duration = isFiniteNumber(durationSeconds) ? durationSeconds : 0;
  return `−${formatPlaybackTime(Math.max(0, duration - position))}`;
}

// ---- Display title ----

const EXTENSION_PATTERN = /\.[A-Za-z0-9]{1,5}$/;

/**
 * Human-friendly title for a stored filename: drops the extension, turns
 * underscores into spaces and collapses whitespace. Presentation only — the
 * file itself is never renamed.
 */
export function getVideoDisplayTitle(filename: string): string {
  const trimmed = filename.trim();
  const stem =
    trimmed.lastIndexOf(".") > 0 ? trimmed.replace(EXTENSION_PATTERN, "") : trimmed;
  const cleaned = stem.replace(/_+/g, " ").replace(/\s+/g, " ").trim();
  return cleaned || trimmed || filename;
}

// ---- Gestures ----

/** Double-tap bursts accumulate while taps keep coming within this window. */
export const SEEK_BURST_WINDOW_MS = 800;
/** A full-width horizontal swipe seeks at most this far. */
export const SWIPE_SEEK_FULL_WIDTH_SECONDS = 90;
/** Temporary speed while long-pressing the video. */
export const LONG_PRESS_RATE = 2;
/** Pinch scale thresholds for switching between Fit and Fill. */
export const PINCH_FILL_SCALE = 1.15;
export const PINCH_FIT_SCALE = 0.87;

export type SeekDirection = 1 | -1;
export type SeekBurst = {
  direction: SeekDirection;
  /** Playback position when the burst started. */
  startSeconds: number;
  steps: number;
  lastTapAt: number;
};

/** Continues a burst in the same direction within the window, else restarts. */
export function nextSeekBurst(
  previous: SeekBurst | null,
  direction: SeekDirection,
  positionSeconds: number,
  nowMs: number,
): SeekBurst {
  if (
    previous &&
    previous.direction === direction &&
    nowMs - previous.lastTapAt <= SEEK_BURST_WINDOW_MS
  ) {
    return { ...previous, steps: previous.steps + 1, lastTapAt: nowMs };
  }
  return {
    direction,
    startSeconds: isFiniteNumber(positionSeconds) ? positionSeconds : 0,
    steps: 1,
    lastTapAt: nowMs,
  };
}

export function getSeekBurstTarget(
  burst: SeekBurst,
  durationSeconds: number | null | undefined,
): number {
  return clampSeek(
    burst.startSeconds + burst.direction * burst.steps * SEEK_STEP_SECONDS,
    durationSeconds,
  );
}

/** Target of a horizontal swipe; the span shrinks for short videos. */
export function getSwipeSeekTarget(
  startSeconds: number,
  translationX: number,
  layerWidth: number,
  durationSeconds: number | null | undefined,
): number {
  if (!isFiniteNumber(translationX) || !isFiniteNumber(layerWidth) || layerWidth <= 0) {
    return clampSeek(startSeconds, durationSeconds);
  }
  const span =
    isFiniteNumber(durationSeconds) && durationSeconds > 0
      ? Math.min(durationSeconds, SWIPE_SEEK_FULL_WIDTH_SECONDS)
      : SWIPE_SEEK_FULL_WIDTH_SECONDS;
  return clampSeek(
    startSeconds + (translationX / layerWidth) * span,
    durationSeconds,
  );
}

const clampUnit = (value: number) =>
  isFiniteNumber(value) ? Math.min(1, Math.max(0, value)) : 0;

/**
 * Brightness/volume level after a vertical drag: dragging up across the
 * full layer height raises the level by 1 (0–1 range).
 */
export function getVerticalAdjustLevel(
  startLevel: number,
  translationY: number,
  layerHeight: number,
): number {
  if (!isFiniteNumber(translationY) || !isFiniteNumber(layerHeight) || layerHeight <= 0) {
    return clampUnit(startLevel);
  }
  return clampUnit(startLevel - translationY / layerHeight);
}

export type VerticalGestureKind = "brightness" | "volume";

/** Left half adjusts brightness, right half volume. */
export function getVerticalGestureKind(
  startX: number,
  layerWidth: number,
): VerticalGestureKind {
  return startX < layerWidth / 2 ? "brightness" : "volume";
}

export type VideoAspectMode = "fit" | "fill";
export const VIDEO_ASPECT_MODES: readonly VideoAspectMode[] = ["fit", "fill"];

export function getAspectModeFromPinch(
  current: VideoAspectMode,
  scale: number,
): VideoAspectMode {
  if (!isFiniteNumber(scale)) return current;
  if (scale >= PINCH_FILL_SCALE) return "fill";
  if (scale <= PINCH_FIT_SCALE) return "fit";
  return current;
}

// ---- Queue / completion ----

/** Other downloaded videos (newest first) and the one after the current. */
export function getVideoQueue(
  downloads: readonly MediaDownload[],
  currentId: string,
): { others: MediaDownload[]; next: MediaDownload | null } {
  const videos = getLibraryItems(downloads, {
    filter: "video",
    sort: "newest",
    query: "",
  });
  const index = videos.findIndex((item) => item.id === currentId);
  return {
    others: videos.filter((item) => item.id !== currentId),
    next: index >= 0 ? (videos[index + 1] ?? null) : null,
  };
}

export type CompletionAction = "sleep" | "repeat" | "next" | "overlay";

/**
 * What happens when a video ends. An end-of-video sleep timer wins, then
 * repeat, then the optional auto-next; otherwise the completion overlay.
 */
export function getCompletionAction({
  sleepAtEnd,
  repeat,
  autoNext,
  hasNext,
}: {
  sleepAtEnd: boolean;
  repeat: boolean;
  autoNext: boolean;
  hasNext: boolean;
}): CompletionAction {
  if (sleepAtEnd) return "sleep";
  if (repeat) return "repeat";
  if (autoNext && hasNext) return "next";
  return "overlay";
}

// ---- Sleep timer ----

export const SLEEP_TIMER_OPTIONS = ["off", 15, 30, 45, 60, "end"] as const;
export type SleepTimerOption = (typeof SLEEP_TIMER_OPTIONS)[number];
export type SleepTimer =
  | { kind: "off" }
  | { kind: "end" }
  | { kind: "minutes"; minutes: number; deadlineMs: number };

export function createSleepTimer(
  option: SleepTimerOption,
  nowMs: number,
): SleepTimer {
  if (option === "off") return { kind: "off" };
  if (option === "end") return { kind: "end" };
  return { kind: "minutes", minutes: option, deadlineMs: nowMs + option * 60_000 };
}

export function getSleepTimerOption(timer: SleepTimer): SleepTimerOption {
  if (timer.kind === "minutes") {
    return (SLEEP_TIMER_OPTIONS as readonly SleepTimerOption[]).includes(
      timer.minutes as SleepTimerOption,
    )
      ? (timer.minutes as SleepTimerOption)
      : "off";
  }
  return timer.kind;
}

/** Whole minutes left (rounded up), or null when not a timed timer. */
export function getSleepMinutesLeft(timer: SleepTimer, nowMs: number): number | null {
  if (timer.kind !== "minutes") return null;
  return Math.max(0, Math.ceil((timer.deadlineMs - nowMs) / 60_000));
}

// ---- Preferences ----

export type VideoPreferences = {
  rate: PlaybackRate;
  aspect: VideoAspectMode;
  repeat: boolean;
  gestures: boolean;
  autoNext: boolean;
  showRemaining: boolean;
};

export const DEFAULT_VIDEO_PREFERENCES: VideoPreferences = {
  rate: 1,
  aspect: "fit",
  repeat: false,
  gestures: true,
  autoNext: false,
  showRemaining: false,
};

/**
 * Validates stored preferences field by field. `legacyRate` is the value of
 * the earlier speed-only key, used when no speed is stored in the new record.
 */
export function parseVideoPreferences(
  raw: string | null,
  legacyRate: string | null = null,
): VideoPreferences {
  let record: Record<string, unknown> = {};
  if (raw) {
    try {
      const parsed: unknown = JSON.parse(raw);
      if (typeof parsed === "object" && parsed !== null && !Array.isArray(parsed)) {
        record = parsed as Record<string, unknown>;
      }
    } catch {
      record = {};
    }
  }
  const bool = (key: keyof VideoPreferences) => {
    const value = record[key];
    return typeof value === "boolean"
      ? value
      : (DEFAULT_VIDEO_PREFERENCES[key] as boolean);
  };
  return {
    rate:
      typeof record.rate === "number"
        ? parsePlaybackRate(String(record.rate))
        : parsePlaybackRate(legacyRate),
    aspect: record.aspect === "fill" ? "fill" : "fit",
    repeat: bool("repeat"),
    gestures: bool("gestures"),
    autoNext: bool("autoNext"),
    showRemaining: bool("showRemaining"),
  };
}
