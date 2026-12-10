import { TextType, ThemedText } from "@/components/ThemedText";
import { ThemedView } from "@/components/ThemedView";
import {
  SensorActionButton,
  SensorLineGraph,
  SensorMetric,
  SensorModeButton,
  SensorPanel,
  SensorStatus,
} from "@/components/sensor/Phase5SensorUI";
import { useTheme } from "@/theme/ThemeContext";
import AsyncStorage from "@react-native-async-storage/async-storage";
import Slider from "@react-native-community/slider";
import { createAudioPlayer, type AudioPlayer } from "expo-audio";
import * as Haptics from "expo-haptics";
import { Gyroscope } from "expo-sensors";
import type { GyroscopeMeasurement } from "expo-sensors";
import type { EventSubscription } from "expo";
import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Animated, View } from "react-native";

const STORAGE_KEY = "sensor_rotation_detector_v1";
const MAX_SAMPLES = 60;
const DEFAULT_THRESHOLD = 1.5;
const RAD_TO_DEG = 180 / Math.PI;

type Axis = "x" | "y" | "z";
type Orientation = { x: number; y: number; z: number };
type RotationUnit = "rad/s" | "deg/s";
type Settings = {
  unit: RotationUnit;
  threshold: number;
  reference: Orientation;
  haptics: boolean;
  sound: boolean;
};
type Status = "checking" | "active" | "paused" | "unavailable" | "error";
type AxisSamples = Record<Axis, number[]>;

const DEFAULT_SETTINGS: Settings = {
  unit: "deg/s",
  threshold: DEFAULT_THRESHOLD,
  reference: { x: 0, y: 0, z: 0 },
  haptics: true,
  sound: false,
};
const EMPTY_AXES: AxisSamples = { x: [], y: [], z: [] };
const ALERT_SOUND = require("../../assets/audio/sensor-alert.wav");

function isOrientation(value: unknown): value is Orientation {
  if (!value || typeof value !== "object") return false;
  const axes = value as Record<string, unknown>;
  return (
    typeof axes.x === "number" &&
    Number.isFinite(axes.x) &&
    typeof axes.y === "number" &&
    Number.isFinite(axes.y) &&
    typeof axes.z === "number" &&
    Number.isFinite(axes.z)
  );
}

function sanitizeSettings(value: unknown): Settings {
  if (!value || typeof value !== "object") return DEFAULT_SETTINGS;
  const parsed = value as Record<string, unknown>;
  return {
    unit: parsed.unit === "rad/s" ? "rad/s" : "deg/s",
    threshold:
      typeof parsed.threshold === "number" && Number.isFinite(parsed.threshold)
        ? Math.max(0.2, Math.min(20, parsed.threshold))
        : DEFAULT_THRESHOLD,
    reference: isOrientation(parsed.reference)
      ? parsed.reference
      : DEFAULT_SETTINGS.reference,
    haptics:
      typeof parsed.haptics === "boolean"
        ? parsed.haptics
        : DEFAULT_SETTINGS.haptics,
    sound:
      typeof parsed.sound === "boolean" ? parsed.sound : DEFAULT_SETTINGS.sound,
  };
}

function toDisplayedRate(value: number, unit: RotationUnit) {
  return unit === "deg/s" ? value * RAD_TO_DEG : value;
}

function orientationDifference(
  orientation: Orientation,
  reference: Orientation,
): Orientation {
  return {
    x: orientation.x - reference.x,
    y: orientation.y - reference.y,
    z: orientation.z - reference.z,
  };
}

export default function RotationTool({ active }: { active: boolean }) {
  const { t } = useTranslation();
  const { theme } = useTheme();
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
  const settingsRef = useRef<Settings>(DEFAULT_SETTINGS);
  const [settingsLoaded, setSettingsLoaded] = useState(false);
  const [settingsError, setSettingsError] = useState(false);
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [status, setStatus] = useState<Status>("checking");
  const [running, setRunning] = useState(true);
  const [rates, setRates] = useState<Orientation>({ x: 0, y: 0, z: 0 });
  const [orientation, setOrientation] = useState<Orientation>({
    x: 0,
    y: 0,
    z: 0,
  });
  const [axisSamples, setAxisSamples] = useState<AxisSamples>(EMPTY_AXES);
  const [currentMagnitude, setCurrentMagnitude] = useState(0);
  const [averageMagnitude, setAverageMagnitude] = useState(0);
  const [peakMagnitude, setPeakMagnitude] = useState(0);
  const [alertError, setAlertError] = useState(false);
  const orientationRef = useRef<Orientation>({ x: 0, y: 0, z: 0 });
  const smoothedRef = useRef<Orientation>({ x: 0, y: 0, z: 0 });
  const lastTimestampRef = useRef<number | null>(null);
  const sumMagnitudeRef = useRef(0);
  const countRef = useRef(0);
  const previousAboveThresholdRef = useRef(false);
  const alertPlayerRef = useRef<AudioPlayer | null>(null);
  const rotationX = useRef(new Animated.Value(0)).current;
  const rotationY = useRef(new Animated.Value(0)).current;
  const rotationZ = useRef(new Animated.Value(0)).current;

  const replaceSettings = useCallback((next: Settings) => {
    settingsRef.current = next;
    setSettings(next);
  }, []);

  useEffect(() => {
    let cancelled = false;
    void AsyncStorage.getItem(STORAGE_KEY)
      .then((value) => {
        if (!value || cancelled) return;
        const parsed: unknown = JSON.parse(value);
        const next = sanitizeSettings(parsed);
        settingsRef.current = next;
        orientationRef.current = next.reference;
        setSettings(next);
        setOrientation(next.reference);
      })
      .catch((error) => {
        console.error("Failed to load rotation settings:", error);
        if (!cancelled) setSettingsError(true);
      })
      .finally(() => {
        if (!cancelled) setSettingsLoaded(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!settingsLoaded) return;
    saveTimerRef.current = setTimeout(() => {
      saveTimerRef.current = null;
      void AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(settings))
        .then(() => setSettingsError(false))
        .catch((error) => {
          console.error("Failed to save rotation settings:", error);
          setSettingsError(true);
        });
    }, 500);
    return () => {
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    };
  }, [settings, settingsLoaded]);

  useEffect(
    () => () => {
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
      if (settingsLoaded) {
        void AsyncStorage.setItem(
          STORAGE_KEY,
          JSON.stringify(settingsRef.current),
        ).catch((error) =>
          console.error("Failed to save rotation settings on exit:", error),
        );
      }
    },
    [settingsLoaded],
  );

  useEffect(() => {
    if (!settings.sound) return;
    try {
      alertPlayerRef.current = createAudioPlayer(ALERT_SOUND);
    } catch (error) {
      console.error("Failed to create rotation alert sound:", error);
      setAlertError(true);
    }
    return () => {
      alertPlayerRef.current?.remove();
      alertPlayerRef.current = null;
    };
  }, [settings.sound]);

  const triggerAlert = useCallback(() => {
    const currentSettings = settingsRef.current;
    if (currentSettings.haptics) {
      void Haptics.notificationAsync(
        Haptics.NotificationFeedbackType.Warning,
      ).catch((error) =>
        console.error("Failed to trigger rotation haptic:", error),
      );
    }
    if (currentSettings.sound && alertPlayerRef.current) {
      void alertPlayerRef.current
        .seekTo(0)
        .then(() => alertPlayerRef.current?.play())
        .catch((error) =>
          console.error("Failed to play rotation alert:", error),
        );
    }
  }, []);

  const handleMeasurement = useCallback(
    (measurement: GyroscopeMeasurement) => {
      if (
        !Number.isFinite(measurement.x) ||
        !Number.isFinite(measurement.y) ||
        !Number.isFinite(measurement.z)
      ) {
        return;
      }
      const previous = smoothedRef.current;
      const smoothing = 0.3;
      const next: Orientation = {
        x:
          Math.abs(measurement.x) < 0.008
            ? previous.x + smoothing * (0 - previous.x)
            : previous.x + smoothing * (measurement.x - previous.x),
        y:
          Math.abs(measurement.y) < 0.008
            ? previous.y + smoothing * (0 - previous.y)
            : previous.y + smoothing * (measurement.y - previous.y),
        z:
          Math.abs(measurement.z) < 0.008
            ? previous.z + smoothing * (0 - previous.z)
            : previous.z + smoothing * (measurement.z - previous.z),
      };
      smoothedRef.current = next;
      const magnitude = Math.hypot(next.x, next.y, next.z);
      setRates(next);
      setCurrentMagnitude(magnitude);
      sumMagnitudeRef.current += magnitude;
      countRef.current += 1;
      setAverageMagnitude(sumMagnitudeRef.current / countRef.current);
      setPeakMagnitude((peak) => Math.max(peak, magnitude));
      setAxisSamples((current) => ({
        x: [...current.x.slice(-(MAX_SAMPLES - 1)), next.x],
        y: [...current.y.slice(-(MAX_SAMPLES - 1)), next.y],
        z: [...current.z.slice(-(MAX_SAMPLES - 1)), next.z],
      }));

      const timestamp = measurement.timestamp;
      const previousTimestamp = lastTimestampRef.current;
      if (
        previousTimestamp !== null &&
        Number.isFinite(timestamp) &&
        timestamp >= previousTimestamp
      ) {
        const seconds = Math.min(0.5, timestamp - previousTimestamp);
        const currentOrientation = orientationRef.current;
        const nextOrientation = {
          x: currentOrientation.x + next.x * seconds * RAD_TO_DEG,
          y: currentOrientation.y + next.y * seconds * RAD_TO_DEG,
          z: currentOrientation.z + next.z * seconds * RAD_TO_DEG,
        };
        orientationRef.current = nextOrientation;
        setOrientation(nextOrientation);
      }
      if (Number.isFinite(timestamp)) lastTimestampRef.current = timestamp;

      const aboveThreshold =
        magnitude * RAD_TO_DEG >= settingsRef.current.threshold;
      if (aboveThreshold && !previousAboveThresholdRef.current) triggerAlert();
      previousAboveThresholdRef.current = aboveThreshold;
      setStatus("active");
    },
    [triggerAlert],
  );

  useEffect(() => {
    let cancelled = false;
    let subscription: EventSubscription | null = null;
    lastTimestampRef.current = null;
    smoothedRef.current = { x: 0, y: 0, z: 0 };
    previousAboveThresholdRef.current = false;
    if (!settingsLoaded) {
      setStatus("checking");
      return;
    }
    if (!active || !running) {
      setStatus("paused");
      return;
    }
    setStatus("checking");
    void (async () => {
      try {
        if (!(await Gyroscope.isAvailableAsync())) {
          if (!cancelled) setStatus("unavailable");
          return;
        }
        if (cancelled) return;
        Gyroscope.setUpdateInterval(100);
        subscription = Gyroscope.addListener(handleMeasurement);
        if (!cancelled) setStatus("active");
      } catch (error) {
        console.error("Failed to start gyroscope:", error);
        if (!cancelled) setStatus("error");
      }
    })();
    return () => {
      cancelled = true;
      subscription?.remove();
      lastTimestampRef.current = null;
    };
  }, [active, handleMeasurement, running, settingsLoaded]);

  const relativeOrientation = orientationDifference(
    orientation,
    settings.reference,
  );
  const rotate = useCallback((axis: Animated.Value, value: number) => {
    Animated.spring(axis, {
      toValue: Math.max(-75, Math.min(75, value)),
      useNativeDriver: true,
      stiffness: 90,
      damping: 16,
    }).start();
  }, []);
  useEffect(() => {
    rotate(rotationX, relativeOrientation.x);
    rotate(rotationY, relativeOrientation.y);
    rotate(rotationZ, relativeOrientation.z);
  }, [
    relativeOrientation.x,
    relativeOrientation.y,
    relativeOrientation.z,
    rotate,
    rotationX,
    rotationY,
    rotationZ,
  ]);
  const rotateX = rotationX.interpolate({
    inputRange: [-75, 75],
    outputRange: ["-75deg", "75deg"],
    extrapolate: "clamp",
  });
  const rotateY = rotationY.interpolate({
    inputRange: [-75, 75],
    outputRange: ["-75deg", "75deg"],
    extrapolate: "clamp",
  });
  const rotateZ = rotationZ.interpolate({
    inputRange: [-75, 75],
    outputRange: ["-75deg", "75deg"],
    extrapolate: "clamp",
  });

  const changeUnit = useCallback(
    (unit: RotationUnit) => replaceSettings({ ...settingsRef.current, unit }),
    [replaceSettings],
  );
  const calibrateZero = useCallback(() => {
    replaceSettings({
      ...settingsRef.current,
      reference: { ...orientationRef.current },
    });
  }, [replaceSettings]);
  const resetZero = useCallback(() => {
    replaceSettings({
      ...settingsRef.current,
      reference: { x: 0, y: 0, z: 0 },
    });
  }, [replaceSettings]);
  const resetMeasurement = useCallback(() => {
    setAxisSamples({ ...EMPTY_AXES });
    setCurrentMagnitude(0);
    setAverageMagnitude(0);
    setPeakMagnitude(0);
    sumMagnitudeRef.current = 0;
    countRef.current = 0;
  }, []);
  const changeThreshold = useCallback(
    (threshold: number) =>
      replaceSettings({ ...settingsRef.current, threshold }),
    [replaceSettings],
  );
  const toggleHaptics = useCallback(
    () =>
      replaceSettings({
        ...settingsRef.current,
        haptics: !settingsRef.current.haptics,
      }),
    [replaceSettings],
  );
  const toggleSound = useCallback(() => {
    setAlertError(false);
    replaceSettings({
      ...settingsRef.current,
      sound: !settingsRef.current.sound,
    });
  }, [replaceSettings]);

  const statusLabel =
    status === "active"
      ? t("sensor.rotation.status-active")
      : status === "checking"
        ? t("sensor.rotation.status-checking")
        : status === "paused"
          ? t("sensor.rotation.status-paused")
          : status === "unavailable"
            ? t("sensor.rotation.status-unavailable")
            : t("sensor.rotation.status-error");
  const unit = settings.unit;
  const displayedMagnitude = toDisplayedRate(currentMagnitude, unit);
  const displayedAverage = toDisplayedRate(averageMagnitude, unit);
  const displayedPeak = toDisplayedRate(peakMagnitude, unit);
  const displayedRates = {
    x: toDisplayedRate(rates.x, unit),
    y: toDisplayedRate(rates.y, unit),
    z: toDisplayedRate(rates.z, unit),
  };

  return (
    <SensorPanel>
      <SensorStatus label={statusLabel} active={status === "active"} />
      {status === "unavailable" || status === "error" ? (
        <ThemedText type={TextType.SM} style={{ color: theme.error }}>
          {t("sensor.rotation.unavailable")}
        </ThemedText>
      ) : (
        <>
          <ThemedView style={{ alignItems: "center", gap: 5 }}>
            <ThemedText type={TextType.SM} style={{ color: theme.textTint }}>
              {t("sensor.rotation.angular-velocity")}
            </ThemedText>
            <ThemedText
              type={TextType.XXL}
              bold
              style={{ color: theme.primary }}
            >
              {displayedMagnitude.toFixed(2)} {unit}
            </ThemedText>
          </ThemedView>
          <ThemedView style={{ flexDirection: "row", gap: 7 }}>
            <SensorModeButton
              label="rad/s"
              selected={unit === "rad/s"}
              onPress={() => changeUnit("rad/s")}
            />
            <SensorModeButton
              label="°/s"
              selected={unit === "deg/s"}
              onPress={() => changeUnit("deg/s")}
            />
          </ThemedView>
          <ThemedView style={{ flexDirection: "row", gap: 7 }}>
            <SensorMetric
              label={t("sensor.average")}
              value={displayedAverage.toFixed(2)}
              unit={` ${unit}`}
            />
            <SensorMetric
              label={t("sensor.peak")}
              value={displayedPeak.toFixed(2)}
              unit={` ${unit}`}
            />
          </ThemedView>
          <ThemedView style={{ flexDirection: "row", gap: 7 }}>
            {(["x", "y", "z"] as const).map((axis) => {
              const rate = displayedRates[axis];
              const direction =
                Math.abs(rates[axis]) < 0.008
                  ? "still"
                  : rate > 0
                    ? "positive"
                    : "negative";
              return (
                <ThemedView
                  key={axis}
                  style={{
                    flex: 1,
                    alignItems: "center",
                    gap: 2,
                    padding: 8,
                    borderRadius: 14,
                    backgroundColor: theme.surfaceVariant,
                  }}
                >
                  <ThemedText
                    type={TextType.XSM}
                    style={{ color: theme.textTint }}
                  >
                    {t(`sensor.axis-${axis}`)}
                  </ThemedText>
                  <ThemedText type={TextType.SM} bold>
                    {rate.toFixed(2)} {unit}
                  </ThemedText>
                  <ThemedText
                    type={TextType.XSM}
                    style={{ color: theme.primary, textAlign: "center" }}
                  >
                    {t(`sensor.rotation.direction-${direction}`)}
                  </ThemedText>
                </ThemedView>
              );
            })}
          </ThemedView>
          <SensorLineGraph
            title={`${t("sensor.axis-x")} · ${unit}`}
            values={axisSamples.x.map((value) => toDisplayedRate(value, unit))}
            unit={unit}
          />
          <SensorLineGraph
            title={`${t("sensor.axis-y")} · ${unit}`}
            values={axisSamples.y.map((value) => toDisplayedRate(value, unit))}
            unit={unit}
          />
          <SensorLineGraph
            title={`${t("sensor.axis-z")} · ${unit}`}
            values={axisSamples.z.map((value) => toDisplayedRate(value, unit))}
            unit={unit}
          />

          <ThemedView
            style={{
              alignItems: "center",
              justifyContent: "center",
              height: 210,
              borderRadius: 18,
              backgroundColor: theme.surfaceVariant,
            }}
          >
            <Animated.View
              style={{
                width: 112,
                height: 170,
                alignItems: "center",
                justifyContent: "center",
                borderWidth: 3,
                borderColor: theme.primary,
                borderRadius: 22,
                backgroundColor: theme.surface,
                transform: [
                  { perspective: 700 },
                  { rotateX },
                  { rotateY },
                  { rotateZ },
                ],
              }}
            >
              <View
                style={{
                  width: 50,
                  height: 50,
                  alignItems: "center",
                  justifyContent: "center",
                  borderRadius: 25,
                  backgroundColor: theme.primaryContainer,
                }}
              >
                <ThemedText
                  type={TextType.M}
                  bold
                  style={{ color: theme.onPrimaryContainer }}
                >
                  {t("sensor.rotation.device")}
                </ThemedText>
              </View>
            </Animated.View>
          </ThemedView>
          <ThemedText type={TextType.XSM} style={{ color: theme.textTint }}>
            {t("sensor.rotation.orientation-estimate", {
              pitch: relativeOrientation.x.toFixed(1),
              roll: relativeOrientation.y.toFixed(1),
              yaw: relativeOrientation.z.toFixed(1),
            })}
          </ThemedText>
        </>
      )}

      <ThemedView
        style={{
          padding: 12,
          gap: 8,
          borderRadius: 16,
          backgroundColor: theme.surfaceVariant,
        }}
      >
        <ThemedText type={TextType.SM} bold>
          {t("sensor.sensitivity")}
        </ThemedText>
        <ThemedText type={TextType.SM} style={{ color: theme.textTint }}>
          {settings.threshold.toFixed(1)} °/s
        </ThemedText>
        <Slider
          minimumValue={0.2}
          maximumValue={20}
          step={0.1}
          value={settings.threshold}
          onValueChange={changeThreshold}
          minimumTrackTintColor={theme.primary}
          maximumTrackTintColor={theme.outlineVariant}
          thumbTintColor={theme.primary}
        />
        <ThemedText type={TextType.SM} bold>
          {t("sensor.rotation.alerts")}
        </ThemedText>
        <ThemedView style={{ flexDirection: "row", gap: 8 }}>
          <SensorActionButton
            icon={
              settings.haptics ? "phone-portrait" : "phone-portrait-outline"
            }
            label={`${t("sensor.haptic-feedback")}: ${t(settings.haptics ? "sensor.on" : "sensor.off")}`}
            onPress={toggleHaptics}
            secondary={!settings.haptics}
            selected={settings.haptics}
          />
          <SensorActionButton
            icon={
              settings.sound ? "volume-high-outline" : "volume-mute-outline"
            }
            label={`${t("sensor.sound-alert")}: ${t(settings.sound ? "sensor.on" : "sensor.off")}`}
            onPress={toggleSound}
            secondary={!settings.sound}
            selected={settings.sound}
          />
        </ThemedView>
        {alertError && (
          <ThemedText type={TextType.XSM} style={{ color: theme.error }}>
            {t("sensor.rotation.alert-error")}
          </ThemedText>
        )}
      </ThemedView>

      <ThemedView style={{ flexDirection: "row", gap: 8 }}>
        <SensorActionButton
          icon="locate-outline"
          label={t("sensor.rotation.calibrate-zero")}
          onPress={calibrateZero}
        />
        <SensorActionButton
          icon="refresh-outline"
          label={t("sensor.rotation.reset-zero")}
          onPress={resetZero}
          destructive
        />
      </ThemedView>
      <ThemedView style={{ flexDirection: "row", gap: 8 }}>
        <SensorActionButton
          icon={running ? "pause-circle-outline" : "play-circle-outline"}
          label={t(running ? "sensor.pause" : "sensor.resume")}
          onPress={() => setRunning((value) => !value)}
          selected={running}
        />
        <SensorActionButton
          icon="refresh-outline"
          label={t("sensor.reset")}
          onPress={resetMeasurement}
          destructive
        />
      </ThemedView>
      <ThemedView style={{ gap: 7 }}>
        <ThemedText type={TextType.XSM} style={{ color: theme.textTint }}>
          {t("sensor.rotation.orientation-limitation")}
        </ThemedText>
        {settingsError && (
          <ThemedText type={TextType.XSM} style={{ color: theme.error }}>
            {t("sensor.rotation.settings-error")}
          </ThemedText>
        )}
      </ThemedView>
    </SensorPanel>
  );
}
