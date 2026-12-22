type PlaylistPlaybackStatus = {
  playing: boolean;
  isBuffering: boolean;
  didJustFinish: boolean;
  currentTime: number;
  duration: number;
};

export const shouldClearPlaylistPlaybackIntent = (
  status: PlaylistPlaybackStatus,
  hasNextTrack: boolean,
) => {
  // The outgoing track can report a stop before the next index arrives.
  const atTrackEnd =
    hasNextTrack &&
    status.duration > 0 &&
    status.currentTime > 0 &&
    status.duration - status.currentTime <= 0.5;

  return !status.playing && !status.isBuffering && !status.didJustFinish && !atTrackEnd;
};

/** How long statuses from a playlist rebuild are checked against its target. */
export const PLAYLIST_REBUILD_STATUS_WINDOW_MS = 3_000;

export type ExpectedPlaylistIndex = { index: number; until: number };

/** Target index of a clear → add → skipTo playlist rebuild. */
export const expectPlaylistIndex = (
  index: number,
  now: number = Date.now(),
): ExpectedPlaylistIndex => ({
  index,
  until: now + PLAYLIST_REBUILD_STATUS_WINDOW_MS,
});

/**
 * expo-audio's native playlist emits a status from clear() and every add()
 * (reporting index 0) before skipTo() lands. Read against the new JS queue,
 * those describe the wrong track: the player UI would briefly show queue[0]
 * (title, artwork, 0:00) and then the selected track — a visible flicker.
 * Such statuses are stale until the target index is reported (or the window
 * expires, so a skipTo that never lands cannot freeze the UI).
 */
export const isStaleRebuildStatus = (
  expected: ExpectedPlaylistIndex | null,
  currentIndex: number,
  now: number = Date.now(),
) => expected !== null && now < expected.until && currentIndex !== expected.index;
