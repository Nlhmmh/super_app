import type { AudioTrack } from "@/contexts";
import type {
  SavedSmartPlaylist,
  SmartPlaylistCriteria,
} from "./smartPlaylistStore";

export type SmartForm = {
  name: string;
  artist: string;
  genre: string;
  minDuration: string;
  maxDuration: string;
  addedWithin: string;
  minimumPlays: string;
};

export const EMPTY_FORM: SmartForm = {
  name: "",
  artist: "",
  genre: "",
  minDuration: "",
  maxDuration: "",
  addedWithin: "",
  minimumPlays: "",
};

export const formFromSmartPlaylist = (
  playlist: SavedSmartPlaylist,
): SmartForm => ({
  name: playlist.name,
  artist: playlist.criteria.artist ?? "",
  genre: playlist.criteria.genre ?? "",
  minDuration: playlist.criteria.minDurationMinutes?.toString() ?? "",
  maxDuration: playlist.criteria.maxDurationMinutes?.toString() ?? "",
  addedWithin: playlist.criteria.addedWithinDays?.toString() ?? "",
  minimumPlays: playlist.criteria.minimumPlays?.toString() ?? "",
});

export function validateSmartPlaylistForm(
  form: SmartForm,
): { name: string; criteria: SmartPlaylistCriteria } | { error: string } {
  const name = form.name.trim();
  if (!name) return { error: "music.playlist-name-required" };
  const criteria: SmartPlaylistCriteria = {};
  const artist = form.artist.trim();
  const genre = form.genre.trim();
  if (artist) criteria.artist = artist;
  if (genre) criteria.genre = genre;
  const fields = {
    minDuration: "minDurationMinutes",
    maxDuration: "maxDurationMinutes",
    addedWithin: "addedWithinDays",
    minimumPlays: "minimumPlays",
  } as const;

  for (const input of Object.keys(fields) as (keyof typeof fields)[]) {
    const text = form[input].trim();
    if (!text) continue;
    const value = Number(text);
    if (!Number.isFinite(value))
      return { error: "music.smart-playlist-number-error" };
    if (value < 0) return { error: "music.smart-playlist-nonnegative-error" };
    criteria[fields[input]] = value;
  }

  if (Object.keys(criteria).length === 0)
    return { error: "music.smart-playlist-rule-required" };
  if (
    criteria.minDurationMinutes !== undefined &&
    criteria.maxDurationMinutes !== undefined &&
    criteria.minDurationMinutes > criteria.maxDurationMinutes
  ) {
    return { error: "music.smart-playlist-duration-error" };
  }
  return { name, criteria };
}

const getCreationTimeMs = (timestamp: number) =>
  timestamp > 0 && timestamp < 1_000_000_000_000 ? timestamp * 1000 : timestamp;

export function filterSmartPlaylistTracks(
  tracks: readonly AudioTrack[],
  rules: SmartPlaylistCriteria,
  playCountByUri: ReadonlyMap<string, number>,
  now: number,
): AudioTrack[] {
  const artist = rules.artist?.toLocaleLowerCase();
  const genre = rules.genre?.toLocaleLowerCase();
  const addedAfter =
    rules.addedWithinDays === undefined
      ? undefined
      : now - rules.addedWithinDays * 86_400_000;
  return tracks.filter((track) => {
    const duration = track.duration ?? 0;
    const createdAt =
      typeof track.creationTime === "number"
        ? getCreationTimeMs(track.creationTime)
        : undefined;
    return (
      (!artist ||
        (track.artist?.toLocaleLowerCase().includes(artist) ?? false)) &&
      (!genre || (track.genre?.toLocaleLowerCase().includes(genre) ?? false)) &&
      (rules.minDurationMinutes === undefined ||
        duration >= rules.minDurationMinutes * 60) &&
      (rules.maxDurationMinutes === undefined ||
        duration <= rules.maxDurationMinutes * 60) &&
      (addedAfter === undefined ||
        (createdAt !== undefined && createdAt >= addedAfter)) &&
      (rules.minimumPlays === undefined ||
        (playCountByUri.get(track.uri) ?? 0) >= rules.minimumPlays)
    );
  });
}
