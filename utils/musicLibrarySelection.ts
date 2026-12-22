// Pure helpers for the Music Player library selector. No React Native
// imports so they can be unit-tested in Node.

export type MusicLibrarySelection =
  | { type: "all" }
  | { type: "favourites" }
  | { type: "playlist"; playlistId: string };

export const ALL_SONGS_SELECTION: MusicLibrarySelection = { type: "all" };

export const isSameLibrarySelection = (
  left: MusicLibrarySelection,
  right: MusicLibrarySelection,
): boolean => {
  if (left.type !== right.type) return false;
  if (left.type === "playlist" && right.type === "playlist") {
    return left.playlistId === right.playlistId;
  }
  return true;
};

/**
 * Falls back to All songs when the selected playlist no longer exists, so a
 * deleted playlist can never leave a stale selection behind.
 */
export const resolveLibrarySelection = (
  selection: MusicLibrarySelection,
  playlistIds: readonly string[],
): MusicLibrarySelection =>
  selection.type === "playlist" && !playlistIds.includes(selection.playlistId)
    ? ALL_SONGS_SELECTION
    : selection;

/**
 * Tracks that belong to a playlist, in the playlist's saved order. Only URIs
 * still present in the library are kept (missing files stay listed in the
 * playlist itself but cannot be shown here). The playlist's stored order is
 * only read, never rewritten.
 */
export const orderTracksByPlaylist = <T extends { uri: string }>(
  tracks: readonly T[],
  playlistTrackUris: readonly string[],
): T[] => {
  const position = new Map(playlistTrackUris.map((uri, index) => [uri, index]));
  return tracks
    .filter((track) => position.has(track.uri))
    .sort((a, b) => (position.get(a.uri) ?? 0) - (position.get(b.uri) ?? 0));
};
