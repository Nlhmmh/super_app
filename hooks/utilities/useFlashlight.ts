import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Battery from "expo-battery";
import { useCameraPermissions } from "expo-camera";
import * as Haptics from "expo-haptics";
import { activateKeepAwakeAsync, deactivateKeepAwake } from "expo-keep-awake";
import { useFocusEffect } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { AppState } from "react-native";
import {
  createFlashlightStartGate,
  createSosPattern,
  getAutoOffDeadline,
  remainingTimeSeconds,
} from "@/services/flashlight";

const STORAGE_KEY = "flashlight.preferences.v1";
const KEEP_AWAKE_TAG = "device-utilities-flashlight";
export const DURATION_OPTIONS = [30, 60, 300, 600, 900, 1800] as const;
export const BATTERY_THRESHOLDS = [0, 5, 10, 15, 20] as const;

type Preferences = {
  durationSeconds: number;
  lowBatteryThreshold: number;
  keepAwake: boolean;
  haptics: boolean;
};

const DEFAULT_PREFERENCES: Preferences = {
  durationSeconds: 300,
  lowBatteryThreshold: 0,
  keepAwake: true,
  haptics: true,
};

function isPreferences(value: unknown): value is Preferences {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Partial<Preferences>;
  return (
    Number.isInteger(candidate.durationSeconds) &&
    (candidate.durationSeconds ?? 0) > 0 &&
    (candidate.durationSeconds ?? 0) <= 180 * 60 &&
    BATTERY_THRESHOLDS.includes(
      candidate.lowBatteryThreshold as (typeof BATTERY_THRESHOLDS)[number],
    ) &&
    typeof candidate.keepAwake === "boolean" &&
    typeof candidate.haptics === "boolean"
  );
}

export function useFlashlight() {
  const { t } = useTranslation();
  const [permission, requestCameraPermission] = useCameraPermissions();
  const [preferences, setPreferences] = useState(DEFAULT_PREFERENCES);
  const [customMinutes, setCustomMinutes] = useState("5");
  const [active, setActive] = useState(false);
  const [cameraSessionId, setCameraSessionId] = useState<number | null>(null);
  const [cameraTorchEnabled, setCameraTorchEnabled] = useState(false);
  const [remainingSeconds, setRemainingSeconds] = useState(0);
  const [loading, setLoading] = useState(true);
  const [preferencesLoaded, setPreferencesLoaded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [sosActive, setSosActive] = useState(false);
  const deadlineRef = useRef<number | null>(null);
  const focusedRef = useRef(false);
  const enabledRef = useRef(false);
  const busyRef = useRef(false);
  const sosRef = useRef(false);
  const cameraReadyRef = useRef(false);
  const pendingStartRef = useRef<{ sos: boolean; attempt: number } | null>(
    null,
  );
  const [startGate] = useState(createFlashlightStartGate);
  const cameraMountTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(
    null,
  );
  const preferencesRef = useRef(preferences);
  preferencesRef.current = preferences;

  const updatePreferences = useCallback((updates: Partial<Preferences>) => {
    setPreferences((current) => ({ ...current, ...updates }));
  }, []);

  useEffect(() => {
    let activeRequest = true;
    void (async () => {
      try {
        const stored = await AsyncStorage.getItem(STORAGE_KEY);
        if (!activeRequest) return;
        if (stored) {
          const parsed: unknown = JSON.parse(stored);
          if (isPreferences(parsed)) {
            setPreferences(parsed);
            setCustomMinutes(
              String(Math.max(1, Math.ceil(parsed.durationSeconds / 60))),
            );
          }
        }
      } catch (loadError) {
        console.error("Failed to load flashlight settings:", loadError);
        if (activeRequest) setError(t("utilities.flashlight.load-error"));
      } finally {
        if (activeRequest) {
          setLoading(false);
          setPreferencesLoaded(true);
        }
      }
    })();
    return () => {
      activeRequest = false;
    };
  }, [t]);

  useEffect(() => {
    if (!preferencesLoaded) return;
    void AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(preferences)).catch(
      (saveError) => {
        console.error("Failed to save flashlight settings:", saveError);
        setError(t("utilities.flashlight.save-error"));
      },
    );
  }, [preferences, preferencesLoaded, t]);

  const stop = useCallback(() => {
    startGate.invalidate();
    pendingStartRef.current = null;
    deadlineRef.current = null;
    enabledRef.current = false;
    sosRef.current = false;
    cameraReadyRef.current = false;
    if (cameraMountTimeoutRef.current) {
      clearTimeout(cameraMountTimeoutRef.current);
      cameraMountTimeoutRef.current = null;
    }
    setRemainingSeconds(0);
    setActive(false);
    setSosActive(false);
    setCameraTorchEnabled(false);
    setCameraSessionId(null);
    busyRef.current = false;
    setBusy(false);
  }, [startGate]);

  useFocusEffect(
    useCallback(() => {
      focusedRef.current = true;
      const subscription = AppState.addEventListener("change", (nextState) => {
        if (nextState !== "active") stop();
      });
      return () => {
        focusedRef.current = false;
        subscription.remove();
        stop();
      };
    }, [stop]),
  );

  const handleCameraReady = useCallback(
    (attempt: number) => {
      if (!startGate.isCurrent(attempt)) return;
      cameraReadyRef.current = true;
      if (cameraMountTimeoutRef.current) {
        clearTimeout(cameraMountTimeoutRef.current);
        cameraMountTimeoutRef.current = null;
      }
      const pendingStart = pendingStartRef.current;
      if (pendingStart?.attempt !== attempt) return;
      pendingStartRef.current = null;
      if (!focusedRef.current || AppState.currentState !== "active") {
        stop();
        return;
      }

      enabledRef.current = true;
      setCameraTorchEnabled(true);
      setActive(true);
      setBusy(false);
      busyRef.current = false;
      deadlineRef.current = getAutoOffDeadline(
        preferencesRef.current.durationSeconds,
      );
      setRemainingSeconds(preferencesRef.current.durationSeconds);
      if (preferencesRef.current.haptics) {
        void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(
          (hapticError) =>
            console.error(
              "Failed to provide flashlight haptic feedback:",
              hapticError,
            ),
        );
      }
      if (pendingStart.sos) {
        sosRef.current = true;
        setSosActive(true);
      }
    },
    [startGate, stop],
  );

  const handleCameraError = useCallback(
    (attempt: number, event: { message: string }) => {
      if (!startGate.isCurrent(attempt)) return;
      console.error(
        "Expo Camera could not start the flashlight camera session:",
        event.message,
      );
      pendingStartRef.current = null;
      setError(t("utilities.flashlight.camera-error"));
      stop();
    },
    [startGate, stop, t],
  );

  useEffect(() => {
    if ((!active && !sosActive) || !preferences.keepAwake) return;
    let cancelled = false;
    void activateKeepAwakeAsync(KEEP_AWAKE_TAG)
      .then(() => {
        if (cancelled || (!enabledRef.current && !sosRef.current)) {
          return deactivateKeepAwake(KEEP_AWAKE_TAG);
        }
      })
      .catch((awakeError) => {
        console.error("Failed to keep the screen awake:", awakeError);
        setError(t("utilities.flashlight.keep-awake-error"));
      });
    return () => {
      cancelled = true;
      void deactivateKeepAwake(KEEP_AWAKE_TAG).catch((awakeError) => {
        console.error("Failed to release keep-awake mode:", awakeError);
      });
    };
  }, [active, preferences.keepAwake, sosActive, t]);

  useEffect(() => {
    if (!active && !sosActive) return;
    const updateCountdown = () => {
      const deadline = deadlineRef.current;
      if (deadline === null) return;
      const seconds = remainingTimeSeconds(deadline);
      setRemainingSeconds(seconds);
      if (seconds === 0) {
        deadlineRef.current = null;
        stop();
      }
    };
    updateCountdown();
    const interval = setInterval(updateCountdown, 500);
    return () => clearInterval(interval);
  }, [active, sosActive, stop]);

  useEffect(() => {
    if ((!active && !sosActive) || preferences.lowBatteryThreshold === 0)
      return;
    let cancelled = false;
    const checkBattery = async () => {
      try {
        const level = await Battery.getBatteryLevelAsync();
        if (
          !cancelled &&
          level >= 0 &&
          level * 100 <= preferencesRef.current.lowBatteryThreshold
        ) {
          setError(t("utilities.flashlight.low-battery-stopped"));
          stop();
        }
      } catch (batteryError) {
        console.error(
          "Failed to check battery level for flashlight:",
          batteryError,
        );
      }
    };
    void checkBattery();
    const interval = setInterval(() => void checkBattery(), 15_000);
    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, [active, preferences.lowBatteryThreshold, sosActive, stop, t]);

  useEffect(() => {
    if (!sosActive || !cameraReadyRef.current) return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const pattern = createSosPattern();
    let index = 0;
    const pulse = () => {
      if (cancelled || !sosRef.current) return;
      if (!focusedRef.current || AppState.currentState !== "active") {
        stop();
        return;
      }
      const current = pattern[index];
      enabledRef.current = current.on;
      setCameraTorchEnabled(current.on);
      index = (index + 1) % pattern.length;
      timer = setTimeout(pulse, current.durationMs);
    };
    pulse();
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [sosActive, stop]);

  const start = useCallback(
    async (sos = false) => {
      if (
        busyRef.current ||
        enabledRef.current ||
        sosRef.current ||
        !focusedRef.current
      )
        return;
      const attempt = startGate.begin();
      busyRef.current = true;
      setBusy(true);
      setError("");
      try {
        const permissionResponse = await requestCameraPermission();
        if (!startGate.isCurrent(attempt) || !focusedRef.current) return;
        if (!permissionResponse.granted) {
          setError(t("utilities.flashlight.permission-denied"));
          return;
        }
        if (
          !startGate.isCurrent(attempt) ||
          !focusedRef.current ||
          AppState.currentState !== "active"
        )
          return;
        if (preferencesRef.current.lowBatteryThreshold > 0) {
          const level = await Battery.getBatteryLevelAsync();
          if (!startGate.isCurrent(attempt)) return;
          if (
            level >= 0 &&
            level * 100 <= preferencesRef.current.lowBatteryThreshold
          ) {
            setError(t("utilities.flashlight.low-battery"));
            return;
          }
        }
        if (
          !startGate.isCurrent(attempt) ||
          !focusedRef.current ||
          AppState.currentState !== "active"
        )
          return;
        pendingStartRef.current = { sos, attempt };
        cameraReadyRef.current = false;
        setCameraSessionId(attempt);
        cameraMountTimeoutRef.current = setTimeout(() => {
          if (
            pendingStartRef.current?.attempt === attempt &&
            startGate.isCurrent(attempt)
          ) {
            handleCameraError(attempt, {
              message: "Camera initialization timed out.",
            });
          }
        }, 10_000);
      } catch (startError) {
        console.error("Failed to start flashlight camera session:", startError);
        if (startGate.isCurrent(attempt))
          setError(t("utilities.flashlight.start-error"));
      } finally {
        if (startGate.isCurrent(attempt) && pendingStartRef.current === null) {
          busyRef.current = false;
          setBusy(false);
        }
      }
    },
    [handleCameraError, requestCameraPermission, startGate, t],
  );

  const flashlightActive = active || sosActive;

  const toggle = () => {
    if (preferences.haptics) {
      void Haptics.selectionAsync().catch((hapticError) =>
        console.error(
          "Failed to provide flashlight haptic feedback:",
          hapticError,
        ),
      );
    }
    if (flashlightActive || pendingStartRef.current) stop();
    else void start();
  };

  const selectDuration = (seconds: number) => {
    updatePreferences({ durationSeconds: seconds });
    setCustomMinutes(String(Math.ceil(seconds / 60)));
  };

  const saveCustomDuration = () => {
    const minutes = Number(customMinutes);
    if (!Number.isInteger(minutes) || minutes < 1 || minutes > 180) {
      setError(t("utilities.flashlight.invalid-duration"));
      return;
    }
    updatePreferences({ durationSeconds: minutes * 60 });
    setError("");
  };

  return {
    active,
    busy,
    cameraSessionId,
    cameraTorchEnabled,
    customMinutes,
    error,
    flashlightActive,
    handleCameraError,
    handleCameraReady,
    loading,
    permission,
    preferences,
    remainingSeconds,
    saveCustomDuration,
    selectDuration,
    setCustomMinutes,
    sosActive,
    start,
    toggle,
    updatePreferences,
  };
}
