// Persistent music playback session: versioned record, validation, restore
// planning and a write serializer. No React Native / Expo imports so it can
// be unit-tested in plain Node; storage and native file checks are adapters.
import type { AudioTrack } from "@/contexts/AudioPlayerContext";

export const PLAYBACK_SESSION_VERSION = 1;
/** Periodic checkpoint interval while music is playing. */
export const SESSION_SAVE_INTERVAL_MS = 5_000;
/** Queues longer than this are stored as a window around the current track. */
export const MAX_SESSION_QUEUE = 500;
const WINDOW_BEFORE_CURRENT = 100;
/** A saved position this close to the end restores from the start. */
export const RESTORE_END_MARGIN_SECONDS = 2;
const MAX_STRING_LENGTH = 2048;

export type SessionRepeatMode = "none" | "single" | "all";

/** Only what playback and the existing player UI need for one track. */
export type SessionTrack = {
  uri: string;
  /** Stable MediaStore asset id; survives renames. */
  id?: string;
  filename?: string;
  title?: string;
  artist?: string;
  album?: string;
  genre?: string;
  artwork?: string;
  duration?: number;
  creationTime?: number;
  fileSize?: number;
  metadataOverridden?: boolean;
};

export type PlaybackSession = {
  version: typeof PLAYBACK_SESSION_VERSION;
  /** Unique tracks referenced by `queue` and `originalQueue`. */
  tracks: SessionTrack[];
  /** Playback order (shuffled when `shuffle`), as indexes into `tracks`. */
  queue: number[];
  /** Unshuffled order, used when shuffle is turned off again. */
  originalQueue: number[];
  /** Position of the current track within `queue`. */
  currentIndex: number;
  positionSeconds: number;
  durationSeconds: number;
  shuffle: boolean;
  repeat: SessionRepeatMode;
  /** Null: the player does not expose a music playback speed. */
  playbackRate: number | null;
  updatedAt: number;
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);
const isFiniteNumber = (value: unknown): value is number =>
  typeof value === "number" && Number.isFinite(value);
const isIndex = (value: unknown, length: number): value is number =>
  Number.isInteger(value) && (value as number) >= 0 && (value as number) < length;

/** Same rule as `isMusicTrack`: radio stations are never part of a session. */
export const isSessionMusicTrack = (track: AudioTrack) =>
  track.kind === "music" || !track.station;

function shortString(value: unknown): string | undefined {
  return typeof value === "string" && value.length > 0 && value.length <= MAX_STRING_LENGTH
    ? value
    : undefined;
}
function nonNegative(value: unknown): number | undefined {
  return isFiniteNumber(value) && value >= 0 ? value : undefined;
}

/** Sanitized copy of a track, or null when it is not a usable music track. */
export function toSessionTrack(track: unknown): SessionTrack | null {
  if (!isRecord(track)) return null;
  const uri = shortString(track.uri);
  if (!uri) return null;
  if (track.kind === "radio" || (track.kind !== "music" && track.station)) {
    return null;
  }
  const result: SessionTrack = { uri };
  const strings = ["id", "filename", "title", "artist", "album", "genre", "artwork"] as const;
  for (const key of strings) {
    const value = shortString(track[key]);
    if (value !== undefined) result[key] = value;
  }
  const numbers = ["duration", "creationTime", "fileSize"] as const;
  for (const key of numbers) {
    const value = nonNegative(track[key]);
    if (value !== undefined) result[key] = value;
  }
  if (track.metadataOverridden === true) result.metadataOverridden = true;
  return result;
}

/** Restored session track in the shape the player and UI expect. */
export function fromSessionTrack(track: SessionTrack): AudioTrack {
  return { ...track, kind: "music" };
}

/** Clamp a saved position; a finished (or nearly finished) track restarts. */
export function getRestorePosition(
  positionSeconds: number,
  durationSeconds: number,
): number {
  if (!isFiniteNumber(positionSeconds) || positionSeconds <= 0) return 0;
  if (!isFiniteNumber(durationSeconds) || durationSeconds <= 0) {
    return positionSeconds;
  }
  return positionSeconds >= durationSeconds - RESTORE_END_MARGIN_SECONDS
    ? 0
    : positionSeconds;
}

/** Start of the stored window so long queues keep the current track. */
export function getQueueWindowStart(length: number, currentIndex: number): number {
  if (length <= MAX_SESSION_QUEUE) return 0;
  const start = Math.max(0, currentIndex - WINDOW_BEFORE_CURRENT);
  return Math.min(start, length - MAX_SESSION_QUEUE);
}

/**
 * Snapshot of the live player state. Returns null when there is nothing to
 * remember (no queue, or the current item is not local music, e.g. radio).
 */
export function buildPlaybackSession({
  queue,
  originalQueue,
  currentIndex,
  positionSeconds,
  durationSeconds,
  shuffle,
  repeat,
  playbackRate = null,
  now,
}: {
  queue: readonly AudioTrack[];
  originalQueue: readonly AudioTrack[];
  currentIndex: number;
  positionSeconds: number;
  durationSeconds: number;
  shuffle: boolean;
  repeat: SessionRepeatMode;
  playbackRate?: number | null;
  now: number;
}): PlaybackSession | null {
  if (!isIndex(currentIndex, queue.length)) return null;
  const current = queue[currentIndex];
  if (!isSessionMusicTrack(current) || !toSessionTrack(current)) return null;

  const start = getQueueWindowStart(queue.length, currentIndex);
  const windowed = queue.slice(start, start + MAX_SESSION_QUEUE);
  const tracks: SessionTrack[] = [];
  const indexByUri = new Map<string, number>();
  const register = (track: AudioTrack): number | null => {
    const existing = indexByUri.get(track.uri);
    if (existing !== undefined) return existing;
    const stored = toSessionTrack(track);
    if (!stored) return null;
    indexByUri.set(stored.uri, tracks.length);
    tracks.push(stored);
    return tracks.length - 1;
  };

  const sessionQueue: number[] = [];
  let sessionCurrent = -1;
  windowed.forEach((track, offset) => {
    const index = register(track);
    if (index === null) return;
    if (start + offset === currentIndex) sessionCurrent = sessionQueue.length;
    sessionQueue.push(index);
  });
  if (sessionCurrent < 0) return null;

  // The unshuffled order may only reference tracks kept in the window.
  const sessionOriginal = originalQueue
    .map((track) => indexByUri.get(track.uri))
    .filter((index): index is number => index !== undefined);
  const duration =
    isFiniteNumber(durationSeconds) && durationSeconds > 0
      ? durationSeconds
      : (nonNegative(current.duration) ?? 0);

  return {
    version: PLAYBACK_SESSION_VERSION,
    tracks,
    queue: sessionQueue,
    originalQueue: sessionOriginal.length > 0 ? sessionOriginal : [...sessionQueue],
    currentIndex: sessionCurrent,
    positionSeconds: nonNegative(positionSeconds) ?? 0,
    durationSeconds: duration,
    shuffle,
    repeat,
    playbackRate:
      isFiniteNumber(playbackRate) && playbackRate > 0 ? playbackRate : null,
    updatedAt: now,
  };
}

export function serializePlaybackSession(session: PlaybackSession): string {
  return JSON.stringify(session);
}

function parseIndexList(value: unknown, length: number): number[] | null {
  if (!Array.isArray(value)) return null;
  return value.every((entry) => isIndex(entry, length)) ? (value as number[]) : null;
}

/** Strictly validated session, or null for missing/corrupted/old data. */
export function parsePlaybackSession(raw: string | null): PlaybackSession | null {
  if (!raw) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!isRecord(parsed) || parsed.version !== PLAYBACK_SESSION_VERSION) return null;
  if (!Array.isArray(parsed.tracks) || parsed.tracks.length === 0) return null;
  const tracks: SessionTrack[] = [];
  const seen = new Set<string>();
  for (const entry of parsed.tracks) {
    const track = toSessionTrack(entry);
    if (!track || seen.has(track.uri)) return null;
    seen.add(track.uri);
    tracks.push(track);
  }
  const queue = parseIndexList(parsed.queue, tracks.length);
  const originalQueue = parseIndexList(parsed.originalQueue, tracks.length);
  if (!queue || queue.length === 0 || !originalQueue) return null;
  if (!isIndex(parsed.currentIndex, queue.length)) return null;
  const repeat = parsed.repeat;
  if (repeat !== "none" && repeat !== "single" && repeat !== "all") return null;
  if (typeof parsed.shuffle !== "boolean") return null;
  if (!isFiniteNumber(parsed.updatedAt)) return null;
  return {
    version: PLAYBACK_SESSION_VERSION,
    tracks,
    queue,
    originalQueue,
    currentIndex: parsed.currentIndex,
    positionSeconds: nonNegative(parsed.positionSeconds) ?? 0,
    durationSeconds: nonNegative(parsed.durationSeconds) ?? 0,
    shuffle: parsed.shuffle,
    repeat,
    playbackRate:
      isFiniteNumber(parsed.playbackRate) && parsed.playbackRate > 0
        ? parsed.playbackRate
        : null,
    updatedAt: parsed.updatedAt,
  };
}

export type RestorePlan = {
  queue: SessionTrack[];
  originalQueue: SessionTrack[];
  currentIndex: number;
  positionSeconds: number;
  durationSeconds: number;
  shuffle: boolean;
  repeat: SessionRepeatMode;
  /** The saved current track was unavailable and another one was chosen. */
  currentReplaced: boolean;
};

/**
 * Applies availability results (same order as `session.tracks`; null =
 * unavailable, otherwise the possibly updated track, e.g. after a rename).
 * Unavailable tracks are dropped while keeping order. If the saved current
 * track is gone, the next available queued track (else the previous one)
 * becomes current from 0:00. Returns null when nothing is playable.
 */
export function createRestorePlan(
  session: PlaybackSession,
  resolved: readonly (SessionTrack | null)[],
): RestorePlan | null {
  const available = (index: number) => resolved[index] ?? null;
  const queue: SessionTrack[] = [];
  let currentIndex = -1;
  let replacementAfter = -1;
  let replacementBefore = -1;
  session.queue.forEach((trackIndex, position) => {
    const track = available(trackIndex);
    if (!track) return;
    if (position === session.currentIndex) currentIndex = queue.length;
    else if (position > session.currentIndex && replacementAfter < 0) {
      replacementAfter = queue.length;
    } else if (position < session.currentIndex) {
      replacementBefore = queue.length;
    }
    queue.push(track);
  });
  if (queue.length === 0) return null;

  const currentReplaced = currentIndex < 0;
  if (currentReplaced) {
    currentIndex = replacementAfter >= 0 ? replacementAfter : replacementBefore;
  }
  const current = queue[currentIndex];
  const originalQueue = session.originalQueue
    .map(available)
    .filter((track): track is SessionTrack => track !== null);
  const durationSeconds = currentReplaced
    ? (current.duration ?? 0)
    : session.durationSeconds || (current.duration ?? 0);

  return {
    queue,
    originalQueue: originalQueue.length > 0 ? originalQueue : [...queue],
    currentIndex,
    positionSeconds: currentReplaced
      ? 0
      : getRestorePosition(session.positionSeconds, durationSeconds),
    durationSeconds,
    shuffle: session.shuffle,
    // Repeat-one is not carried onto a replacement (as with deletion).
    repeat:
      currentReplaced && session.repeat === "single" ? "none" : session.repeat,
    currentReplaced,
  };
}

export type SessionStoragePort = {
  write: (raw: string) => Promise<void>;
  remove: () => Promise<void>;
};

/**
 * Serializes storage writes. Only the latest requested operation is kept
 * while a write is in flight, so an older snapshot can never land after a
 * newer one (or after a clear).
 */
export function createPlaybackSessionWriter(
  port: SessionStoragePort,
  onError: (error: unknown) => void = () => undefined,
) {
  type Operation = { kind: "write"; session: PlaybackSession } | { kind: "clear" };
  let pending: Operation | null = null;
  let running: Promise<void> | null = null;

  const drain = async () => {
    // Always yield first so `running` is assigned before the loop can end.
    await Promise.resolve();
    while (pending) {
      const operation: Operation = pending;
      pending = null;
      try {
        if (operation.kind === "write") {
          await port.write(serializePlaybackSession(operation.session));
        } else {
          await port.remove();
        }
      } catch (error) {
        onError(error);
      }
    }
    // Cleared in the same tick the loop sees no pending work, so a request
    // scheduled afterwards always starts a new drain.
    running = null;
  };
  const schedule = (operation: Operation): Promise<void> => {
    pending = operation;
    if (!running) running = drain();
    return running;
  };

  return {
    save: (session: PlaybackSession) => schedule({ kind: "write", session }),
    clear: () => schedule({ kind: "clear" }),
    /** Resolves when all requested operations have been written. */
    flush: (): Promise<void> => running ?? Promise.resolve(),
  };
}

/**
 * Whether a player status may open or extend a listening-history session.
 * Only real playback counts: a restored session that is loaded, paused and
 * seeked to its saved position never adds a play or listening time.
 */
export function isCountableListenStatus(
  track: AudioTrack | null,
  status: { playing: boolean; isLoaded: boolean; didJustFinish: boolean },
): track is AudioTrack {
  return (
    status.playing &&
    status.isLoaded &&
    !status.didJustFinish &&
    track !== null &&
    isSessionMusicTrack(track)
  );
}

/** Preference value: enabled unless explicitly stored as "false". */
export function parseRememberSessionPreference(raw: string | null): boolean {
  return raw !== "false";
}
