import { useFocusEffect } from "expo-router";
import * as Brightness from "expo-brightness";
import { activateKeepAwakeAsync, deactivateKeepAwake } from "expo-keep-awake";
import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { AppState } from "react-native";

import { createScreenLightBrightness } from "@/services/screenLightBrightness";

const KEEP_AWAKE_TAG = "device-utilities-screen-light";
export const MIN_BRIGHTNESS = 0.1;
export const DURATION_OPTIONS = [5, 15, 30] as const;

const brightnessSession = createScreenLightBrightness({
  read: Brightness.getBrightnessAsync,
  write: Brightness.setBrightnessAsync,
});

export function useScreenLight() {
  const { t } = useTranslation();
  const [available, setAvailable] = useState<boolean | null>(null);
  const [brightness, setBrightness] = useState(1);
  const [durationMinutes, setDurationMinutes] =
    useState<(typeof DURATION_OPTIONS)[number]>(15);
  const [keepAwake, setKeepAwake] = useState(true);
  const [active, setActive] = useState(false);
  const [remainingSeconds, setRemainingSeconds] = useState(0);
  const [loading, setLoading] = useState(true);
  const [starting, setStarting] = useState(false);
  const [stopping, setStopping] = useState(false);
  const [error, setError] = useState("");
  const endTimeRef = useRef<number | null>(null);
  const activeRef = useRef(false);
  const startingRef = useRef(false);
  const stoppingRef = useRef(false);
  const focusedRef = useRef(false);
  const keepAwakeRef = useRef(keepAwake);
  keepAwakeRef.current = keepAwake;

  useEffect(() => {
    let activeRequest = true;
    void (async () => {
      try {
        const [isAvailable, currentBrightness] = await Promise.all([
          Brightness.isAvailableAsync(),
          brightnessSession.readCurrent(),
        ]);
        if (!activeRequest) return;
        setAvailable(isAvailable);
        setBrightness(
          Number.isFinite(currentBrightness)
            ? Math.min(1, Math.max(MIN_BRIGHTNESS, currentBrightness))
            : 1,
        );
      } catch (loadError) {
        console.error("Failed to load screen brightness:", loadError);
        if (activeRequest) {
          setAvailable(false);
          setError(t("utilities.screen-light.load-error"));
        }
      } finally {
        if (activeRequest) setLoading(false);
      }
    })();
    return () => {
      activeRequest = false;
    };
  }, [t]);

  const stopLight = useCallback(async () => {
    if (stoppingRef.current) return;
    stoppingRef.current = true;
    setStopping(true);
    activeRef.current = false;
    setActive(false);
    setRemainingSeconds(0);
    endTimeRef.current = null;
    try {
      await brightnessSession.stop();
    } catch (restoreError) {
      console.error("Failed to restore screen brightness:", restoreError);
      setError(t("utilities.screen-light.restore-error"));
    }
    stoppingRef.current = false;
    setStopping(false);
  }, [t]);

  useFocusEffect(
    useCallback(() => {
      focusedRef.current = true;
      const subscription = AppState.addEventListener("change", (state) => {
        if (state !== "active") {
          void stopLight();
        }
      });
      return () => {
        focusedRef.current = false;
        subscription.remove();
        void stopLight();
      };
    }, [stopLight]),
  );

  useEffect(() => {
    if (!active || !keepAwake) return;
    let cancelled = false;
    void activateKeepAwakeAsync(KEEP_AWAKE_TAG)
      .then(() => {
        if (cancelled || !activeRef.current || !keepAwakeRef.current) {
          return deactivateKeepAwake(KEEP_AWAKE_TAG);
        }
      })
      .catch((awakeError) => {
        console.error("Failed to keep the screen awake:", awakeError);
        setError(t("utilities.screen-light.keep-awake-error"));
      });
    return () => {
      cancelled = true;
      void deactivateKeepAwake(KEEP_AWAKE_TAG).catch((awakeError) => {
        console.error("Failed to release keep-awake mode:", awakeError);
      });
    };
  }, [active, keepAwake, t]);

  useEffect(() => {
    if (!active) return;
    const updateCountdown = () => {
      const endTime = endTimeRef.current;
      if (endTime === null) return;
      const remaining = Math.ceil((endTime - Date.now()) / 1000);
      if (remaining <= 0) {
        void stopLight();
      } else {
        setRemainingSeconds(remaining);
      }
    };
    updateCountdown();
    const timer = setInterval(updateCountdown, 1000);
    return () => clearInterval(timer);
  }, [active, stopLight]);

  const startLight = async () => {
    if (
      available !== true ||
      activeRef.current ||
      startingRef.current ||
      stoppingRef.current ||
      AppState.currentState !== "active" ||
      !focusedRef.current
    ) {
      return;
    }
    startingRef.current = true;
    setStarting(true);
    setError("");
    try {
      const activated = await brightnessSession.start(
        brightness,
        () => focusedRef.current && AppState.currentState === "active",
      );
      if (
        !activated ||
        !focusedRef.current ||
        AppState.currentState !== "active"
      ) {
        return;
      }
      const endTime = Date.now() + durationMinutes * 60_000;
      endTimeRef.current = endTime;
      activeRef.current = true;
      setRemainingSeconds(durationMinutes * 60);
      setActive(true);
    } catch (startError) {
      console.error("Failed to start screen light mode:", startError);
      setError(t("utilities.screen-light.start-error"));
    } finally {
      startingRef.current = false;
      setStarting(false);
    }
  };

  const changeBrightness = async (value: number) => {
    setBrightness(value);
    if (!activeRef.current) return;
    try {
      await brightnessSession.change(value);
    } catch (brightnessError) {
      console.error("Failed to change screen brightness:", brightnessError);
      setError(t("utilities.screen-light.change-error"));
    }
  };

  return {
    active,
    available,
    brightness,
    changeBrightness,
    durationMinutes,
    error,
    keepAwake,
    loading,
    remainingSeconds,
    setBrightness,
    setDurationMinutes,
    setKeepAwake,
    starting,
    startLight,
    stopping,
    stopLight,
  };
}
