import { normalizeText } from "./artistMatching.ts";

export type LookupOutcome =
  | { status: "found"; artist: string; artwork?: string }
  | { status: "no-match" }
  | { status: "unavailable" }
  | { status: "deferred"; retryAt?: number }
  | { status: "retry"; retryAt: number };

type Lookup = () => Promise<LookupOutcome>;

export async function resolveArtistFromProviders(
  musicBrainzLookup: Lookup,
  itunesLookup: Lookup,
  lrclibLookup: Lookup,
): Promise<LookupOutcome> {
  const musicBrainz = await musicBrainzLookup();
  if (musicBrainz.status === "deferred") {
    return musicBrainz;
  }
  if (musicBrainz.status === "found") {
    console.info("MusicBrainz matched; checking iTunes for artwork.");
    const itunes = await itunesLookup();
    if (
      itunes.status === "found" &&
      normalizeText(itunes.artist) === normalizeText(musicBrainz.artist)
    ) {
      return { ...musicBrainz, artwork: itunes.artwork };
    }
    return musicBrainz;
  }

  console.info("MusicBrainz had no reliable match; trying iTunes.");
  const itunes = await itunesLookup();
  if (itunes.status === "found" || itunes.status === "deferred") {
    return itunes;
  }

  console.info("iTunes had no reliable match; trying LRCLIB.");
  const lrclib = await lrclibLookup();
  if (lrclib.status === "found" || lrclib.status === "deferred") {
    return lrclib;
  }

  const retryOutcome = [musicBrainz, itunes, lrclib]
    .filter(
      (outcome): outcome is Extract<LookupOutcome, { status: "retry" }> =>
        outcome.status === "retry",
    )
    .sort((first, second) => second.retryAt - first.retryAt)[0];
  if (retryOutcome) return retryOutcome;

  if (
    musicBrainz.status === "unavailable" ||
    itunes.status === "unavailable" ||
    lrclib.status === "unavailable"
  ) {
    return { status: "unavailable" };
  }
  return { status: "no-match" };
}
