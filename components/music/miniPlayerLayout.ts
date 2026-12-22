// Geometry of the docked mini-player, shared by the playback overlay and the
// library list so bottom padding always matches the real card.
// The sheet host is MINI_PLAYER_HEIGHT tall and the card fills it entirely,
// sitting flush on the safe-area line with top-rounded corners only.
export const MINI_PLAYER_HEIGHT = 90;
export const MINI_PLAYER_CARD_HEIGHT = MINI_PLAYER_HEIGHT;
export const MINI_PLAYER_CORNER_RADIUS = 22;

/**
 * Bottom content padding for the music library: the mini-player plus the
 * safe-area inset, and a little breathing room so the last track is fully
 * visible and its actions reachable.
 */
export const getMusicLibraryBottomPadding = (
  bottomSafeAreaInset: number,
): number => MINI_PLAYER_HEIGHT + Math.max(0, bottomSafeAreaInset) + 16;
