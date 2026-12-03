import { getDefaultCityIds } from "./cityService.ts";

export type SavedTimezonePair = {
  id: string;
  sourceCityId: string;
  targetCityIds: string[];
};

export type ClockPreferences = {
  version: 1;
  cityIds: string[];
  referenceCityId: string;
  clockMode: "digital" | "analog";
  hour12: boolean;
  showSeconds: boolean;
  useBurmeseNumerals: boolean;
  timezonePairs: SavedTimezonePair[];
};

export function createDefaultClockPreferences(): ClockPreferences {
  const cityIds = getDefaultCityIds();
  return {
    version: 1,
    cityIds,
    referenceCityId: cityIds[0],
    clockMode: "digital",
    hour12: true,
    showSeconds: false,
    useBurmeseNumerals: false,
    timezonePairs: [],
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

function cleanCityIds(value: unknown): string[] | null {
  if (!Array.isArray(value)) return null;
  return [...new Set(
    value.slice(0, 50).filter(
      (id): id is string => typeof id === "string" && /^\d+$/.test(id),
    ),
  )];
}

function cleanTimezonePairs(value: unknown): SavedTimezonePair[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((pair): pair is SavedTimezonePair => {
      if (!isRecord(pair) || typeof pair.id !== "string") return false;
      if (
        typeof pair.sourceCityId !== "string" ||
        !/^\d+$/.test(pair.sourceCityId) ||
        !Array.isArray(pair.targetCityIds)
      ) {
        return false;
      }
      return pair.targetCityIds.every(
        (id) => typeof id === "string" && /^\d+$/.test(id),
      );
    })
    .map((pair) => ({
      id: pair.id,
      sourceCityId: pair.sourceCityId,
      targetCityIds: [...new Set(pair.targetCityIds)].slice(0, 8),
    }))
    .slice(0, 20);
}

export function cleanClockPreferences(value: unknown): ClockPreferences {
  const defaults = createDefaultClockPreferences();
  if (!isRecord(value) || value.version !== 1) return defaults;
  const cityIds = cleanCityIds(value.cityIds) ?? defaults.cityIds;
  const referenceCityId =
    typeof value.referenceCityId === "string" &&
    cityIds.includes(value.referenceCityId)
      ? value.referenceCityId
      : cityIds[0] ?? defaults.referenceCityId;
  return {
    version: 1,
    cityIds,
    referenceCityId,
    clockMode: value.clockMode === "analog" ? "analog" : "digital",
    hour12: typeof value.hour12 === "boolean" ? value.hour12 : defaults.hour12,
    showSeconds:
      typeof value.showSeconds === "boolean"
        ? value.showSeconds
        : defaults.showSeconds,
    useBurmeseNumerals:
      typeof value.useBurmeseNumerals === "boolean"
        ? value.useBurmeseNumerals
        : defaults.useBurmeseNumerals,
    timezonePairs: cleanTimezonePairs(value.timezonePairs),
  };
}

