import { ThemedText, TextType } from "@/components/ThemedText";
import { ThemedView } from "@/components/ThemedView";
import { useTheme } from "@/theme/ThemeContext";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { Ionicons } from "@expo/vector-icons";
import Slider from "@react-native-community/slider";
import {
  LightSensor,
  Magnetometer,
  type LightSensorMeasurement,
  type MagnetometerMeasurement,
} from "expo-sensors";
import type { EventSubscription } from "expo";
import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import TouchableOpacity from "@/components/PressedButton";
import { Animated, StyleSheet, View } from "react-native";

const MAGNETIC_SETTINGS_KEY = "sensor_magnetic_calibration_v1";
const HISTORY_LIMIT = 48;

type ToolStatus = "checking" | "active" | "unavailable" | "error";
type SensorTool = "magnetic" | "light";

export default function EnvironmentalTool({
  tool,
  active,
  onDisturbance,
}: {
  tool: SensorTool;
  active: boolean;
  onDisturbance?: () => void;
}) {
  if (tool === "magnetic") {
    return <MagneticTool active={active} onDisturbance={onDisturbance} />;
  }
  return <LightTool active={active} />;
}

function MagneticTool({
  active,
  onDisturbance,
}: {
  active: boolean;
  onDisturbance?: () => void;
}) {
  const { t } = useTranslation();
  const { theme } = useTheme();
  const [status, setStatus] = useState<ToolStatus>("checking");
  const [measurement, setMeasurement] =
    useState<MagnetometerMeasurement | null>(null);
  const [samples, setSamples] = useState<number[]>([]);
  const [average, setAverage] = useState(0);
  const [minimum, setMinimum] = useState<number | null>(null);
  const [maximum, setMaximum] = useState<number | null>(null);
  const [reference, setReference] = useState<number | null>(null);
  const [sensitivity, setSensitivity] = useState(20);
  const [settingsLoaded, setSettingsLoaded] = useState(false);
  const [storageError, setStorageError] = useState(false);
  const sumRef = useRef(0);
  const countRef = useRef(0);
  const alertingRef = useRef(false);
  const subscriptionRef = useRef<EventSubscription | null>(null);

  useEffect(() => {
    let cancelled = false;
    void AsyncStorage.getItem(MAGNETIC_SETTINGS_KEY)
      .then((value) => {
        if (!value || cancelled) return;
        const parsed: unknown = JSON.parse(value);
        if (!parsed || typeof parsed !== "object") return;
        const settings = parsed as Record<string, unknown>;
        if (
          typeof settings.reference === "number" &&
          Number.isFinite(settings.reference)
        ) {
          setReference(settings.reference);
        }
        if (
          typeof settings.sensitivity === "number" &&
          Number.isFinite(settings.sensitivity)
        ) {
          setSensitivity(Math.max(5, Math.min(100, settings.sensitivity)));
        }
      })
      .catch((error) => {
        console.error("Failed to load magnetic calibration:", error);
        if (!cancelled) setStorageError(true);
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
    void AsyncStorage.setItem(
      MAGNETIC_SETTINGS_KEY,
      JSON.stringify({ reference, sensitivity }),
    ).catch((error) => {
      console.error("Failed to save magnetic calibration:", error);
      setStorageError(true);
    });
  }, [reference, sensitivity, settingsLoaded]);

  useEffect(() => {
    let cancelled = false;
    subscriptionRef.current?.remove();
    subscriptionRef.current = null;
    setMeasurement(null);

    if (!active) {
      setStatus("checking");
      return;
    }

    void (async () => {
      try {
        if (!(await Magnetometer.isAvailableAsync())) {
          if (!cancelled) setStatus("unavailable");
          return;
        }
        if (cancelled) return;
        Magnetometer.setUpdateInterval(200);
        subscriptionRef.current = Magnetometer.addListener((next) => {
          if (
            !Number.isFinite(next.x) ||
            !Number.isFinite(next.y) ||
            !Number.isFinite(next.z)
          ) {
            return;
          }
          setMeasurement((previous) =>
            previous
              ? {
                  x: previous.x + 0.35 * (next.x - previous.x),
                  y: previous.y + 0.35 * (next.y - previous.y),
                  z: previous.z + 0.35 * (next.z - previous.z),
                  timestamp: next.timestamp,
                }
              : next,
          );
          setStatus("active");
        });
      } catch (error) {
        console.error("Failed to start magnetometer:", error);
        if (!cancelled) setStatus("error");
      }
    })();

    return () => {
      cancelled = true;
      subscriptionRef.current?.remove();
      subscriptionRef.current = null;
    };
  }, [active]);

  const strength = measurement
    ? Math.sqrt(measurement.x ** 2 + measurement.y ** 2 + measurement.z ** 2)
    : 0;
  const disturbance = reference !== null && Math.abs(strength - reference);
  const disturbed =
    typeof disturbance === "number" && disturbance >= sensitivity;

  useEffect(() => {
    if (disturbed && !alertingRef.current) onDisturbance?.();
    alertingRef.current = disturbed;
  }, [disturbed, onDisturbance]);

  useEffect(() => {
    if (!measurement) return;
    sumRef.current += strength;
    countRef.current += 1;
    setAverage(sumRef.current / countRef.current);
    setMinimum((current) =>
      current === null ? strength : Math.min(current, strength),
    );
    setMaximum((current) =>
      current === null ? strength : Math.max(current, strength),
    );
    setSamples((current) => [...current.slice(-(HISTORY_LIMIT - 1)), strength]);
  }, [measurement, strength]);

  const reset = useCallback(() => {
    setAverage(0);
    setMinimum(null);
    setMaximum(null);
    setSamples([]);
    sumRef.current = 0;
    countRef.current = 0;
    alertingRef.current = false;
  }, []);
  const calibrate = useCallback(() => {
    if (countRef.current === 0) return;
    setReference(sumRef.current / countRef.current);
    alertingRef.current = false;
  }, []);

  return (
    <ToolPanel>
      <SensorStatus status={status} />
      {status === "unavailable" || status === "error" ? (
        <UnavailableMessage
          message={t("sensor.environmental.magnetometer-unavailable")}
        />
      ) : (
        <>
          <ThemedView style={{ alignItems: "center", gap: 2 }}>
            <ThemedText type={TextType.SM} style={{ color: theme.textTint }}>
              {t("sensor.environmental.field-strength")}
            </ThemedText>
            <ThemedText
              type={TextType.XXL}
              bold
              style={{ color: theme.primary }}
            >
              {strength.toFixed(1)} µT
            </ThemedText>
          </ThemedView>
          <AnimatedGauge value={strength} maximum={120} />
          <ThemedView style={{ flexDirection: "row", gap: 8 }}>
            <Reading label={t("sensor.axis-x")} value={measurement?.x ?? 0} />
            <Reading label={t("sensor.axis-y")} value={measurement?.y ?? 0} />
            <Reading label={t("sensor.axis-z")} value={measurement?.z ?? 0} />
          </ThemedView>
          <SensorGraph values={samples} maximum={120} unit="µT" />
          <ThemedView style={{ flexDirection: "row", gap: 8 }}>
            <Stat label={t("sensor.current")} value={strength} unit=" µT" />
            <Stat label={t("sensor.minimum")} value={minimum} unit=" µT" />
            <Stat label={t("sensor.average")} value={average} unit=" µT" />
            <Stat label={t("sensor.maximum")} value={maximum} unit=" µT" />
          </ThemedView>
          {reference !== null && (
            <ThemedView
              style={{
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "center",
                gap: 6,
                padding: 10,
                borderRadius: 12,
                backgroundColor: disturbed
                  ? theme.errorContainer
                  : theme.surfaceVariant,
              }}
            >
              <Ionicons
                name={
                  disturbed ? "warning-outline" : "checkmark-circle-outline"
                }
                size={18}
                color={disturbed ? theme.error : theme.tertiary}
              />
              <ThemedText
                type={TextType.SM}
                style={{
                  color: disturbed ? theme.onErrorContainer : theme.textTint,
                }}
              >
                {t(
                  disturbed
                    ? "sensor.environmental.field-disturbance"
                    : "sensor.environmental.field-stable",
                )}
              </ThemedText>
            </ThemedView>
          )}
          <ThemedView style={{ gap: 4 }}>
            <ThemedView
              style={{
                flexDirection: "row",
                justifyContent: "space-between",
                backgroundColor: "transparent",
              }}
            >
              <ThemedText type={TextType.SM}>
                {t("sensor.environmental.disturbance-sensitivity")}
              </ThemedText>
              <ThemedText type={TextType.SM} style={{ color: theme.textTint }}>
                {sensitivity} µT
              </ThemedText>
            </ThemedView>
            <Slider
              minimumValue={5}
              maximumValue={100}
              step={1}
              value={sensitivity}
              onValueChange={setSensitivity}
              minimumTrackTintColor={theme.primary}
              maximumTrackTintColor={theme.outlineVariant}
              thumbTintColor={theme.primary}
            />
          </ThemedView>
          <ThemedView style={{ flexDirection: "row", gap: 8 }}>
            <ToolButton
              icon="locate-outline"
              label={t("sensor.calibrate")}
              onPress={calibrate}
            />
            <ToolButton
              icon="refresh-outline"
              label={t("sensor.reset-calibration")}
              onPress={() => setReference(null)}
              secondary
            />
          </ThemedView>
          <ToolButton
            icon="trash-outline"
            label={t("sensor.reset")}
            onPress={reset}
            secondary
          />
        </>
      )}
      {storageError && (
        <UnavailableMessage message={t("sensor.environmental.storage-error")} />
      )}
    </ToolPanel>
  );
}

function LightTool({ active }: { active: boolean }) {
  const { t } = useTranslation();
  const { theme } = useTheme();
  const [running, setRunning] = useState(true);
  const [status, setStatus] = useState<ToolStatus>("checking");
  const [illuminance, setIlluminance] = useState<number | null>(null);
  const [samples, setSamples] = useState<number[]>([]);
  const [minimum, setMinimum] = useState<number | null>(null);
  const [maximum, setMaximum] = useState<number | null>(null);
  const [average, setAverage] = useState(0);
  const sumRef = useRef(0);
  const countRef = useRef(0);
  const subscriptionRef = useRef<EventSubscription | null>(null);

  useEffect(() => {
    let cancelled = false;
    subscriptionRef.current?.remove();
    subscriptionRef.current = null;
    setIlluminance(null);
    if (!active || !running) {
      setStatus("checking");
      return;
    }
    void (async () => {
      try {
        if (!(await LightSensor.isAvailableAsync())) {
          if (!cancelled) setStatus("unavailable");
          return;
        }
        if (cancelled) return;
        LightSensor.setUpdateInterval(250);
        subscriptionRef.current = LightSensor.addListener(
          (reading: LightSensorMeasurement) => {
            if (!Number.isFinite(reading.illuminance)) return;
            setIlluminance((previous) =>
              previous === null
                ? reading.illuminance
                : previous + 0.35 * (reading.illuminance - previous),
            );
            setStatus("active");
          },
        );
      } catch (error) {
        console.error("Failed to start light sensor:", error);
        if (!cancelled) setStatus("error");
      }
    })();
    return () => {
      cancelled = true;
      subscriptionRef.current?.remove();
      subscriptionRef.current = null;
    };
  }, [active, running]);

  useEffect(() => {
    if (illuminance === null) return;
    sumRef.current += illuminance;
    countRef.current += 1;
    setAverage(sumRef.current / countRef.current);
    setMinimum((current) =>
      current === null ? illuminance : Math.min(current, illuminance),
    );
    setMaximum((current) =>
      current === null ? illuminance : Math.max(current, illuminance),
    );
    setSamples((current) => [
      ...current.slice(-(HISTORY_LIMIT - 1)),
      illuminance,
    ]);
  }, [illuminance]);

  const reset = useCallback(() => {
    setMinimum(null);
    setMaximum(null);
    setAverage(0);
    setSamples([]);
    sumRef.current = 0;
    countRef.current = 0;
  }, []);
  const value = illuminance ?? 0;
  const category =
    value < 1
      ? "very-dark"
      : value < 50
        ? "dim"
        : value < 300
          ? "indoor"
          : value < 10000
            ? "bright"
            : "sunlight";

  return (
    <ToolPanel>
      <SensorStatus
        status={status === "checking" && !running ? "paused" : status}
      />
      {status === "unavailable" || status === "error" ? (
        <UnavailableMessage
          message={t("sensor.environmental.light-unavailable")}
        />
      ) : (
        <>
          <ThemedView style={{ alignItems: "center", gap: 2 }}>
            <ThemedText type={TextType.SM} style={{ color: theme.textTint }}>
              {t("sensor.environmental.illuminance")}
            </ThemedText>
            <ThemedText
              type={TextType.XXL}
              bold
              style={{ color: theme.primary }}
            >
              {value.toFixed(0)} lx
            </ThemedText>
            <ThemedText
              type={TextType.L}
              bold
              style={{ color: theme.tertiary }}
            >
              {t(`sensor.environmental.condition-${category}`)}
            </ThemedText>
          </ThemedView>
          <AnimatedGauge value={value} maximum={20000} />
          <SensorGraph values={samples} maximum={20000} unit="lx" />
          <ThemedView style={{ flexDirection: "row", gap: 8 }}>
            <Stat label={t("sensor.current")} value={illuminance} unit=" lx" />
            <Stat label={t("sensor.minimum")} value={minimum} unit=" lx" />
            <Stat label={t("sensor.average")} value={average} unit=" lx" />
            <Stat label={t("sensor.maximum")} value={maximum} unit=" lx" />
          </ThemedView>
        </>
      )}
      <ThemedView style={{ flexDirection: "row", gap: 8 }}>
        <ToolButton
          icon={running ? "pause-circle-outline" : "play-circle-outline"}
          label={t(running ? "sensor.pause" : "sensor.start")}
          onPress={() => setRunning((value) => !value)}
        />
        <ToolButton
          icon="refresh-outline"
          label={t("sensor.reset")}
          onPress={reset}
          secondary
        />
      </ThemedView>
    </ToolPanel>
  );
}

function ToolPanel({ children }: { children: React.ReactNode }) {
  const { theme } = useTheme();
  return (
    <ThemedView
      style={{
        padding: 16,
        gap: 16,
        borderWidth: 1,
        borderColor: theme.outlineVariant,
        borderRadius: 24,
        backgroundColor: theme.surface,
      }}
    >
      {children}
    </ThemedView>
  );
}

function SensorStatus({ status }: { status: ToolStatus | "paused" }) {
  const { t } = useTranslation();
  const { theme } = useTheme();
  const color =
    status === "active"
      ? theme.tertiary
      : status === "checking"
        ? theme.accentBlue
        : theme.error;
  return (
    <ThemedView style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
      <Ionicons
        name={status === "active" ? "radio-button-on" : "alert-circle-outline"}
        size={16}
        color={color}
      />
      <ThemedText type={TextType.SM} style={{ color: theme.textTint }}>
        {t(`sensor.environmental.status-${status}`)}
      </ThemedText>
    </ThemedView>
  );
}

function AnimatedGauge({ value, maximum }: { value: number; maximum: number }) {
  const { t } = useTranslation();
  const { theme } = useTheme();
  const progress = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(progress, {
      toValue: Math.min(1, Math.max(0, value / maximum)),
      duration: 180,
      useNativeDriver: false,
    }).start();
  }, [maximum, progress, value]);
  const width = progress.interpolate({
    inputRange: [0, 1],
    outputRange: ["0%", "100%"],
  });
  return (
    <ThemedView style={{ gap: 6 }}>
      <View
        style={{
          height: 14,
          overflow: "hidden",
          borderRadius: 8,
          backgroundColor: theme.surfaceVariant,
        }}
      >
        <Animated.View
          style={{
            width,
            height: "100%",
            borderRadius: 8,
            backgroundColor: theme.primaryContainer,
          }}
        />
      </View>
      <ThemedView
        style={{ flexDirection: "row", justifyContent: "space-between" }}
      >
        <ThemedText type={TextType.XSM} style={{ color: theme.textTint }}>
          0
        </ThemedText>
        <ThemedText type={TextType.XSM} style={{ color: theme.textTint }}>
          {t("sensor.environmental.gauge-maximum", {
            value: maximum.toLocaleString(),
          })}
        </ThemedText>
      </ThemedView>
    </ThemedView>
  );
}

function SensorGraph({
  values,
  maximum,
  unit,
}: {
  values: number[];
  maximum: number;
  unit: string;
}) {
  const { t } = useTranslation();
  const { theme } = useTheme();
  const [width, setWidth] = useState(0);
  const height = 120;
  const onLayout = useCallback(
    (event: { nativeEvent: { layout: { width: number } } }) => {
      setWidth(event.nativeEvent.layout.width);
    },
    [],
  );
  const points = values.map((value, index) => ({
    x: values.length < 2 ? width / 2 : (index / (values.length - 1)) * width,
    y: height - 8 - (Math.min(maximum, Math.max(0, value)) / maximum) * 104,
  }));
  return (
    <ThemedView style={{ gap: 6 }}>
      <ThemedText type={TextType.SM} style={{ color: theme.textTint }}>
        {t("sensor.environmental.recent-readings")}
      </ThemedText>
      <View
        onLayout={onLayout}
        style={{
          height,
          overflow: "hidden",
          borderRadius: 16,
          backgroundColor: theme.surfaceVariant,
        }}
      >
        {[0.25, 0.5, 0.75].map((position) => (
          <View
            key={position}
            style={{
              position: "absolute",
              top: height * position,
              width: "100%",
              borderTopWidth: StyleSheet.hairlineWidth,
              borderColor: theme.outlineVariant,
            }}
          />
        ))}
        {points.slice(1).map((point, index) => {
          const previous = points[index];
          const dx = point.x - previous.x;
          const dy = point.y - previous.y;
          const length = Math.hypot(dx, dy);
          const angle = (Math.atan2(dy, dx) * 180) / Math.PI;
          return (
            <View
              key={index}
              style={{
                position: "absolute",
                left: (previous.x + point.x - length) / 2,
                top: (previous.y + point.y) / 2 - 1.5,
                width: length,
                height: 3,
                borderRadius: 2,
                backgroundColor: theme.primary,
                transform: [{ rotate: `${angle}deg` }],
              }}
            />
          );
        })}
      </View>
      <ThemedText type={TextType.XSM} style={{ color: theme.textTint }}>
        {t("sensor.environmental.graph-scale", {
          maximum: maximum.toLocaleString(),
          unit,
        })}
      </ThemedText>
    </ThemedView>
  );
}

function Reading({ label, value }: { label: string; value: number }) {
  const { theme } = useTheme();
  return (
    <ThemedView
      style={{
        flex: 1,
        alignItems: "center",
        padding: 10,
        borderRadius: 14,
        backgroundColor: theme.surfaceVariant,
      }}
    >
      <ThemedText type={TextType.XSM} style={{ color: theme.textTint }}>
        {label}
      </ThemedText>
      <ThemedText type={TextType.M} bold>
        {value.toFixed(1)} µT
      </ThemedText>
    </ThemedView>
  );
}

function Stat({
  label,
  value,
  unit,
}: {
  label: string;
  value: number | null;
  unit: string;
}) {
  const { theme } = useTheme();
  return (
    <ThemedView
      style={{
        flex: 1,
        alignItems: "center",
        gap: 2,
        padding: 8,
        borderRadius: 14,
        backgroundColor: theme.surfaceVariant,
      }}
    >
      <ThemedText type={TextType.XSM} style={{ color: theme.textTint }}>
        {label}
      </ThemedText>
      <ThemedText type={TextType.SM} bold>
        {value === null ? "—" : value.toFixed(value < 10 ? 1 : 0)}
        {unit}
      </ThemedText>
    </ThemedView>
  );
}

function ToolButton({
  icon,
  label,
  onPress,
  secondary = false,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  onPress: () => void;
  secondary?: boolean;
}) {
  const { theme } = useTheme();
  const foreground = secondary
    ? theme.onSecondaryContainer
    : theme.onPrimaryContainer;
  return (
    <TouchableOpacity
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      activeOpacity={0.75}
      style={{
        flex: 1,
        minHeight: 48,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        gap: 6,
        paddingHorizontal: 8,
        borderRadius: 14,
        backgroundColor: secondary
          ? theme.secondaryContainer
          : theme.primaryContainer,
      }}
    >
      <Ionicons name={icon} size={18} color={foreground} />
      <ThemedText
        type={TextType.SM}
        bold
        style={{ flexShrink: 1, textAlign: "center", color: foreground }}
      >
        {label}
      </ThemedText>
    </TouchableOpacity>
  );
}

function UnavailableMessage({ message }: { message: string }) {
  const { theme } = useTheme();
  return (
    <ThemedView
      style={{
        flexDirection: "row",
        gap: 8,
        padding: 14,
        borderRadius: 14,
        backgroundColor: theme.errorContainer,
      }}
    >
      <Ionicons name="warning-outline" size={20} color={theme.error} />
      <ThemedText style={{ flex: 1, color: theme.onErrorContainer }}>
        {message}
      </ThemedText>
    </ThemedView>
  );
}
