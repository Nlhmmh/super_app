import { createFeaturePreferencesStore } from "@/services/featurePreferencesStore";
import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PropsWithChildren,
} from "react";
import {
  createDefaultPreferences,
  updateFeaturePreferences,
  type FeaturePreferenceAction,
  type DashboardSection,
  type FeaturePreferences,
  type RecentFeature,
} from "@/features/featurePreferences";

const featurePreferencesStore = createFeaturePreferencesStore(AsyncStorage);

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

const FeaturePreferencesContext =
  createContext<FeaturePreferencesContextValue | null>(null);

export function FeaturePreferencesProvider({ children }: PropsWithChildren) {
  const [preferences, setPreferences] = useState(createDefaultPreferences);
  const [loaded, setLoaded] = useState(false);
  const pending = useRef<FeaturePreferenceAction[]>([]);
  const currentPreferences = useRef<FeaturePreferences | null>(null);
  const publish = useCallback((next: FeaturePreferences) => {
    currentPreferences.current = next;
    setPreferences(next);
    void featurePreferencesStore
      .save(next)
      .catch((error: unknown) =>
        console.error("Failed to save feature preferences:", error),
      );
  }, []);

  useEffect(() => {
    let cancelled = false;
    void featurePreferencesStore.load().then((stored) => {
      if (cancelled) return;
      const initial = pending.current.reduce(updateFeaturePreferences, stored);
      pending.current = [];
      publish(initial);
      setLoaded(true);
    });
    return () => {
      cancelled = true;
    };
  }, [publish]);

  const dispatch = useCallback(
    (action: FeaturePreferenceAction) => {
      const current = currentPreferences.current;
      if (!current) {
        pending.current.push(action);
        return;
      }
      const next = updateFeaturePreferences(current, action);
      if (next !== current) publish(next);
    },
    [publish],
  );

  const actions = useMemo(
    () => ({
      toggleFeatureFavourite: (featureId: string) =>
        dispatch({ type: "toggle-favourite", featureId }),
      reorderFavourites: (featureIds: string[]) =>
        dispatch({ type: "reorder-favourites", featureIds }),
      recordFeatureUsage: (featureId: string) =>
        dispatch({ type: "record-usage", featureId, at: Date.now() }),
      removeRecent: (featureId: string) =>
        dispatch({ type: "remove-recent", featureId }),
      clearRecent: () => dispatch({ type: "clear-recent" }),
      addSearchHistory: (query: string) =>
        dispatch({ type: "add-search", query }),
      clearSearchHistory: () => dispatch({ type: "clear-search" }),
      setDashboard: (dashboard: DashboardSection[]) =>
        dispatch({ type: "set-dashboard", dashboard }),
      resetDashboard: () => dispatch({ type: "reset-dashboard" }),
    }),
    [dispatch],
  );

  const value = useMemo(
    () => ({
      preferences,
      loaded,
      favouriteIds: preferences.favouriteIds,
      recent: preferences.recent,
      ...actions,
    }),
    [actions, loaded, preferences],
  );

  return (
    <FeaturePreferencesContext.Provider value={value}>
      {children}
    </FeaturePreferencesContext.Provider>
  );
}

export function useFeaturePreferences() {
  const value = useContext(FeaturePreferencesContext);
  if (!value)
    throw new Error(
      "useFeaturePreferences must be used within FeaturePreferencesProvider",
    );
  return value;
}
