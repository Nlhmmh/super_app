const UNKNOWN_ARTIST_LABELS = new Set([
  "artist unknown",
  "n/a",
  "n.a.",
  "n a",
  "na",
  "no artist",
  "none",
  "not known",
  "not available",
  "null",
  "unknown",
  "unknown artist",
  "unknown artist name",
  "various artist",
  "various artists",
  "undefined",
  "အဆိုတော် မသိရှိပါ",
  "မသိသော အဆိုတော်",
]);

export const isUnknownArtist = (artist: string | null | undefined) => {
  if (typeof artist !== "string") return true;
  const normalized = artist.trim().toLowerCase().split(/\s+/).join(" ");
  return !normalized || UNKNOWN_ARTIST_LABELS.has(normalized);
};
