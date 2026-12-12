import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Notifications from "expo-notifications";
import { AndroidImportance } from "expo-notifications";
import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Alert, Platform } from "react-native";

import { useStepSensor } from "./useStepSensor";
import {
  EMPTY_DATA,
  MAX_HISTORY_DAYS,
  localDateKey,
  validStepData,
  recordStepDelta,
  type StepData,
} from "@/utils/stepCounter";

const STORAGE_KEY = "sensor_step_counter_v1";
const NOTIFICATION_CHANNEL = "step-goal";

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: false,
    shouldSetBadge: false,
  }),
});

let pendingHistoryWrite = Promise.resolve();

export function useStepCounter(active: boolean) {
  const { t } = useTranslation();
  const [stored, setStored] = useState<StepData>(EMPTY_DATA);
  const storedRef = useRef<StepData>(EMPTY_DATA);
  const [loaded, setLoaded] = useState(false);
  const [running, setRunning] = useState(true);
  const [notificationError, setNotificationError] = useState(false);
  const [storageError, setStorageError] = useState(false);
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastSavedAtRef = useRef(0);
  const lastStepAtRef = useRef<number | null>(null);
  const goalNotifiedDateRef = useRef<string | null>(null);
  const isLoadedRef = useRef(false);

  const saveNow = useCallback(() => {
    if (!isLoadedRef.current) return;
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    saveTimerRef.current = null;
    lastSavedAtRef.current = Date.now();
    const snapshot = JSON.stringify(storedRef.current);
    pendingHistoryWrite = pendingHistoryWrite
      .then(() => AsyncStorage.setItem(STORAGE_KEY, snapshot))
      .then(() => setStorageError(false))
      .catch((error: unknown) => {
        console.error("Failed to save step history:", error);
        setStorageError(true);
      });
  }, []);

  const scheduleSave = useCallback(() => {
    if (!isLoadedRef.current || saveTimerRef.current) return;
    const delay = Math.max(0, 10_000 - (Date.now() - lastSavedAtRef.current));
    saveTimerRef.current = setTimeout(saveNow, delay);
  }, [saveNow]);

  const replaceStored = useCallback(
    (next: StepData) => {
      storedRef.current = next;
      setStored(next);
      scheduleSave();
    },
    [scheduleSave],
  );

  useEffect(() => {
    let cancelled = false;
    void pendingHistoryWrite
      .then(() => AsyncStorage.getItem(STORAGE_KEY))
      .then((value) => {
        if (!value || cancelled) return;
        const parsed: unknown = JSON.parse(value);
        const next = validStepData(parsed);
        storedRef.current = next;
        setStored(next);
        const today = localDateKey(new Date());
        if (
          (next.days.find((day) => day.date === today)?.steps ?? 0) >= next.goal
        ) {
          goalNotifiedDateRef.current = today;
        }
      })
      .catch((error) => {
        console.error("Failed to load step history:", error);
        if (!cancelled) setStorageError(true);
      })
      .finally(() => {
        if (!cancelled) {
          isLoadedRef.current = true;
          setLoaded(true);
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(
    () => () => {
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
      if (isLoadedRef.current) {
        void AsyncStorage.setItem(
          STORAGE_KEY,
          JSON.stringify(storedRef.current),
        ).catch((error) =>
          console.error("Failed to save step history on exit:", error),
        );
      }
    },
    [],
  );

  const sendGoalNotification = useCallback(async () => {
    try {
      if (Platform.OS === "android") {
        await Notifications.setNotificationChannelAsync(NOTIFICATION_CHANNEL, {
          name: t("sensor.steps.notification-channel"),
          importance: AndroidImportance.DEFAULT,
        });
      }
      await Notifications.scheduleNotificationAsync({
        content: {
          title: t("sensor.steps.goal-notification-title"),
          body: t("sensor.steps.goal-notification-body", {
            goal: storedRef.current.goal.toLocaleString(),
          }),
          data: { screen: "sensor/steps" },
        },
        trigger: null,
      });
    } catch (error) {
      console.error("Failed to deliver step goal notification:", error);
      setNotificationError(true);
    }
  }, [t]);

  const recordSteps = useCallback(
    (delta: number, timestamp: number) => {
      const next = recordStepDelta(
        storedRef.current,
        delta,
        timestamp,
        lastStepAtRef.current,
      );
      if (!next) return;

      lastStepAtRef.current = timestamp;
      replaceStored(next.data);
      if (
        next.data.notifications &&
        next.goalReached &&
        goalNotifiedDateRef.current !== next.day.date
      ) {
        goalNotifiedDateRef.current = next.day.date;
        void sendGoalNotification();
      }
    },
    [replaceStored, sendGoalNotification],
  );

  const resetStepInterval = useCallback(() => {
    lastStepAtRef.current = null;
  }, []);
  const { permissionDenied, source, status } = useStepSensor({
    active,
    loaded,
    running,
    recordSteps,
    resetStepInterval,
  });

  useEffect(() => {
    if (!active && loaded) saveNow();
  }, [active, loaded, saveNow]);

  const notificationEnabled = stored.notifications;

  const changeGoal = useCallback(
    (goal: number) => {
      replaceStored({
        ...storedRef.current,
        goal: Math.max(1_000, Math.min(50_000, Math.round(goal / 500) * 500)),
      });
    },
    [replaceStored],
  );

  const toggleNotifications = useCallback(async () => {
    setNotificationError(false);
    if (notificationEnabled) {
      replaceStored({ ...storedRef.current, notifications: false });
      return;
    }
    try {
      const current = await Notifications.getPermissionsAsync();
      const permission = current.granted
        ? current
        : await Notifications.requestPermissionsAsync();
      if (!permission.granted) {
        setNotificationError(true);
        return;
      }
      replaceStored({ ...storedRef.current, notifications: true });
    } catch (error) {
      console.error(
        "Failed to request step goal notification permission:",
        error,
      );
      setNotificationError(true);
    }
  }, [notificationEnabled, replaceStored]);

  const resetToday = useCallback(() => {
    const todayDate = localDateKey(new Date());
    lastStepAtRef.current = null;
    goalNotifiedDateRef.current = null;
    replaceStored({
      ...storedRef.current,
      days: [
        { date: todayDate, steps: 0, walkingMs: 0 },
        ...storedRef.current.days.filter((day) => day.date !== todayDate),
      ].slice(0, MAX_HISTORY_DAYS),
    });
  }, [replaceStored]);
  const confirmClearHistory = useCallback(() => {
    Alert.alert(
      t("sensor.steps.clear-history-title"),
      t("sensor.steps.clear-history-message"),
      [
        { text: t("sensor.steps.cancel"), style: "cancel" },
        {
          text: t("sensor.steps.clear-history"),
          style: "destructive",
          onPress: () => {
            goalNotifiedDateRef.current = null;
            replaceStored({ ...storedRef.current, days: [] });
          },
        },
      ],
    );
  }, [replaceStored, t]);

  return {
    stored,
    status,
    source,
    running,
    setRunning,
    permissionDenied,
    notificationError,
    storageError,
    notificationEnabled,
    changeGoal,
    toggleNotifications,
    resetToday,
    confirmClearHistory,
  };
}
