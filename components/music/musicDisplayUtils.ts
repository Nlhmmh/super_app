/**
 * Title for display. User-approved Smart Tagger overrides are stored in
 * canonical `Artist - Song Title` form and must be shown verbatim;
 * filename-derived titles keep the existing cleanup formatting.
 */
export const getMusicDisplayTitle = (
  title: string | null | undefined,
  metadataOverridden?: boolean,
): string => {
  if (metadataOverridden && typeof title === "string" && title.trim()) {
    return title
      .trim()
      .replace(/\.[a-z0-9]{2,5}$/i, "")
      .replace(/\s+/g, " ")
      .trim();
  }
  return getMusicTrackTitle(title);
};

export const getMusicTrackTitle = (
  title: string | null | undefined,
  filenameFallback?: string,
) => {
  const source =
    typeof title === "string" && title.trim() ? title : filenameFallback;
  if (!source) return "";

  let formatted = source
    .trim()
    .replace(/\.[a-z0-9]{2,5}$/i, "")
    .replace(/[_]+/g, " ")
    .replace(/\s*[-–—|]{2,}\s*/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  if (/\s-\s/.test(formatted)) {
    const parts = formatted.split(/\s+-\s+/).filter(Boolean);
    if (parts.length === 2) formatted = parts[1];
  }

  formatted = formatted
    .replace(/\s+feat(?:uring)?[\s._-]+/gi, " feat. ")
    .replace(/\s+ft[\s._-]+/gi, " feat. ")
    .replace(
      /\s*\(\s*(?:official(?:\s+(?:music\s+)?(?:video|audio|lyrics))?|lyric(?:s)?|music(?:\s+video)?|video|audio)\s*\)\s*/gi,
      "",
    )
    .replace(/\s+/g, " ")
    .trim();

  return formatted || (filenameFallback ?? "").replace(/\.[^.]+$/, "");
};
