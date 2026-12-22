// Pure music-library filter model: one minimum-duration value replaces the
// former pair of duration checkboxes, so the effective rule is always
// unambiguous. No React Native imports so it can be unit-tested in Node.

export type MinimumTrackDuration = 0 | 15 | 30;

export const MINIMUM_TRACK_DURATIONS: readonly MinimumTrackDuration[] = [
  0, 15, 30,
];

export type MusicLibraryFilters = {
  minimumDurationSeconds: MinimumTrackDuration;
  hideRecordings: boolean;
};

/**
 * Defaults preserve the behavior of the old independent checkboxes, both of
 * which started enabled (so the effective minimum was 30 seconds) with
 * recordings hidden.
 */
export const DEFAULT_MUSIC_LIBRARY_FILTERS: MusicLibraryFilters = {
  minimumDurationSeconds: 30,
  hideRecordings: true,
};

export const isMinimumTrackDuration = (
  value: unknown,
): value is MinimumTrackDuration => value === 0 || value === 15 || value === 30;

/**
 * Validates a persisted filters value. Unknown or corrupted data falls back
 * to the defaults per field instead of throwing. There was no earlier
 * persisted filters key, so the legacy in-memory defaults are the migration
 * target: both duration filters on -> 30 seconds, recordings hidden.
 */
export const parseMusicLibraryFilters = (
  value: unknown,
): MusicLibraryFilters => {
  if (typeof value !== "object" || value === null) {
    return DEFAULT_MUSIC_LIBRARY_FILTERS;
  }
  const record = value as Record<string, unknown>;
  return {
    minimumDurationSeconds: isMinimumTrackDuration(
      record.minimumDurationSeconds,
    )
      ? record.minimumDurationSeconds
      : DEFAULT_MUSIC_LIBRARY_FILTERS.minimumDurationSeconds,
    hideRecordings:
      typeof record.hideRecordings === "boolean"
        ? record.hideRecordings
        : DEFAULT_MUSIC_LIBRARY_FILTERS.hideRecordings,
  };
};

/** Effective criteria count shown on the toolbar badge and in the popover. */
export const countActiveMusicFilters = (
  filters: Pick<
    MusicLibraryFilters,
    "minimumDurationSeconds" | "hideRecordings"
  >,
): number =>
  Number(filters.minimumDurationSeconds > 0) + Number(filters.hideRecordings);
