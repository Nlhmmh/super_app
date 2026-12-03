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
