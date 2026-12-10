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
import { AccessibilityInfo } from "react-native";
import { useReducedMotion } from "react-native-reanimated";
import {
  loadHapticsEnabled,
  saveHapticsEnabled,
} from "@/services/interactionPreferencesStore";
import {
  DEFAULT_MOTION_PREFERENCES,
  loadMotionPreferences,
  saveMotionPreferences,
  type MotionPreferences,
} from "@/services/motionPreferencesStore";

type InteractionPreferencesContextValue = {
  hapticsEnabled: boolean;
  hapticsReady: boolean;
  reducedMotion: boolean;
  motionPreferences: MotionPreferences;
  motionPreferencesReady: boolean;
  setHapticsEnabled: (enabled: boolean) => Promise<void>;
  setMotionPreferences: (preferences: MotionPreferences) => Promise<void>;
};

const InteractionPreferencesContext =
  createContext<InteractionPreferencesContextValue | null>(null);

export function InteractionPreferencesProvider({
  children,
}: PropsWithChildren) {
  const initialReducedMotion = useReducedMotion();
  const [hapticsEnabled, setHapticsEnabledState] = useState(true);
  const [hapticsReady, setHapticsReady] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(initialReducedMotion);
  const [motionPreferences, setMotionPreferencesState] = useState(
    DEFAULT_MOTION_PREFERENCES,
  );
  const [motionPreferencesReady, setMotionPreferencesReady] = useState(false);
  const hapticsRef = useRef(true);
  const writeVersion = useRef(0);
  const persistedMotionPreferencesRef = useRef(motionPreferences);
  const motionWriteVersion = useRef(0);
  const motionWriteQueue = useRef(Promise.resolve());

  useEffect(() => {
    let active = true;
    void loadHapticsEnabled()
      .then((enabled) => {
        if (!active) return;
        hapticsRef.current = enabled;
        setHapticsEnabledState(enabled);
      })
      .catch((error: unknown) => {
        console.error("Could not load haptic feedback preference:", error);
      })
      .finally(() => {
        if (active) setHapticsReady(true);
      });

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    void loadMotionPreferences()
      .then((preferences) => {
        if (!active) return;
        persistedMotionPreferencesRef.current = preferences;
        setMotionPreferencesState(preferences);
      })
      .catch((error: unknown) => {
        console.error("Could not load motion preferences:", error);
      })
      .finally(() => {
        if (active) setMotionPreferencesReady(true);
      });

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    void AccessibilityInfo.isReduceMotionEnabled()
      .then((enabled) => {
        if (active) setReducedMotion(enabled);
      })
      .catch((error: unknown) => {
        console.error("Could not read reduced-motion preference:", error);
      });
    const subscription = AccessibilityInfo.addEventListener(
      "reduceMotionChanged",
      setReducedMotion,
    );
    return () => {
      active = false;
      subscription.remove();
    };
  }, []);

  const setHapticsEnabled = useCallback(async (enabled: boolean) => {
    const previous = hapticsRef.current;
    const version = ++writeVersion.current;
    hapticsRef.current = enabled;
    setHapticsEnabledState(enabled);
    try {
      await saveHapticsEnabled(enabled);
    } catch (error) {
      if (writeVersion.current === version) {
        hapticsRef.current = previous;
        setHapticsEnabledState(previous);
      }
      throw error;
    }
  }, []);

  const setMotionPreferences = useCallback(
    async (preferences: MotionPreferences) => {
      const version = ++motionWriteVersion.current;
      setMotionPreferencesState(preferences);
      const write = motionWriteQueue.current.then(() =>
        saveMotionPreferences(preferences),
      );
      motionWriteQueue.current = write.catch(() => undefined);
      try {
        await write;
        persistedMotionPreferencesRef.current = preferences;
      } catch (error) {
        if (motionWriteVersion.current === version) {
          setMotionPreferencesState(persistedMotionPreferencesRef.current);
        }
        throw error;
      }
    },
    [],
  );

  const value = useMemo(
    () => ({
      hapticsEnabled,
      hapticsReady,
      reducedMotion,
      motionPreferences,
      motionPreferencesReady,
      setHapticsEnabled,
      setMotionPreferences,
    }),
    [
      hapticsEnabled,
      hapticsReady,
      reducedMotion,
      motionPreferences,
      motionPreferencesReady,
      setHapticsEnabled,
      setMotionPreferences,
    ],
  );

  return (
    <InteractionPreferencesContext.Provider value={value}>
      {children}
    </InteractionPreferencesContext.Provider>
  );
}

export function useInteractionPreferences() {
  const value = useContext(InteractionPreferencesContext);
  if (!value) {
    throw new Error(
      "useInteractionPreferences must be used within InteractionPreferencesProvider",
    );
  }
  return value;
}
