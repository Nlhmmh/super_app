import type { AudioTrack } from "@/contexts";

export function parseM3U(content: string, libraryTracks: AudioTrack[]) {
  const tracks: AudioTrack[] = [];
  const seenUris = new Set<string>();
  const trackByUri = new Map(
    libraryTracks.map((track) => [track.uri, track] as const),
  );
  let title = "";
  let artist: string | undefined;
  let duration: number | undefined;

  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) continue;
    if (line.startsWith("#EXTINF:")) {
      const comma = line.indexOf(",");
      const metadata = comma >= 0 ? line.slice(comma + 1).trim() : "";
      const seconds = Number(line.slice("#EXTINF:".length, comma));
      duration = Number.isFinite(seconds) && seconds >= 0 ? seconds : undefined;
      const separator = metadata.indexOf(" - ");
      artist = separator > 0 ? metadata.slice(0, separator).trim() : undefined;
      title = separator > 0 ? metadata.slice(separator + 3).trim() : metadata;
      continue;
    }
    if (line.startsWith("#")) continue;
    if (!/^(file|content):\/\//i.test(line) || seenUris.has(line)) {
      title = "";
      artist = undefined;
      duration = undefined;
      continue;
    }
    seenUris.add(line);
    const existing = trackByUri.get(line);
    tracks.push({
      ...(existing ?? {}),
      uri: line,
      title: existing?.title || title || line.split("/").pop() || line,
      artist: existing?.artist || artist,
      duration: existing?.duration ?? duration,
      kind: "music",
    });
    title = "";
    artist = undefined;
    duration = undefined;
  }
  return tracks;
}
