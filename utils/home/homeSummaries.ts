// Pure derivations for the Home dashboard. No React Native imports so they
// can be unit-tested in Node; screens supply already-loaded state.
import type { MediaDownload } from "../../services/media-tools/mediaDatabase.ts";
import { getDownloadDashboardSummary } from "../media-tools/dashboardStats.ts";
import {
  getOutstandingCount,
  isOutstandingStatus,
} from "../media-tools/downloadsView.ts";

export type HomeGreetingKey = "morning" | "afternoon" | "evening";

/** Local-time greeting: 05–11 morning, 12–17 afternoon, otherwise evening. */
export function getGreetingKey(hour: number): HomeGreetingKey {
  if (hour >= 5 && hour < 12) return "morning";
  if (hour >= 12 && hour < 18) return "afternoon";
  return "evening";
}

/**
 * Track count of the existing music library index (written by the Music
 * screen's scan) without building the full index. Null when there is no
 * valid cache — Home never starts a scan to fill it. Counts entries with the
 * same minimum shape the library parser accepts (uri + title).
 */
export function countCachedLibraryTracks(raw: string | null): number | null {
  if (!raw) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }
  if (typeof parsed !== "object" || parsed === null) return null;
  const cache = parsed as { version?: unknown; tracks?: unknown };
  if (cache.version !== 2 || !Array.isArray(cache.tracks)) return null;
  let count = 0;
  for (const track of cache.tracks) {
    if (
      typeof track === "object" &&
      track !== null &&
      typeof (track as { uri?: unknown }).uri === "string" &&
      typeof (track as { title?: unknown }).title === "string"
    ) {
      count += 1;
    }
  }
  return count;
}

export type HomeDownloadActivity = {
  outstandingCount: number;
  /** Status of the download the row describes. */
  status: MediaDownload["status"];
  title: string;
  /** 0–1 when measurable; null means indeterminate (never fabricated). */
  progressRatio: number | null;
};

/** Compact Home download row, or null when nothing is outstanding. */
export function getHomeDownloadActivity(
  downloads: readonly MediaDownload[],
): HomeDownloadActivity | null {
  const outstandingCount = getOutstandingCount(downloads);
  if (outstandingCount === 0) return null;
  const summary = getDownloadDashboardSummary(downloads);
  // Interrupted jobs are outstanding but not in the dashboard's priority list.
  const current =
    summary.current ??
    downloads.find((item) => isOutstandingStatus(item.status)) ??
    null;
  if (!current) return null;
  return {
    outstandingCount,
    status: current.status,
    title: current.filename,
    progressRatio:
      current.status === "downloading" && current === summary.current
        ? summary.progressRatio
        : null,
  };
}

export type MiniPlayerStatus =
  | "now-playing"
  | "paused"
  | "live"
  | "connecting";

/**
 * Accurate mini-player label. A restored music session is paused (never
 * "Now playing"); radio reports Live only while actually playing.
 */
export function getMiniPlayerStatus({
  isRadio,
  isPlaying,
  isLoading,
}: {
  isRadio: boolean;
  isPlaying: boolean;
  isLoading: boolean;
}): MiniPlayerStatus {
  if (isRadio) {
    if (isLoading) return "connecting";
    return isPlaying ? "live" : "paused";
  }
  return isPlaying ? "now-playing" : "paused";
}

export type HomeWeatherStatus = "loading" | "ready" | "stale" | "unavailable";

/**
 * Header weather state from the cache/refresh outcome. A stale cache stays
 * visible (labelled outdated) when its refresh fails.
 */
export function getHomeWeatherStatus({
  hasForecast,
  cacheStale,
  refreshing,
  refreshFailed,
}: {
  hasForecast: boolean;
  cacheStale: boolean;
  refreshing: boolean;
  refreshFailed: boolean;
}): HomeWeatherStatus {
  if (!hasForecast) {
    return refreshFailed && !refreshing ? "unavailable" : "loading";
  }
  return cacheStale && refreshFailed && !refreshing ? "stale" : "ready";
}

export type WeatherTone =
  | "sunny"
  | "night"
  | "cloudy"
  | "fog"
  | "rain"
  | "storm"
  | "snow";

/**
 * Colour tone for the Home weather chip from the WMO weather code (same
 * ranges as `getWeatherIcon`). Clear/mostly-clear skies follow day/night.
 */
export function getWeatherTone(
  code: number | null,
  isDay: boolean,
): WeatherTone {
  if (code === null) return "cloudy";
  if (code <= 1) return isDay ? "sunny" : "night";
  if (code <= 3) return isDay ? "cloudy" : "night";
  if (code <= 48) return "fog";
  if (code >= 95) return "storm";
  if ((code >= 71 && code <= 77) || (code >= 85 && code <= 86)) return "snow";
  return "rain";
}

/**
 * Today's high/low from the cached daily forecast: the entry whose date
 * matches the current observation's local date (`YYYY-MM-DD…`). Null when the
 * cache holds no matching day, so a stale cache never shows another day.
 */
export function getTodayTemperatureRange(
  daily: readonly { date: string; tempMax: number | null; tempMin: number | null }[],
  currentTime: string,
): { max: number; min: number } | null {
  const today = currentTime.slice(0, 10);
  const entry = daily.find((day) => day.date.slice(0, 10) === today);
  if (!entry || entry.tempMax === null || entry.tempMin === null) return null;
  if (!Number.isFinite(entry.tempMax) || !Number.isFinite(entry.tempMin)) {
    return null;
  }
  return { max: entry.tempMax, min: entry.tempMin };
}
