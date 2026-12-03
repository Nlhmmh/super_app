export type MediaUrlValidation =
  | { kind: "youtube"; url: string }
  | { kind: "direct"; url: string }
  | { kind: "invalid"; reason: "scheme" | "url" };

const YOUTUBE_HOSTS = new Set([
  "youtube.com",
  "www.youtube.com",
  "m.youtube.com",
  "music.youtube.com",
  "youtu.be",
  "www.youtu.be",
  "youtube-nocookie.com",
  "www.youtube-nocookie.com",
]);

export function normalizeMediaUrl(input: string): MediaUrlValidation {
  const value = input.trim();
  if (!value || value.length > 2048) return { kind: "invalid", reason: "url" };

  const candidate = /^[a-z][a-z\d+.-]*:/i.test(value)
    ? value
    : `https://${value}`;
  let parsed: URL;
  try {
    parsed = new URL(candidate);
  } catch {
    return { kind: "invalid", reason: "url" };
  }

  if (parsed.protocol !== "https:" || !parsed.hostname) {
    return { kind: "invalid", reason: "scheme" };
  }
  if (parsed.username || parsed.password) {
    return { kind: "invalid", reason: "url" };
  }

  const hostname = parsed.hostname.toLowerCase().replace(/\.$/, "");
  if (YOUTUBE_HOSTS.has(hostname)) {
    if (parsed.port) return { kind: "invalid", reason: "url" };
    const path = parsed.pathname.replace(/\/+$/, "");
    let videoId: string | null = null;
    if (hostname === "youtu.be" || hostname === "www.youtu.be") {
      const shortPath = path.slice(1);
      videoId = shortPath.includes("/") ? null : shortPath;
    } else if (path === "/watch") {
      videoId = parsed.searchParams.get("v");
    } else {
      videoId = path.match(/^\/(?:shorts|live|embed)\/([^/]+)$/)?.[1] ?? null;
    }
    if (!videoId || !/^[A-Za-z0-9_-]{11}$/.test(videoId)) {
      return { kind: "invalid", reason: "url" };
    }
    return {
      kind: "youtube",
      url: `https://www.youtube.com/watch?v=${videoId}`,
    };
  }

  parsed.hash = "";
  return { kind: "direct", url: parsed.toString() };
}

export function isSupportedMediaMimeType(mimeType: string): boolean {
  const normalized = mimeType.split(";")[0].trim().toLowerCase();
  return normalized.startsWith("video/") || normalized.startsWith("audio/");
}
