import { useStoredPreference } from "@/hooks/sensor/useStoredPreference";
import { useLocationFeed } from "@/hooks/sensor/useLocationFeed";
import { TextType, ThemedText } from "@/components/ThemedText";
import { ThemedView } from "@/components/ThemedView";
import { useTheme } from "@/theme/ThemeContext";
import type { LocationObject } from "expo-location";
import { createAudioPlayer, type AudioPlayer } from "expo-audio";
import Slider from "@react-native-community/slider";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Animated, Vibration, View } from "react-native";
import {
  LocationStatus,
  LocationIssue,
  ToolPanel,
  ValueCard,
  ToolButton,
  ToolChip,
  Notice,
  formatDuration,
  formatDistance,
} from "./locationUi";
import {
  MAX_PLAUSIBLE_SPEED_MPS,
  isAccurate,
  toRoutePoint,
  haversineMeters,
} from "@/utils/locationTracking";

const SPEED_SETTINGS_KEY = "sensor_speedometer_settings_v1";

type SpeedSettings = {
  unit: "kmh" | "mph" | "mps";
  speedLimit: number;
  vibrationAlert: boolean;
  soundAlert: boolean;
};

export function SpeedometerTool({ active }: { active: boolean }) {
  const { t } = useTranslation();
  const { theme } = useTheme();
  const { location, status, retry } = useLocationFeed(active);
  const [settings, setSettings, settingsError] = useStoredPreference(
    SPEED_SETTINGS_KEY,
    {
      unit: "kmh",
      speedLimit: 100,
      vibrationAlert: false,
      soundAlert: false,
    },
    isSpeedSettings,
  );
  const { unit, speedLimit, vibrationAlert, soundAlert } = settings;
  const [currentSpeedMps, setCurrentSpeedMps] = useState(0);
  const [maximumSpeedMps, setMaximumSpeedMps] = useState(0);
  const [averageSpeedMps, setAverageSpeedMps] = useState(0);
  const [distanceMeters, setDistanceMeters] = useState(0);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const previousLocationRef = useRef<LocationObject | null>(null);
  const startTimeRef = useRef<number | null>(null);
  const travelledTimeRef = useRef(0);
  const wasOverLimitRef = useRef(false);
  const totalDistanceRef = useRef(0);
  const speedAnim = useRef(new Animated.Value(0)).current;
  const soundPlayerRef = useRef<AudioPlayer | null>(null);
  const [audioError, setAudioError] = useState(false);

  useEffect(() => {
    if (!soundAlert) return;
    try {
      soundPlayerRef.current = createAudioPlayer(
        require("../../../assets/audio/sensor-alert.wav"),
      );
    } catch (error) {
      console.error("Failed to prepare speed alert sound:", error);
      setAudioError(true);
    }
    return () => {
      soundPlayerRef.current?.remove();
      soundPlayerRef.current = null;
    };
  }, [soundAlert]);

  useEffect(() => {
    if (!active) {
      previousLocationRef.current = null;
      startTimeRef.current = null;
      travelledTimeRef.current = 0;
      totalDistanceRef.current = 0;
      wasOverLimitRef.current = false;
      setCurrentSpeedMps(0);
      setMaximumSpeedMps(0);
      setAverageSpeedMps(0);
      setDistanceMeters(0);
      setElapsedSeconds(0);
      return;
    }
    if (!location) return;
    const now = location.timestamp;
    if (previousLocationRef.current?.timestamp === now) return;
    if (!isAccurate(location)) return;
    if (startTimeRef.current === null) startTimeRef.current = now;
    const previous = previousLocationRef.current;
    const reportedSpeed =
      typeof location.coords.speed === "number" &&
      Number.isFinite(location.coords.speed) &&
      location.coords.speed >= 0
        ? location.coords.speed
        : null;
    let rawSpeed = reportedSpeed ?? 0;
    let addedDistance = 0;
    let acceptedDuration = 0;
    let updatePreviousLocation = previous === null;
    if (previous && isAccurate(location) && isAccurate(previous)) {
      const duration = Math.max(0, (now - previous.timestamp) / 1000);
      const distance = haversineMeters(
        toRoutePoint(previous),
        toRoutePoint(location),
      );
      if (
        duration > 0 &&
        distance / duration <= MAX_PLAUSIBLE_SPEED_MPS &&
        distance >=
          Math.max(
            2,
            ((previous.coords.accuracy ?? 0) +
              (location.coords.accuracy ?? 0)) *
              0.2,
          )
      ) {
        addedDistance = distance;
        acceptedDuration = duration;
        updatePreviousLocation = true;
      }
      if (duration >= 120) updatePreviousLocation = true;
      if (reportedSpeed === null && acceptedDuration > 0) {
        rawSpeed = addedDistance / acceptedDuration;
      }
    }
    const speed =
      rawSpeed <= MAX_PLAUSIBLE_SPEED_MPS ? Math.max(0, rawSpeed) : 0;
    setCurrentSpeedMps((current) => current + 0.3 * (speed - current));
    setMaximumSpeedMps((maximum) => Math.max(maximum, speed));

    totalDistanceRef.current += addedDistance;
    setDistanceMeters(totalDistanceRef.current);
    if (acceptedDuration > 0 && acceptedDuration < 10)
      travelledTimeRef.current += acceptedDuration;
    if (updatePreviousLocation) previousLocationRef.current = location;
    const elapsed = Math.max(1, (now - (startTimeRef.current ?? now)) / 1000);
    setElapsedSeconds(elapsed);
    setAverageSpeedMps(
      totalDistanceRef.current / Math.max(elapsed, travelledTimeRef.current, 1),
    );
    const speedKmh = speed * 3.6;
    const overLimit =
      speedKmh >= speedLimit
        ? true
        : speedKmh < speedLimit - 3
          ? false
          : wasOverLimitRef.current;
    if (
      overLimit &&
      !wasOverLimitRef.current &&
      (vibrationAlert || soundAlert)
    ) {
      if (vibrationAlert) Vibration.vibrate([0, 180, 90, 180]);
      if (soundAlert && soundPlayerRef.current) {
        void soundPlayerRef.current
          .seekTo(0)
          .then(() => soundPlayerRef.current?.play())
          .catch((error) =>
            console.error("Failed to play speed alert sound:", error),
          );
      }
    }
    wasOverLimitRef.current = overLimit;
    Animated.timing(speedAnim, {
      toValue: speed,
      duration: 250,
      useNativeDriver: false,
    }).start();
  }, [active, location, soundAlert, speedLimit, speedAnim, vibrationAlert]);

  const scaleMaximum = unit === "kmh" ? 180 : unit === "mph" ? 120 : 50;
  const displayedSpeed =
    currentSpeedMps * (unit === "kmh" ? 3.6 : unit === "mph" ? 2.23694 : 1);
  const displayedMaximum =
    maximumSpeedMps * (unit === "kmh" ? 3.6 : unit === "mph" ? 2.23694 : 1);
  const displayedAverage =
    averageSpeedMps * (unit === "kmh" ? 3.6 : unit === "mph" ? 2.23694 : 1);
  const unitLabel = unit === "kmh" ? "km/h" : unit === "mph" ? "mph" : "m/s";
  const rotation = speedAnim.interpolate({
    inputRange: [
      0,
      scaleMaximum / (unit === "kmh" ? 3.6 : unit === "mph" ? 2.23694 : 1),
    ],
    outputRange: ["-130deg", "130deg"],
    extrapolate: "clamp",
  });

  return (
    <ToolPanel>
      <LocationStatus status={status} />
      <LocationIssue status={status} onRetry={retry} />
      <ThemedView
        style={{
          height: 190,
          alignItems: "center",
          justifyContent: "flex-end",
          overflow: "hidden",
          borderRadius: 22,
          backgroundColor: theme.surfaceVariant,
        }}
      >
        <View
          style={{
            position: "absolute",
            top: 8,
            width: 220,
            height: 220,
            borderWidth: 10,
            borderColor: theme.outline,
            borderRadius: 110,
          }}
        />
        <Animated.View
          style={{
            position: "absolute",
            bottom: 30,
            width: 4,
            height: 85,
            borderRadius: 3,
            backgroundColor: theme.primary,
            transform: [{ rotate: rotation }],
          }}
        />
        <ThemedView
          style={{
            position: "absolute",
            bottom: 25,
            width: 18,
            height: 18,
            borderRadius: 9,
            backgroundColor: theme.primaryContainer,
            zIndex: 2,
          }}
        />
        <ThemedText type={TextType.XXL} bold style={{ color: theme.primary }}>
          {displayedSpeed.toFixed(1)}
        </ThemedText>
        <ThemedText type={TextType.SM} style={{ color: theme.textTint }}>
          {unitLabel}
        </ThemedText>
      </ThemedView>
      <ThemedView style={{ flexDirection: "row", gap: 8 }}>
        <ValueCard
          label={t("sensor.current")}
          value={displayedSpeed.toFixed(1)}
          unit={` ${unitLabel}`}
        />
        <ValueCard
          label={t("sensor.average")}
          value={displayedAverage.toFixed(1)}
          unit={` ${unitLabel}`}
        />
        <ValueCard
          label={t("sensor.maximum")}
          value={displayedMaximum.toFixed(1)}
          unit={` ${unitLabel}`}
        />
      </ThemedView>
      <ThemedView style={{ flexDirection: "row", gap: 8 }}>
        <ValueCard
          label={t("sensor.location.elapsed")}
          value={formatDuration(elapsedSeconds)}
          unit=""
        />
        <ValueCard
          label={t("sensor.location.distance")}
          value={formatDistance(distanceMeters, "km")}
          unit=""
        />
      </ThemedView>
      <ThemedView style={{ flexDirection: "row", gap: 8 }}>
        {(["kmh", "mph", "mps"] as const).map((value) => (
          <ToolChip
            key={value}
            label={value === "kmh" ? "km/h" : value === "mph" ? "mph" : "m/s"}
            selected={unit === value}
            onPress={() =>
              setSettings((current) => ({ ...current, unit: value }))
            }
          />
        ))}
      </ThemedView>
      <ThemedView style={{ gap: 4 }}>
        <ThemedView
          style={{ flexDirection: "row", justifyContent: "space-between" }}
        >
          <ThemedText type={TextType.SM}>
            {t("sensor.location.speed-limit")}
          </ThemedText>
          <ThemedText type={TextType.SM} style={{ color: theme.textTint }}>
            {speedLimit} km/h
          </ThemedText>
        </ThemedView>
        <Slider
          minimumValue={20}
          maximumValue={180}
          step={5}
          value={speedLimit}
          onValueChange={(speedLimit) =>
            setSettings((current) => ({ ...current, speedLimit }))
          }
          minimumTrackTintColor={theme.primary}
          maximumTrackTintColor={theme.outlineVariant}
          thumbTintColor={theme.primary}
        />
        <ToolButton
          icon={vibrationAlert ? "phone-portrait" : "phone-portrait-outline"}
          label={`${t("sensor.vibration-alert")}: ${t(vibrationAlert ? "sensor.on" : "sensor.off")}`}
          onPress={() =>
            setSettings((current) => ({
              ...current,
              vibrationAlert: !current.vibrationAlert,
            }))
          }
          secondary={!vibrationAlert}
        />
        <ToolButton
          icon={soundAlert ? "volume-high" : "volume-mute"}
          label={`${t("sensor.sound-alert")}: ${t(soundAlert ? "sensor.on" : "sensor.off")}`}
          onPress={() =>
            setSettings((current) => ({
              ...current,
              soundAlert: !current.soundAlert,
            }))
          }
          secondary={!soundAlert}
        />
      </ThemedView>
      {(settingsError || audioError) && (
        <Notice message={t("sensor.location.settings-error")} />
      )}
      <Notice message={t("sensor.location.gps-limitation")} />
    </ToolPanel>
  );
}

function isSpeedSettings(value: unknown): value is SpeedSettings {
  if (!value || typeof value !== "object") return false;
  const settings = value as Partial<SpeedSettings>;
  return (
    (settings.unit === "kmh" ||
      settings.unit === "mph" ||
      settings.unit === "mps") &&
    typeof settings.speedLimit === "number" &&
    Number.isFinite(settings.speedLimit) &&
    settings.speedLimit >= 20 &&
    settings.speedLimit <= 180 &&
    typeof settings.vibrationAlert === "boolean" &&
    typeof settings.soundAlert === "boolean"
  );
}
