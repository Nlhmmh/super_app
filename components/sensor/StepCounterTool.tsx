import PressedButton from "@/components/PressedButton";
import { TextType, ThemedText } from "@/components/ThemedText";
import { ThemedView } from "@/components/ThemedView";
import {
  SensorActionButton,
  SensorChart,
  SensorMetric,
  SensorModeButton,
  SensorPanel,
  SensorProgress,
  SensorStatus,
} from "@/components/sensor/Phase5SensorUI";
import { useTheme } from "@/theme/ThemeContext";
import AsyncStorage from "@react-native-async-storage/async-storage";
import Slider from "@react-native-community/slider";
import * as Notifications from "expo-notifications";
import { AndroidImportance } from "expo-notifications";
import { Accelerometer, Pedometer } from "expo-sensors";
import type { EventSubscription } from "expo";
import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Alert, Platform, View } from "react-native";

const STORAGE_KEY = "sensor_step_counter_v1";
const MAX_HISTORY_DAYS = 180;
const DEFAULT_GOAL = 10_000;
const STEP_LENGTH_METERS = 0.72;
const CALORIES_PER_STEP = 0.04;
const NOTIFICATION_CHANNEL = "step-goal";

type StepDay = { date: string; steps: number; walkingMs: number };
type StepData = {
  goal: number;
  notifications: boolean;
  days: StepDay[];
};
type MeasurementStatus =
  "checking" | "active" | "paused" | "unavailable" | "error";
type StepSource = "native" | "accelerometer" | null;
type Period = "daily" | "weekly" | "monthly";

const EMPTY_DATA: StepData = {
  goal: DEFAULT_GOAL,
  notifications: false,
  days: [],
};

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: false,
    shouldSetBadge: false,
  }),
});

function localDateKey(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function validStepData(value: unknown): StepData {
  if (!value || typeof value !== "object") return EMPTY_DATA;
  const parsed = value as Record<string, unknown>;
  const days = Array.isArray(parsed.days)
    ? parsed.days
        .filter(
          (item): item is StepDay =>
            Boolean(item) &&
            typeof item === "object" &&
            /^\d{4}-\d{2}-\d{2}$/.test((item as StepDay).date) &&
            Number.isFinite((item as StepDay).steps) &&
            Number.isFinite((item as StepDay).walkingMs),
        )
        .map((item) => ({
          date: item.date,
          steps: Math.max(0, Math.floor(item.steps)),
          walkingMs: Math.max(0, Math.floor(item.walkingMs)),
        }))
        .sort((a, b) => b.date.localeCompare(a.date))
        .slice(0, MAX_HISTORY_DAYS)
    : [];
  return {
    goal:
      typeof parsed.goal === "number" && Number.isFinite(parsed.goal)
        ? Math.max(1_000, Math.min(50_000, Math.round(parsed.goal / 500) * 500))
        : DEFAULT_GOAL,
    notifications:
      typeof parsed.notifications === "boolean" ? parsed.notifications : false,
    days,
  };
}

function formatDuration(milliseconds: number) {
  const minutes = Math.floor(milliseconds / 60_000);
  const hours = Math.floor(minutes / 60);
  return hours > 0
    ? `${hours}h ${String(minutes % 60).padStart(2, "0")}m`
    : `${minutes}m`;
}

function formatPace(distanceMeters: number, walkingMs: number) {
  if (distanceMeters <= 0 || walkingMs < 10_000) return "—";
  const minutesPerKm = walkingMs / 60_000 / (distanceMeters / 1000);
  if (!Number.isFinite(minutesPerKm) || minutesPerKm > 99) return "—";
  const minutes = Math.floor(minutesPerKm);
  const seconds = Math.round((minutesPerKm - minutes) * 60);
  return `${minutes}:${String(seconds).padStart(2, "0")}`;
}

function makeChartValues(records: StepDay[], period: Period, now: Date) {
  const byDate = new Map(records.map((record) => [record.date, record.steps]));
  if (period === "daily") {
    return Array.from({ length: 7 }, (_, index) => {
      const date = new Date(now);
      date.setDate(now.getDate() - (6 - index));
      const key = localDateKey(date);
      return {
        label: date.toLocaleDateString(undefined, { weekday: "short" }),
        value: byDate.get(key) ?? 0,
      };
    });
  }
  if (period === "weekly") {
    return Array.from({ length: 4 }, (_, index) => {
      const daysAgo = (3 - index) * 7;
      const end = new Date(now);
      end.setDate(now.getDate() - daysAgo);
      const start = new Date(end);
      start.setDate(end.getDate() - 6);
      let total = 0;
      for (let day = 0; day < 7; day += 1) {
        const date = new Date(start);
        date.setDate(start.getDate() + day);
        total += byDate.get(localDateKey(date)) ?? 0;
      }
      return {
        label: start.toLocaleDateString(undefined, {
          month: "numeric",
          day: "numeric",
        }),
        value: total,
      };
    });
  }
  return Array.from({ length: 6 }, (_, index) => {
    const date = new Date(now.getFullYear(), now.getMonth() - 5 + index, 1);
    const prefix = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
    const total = records.reduce(
      (sum, record) =>
        sum + (record.date.startsWith(prefix) ? record.steps : 0),
      0,
    );
    return {
      label: date.toLocaleDateString(undefined, { month: "short" }),
      value: total,
    };
  });
}

export default function StepCounterTool({ active }: { active: boolean }) {
  const { t } = useTranslation();
  const { theme } = useTheme();
  const [stored, setStored] = useState<StepData>(EMPTY_DATA);
  const storedRef = useRef<StepData>(EMPTY_DATA);
  const [loaded, setLoaded] = useState(false);
  const [status, setStatus] = useState<MeasurementStatus>("checking");
  const [source, setSource] = useState<StepSource>(null);
  const [running, setRunning] = useState(true);
  const [permissionDenied, setPermissionDenied] = useState(false);
  const [notificationError, setNotificationError] = useState(false);
  const [storageError, setStorageError] = useState(false);
  const [period, setPeriod] = useState<Period>("daily");
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastSavedAtRef = useRef(0);
  const lastNativeCountRef = useRef(0);
  const lastStepAtRef = useRef<number | null>(null);
  const goalNotifiedDateRef = useRef<string | null>(null);
  const permissionAskedRef = useRef(false);
  const isLoadedRef = useRef(false);

  const saveNow = useCallback(() => {
    if (!isLoadedRef.current) return;
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    saveTimerRef.current = null;
    lastSavedAtRef.current = Date.now();
    void AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(storedRef.current))
      .then(() => setStorageError(false))
      .catch((error) => {
        console.error("Failed to save step history:", error);
        setStorageError(true);
      });
  }, []);

  const scheduleSave = useCallback(() => {
    if (!isLoadedRef.current || saveTimerRef.current) return;
    const delay = Math.max(0, 10_000 - (Date.now() - lastSavedAtRef.current));
    saveTimerRef.current = setTimeout(() => {
      saveTimerRef.current = null;
      lastSavedAtRef.current = Date.now();
      void AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(storedRef.current))
        .then(() => setStorageError(false))
        .catch((error) => {
          console.error("Failed to save step history:", error);
          setStorageError(true);
        });
    }, delay);
  }, []);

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
    void AsyncStorage.getItem(STORAGE_KEY)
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
      if (!Number.isFinite(delta) || delta <= 0) return;
      const today = localDateKey(new Date(timestamp));
      const previous = storedRef.current;
      const previousDay = previous.days.find((day) => day.date === today);
      const previousStepAt = lastStepAtRef.current;
      const interval = previousStepAt === null ? 0 : timestamp - previousStepAt;
      const walkingMs =
        interval > 0 && interval <= 5_000 ? Math.min(interval, 5_000) : 0;
      const nextDay: StepDay = {
        date: today,
        steps: (previousDay?.steps ?? 0) + delta,
        walkingMs: (previousDay?.walkingMs ?? 0) + walkingMs,
      };
      lastStepAtRef.current = timestamp;
      const next: StepData = {
        ...previous,
        days: [nextDay, ...previous.days.filter((day) => day.date !== today)]
          .sort((a, b) => b.date.localeCompare(a.date))
          .slice(0, MAX_HISTORY_DAYS),
      };
      replaceStored(next);
      if (
        next.notifications &&
        (previousDay?.steps ?? 0) < next.goal &&
        nextDay.steps >= next.goal &&
        goalNotifiedDateRef.current !== today
      ) {
        goalNotifiedDateRef.current = today;
        void sendGoalNotification();
      }
    },
    [replaceStored, sendGoalNotification],
  );

  useEffect(() => {
    let cancelled = false;
    let subscription: EventSubscription | null = null;
    lastNativeCountRef.current = 0;
    lastStepAtRef.current = null;
    setSource(null);
    if (!loaded) {
      setStatus("checking");
      return;
    }
    if (!active || !running) {
      setStatus("paused");
      return;
    }
    setStatus("checking");

    const startAccelerometerFallback = async () => {
      try {
        const available = await Accelerometer.isAvailableAsync();
        if (cancelled) return;
        if (!available) {
          setSource(null);
          setStatus("unavailable");
          return;
        }
        let gravity = 1;
        let previousHighPass = 0;
        let armed = true;
        let lastDetectedAt = 0;
        Accelerometer.setUpdateInterval(80);
        subscription = Accelerometer.addListener((reading) => {
          const magnitude = Math.hypot(reading.x, reading.y, reading.z);
          gravity += 0.035 * (magnitude - gravity);
          const highPass = magnitude - gravity;
          const smoothed =
            previousHighPass + 0.42 * (highPass - previousHighPass);
          previousHighPass = smoothed;
          const now = Date.now();
          if (smoothed < 0.045) armed = true;
          if (armed && smoothed >= 0.13 && now - lastDetectedAt >= 300) {
            armed = false;
            lastDetectedAt = now;
            recordSteps(1, now);
          }
          setStatus("active");
        });
        setSource("accelerometer");
        setStatus("active");
      } catch (error) {
        console.error("Failed to start accelerometer step fallback:", error);
        if (!cancelled) setStatus("error");
      }
    };

    void (async () => {
      let nativeAvailable = false;
      try {
        nativeAvailable = await Pedometer.isAvailableAsync();
      } catch (error) {
        console.error("Failed to check native step counter:", error);
      }
      if (cancelled) return;
      if (!nativeAvailable) {
        await startAccelerometerFallback();
        return;
      }
      try {
        let permission = await Pedometer.getPermissionsAsync();
        if (
          !permission.granted &&
          permission.canAskAgain &&
          !permissionAskedRef.current
        ) {
          permissionAskedRef.current = true;
          permission = await Pedometer.requestPermissionsAsync();
        }
        if (cancelled) return;
        if (!permission.granted) {
          setPermissionDenied(true);
          await startAccelerometerFallback();
          return;
        }
        setPermissionDenied(false);
        subscription = Pedometer.watchStepCount(({ steps }) => {
          if (!Number.isFinite(steps)) return;
          const total = Math.max(0, Math.floor(steps));
          const delta = total - lastNativeCountRef.current;
          lastNativeCountRef.current = total;
          if (delta > 0) recordSteps(delta, Date.now());
          setSource("native");
          setStatus("active");
        });
        setSource("native");
        setStatus("active");
      } catch (error) {
        console.error(
          "Native step counter failed; trying accelerometer:",
          error,
        );
        if (!cancelled) await startAccelerometerFallback();
      }
    })();

    return () => {
      cancelled = true;
      subscription?.remove();
      lastStepAtRef.current = null;
    };
  }, [active, loaded, recordSteps, running]);

  useEffect(() => {
    if (!active && loaded) saveNow();
  }, [active, loaded, saveNow]);

  const todayKey = localDateKey(new Date());
  const today = stored.days.find((day) => day.date === todayKey);
  const steps = today?.steps ?? 0;
  const distanceMeters = steps * STEP_LENGTH_METERS;
  const walkingMs = today?.walkingMs ?? 0;
  const calories = steps * CALORIES_PER_STEP;
  const goalProgress = Math.min(1, steps / stored.goal);
  const chartValues = makeChartValues(stored.days, period, new Date());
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

  const statusLabel =
    status === "active"
      ? t("sensor.steps.status-active")
      : status === "checking"
        ? t("sensor.steps.status-checking")
        : status === "paused"
          ? t("sensor.steps.status-paused")
          : status === "unavailable"
            ? t("sensor.steps.status-unavailable")
            : t("sensor.steps.status-error");

  return (
    <SensorPanel>
      <SensorStatus label={statusLabel} active={status === "active"} />
      {source && (
        <ThemedText type={TextType.SM} style={{ color: theme.textTint }}>
          {t(
            source === "native"
              ? "sensor.steps.source-native"
              : "sensor.steps.source-accelerometer",
          )}
        </ThemedText>
      )}
      {permissionDenied && source === "accelerometer" && (
        <ThemedText type={TextType.SM} style={{ color: theme.error }}>
          {t("sensor.steps.permission-fallback")}
        </ThemedText>
      )}
      {status === "unavailable" && (
        <ThemedText type={TextType.SM} style={{ color: theme.error }}>
          {t("sensor.steps.unavailable")}
        </ThemedText>
      )}
      <ThemedView style={{ alignItems: "center", gap: 2 }}>
        <ThemedText type={TextType.SM} style={{ color: theme.textTint }}>
          {t("sensor.steps.today")}
        </ThemedText>
        <ThemedText type={TextType.XXL} bold style={{ color: theme.primary }}>
          {steps.toLocaleString()}
        </ThemedText>
        <ThemedText type={TextType.SM} style={{ color: theme.textTint }}>
          {t("sensor.steps.of-goal", {
            goal: stored.goal.toLocaleString(),
          })}
        </ThemedText>
      </ThemedView>
      <SensorProgress
        progress={goalProgress}
        label={`${Math.round(goalProgress * 100)}% ${t("sensor.steps.goal-progress")}`}
      />
      <ThemedView style={{ flexDirection: "row", gap: 8 }}>
        <SensorMetric
          label={t("sensor.steps.estimated-distance")}
          value={(distanceMeters / 1000).toFixed(2)}
          unit=" km"
        />
        <SensorMetric
          label={t("sensor.steps.estimated-calories")}
          value={calories.toFixed(0)}
          unit=" kcal"
        />
      </ThemedView>
      <ThemedView style={{ flexDirection: "row", gap: 8 }}>
        <SensorMetric
          label={t("sensor.steps.walking-duration")}
          value={formatDuration(walkingMs)}
        />
        <SensorMetric
          label={t("sensor.steps.estimated-pace")}
          value={formatPace(distanceMeters, walkingMs)}
          unit={formatPace(distanceMeters, walkingMs) === "—" ? "" : " min/km"}
        />
      </ThemedView>

      <ThemedView
        style={{
          padding: 12,
          gap: 8,
          borderRadius: 16,
          backgroundColor: theme.surfaceVariant,
        }}
      >
        <ThemedText type={TextType.SM} bold>
          {t("sensor.steps.daily-goal")}
        </ThemedText>
        <ThemedText type={TextType.SM} style={{ color: theme.textTint }}>
          {stored.goal.toLocaleString()} {t("sensor.steps.steps-unit")}
        </ThemedText>
        <Slider
          minimumValue={1_000}
          maximumValue={50_000}
          step={500}
          value={stored.goal}
          onValueChange={changeGoal}
          minimumTrackTintColor={theme.primary}
          maximumTrackTintColor={theme.outlineVariant}
          thumbTintColor={theme.primary}
        />
        <SensorActionButton
          icon={notificationEnabled ? "notifications" : "notifications-outline"}
          label={t(
            notificationEnabled
              ? "sensor.steps.notifications-enabled"
              : "sensor.steps.notifications-disabled",
          )}
          onPress={() => void toggleNotifications()}
          secondary={!notificationEnabled}
        />
        {notificationError && (
          <ThemedText type={TextType.XSM} style={{ color: theme.error }}>
            {t("sensor.steps.notification-permission")}
          </ThemedText>
        )}
      </ThemedView>

      <ThemedView style={{ gap: 8 }}>
        <ThemedText type={TextType.M} bold>
          {t("sensor.steps.activity-history")}
        </ThemedText>
        <ThemedView style={{ flexDirection: "row", gap: 6 }}>
          {(["daily", "weekly", "monthly"] as const).map((value) => (
            <SensorModeButton
              key={value}
              label={t(`sensor.steps.period-${value}`)}
              selected={period === value}
              onPress={() => setPeriod(value)}
            />
          ))}
        </ThemedView>
        <SensorChart
          title={t("sensor.steps.step-history")}
          values={chartValues}
          unit={t("sensor.steps.steps-unit")}
        />
      </ThemedView>

      <ThemedView style={{ gap: 8 }}>
        <ThemedText type={TextType.XSM} style={{ color: theme.textTint }}>
          {t("sensor.steps.estimate-note")}
        </ThemedText>
        <ThemedText type={TextType.XSM} style={{ color: theme.textTint }}>
          {t("sensor.steps.background-note")}
        </ThemedText>
      </ThemedView>
      {storageError && (
        <ThemedText type={TextType.XSM} style={{ color: theme.error }}>
          {t("sensor.steps.storage-error")}
        </ThemedText>
      )}
      <View style={{ flexDirection: "row", gap: 8 }}>
        <SensorActionButton
          icon={running ? "pause-circle-outline" : "play-circle-outline"}
          label={t(running ? "sensor.pause" : "sensor.resume")}
          onPress={() => setRunning((value) => !value)}
        />
        <SensorActionButton
          icon="refresh-outline"
          label={t("sensor.reset")}
          onPress={resetToday}
          secondary
        />
      </View>
      <PressedButton
        accessibilityRole="button"
        accessibilityLabel={t("sensor.steps.clear-history")}
        onPress={confirmClearHistory}
        style={{
          minHeight: 42,
          alignItems: "center",
          justifyContent: "center",
          borderRadius: 13,
          backgroundColor: theme.errorContainer,
        }}
      >
        <ThemedText
          type={TextType.SM}
          style={{ color: theme.onErrorContainer }}
        >
          {t("sensor.steps.clear-history")}
        </ThemedText>
      </PressedButton>
    </SensorPanel>
  );
}
