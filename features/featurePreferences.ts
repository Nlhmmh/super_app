import { FEATURE_MAP } from "./featureRegistry.ts";

export type DashboardSectionId =
  "profile" | "search" | "favourites" | "recent" | "modules" | "useful-links";

export type DashboardSection = {
  id: DashboardSectionId;
  visible: boolean;
};

export type RecentFeature = {
  featureId: string;
  lastUsedAt: number;
  accessCount: number;
};

export type FeaturePreferences = {
  version: 1;
  favouriteIds: string[];
  recent: RecentFeature[];
  searchHistory: string[];
  dashboard: DashboardSection[];
};

export const PREFERENCES_KEY = "super_app_feature_preferences_v1";
export const DEFAULT_MAX_RECENT = 12;

export const DEFAULT_DASHBOARD: DashboardSection[] = [
  { id: "profile", visible: true },
  { id: "search", visible: true },
  { id: "favourites", visible: true },
  { id: "recent", visible: true },
  { id: "modules", visible: true },
  { id: "useful-links", visible: true },
];

export function createDefaultPreferences(): FeaturePreferences {
  return {
    version: 1,
    favouriteIds: [],
    recent: [],
    searchHistory: [],
    dashboard: DEFAULT_DASHBOARD.map((section) => ({ ...section })),
  };
}

export function cleanPreferences(raw: unknown): FeaturePreferences {
  const defaults = createDefaultPreferences();
  if (!raw || typeof raw !== "object") return defaults;
  const value = raw as Partial<FeaturePreferences>;
  const favouriteIds = Array.isArray(value.favouriteIds)
    ? value.favouriteIds.filter(
        (id): id is string =>
          typeof id === "string" &&
          FEATURE_MAP.has(id) &&
          FEATURE_MAP.get(id)?.favouriteEligible === true,
      )
    : [];
  const recent = Array.isArray(value.recent)
    ? value.recent
        .filter(
          (entry): entry is RecentFeature =>
            !!entry &&
            typeof entry.featureId === "string" &&
            FEATURE_MAP.has(entry.featureId) &&
            FEATURE_MAP.get(entry.featureId)?.recentEligible === true &&
            typeof entry.lastUsedAt === "number" &&
            typeof entry.accessCount === "number",
        )
        .slice(0, DEFAULT_MAX_RECENT)
    : [];
  const searchHistory = Array.isArray(value.searchHistory)
    ? value.searchHistory
        .filter(
          (item): item is string =>
            typeof item === "string" && item.trim().length > 0,
        )
        .slice(0, 10)
    : [];
  const ids = new Set(DEFAULT_DASHBOARD.map((section) => section.id));
  const suppliedDashboard = Array.isArray(value.dashboard)
    ? value.dashboard.filter(
        (section): section is DashboardSection =>
          !!section &&
          typeof section.id === "string" &&
          ids.has(section.id) &&
          typeof section.visible === "boolean",
      )
    : [];
  const dashboard = DEFAULT_DASHBOARD.map((fallback) => {
    const supplied = suppliedDashboard.find(
      (section) => section.id === fallback.id,
    );
    return supplied ? { ...supplied } : { ...fallback };
  }).sort((a, b) => {
    const ai = suppliedDashboard.findIndex((section) => section.id === a.id);
    const bi = suppliedDashboard.findIndex((section) => section.id === b.id);
    return (ai < 0 ? 99 : ai) - (bi < 0 ? 99 : bi);
  });
  const known = new Set(dashboard.map((section) => section.id));
  for (const section of suppliedDashboard) {
    if (!known.has(section.id)) dashboard.push({ ...section });
  }
  return {
    ...defaults,
    favouriteIds: [...new Set(favouriteIds)],
    recent,
    searchHistory,
    dashboard,
  };
}

export function toggleFavourite(ids: string[], featureId: string): string[] {
  return ids.includes(featureId)
    ? ids.filter((id) => id !== featureId)
    : [...ids, featureId];
}

export function recordRecentUsage(
  recent: RecentFeature[],
  featureId: string,
  now = Date.now(),
  maximum = DEFAULT_MAX_RECENT,
): RecentFeature[] {
  const existing = recent.find((entry) => entry.featureId === featureId);
  const nextEntry: RecentFeature = {
    featureId,
    lastUsedAt: now,
    accessCount: (existing?.accessCount ?? 0) + 1,
  };
  return [nextEntry, ...recent.filter((entry) => entry.featureId !== featureId)]
    .sort((a, b) => b.lastUsedAt - a.lastUsedAt)
    .slice(0, maximum);
}

export type FeaturePreferenceAction =
  | { type: "toggle-favourite" | "remove-recent"; featureId: string }
  | { type: "reorder-favourites"; featureIds: string[] }
  | { type: "record-usage"; featureId: string; at: number }
  | { type: "add-search"; query: string }
  | { type: "set-dashboard"; dashboard: DashboardSection[] }
  | { type: "clear-recent" | "clear-search" | "reset-dashboard" };

export function updateFeaturePreferences(
  current: FeaturePreferences,
  action: FeaturePreferenceAction,
): FeaturePreferences {
  switch (action.type) {
    case "toggle-favourite":
      return {
        ...current,
        favouriteIds: toggleFavourite(current.favouriteIds, action.featureId),
      };
    case "reorder-favourites": {
      const order = new Set(
        action.featureIds.filter((id) => current.favouriteIds.includes(id)),
      );
      for (const id of current.favouriteIds) order.add(id);
      return { ...current, favouriteIds: [...order] };
    }
    case "record-usage":
      return {
        ...current,
        recent: recordRecentUsage(current.recent, action.featureId, action.at),
      };
    case "remove-recent":
      return {
        ...current,
        recent: current.recent.filter(
          (entry) => entry.featureId !== action.featureId,
        ),
      };
    case "clear-recent":
      return { ...current, recent: [] };
    case "add-search": {
      const query = action.query.trim();
      if (!query) return current;
      return {
        ...current,
        searchHistory: [
          query,
          ...current.searchHistory.filter((item) => item !== query),
        ].slice(0, 10),
      };
    }
    case "clear-search":
      return { ...current, searchHistory: [] };
    case "set-dashboard":
      return {
        ...current,
        dashboard: action.dashboard.map((section) => ({ ...section })),
      };
    case "reset-dashboard":
      return { ...current, dashboard: createDefaultPreferences().dashboard };
  }
}
