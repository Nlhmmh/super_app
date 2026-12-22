import { FEATURE_MAP } from "./featureRegistry.ts";

export type DashboardSectionId =
  | "profile"
  | "search"
  | "featured"
  | "discover"
  | "favourites"
  | "utilities"
  | "recent"
  | "useful-links";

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
  /** 2: entertainment-first Home sections (legacy "modules" migrated). */
  version: 2;
  favouriteIds: string[];
  recent: RecentFeature[];
  searchHistory: string[];
  dashboard: DashboardSection[];
};

export const PREFERENCES_KEY = "super_app_feature_preferences_v1";
export const DEFAULT_MAX_RECENT = 12;

/**
 * Entertainment-first Home. "featured" renders Music Player then Media Tools
 * as one section so their priority cannot be inverted by reordering.
 */
export const DEFAULT_DASHBOARD: DashboardSection[] = [
  { id: "profile", visible: true },
  { id: "search", visible: true },
  { id: "featured", visible: true },
  { id: "discover", visible: true },
  { id: "favourites", visible: true },
  { id: "utilities", visible: true },
  { id: "recent", visible: true },
  { id: "useful-links", visible: true },
];

/** Version 1 default order, used to detect untouched legacy layouts. */
const LEGACY_DEFAULT_ORDER = [
  "profile",
  "search",
  "favourites",
  "recent",
  "modules",
  "useful-links",
] as const;
const LEGACY_MODULES_ID = "modules";

type StoredSection = { id: string; visible: boolean };

const isStoredSection = (section: unknown): section is StoredSection =>
  !!section &&
  typeof section === "object" &&
  typeof (section as StoredSection).id === "string" &&
  typeof (section as StoredSection).visible === "boolean";

/**
 * Migrates a version 1 dashboard. An untouched legacy default becomes the new
 * default. A customized layout keeps its order and visibility; the obsolete
 * "modules" section is replaced in place by featured → discover → utilities
 * (all taking its visibility), so module shortcuts stay where the user put
 * them.
 */
export function migrateLegacyDashboard(
  supplied: readonly StoredSection[],
): StoredSection[] {
  const untouched =
    supplied.length === LEGACY_DEFAULT_ORDER.length &&
    supplied.every(
      (section, index) =>
        section.visible && section.id === LEGACY_DEFAULT_ORDER[index],
    );
  if (untouched) return DEFAULT_DASHBOARD.map((section) => ({ ...section }));
  return supplied.flatMap((section) =>
    section.id === LEGACY_MODULES_ID
      ? (["featured", "discover", "utilities"] as const).map((id) => ({
          id,
          visible: section.visible,
        }))
      : [{ ...section }],
  );
}

export function createDefaultPreferences(): FeaturePreferences {
  return {
    version: 2,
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
  const ids = new Set<string>(DEFAULT_DASHBOARD.map((section) => section.id));
  const storedDashboard: StoredSection[] = Array.isArray(value.dashboard)
    ? (value.dashboard as unknown[]).filter(isStoredSection)
    : [];
  // Anything older than version 2 (including unversioned data) is migrated.
  const migratedDashboard =
    (value as { version?: unknown }).version === 2
      ? storedDashboard
      : migrateLegacyDashboard(storedDashboard);
  const seen = new Set<string>();
  const suppliedDashboard = migratedDashboard.filter(
    (section): section is DashboardSection => {
      if (!ids.has(section.id) || seen.has(section.id)) return false;
      seen.add(section.id);
      return true;
    },
  );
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
