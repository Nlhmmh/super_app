import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type PropsWithChildren,
} from "react";
import {
  createDefaultPreferences,
  loadFeaturePreferences,
  recordRecentUsage,
  saveFeaturePreferences,
  toggleFavourite,
  type DashboardSection,
  type FeaturePreferences,
  type RecentFeature,
} from "@/features/featurePreferences";

type FeaturePreferencesContextValue = {
  preferences: FeaturePreferences;
  loaded: boolean;
  favouriteIds: string[];
  recent: RecentFeature[];
  toggleFeatureFavourite: (featureId: string) => void;
  reorderFavourites: (featureIds: string[]) => void;
  recordFeatureUsage: (featureId: string) => void;
  removeRecent: (featureId: string) => void;
  clearRecent: () => void;
  addSearchHistory: (query: string) => void;
  clearSearchHistory: () => void;
  setDashboard: (sections: DashboardSection[]) => void;
  resetDashboard: () => void;
};

const FeaturePreferencesContext = createContext<FeaturePreferencesContextValue | null>(null);

export function FeaturePreferencesProvider({ children }: PropsWithChildren) {
  const [preferences, setPreferences] = useState(createDefaultPreferences);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    let cancelled = false;
    void loadFeaturePreferences().then((stored) => {
      if (!cancelled) {
        setPreferences(stored);
        setLoaded(true);
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!loaded) return;
    void saveFeaturePreferences(preferences).catch((error) =>
      console.error("Failed to save feature preferences:", error),
    );
  }, [loaded, preferences]);

  const update = useCallback((updater: (current: FeaturePreferences) => FeaturePreferences) => {
    setPreferences((current) => updater(current));
  }, []);

  const toggleFeatureFavourite = useCallback(
    (featureId: string) =>
      update((current) => ({
        ...current,
        favouriteIds: toggleFavourite(current.favouriteIds, featureId),
      })),
    [update],
  );

  const reorderFavourites = useCallback(
    (featureIds: string[]) =>
      update((current) => ({
        ...current,
        favouriteIds: featureIds.filter((id) => current.favouriteIds.includes(id)),
      })),
    [update],
  );

  const recordFeatureUsage = useCallback(
    (featureId: string) =>
      update((current) => ({
        ...current,
        recent: recordRecentUsage(current.recent, featureId),
      })),
    [update],
  );

  const removeRecent = useCallback(
    (featureId: string) =>
      update((current) => ({
        ...current,
        recent: current.recent.filter((entry) => entry.featureId !== featureId),
      })),
    [update],
  );

  const clearRecent = useCallback(
    () => update((current) => ({ ...current, recent: [] })),
    [update],
  );

  const addSearchHistory = useCallback(
    (query: string) =>
      update((current) => {
        const normalized = query.trim();
        if (!normalized) return current;
        return {
          ...current,
          searchHistory: [
            normalized,
            ...current.searchHistory.filter((item) => item !== normalized),
          ].slice(0, 10),
        };
      }),
    [update],
  );

  const clearSearchHistory = useCallback(
    () => update((current) => ({ ...current, searchHistory: [] })),
    [update],
  );

  const setDashboard = useCallback(
    (dashboard: DashboardSection[]) =>
      update((current) => ({ ...current, dashboard })),
    [update],
  );

  const resetDashboard = useCallback(
    () =>
      update((current) => ({
        ...current,
        dashboard: createDefaultPreferences().dashboard,
      })),
    [update],
  );

  const value = useMemo(
    () => ({
      preferences,
      loaded,
      favouriteIds: preferences.favouriteIds,
      recent: preferences.recent,
      toggleFeatureFavourite,
      reorderFavourites,
      recordFeatureUsage,
      removeRecent,
      clearRecent,
      addSearchHistory,
      clearSearchHistory,
      setDashboard,
      resetDashboard,
    }),
    [
      preferences,
      loaded,
      toggleFeatureFavourite,
      reorderFavourites,
      recordFeatureUsage,
      removeRecent,
      clearRecent,
      addSearchHistory,
      clearSearchHistory,
      setDashboard,
      resetDashboard,
    ],
  );

  return (
    <FeaturePreferencesContext.Provider value={value}>
      {children}
    </FeaturePreferencesContext.Provider>
  );
}

export function useFeaturePreferences() {
  const value = useContext(FeaturePreferencesContext);
  if (!value) throw new Error("useFeaturePreferences must be used within FeaturePreferencesProvider");
  return value;
}
