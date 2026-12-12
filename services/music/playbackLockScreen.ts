import type { AudioTrack } from "@/contexts/AudioPlayerContext";

export const isMusicTrack = (track: AudioTrack) =>
  track.kind === "music" || !track.station;

export const hasSameLockScreenOptions = (
  activeTrack: AudioTrack | null,
  activeQueueLength: number,
  nextTrack: AudioTrack,
  nextQueueLength: number,
) =>
  activeTrack !== null &&
  isMusicTrack(activeTrack) === isMusicTrack(nextTrack) &&
  activeQueueLength > 1 === nextQueueLength > 1;

export function getPlaylistLockScreenMetadata(track: AudioTrack) {
  const artist =
    typeof track.artist === "string" && track.artist.trim()
      ? track.artist.trim()
      : undefined;
  return {
    title: track.title || "Audio",
    artist: artist || (track.station ? "Super App" : undefined),
    albumTitle: track.album || (track.station ? "Radio" : undefined),
    artworkUrl: track.artwork || undefined,
  };
}
