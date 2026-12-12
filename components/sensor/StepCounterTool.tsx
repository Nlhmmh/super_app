import CustomButton from "@/components/CustomButton";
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
import Slider from "@react-native-community/slider";
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { View } from "react-native";

import { useStepCounter } from "@/hooks/sensor/useStepCounter";
import { useStepDate } from "@/hooks/sensor/useStepDate";
import {
  getStepDaySummary,
  makeChartValues,
  type Period,
} from "@/utils/stepCounter";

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

export default function StepCounterTool({ active }: { active: boolean }) {
  const { t } = useTranslation();
  const { theme } = useTheme();
  const {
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
  } = useStepCounter(active);
  const [period, setPeriod] = useState<Period>("daily");
  const todayKey = useStepDate(active);
  const { steps, distanceMeters, walkingMs, calories, goalProgress } =
    getStepDaySummary(stored, todayKey);
  const chartValues = useMemo(
    () =>
      makeChartValues(stored.days, period, new Date(`${todayKey}T00:00:00`)),
    [stored.days, period, todayKey],
  );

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
          selected={notificationEnabled}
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
          selected={running}
        />
        <SensorActionButton
          icon="refresh-outline"
          label={t("sensor.reset")}
          onPress={resetToday}
          destructive
        />
      </View>
      <CustomButton
        title={t("sensor.steps.clear-history")}
        onPress={confirmClearHistory}
        variant="destructive"
        size="small"
      />
    </SensorPanel>
  );
}
