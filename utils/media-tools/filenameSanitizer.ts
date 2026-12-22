const INVALID_FILENAME_CHARACTERS = /[<>:"/\\|?*\u0000-\u001f]/g;

export function sanitizeMediaFilename(
  input: string,
  fallback = "media",
): string {
  const cleaned = input
    .normalize("NFC")
    .replace(INVALID_FILENAME_CHARACTERS, "_")
    .replace(/^\.+/, "")
    .replace(/[.\s]+$/, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 120);
  return cleaned || fallback;
}

export function filenameFromUrl(url: string, fallback = "media"): string {
  try {
    const name = decodeURIComponent(
      new URL(url).pathname.split("/").pop() ?? "",
    );
    return sanitizeMediaFilename(name || fallback, fallback);
  } catch {
    return fallback;
  }
}

const MEDIA_EXTENSION =
  /\.(mp4|m4v|m4a|mkv|webm|mov|avi|3gp|mp3|aac|opus|ogg|oga|flac|wav)$/i;

/** Removes one trailing media extension so it can't be duplicated later. */
export function stripMediaExtension(name: string): string {
  return name.trim().replace(MEDIA_EXTENSION, "");
}

/**
 * Normalizes a user-edited name: sanitized, without a media extension (the
 * engine appends the real one). Returns null when nothing usable remains so
 * callers can fall back to the generated name.
 */
export function normalizeEditedFilename(input: string): string | null {
  const stripped = stripMediaExtension(input);
  if (!stripped.trim()) return null;
  const cleaned = sanitizeMediaFilename(stripped, "");
  return cleaned || null;
}

/** Splits a trailing known media extension from a name ("a.mp4" → a + mp4). */
export function splitMediaFilename(name: string): {
  base: string;
  extension: string | null;
} {
  const trimmed = name.trim();
  const match = MEDIA_EXTENSION.exec(trimmed);
  if (!match) return { base: trimmed, extension: null };
  return {
    base: trimmed.slice(0, match.index),
    extension: match[1].toLowerCase(),
  };
}
