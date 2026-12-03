import { TextType, ThemedText } from "@/components/ThemedText";
import { ThemedView } from "@/components/ThemedView";
import Compass from "@/components/sensor/Compass";
import SensorHelp from "@/components/sensor/SensorHelp";
import { useTheme } from "@/theme/ThemeContext";
import { getMagnitude, getSensorAngles } from "@/utils/sensorMath";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { Ionicons } from "@expo/vector-icons";
import Slider from "@react-native-community/slider";
import { createAudioPlayer, type AudioPlayer } from "expo-audio";
import * as Haptics from "expo-haptics";
import { useFocusEffect, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import TouchableOpacity from "@/components/PressedButton";
import {
  AppState,
  Animated,
  Dimensions,
  StyleSheet,
  Vibration,
  View,
} from "react-native";
import CustomScrollView from "@/components/CustomScrollView";
import BackBtnWithTitle from "@/components/BackBtnWithTitle";
import { useAccelerometer } from "@/components/sensor/useAccelerometer";
import EnvironmentalTool from "@/components/sensor/EnvironmentalTools";
import BarometerTool from "@/components/sensor/BarometerTool";
import LocationToolScreen from "@/components/sensor/LocationTools";
import RotationTool from "@/components/sensor/RotationTool";
import SoundMeter from "@/components/sensor/SoundTools";
import StepCounterTool from "@/components/sensor/StepCounterTool";
import { useFeatureUsage } from "@/features/useFeatureUsage";

const SETTINGS_KEY = "sensor_toolkit_settings_v1";
const GRAVITY = 9.80665;
const LEVEL_TOLERANCE = 1.5;
const ALERT_TONE_PREFIX = "data:audio/wav;base64,";
// Limit playback to the byte count declared in the embedded WAV's RIFF header.
const ALERT_TONE_BYTES = 1004;
const ALERT_TONE =
  "data:audio/wav;base64,UklGRuQDAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YcADAACAn6+qknFXUF99nK6rlHRZUF16mq6tl3dbUFt3l62umnpdUFl0lKuunH1fUFdxkqqvn4BhUVZuj6mwoYNkUlVsjKewo4ZmUlNpiaWwpYlpU1JmhqOwp4xsVVJkg6GwqY9uVlFhgJ+vqpJxV1BffZyuq5R0WVBdepqurZd3W1Bbd5etrpp6XVBZdJSrrpx9X1BXcZKqr5+AYVFWbo+psKGDZFJVbIynsKOGZlJTaYmlsKWJaVNSZoajsKeMbFVSZIOhsKmPblZRYYCfr6qScVdQX32crquUdFlQXXqarq2Xd1tQW3eXra6ael1QWXSUq66cfV9QV3GSqq+fgGFRVm6PqbChg2RSVWyMp7CjhmZSU2mJpbCliWlTUmaGo7CnjGxVUmSDobCpj25WUWGAn6+qknFXUF99nK6rlHRZUF16mq6tl3dbUFt3l62umnpdUFl0lKuunH1fUFdxkqqvn4BhUVZuj6mwoYNkUlVsjKewo4ZmUlNpiaWwpYlpU1JmhqOwp4xsVVJkg6GwqY9uVlFhgJ+vqpJxV1BffZyuq5R0WVBdepqurZd3W1Bbd5etrpp6XVBZdJSrrpx9X1BXcZKqr5+AYVFWbo+psKGDZFJVbIynsKOGZlJTaYmlsKWJaVNSZoajsKeMbFVSZIOhsKmPblZRYYCfr6qScVdQX32crquUdFlQXXqarq2Xd1tQW3eXra6ael1QWXSUq66cfV9QV3GSqq+fgGFRVm6PqbChg2RSVWyMp7CjhmZSU2mJpbCliWlTUmaGo7CnjGxVUmSDobCpj25WUWGAn6+qknFXUF99nK6rlHRZUF16mq6tl3dbUFt3l62umnpdUFl0lKuunH1fUFdxkqqvn4BhUVZuj6mwoYNkUlVsjKewo4ZmUlNpiaWwpYlpU1JmhqOwp4xsVVJkg6GwqY9uVlFhgJ+vqpJxV1BffZyuq5R0WVBdepqurZd3W1Bbd5etrpp6XVBZdJSrrpx9X1BXcZKqr5+AYVFWbo+psKGDZFJVbIynsKOGZlJTaYmlsKWJaVNSZoajsKeMbFVSZIOhsKmPblZRYYCfr6qScVdQX32crquUdFlQXXqarq2Xd1tQW3eXra6ael1QWXSUq66cfV9QV3GSqq+fgGFRVm6PqbChg2RSVWyMp7CjhmZSU2mJpbCliWlTUmaGo7CnjGxVUmSDobCpj25WUWGAn6+qknFXUF99nK6rlHRZUF16mq6tl3dbUFt3l62umnpdUFl0lKuunH1fUFdxkqqvn4BhUVZuj6mwo4NlUlVsjKewo4ZmUlNpiaWwpYlpU1JmhqOwp4xsVVJkg6GwqY9uVlFhgJ+vqpJxV1BffZyuq5R0WVBdepqurZd3W1Bbd5etrpp6XVBZdJSrrpx9X1BXcZKqr5+AYVFWbo+psKGDZFJVbIynsKOGZlJTaYmlsKWJaVNSZoajsKeMbFVSZIOhsKmPblZRYYCfr6qScVdQX32crquUdFlQXXqarq2Xd1tQW3eXra6ael1QWXSUq66cfV9QV3GSqq+fgGFRVm6PqbChg2RSVWyMp7CjhmZSU2mJpbCliWlTUmaGo7CnjGxVUmSDobCpj25WUWGAn6+qknFXUF99nK6rlHRZUF16mq6tl3dbUFt3l62umnpdUFl0lKuunH1fUFdxkqqvn4BhUVZuj6mwoYM=";

const ALERT_TONE_SOURCE = `${ALERT_TONE.slice(
  0,
  ALERT_TONE_PREFIX.length + Math.ceil(ALERT_TONE_BYTES / 3) * 4 - 1,
)}=`;
const TOOL_IDS = [
  "compass",
  "level",
  "inclinometer",
  "rotation",
  "motion",
  "steps",
  "vibration",
  "barometer",
  "magnetic",
  "light",
  "gps",
  "speedometer",
  "distance",
  "altimeter",
  "sound",
] as const;
type ToolId = (typeof TOOL_IDS)[number];
type LocationToolId = "gps" | "speedometer" | "distance" | "altimeter";
type AxisValues = { pitch: number; roll: number };
type StoredSettings = {
  calibration: Partial<Record<ToolId, AxisValues>>;
  zero: Partial<Record<ToolId, AxisValues>>;
  levelMode: "horizontal" | "vertical" | "flat";
  sensitivity: number;
  haptics: boolean;
  sound: boolean;
};

const DEFAULT_SETTINGS: StoredSettings = {
  calibration: {},
  zero: {},
  levelMode: "horizontal",
  sensitivity: 65,
  haptics: true,
  sound: false,
};

function isToolId(value: string | undefined): value is ToolId {
  return TOOL_IDS.some((tool) => tool === value);
}

function isLocationToolId(tool: ToolId): tool is LocationToolId {
  return (
    tool === "gps" ||
    tool === "speedometer" ||
    tool === "distance" ||
    tool === "altimeter"
  );
}

function isValidAxisValues(value: unknown): value is AxisValues {
  if (!value || typeof value !== "object") return false;
  const axes = value as Record<string, unknown>;
  return (
    typeof axes.pitch === "number" &&
    Number.isFinite(axes.pitch) &&
    typeof axes.roll === "number" &&
    Number.isFinite(axes.roll)
  );
}

function clamp(value: number, min: number, max: number) {
  return Math.max(min, Math.min(max, value));
}

export default function SensorToolScreen() {
  const { t } = useTranslation();
  const { theme } = useTheme();
  const { tool: routeTool } = useLocalSearchParams<{ tool?: string }>();
  const tool = isToolId(routeTool) ? routeTool : "level";
  useFeatureUsage(`sensor-${tool}`);
  const [focused, setFocused] = useState(false);
  const [settings, setSettings] = useState<StoredSettings>(DEFAULT_SETTINGS);
  const [settingsLoaded, setSettingsLoaded] = useState(false);
  const [settingsError, setSettingsError] = useState(false);
  const [appActive, setAppActive] = useState(
    AppState.currentState === "active",
  );
  const [levelMode, setLevelMode] = useState<
    "horizontal" | "vertical" | "flat"
  >("horizontal");
  const [motionRunning, setMotionRunning] = useState(true);
  const [vibrationRunning, setVibrationRunning] = useState(true);
  const [moving, setMoving] = useState(false);
  const [motionPeak, setMotionPeak] = useState(0);
  const [vibrationSamples, setVibrationSamples] = useState<number[]>([]);
  const [vibrationAverage, setVibrationAverage] = useState(0);
  const [vibrationPeak, setVibrationPeak] = useState(0);
  const vibrationTotalRef = useRef(0);
  const vibrationCountRef = useRef(0);
  const alertPlayerRef = useRef<AudioPlayer | null>(null);
  const previousMovingRef = useRef(false);
  const previousLevelledRef = useRef(false);

  useFocusEffect(
    useCallback(() => {
      setFocused(true);
      return () => setFocused(false);
    }, []),
  );

  useEffect(() => {
    const subscription = AppState.addEventListener("change", (state) => {
      setAppActive(state === "active");
    });
    return () => subscription.remove();
  }, []);

  useEffect(() => {
    let cancelled = false;
    void AsyncStorage.getItem(SETTINGS_KEY)
      .then((stored) => {
        if (!stored || cancelled) return;
        const parsed: unknown = JSON.parse(stored);
        if (!parsed || typeof parsed !== "object") return;
        const value = parsed as Record<string, unknown>;
        const calibration: StoredSettings["calibration"] = {};
        const zero: StoredSettings["zero"] = {};
        for (const id of TOOL_IDS) {
          if (
            isValidAxisValues(
              (value.calibration as Record<string, unknown>)?.[id],
            )
          ) {
            calibration[id] = (value.calibration as Record<string, AxisValues>)[
              id
            ];
          }
          if (
            isValidAxisValues((value.zero as Record<string, unknown>)?.[id])
          ) {
            zero[id] = (value.zero as Record<string, AxisValues>)[id];
          }
        }
        const storedLevelMode =
          value.levelMode === "vertical" || value.levelMode === "flat"
            ? value.levelMode
            : "horizontal";
        setLevelMode(storedLevelMode);
        setSettings({
          calibration,
          zero,
          levelMode: storedLevelMode,
          sensitivity:
            typeof value.sensitivity === "number" &&
            Number.isFinite(value.sensitivity)
              ? clamp(value.sensitivity, 0, 100)
              : DEFAULT_SETTINGS.sensitivity,
          haptics:
            typeof value.haptics === "boolean"
              ? value.haptics
              : DEFAULT_SETTINGS.haptics,
          sound:
            typeof value.sound === "boolean"
              ? value.sound
              : DEFAULT_SETTINGS.sound,
        });
      })
      .catch((error) => {
        console.error("Failed to load sensor toolkit settings:", error);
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
    void AsyncStorage.setItem(SETTINGS_KEY, JSON.stringify(settings)).catch(
      (error) => {
        console.error("Failed to save sensor toolkit settings:", error);
        setSettingsError(true);
      },
    );
  }, [settings, settingsLoaded]);

  useEffect(() => {
    if (!settings.sound) return;
    try {
      alertPlayerRef.current = createAudioPlayer(ALERT_TONE_SOURCE);
    } catch (error) {
      console.error("Failed to prepare motion alert sound:", error);
      setSettingsError(true);
    }
    return () => {
      alertPlayerRef.current?.remove();
      alertPlayerRef.current = null;
    };
  }, [focused, settings.sound]);

  const isRunning =
    tool === "compass"
      ? false
      : tool === "motion"
        ? motionRunning
        : tool === "vibration"
          ? vibrationRunning
          : true;
  const usesAccelerometer = [
    "level",
    "inclinometer",
    "motion",
    "vibration",
  ].includes(tool);
  const { reading, status } = useAccelerometer(
    focused && appActive && isRunning && usesAccelerometer,
  );
  const rawAngles = useMemo(
    () => (reading ? getSensorAngles(reading.gravity) : { pitch: 0, roll: 0 }),
    [reading],
  );
  const levelReferenceAngles =
    levelMode === "vertical"
      ? {
          pitch: rawAngles.pitch,
          roll: 90 - Math.abs(rawAngles.roll),
        }
      : rawAngles;
  const measurementAngles = tool === "level" ? levelReferenceAngles : rawAngles;
  const calibration = settings.calibration[tool] ?? { pitch: 0, roll: 0 };
  const zero = settings.zero[tool] ?? { pitch: 0, roll: 0 };
  const correctedAngles = {
    pitch: measurementAngles.pitch - calibration.pitch - zero.pitch,
    roll: measurementAngles.roll - calibration.roll - zero.roll,
  };
  const linear = reading
    ? {
        x: reading.linear.x * GRAVITY,
        y: reading.linear.y * GRAVITY,
        z: reading.linear.z * GRAVITY,
      }
    : { x: 0, y: 0, z: 0 };
  const linearMagnitude = reading ? getMagnitude(reading.linear) : 0;
  const motionIntensity = linearMagnitude * GRAVITY;
  const motionThreshold = 0.2 - (settings.sensitivity / 100) * 0.18;
  const isLevelled =
    levelMode === "horizontal"
      ? Math.abs(correctedAngles.roll) <= LEVEL_TOLERANCE
      : levelMode === "vertical"
        ? Math.max(
            Math.abs(correctedAngles.pitch),
            Math.abs(correctedAngles.roll),
          ) <= LEVEL_TOLERANCE
        : Math.max(
            Math.abs(correctedAngles.pitch),
            Math.abs(correctedAngles.roll),
          ) <= LEVEL_TOLERANCE;

  const saveAxisSetting = useCallback(
    (section: "calibration" | "zero", value: AxisValues | null) => {
      setSettings((current) => {
        const nextValues = { ...current[section] };
        if (value) nextValues[tool] = value;
        else delete nextValues[tool];
        return { ...current, [section]: nextValues };
      });
    },
    [tool],
  );

  const triggerAlerts = useCallback(() => {
    if (settings.haptics) {
      Vibration.vibrate(140);
    }
    const player = alertPlayerRef.current;
    if (settings.sound && player) {
      void player
        .seekTo(0)
        .then(() => player.play())
        .catch((error) => console.error("Failed to play motion alert:", error));
    }
  }, [settings.haptics, settings.sound]);

  useEffect(() => {
    if (tool !== "motion" || !motionRunning || !reading) return;
    const nextMoving = linearMagnitude >= motionThreshold;
    setMoving(nextMoving);
    setMotionPeak((peak) => Math.max(peak, motionIntensity));
    if (nextMoving && !previousMovingRef.current) triggerAlerts();
    previousMovingRef.current = nextMoving;
  }, [
    linearMagnitude,
    motionIntensity,
    motionRunning,
    motionThreshold,
    reading,
    tool,
    triggerAlerts,
  ]);

  useEffect(() => {
    if (tool !== "level" || !reading) return;
    if (isLevelled && !previousLevelledRef.current && settings.haptics) {
      void Haptics.notificationAsync(
        Haptics.NotificationFeedbackType.Success,
      ).catch((error) =>
        console.error("Failed to provide level haptic feedback:", error),
      );
    }
    previousLevelledRef.current = isLevelled;
  }, [isLevelled, reading, settings.haptics, tool]);

  useEffect(() => {
    if (tool !== "vibration" || !vibrationRunning || !reading) return;
    const value = linearMagnitude * GRAVITY;
    vibrationTotalRef.current += value;
    vibrationCountRef.current += 1;
    setVibrationAverage(vibrationTotalRef.current / vibrationCountRef.current);
    setVibrationPeak((peak) => Math.max(peak, value));
    setVibrationSamples((samples) => [...samples.slice(-47), value]);
  }, [linearMagnitude, reading, tool, vibrationRunning]);

  const heading = t(`sensor.tool.${tool}.title`);
  const toolDescription = t(`sensor.tool.${tool}.description`);
  const isLocationTool = isLocationToolId(tool);
  const statusText =
    status === "active"
      ? t("sensor.status-active")
      : status === "checking"
        ? t("sensor.status-checking")
        : status === "unavailable"
          ? t("sensor.status-unavailable")
          : t("sensor.status-error");

  return (
    <ThemedView style={{ flex: 1 }} useTheme>
      <BackBtnWithTitle
        title={heading}
        rightElement={<SensorHelp tool={tool} title={heading} />}
      />
      <CustomScrollView>
        <ThemedView
          style={{
            paddingHorizontal: 16,
            paddingTop: 16,
            paddingBottom: 28,
            gap: 18,
          }}
        >
          <ThemedView
            style={{
              padding: 16,
              gap: 8,
              borderRadius: 20,
              backgroundColor: theme.surfaceVariant,
            }}
          >
            <ThemedText type={TextType.M} style={{ color: theme.textTint }}>
              {toolDescription}
            </ThemedText>
            {tool !== "magnetic" &&
              tool !== "light" &&
              tool !== "sound" &&
              tool !== "steps" &&
              tool !== "barometer" &&
              tool !== "rotation" &&
              !isLocationTool && (
                <ThemedView
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    gap: 6,
                    backgroundColor: "transparent",
                  }}
                >
                  {tool === "compass" ? (
                    <ThemedText
                      type={TextType.SM}
                      style={{ color: theme.textTint }}
                    >
                      {t("sensor.magnetometer-required")}
                    </ThemedText>
                  ) : (
                    <>
                      <Ionicons
                        name={
                          status === "active"
                            ? "radio-button-on"
                            : "alert-circle"
                        }
                        size={16}
                        color={
                          status === "active"
                            ? theme.tertiary
                            : status === "checking"
                              ? theme.accentBlue
                              : theme.error
                        }
                      />
                      <ThemedText
                        type={TextType.SM}
                        style={{ color: theme.textTint }}
                      >
                        {status === "checking" && !isRunning
                          ? t("sensor.status-stopped")
                          : statusText}
                      </ThemedText>
                    </>
                  )}
                </ThemedView>
              )}
          </ThemedView>

          {(status === "unavailable" || status === "error") &&
            isRunning &&
            usesAccelerometer && (
              <Notice message={t("sensor.accelerometer-unavailable")} />
            )}
          {settingsError && <Notice message={t("sensor.settings-error")} />}

          {tool === "compass" && <Compass active={focused && appActive} />}
          {tool === "level" && (
            <LevelTool
              angle={correctedAngles}
              levelMode={levelMode}
              setLevelMode={(mode) => {
                setLevelMode(mode);
                setSettings((current) => ({ ...current, levelMode: mode }));
              }}
              isLevelled={isLevelled}
              hapticsEnabled={settings.haptics}
              onToggleHaptics={() =>
                setSettings((current) => ({
                  ...current,
                  haptics: !current.haptics,
                }))
              }
              onCalibrate={() =>
                saveAxisSetting("calibration", levelReferenceAngles)
              }
              onReset={() => saveAxisSetting("calibration", null)}
            />
          )}
          {tool === "inclinometer" && (
            <InclinometerTool
              angle={correctedAngles}
              onCalibrate={() => {
                saveAxisSetting("calibration", rawAngles);
                saveAxisSetting("zero", null);
              }}
              onSetZero={() =>
                saveAxisSetting("zero", {
                  pitch: rawAngles.pitch - calibration.pitch,
                  roll: rawAngles.roll - calibration.roll,
                })
              }
              onResetZero={() => saveAxisSetting("zero", null)}
              onResetMeasurement={() => {
                saveAxisSetting("calibration", null);
                saveAxisSetting("zero", null);
              }}
            />
          )}
          {tool === "motion" && (
            <MotionTool
              running={motionRunning}
              setRunning={setMotionRunning}
              moving={moving}
              intensity={motionIntensity}
              peak={motionPeak}
              sensitivity={settings.sensitivity}
              setSensitivity={(sensitivity) =>
                setSettings((current) => ({ ...current, sensitivity }))
              }
              onReset={() => {
                setMoving(false);
                setMotionPeak(0);
                previousMovingRef.current = moving;
              }}
            />
          )}
          {tool === "vibration" && (
            <VibrationTool
              running={vibrationRunning}
              setRunning={setVibrationRunning}
              samples={vibrationSamples}
              average={vibrationAverage}
              peak={vibrationPeak}
              axes={linear}
              current={motionIntensity}
              onReset={() => {
                setVibrationSamples([]);
                setVibrationAverage(0);
                setVibrationPeak(0);
                vibrationTotalRef.current = 0;
                vibrationCountRef.current = 0;
              }}
            />
          )}
          {(tool === "magnetic" || tool === "light") && (
            <EnvironmentalTool
              tool={tool}
              active={focused && appActive}
              onDisturbance={triggerAlerts}
            />
          )}
          {isLocationTool && (
            <LocationToolScreen
              tool={tool}
              active={focused && appActive}
              screenFocused={focused}
            />
          )}
          {tool === "sound" && (
            <SoundMeter active={focused} appActive={appActive} />
          )}
          {tool === "steps" && (
            <StepCounterTool active={focused && appActive} />
          )}
          {tool === "barometer" && (
            <BarometerTool active={focused && appActive} />
          )}
          {tool === "rotation" && (
            <RotationTool active={focused && appActive} />
          )}

          {(tool === "motion" || tool === "magnetic") && (
            <AlertSettings
              haptics={settings.haptics}
              sound={settings.sound}
              onToggleHaptics={() =>
                setSettings((current) => ({
                  ...current,
                  haptics: !current.haptics,
                }))
              }
              onToggleSound={() =>
                setSettings((current) => ({
                  ...current,
                  sound: !current.sound,
                }))
              }
            />
          )}
        </ThemedView>
      </CustomScrollView>
    </ThemedView>
  );
}

function Panel({ children }: { children: React.ReactNode }) {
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

function ValueReadout({
  label,
  value,
  unit,
}: {
  label: string;
  value: string;
  unit?: string;
}) {
  const { theme } = useTheme();
  return (
    <ThemedView
      style={{
        flex: 1,
        alignItems: "center",
        gap: 2,
        paddingVertical: 12,
        borderRadius: 16,
        backgroundColor: theme.surfaceVariant,
      }}
    >
      <ThemedText type={TextType.SM} style={{ color: theme.textTint }}>
        {label}
      </ThemedText>
      <ThemedText type={TextType.XL} bold style={{ color: theme.primary }}>
        {value}
        {unit}
      </ThemedText>
    </ThemedView>
  );
}

function LevelTool({
  angle,
  levelMode,
  setLevelMode,
  isLevelled,
  hapticsEnabled,
  onToggleHaptics,
  onCalibrate,
  onReset,
}: {
  angle: AxisValues;
  levelMode: "horizontal" | "vertical" | "flat";
  setLevelMode: (mode: "horizontal" | "vertical" | "flat") => void;
  isLevelled: boolean;
  hapticsEnabled: boolean;
  onToggleHaptics: () => void;
  onCalibrate: () => void;
  onReset: () => void;
}) {
  const { t } = useTranslation();
  const { theme } = useTheme();
  const bubbleX = useRef(new Animated.Value(0)).current;
  const bubbleY = useRef(new Animated.Value(0)).current;
  const screenWidth = Dimensions.get("window").width;
  const bubbleTravel = Math.min(screenWidth * 0.28, 86);
  const horizontalBubbleLevelled =
    levelMode === "horizontal"
      ? Math.abs(angle.roll) <= LEVEL_TOLERANCE
      : levelMode === "flat"
        ? isLevelled
        : false;
  const verticalBubbleLevelled =
    levelMode === "vertical" || levelMode === "flat" ? isLevelled : false;

  useEffect(() => {
    Animated.spring(bubbleX, {
      toValue: clamp(angle.roll, -45, 45) * (bubbleTravel / 45),
      useNativeDriver: true,
      stiffness: 100,
      damping: 16,
      mass: 0.7,
    }).start();
    Animated.spring(bubbleY, {
      toValue: clamp(angle.pitch, -45, 45) * (bubbleTravel / 45),
      useNativeDriver: true,
      stiffness: 100,
      damping: 16,
      mass: 0.7,
    }).start();
  }, [angle.pitch, angle.roll, bubbleTravel, bubbleX, bubbleY]);

  const modes = ["horizontal", "vertical", "flat"] as const;
  return (
    <Panel>
      <ThemedView
        style={{ flexDirection: "row", gap: 8, backgroundColor: "transparent" }}
      >
        {modes.map((mode) => (
          <Chip
            key={mode}
            label={t(`sensor.mode-${mode}`)}
            selected={levelMode === mode}
            onPress={() => setLevelMode(mode)}
          />
        ))}
      </ThemedView>
      <ThemedView
        style={{
          height: 190,
          alignItems: "center",
          justifyContent: "center",
          overflow: "hidden",
          borderRadius: 22,
          backgroundColor: theme.surfaceVariant,
        }}
      >
        <ThemedView
          style={{
            width: "84%",
            height: 64,
            alignItems: "center",
            justifyContent: "center",
            borderWidth: 5,
            borderColor: theme.outline,
            borderRadius: 34,
            backgroundColor: theme.background,
          }}
        >
          <ThemedView
            style={{
              position: "absolute",
              width: 4,
              height: 42,
              borderRadius: 2,
              backgroundColor: theme.outlineVariant,
            }}
          />
          <Animated.View
            style={{
              position: "absolute",
              width: 38,
              height: 38,
              borderRadius: 19,
              borderWidth: 2,
              borderColor: theme.onPrimaryContainer,
              backgroundColor: horizontalBubbleLevelled
                ? theme.tertiary
                : theme.primaryContainer,
              transform: [{ translateX: bubbleX }],
              shadowColor: "#000",
              shadowOpacity: 0.22,
              shadowRadius: 5,
              elevation: 3,
            }}
          />
        </ThemedView>
        <ThemedView
          style={{
            position: "absolute",
            left: 18,
            top: 18,
            bottom: 18,
            width: 54,
            alignItems: "center",
            justifyContent: "center",
            borderWidth: 3,
            borderColor: theme.outline,
            borderRadius: 28,
            backgroundColor: theme.background,
          }}
        >
          <ThemedView
            style={{
              position: "absolute",
              width: 34,
              height: 3,
              backgroundColor: theme.outlineVariant,
            }}
          />
          <Animated.View
            style={{
              position: "absolute",
              width: 32,
              height: 32,
              borderRadius: 16,
              backgroundColor: verticalBubbleLevelled
                ? theme.tertiary
                : levelMode === "horizontal"
                  ? theme.surfaceVariant
                  : theme.primaryContainer,
              transform: [{ translateY: bubbleY }],
            }}
          />
        </ThemedView>
        <ThemedText
          type={TextType.L}
          bold
          style={{
            position: "absolute",
            bottom: 12,
            color: isLevelled ? theme.tertiary : theme.textTint,
          }}
        >
          {isLevelled ? t("sensor.levelled") : t("sensor.not-levelled")}
        </ThemedText>
      </ThemedView>
      <ThemedView style={{ flexDirection: "row", gap: 10 }}>
        <ValueReadout
          label={t("sensor.pitch")}
          value={angle.pitch.toFixed(1)}
          unit="°"
        />
        <ValueReadout
          label={t("sensor.roll")}
          value={angle.roll.toFixed(1)}
          unit="°"
        />
      </ThemedView>
      <ThemedView style={{ flexDirection: "row", gap: 10 }}>
        <ActionButton
          icon="locate-outline"
          label={t("sensor.calibrate")}
          onPress={onCalibrate}
        />
        <ActionButton
          icon="refresh-outline"
          label={t("sensor.reset-calibration")}
          onPress={onReset}
          secondary
        />
      </ThemedView>
      <ActionButton
        icon={hapticsEnabled ? "phone-portrait" : "phone-portrait-outline"}
        label={`${t("sensor.haptic-feedback")}: ${t(hapticsEnabled ? "sensor.on" : "sensor.off")}`}
        onPress={onToggleHaptics}
        secondary={!hapticsEnabled}
      />
    </Panel>
  );
}

function InclinometerTool({
  angle,
  onCalibrate,
  onSetZero,
  onResetZero,
  onResetMeasurement,
}: {
  angle: AxisValues;
  onCalibrate: () => void;
  onSetZero: () => void;
  onResetZero: () => void;
  onResetMeasurement: () => void;
}) {
  const { t } = useTranslation();
  const { theme } = useTheme();
  const indicator = useRef(new Animated.Value(0)).current;
  const [axis, setAxis] = useState<"pitch" | "roll">("pitch");
  const measuredAngle = angle[axis];

  useEffect(() => {
    Animated.spring(indicator, {
      toValue: clamp(measuredAngle, -90, 90),
      useNativeDriver: true,
      stiffness: 100,
      damping: 18,
    }).start();
  }, [indicator, measuredAngle]);

  const rotate = indicator.interpolate({
    inputRange: [-90, 90],
    outputRange: ["-90deg", "90deg"],
    extrapolate: "clamp",
  });
  return (
    <Panel>
      <ThemedView style={{ flexDirection: "row", gap: 8 }}>
        {(["pitch", "roll"] as const).map((value) => (
          <Chip
            key={value}
            label={t(`sensor.${value}`)}
            selected={axis === value}
            onPress={() => setAxis(value)}
          />
        ))}
      </ThemedView>
      <ThemedView
        style={{
          height: 176,
          alignItems: "center",
          justifyContent: "flex-end",
          overflow: "hidden",
          borderRadius: 20,
          backgroundColor: theme.surfaceVariant,
        }}
      >
        <View
          style={{
            position: "absolute",
            top: 4,
            width: 216,
            height: 216,
            borderWidth: 9,
            borderColor: theme.outline,
            borderRadius: 108,
          }}
        />
        <ThemedView
          style={{
            position: "absolute",
            bottom: 35,
            width: 12,
            height: 12,
            borderRadius: 6,
            backgroundColor: theme.primary,
            zIndex: 2,
          }}
        />
        <Animated.View
          style={{
            position: "absolute",
            bottom: 40,
            width: 4,
            height: 90,
            borderRadius: 4,
            backgroundColor: theme.error,
            transform: [{ rotate }],
          }}
        />
        <ThemedText
          type={TextType.SM}
          style={{
            position: "absolute",
            left: 22,
            bottom: 18,
            color: theme.textTint,
          }}
        >
          -90°
        </ThemedText>
        <ThemedText
          type={TextType.SM}
          style={{
            position: "absolute",
            right: 22,
            bottom: 18,
            color: theme.textTint,
          }}
        >
          +90°
        </ThemedText>
      </ThemedView>
      <ThemedView style={{ flexDirection: "row", gap: 10 }}>
        <ValueReadout
          label={t("sensor.pitch")}
          value={angle.pitch.toFixed(1)}
          unit="°"
        />
        <ValueReadout
          label={t("sensor.roll")}
          value={angle.roll.toFixed(1)}
          unit="°"
        />
      </ThemedView>
      <ThemedView style={{ flexDirection: "row", gap: 8 }}>
        <ActionButton
          icon="locate-outline"
          label={t("sensor.calibrate")}
          onPress={onCalibrate}
        />
        <ActionButton
          icon="radio-button-on-outline"
          label={t("sensor.set-zero")}
          onPress={onSetZero}
          secondary
        />
      </ThemedView>
      <ThemedView style={{ flexDirection: "row", gap: 8 }}>
        <ActionButton
          icon="refresh-outline"
          label={t("sensor.reset-zero")}
          onPress={onResetZero}
          secondary
        />
        <ActionButton
          icon="trash-outline"
          label={t("sensor.reset-measurement")}
          onPress={onResetMeasurement}
          secondary
        />
      </ThemedView>
    </Panel>
  );
}

function MotionTool({
  running,
  setRunning,
  moving,
  intensity,
  peak,
  sensitivity,
  setSensitivity,
  onReset,
}: {
  running: boolean;
  setRunning: (running: boolean) => void;
  moving: boolean;
  intensity: number;
  peak: number;
  sensitivity: number;
  setSensitivity: (value: number) => void;
  onReset: () => void;
}) {
  const { t } = useTranslation();
  const { theme } = useTheme();
  const screenWidth = Dimensions.get("window").width;
  const barWidth = Math.min(screenWidth - 80, 320);
  const barAnim = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(barAnim, {
      toValue: clamp(intensity / 6, 0, 1),
      duration: 120,
      useNativeDriver: false,
    }).start();
  }, [barAnim, intensity]);
  const width = barAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0, barWidth],
  });

  return (
    <Panel>
      <ThemedView
        style={{
          alignItems: "center",
          gap: 6,
          paddingVertical: 14,
          borderRadius: 20,
          backgroundColor: moving ? theme.errorContainer : theme.surfaceVariant,
        }}
      >
        <Ionicons
          name={moving ? "walk" : "pause-circle-outline"}
          size={44}
          color={moving ? theme.error : theme.tertiary}
        />
        <ThemedText
          type={TextType.XL}
          bold
          style={{ color: moving ? theme.error : theme.tertiary }}
        >
          {moving ? t("sensor.moving") : t("sensor.stationary")}
        </ThemedText>
        <ThemedText type={TextType.SM} style={{ color: theme.textTint }}>
          {running ? t("sensor.motion-active") : t("sensor.motion-stopped")}
        </ThemedText>
      </ThemedView>
      <ThemedView style={{ alignItems: "center", gap: 10 }}>
        <ThemedText type={TextType.SM} style={{ color: theme.textTint }}>
          {t("sensor.motion-intensity")}
        </ThemedText>
        <ThemedText type={TextType.XXL} bold style={{ color: theme.primary }}>
          {intensity.toFixed(2)} m/s²
        </ThemedText>
        <View
          style={{
            width: barWidth,
            height: 12,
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
              backgroundColor: moving ? theme.error : theme.tertiary,
            }}
          />
        </View>
      </ThemedView>
      <ThemedView style={{ flexDirection: "row", gap: 10 }}>
        <ValueReadout
          label={t("sensor.current")}
          value={intensity.toFixed(2)}
          unit=" m/s²"
        />
        <ValueReadout
          label={t("sensor.peak")}
          value={peak.toFixed(2)}
          unit=" m/s²"
        />
      </ThemedView>
      <ThemedView style={{ gap: 4 }}>
        <ThemedView
          style={{
            flexDirection: "row",
            justifyContent: "space-between",
            backgroundColor: "transparent",
          }}
        >
          <ThemedText type={TextType.SM}>{t("sensor.sensitivity")}</ThemedText>
          <ThemedText type={TextType.SM} style={{ color: theme.textTint }}>
            {sensitivity}%
          </ThemedText>
        </ThemedView>
        <Slider
          minimumValue={0}
          maximumValue={100}
          step={1}
          value={sensitivity}
          onValueChange={setSensitivity}
          minimumTrackTintColor={theme.primary}
          maximumTrackTintColor={theme.outlineVariant}
          thumbTintColor={theme.primary}
          accessibilityLabel={t("sensor.sensitivity")}
        />
      </ThemedView>
      <ThemedView style={{ flexDirection: "row", gap: 10 }}>
        <ActionButton
          icon={running ? "stop-circle-outline" : "play-circle-outline"}
          label={running ? t("sensor.stop") : t("sensor.start")}
          onPress={() => {
            setRunning(!running);
            if (running) onReset();
          }}
        />
        <ActionButton
          icon="refresh-outline"
          label={t("sensor.reset")}
          onPress={onReset}
          secondary
        />
      </ThemedView>
    </Panel>
  );
}

function VibrationTool({
  running,
  setRunning,
  samples,
  average,
  peak,
  axes,
  current,
  onReset,
}: {
  running: boolean;
  setRunning: (running: boolean) => void;
  samples: number[];
  average: number;
  peak: number;
  axes: { x: number; y: number; z: number };
  current: number;
  onReset: () => void;
}) {
  const { t } = useTranslation();
  const { theme } = useTheme();
  return (
    <Panel>
      <LineGraph values={samples} />
      <ThemedView style={{ flexDirection: "row", gap: 8 }}>
        <ValueReadout
          label={t("sensor.current")}
          value={current.toFixed(2)}
          unit=" m/s²"
        />
        <ValueReadout
          label={t("sensor.average")}
          value={average.toFixed(2)}
          unit=" m/s²"
        />
        <ValueReadout
          label={t("sensor.peak")}
          value={peak.toFixed(2)}
          unit=" m/s²"
        />
      </ThemedView>
      <ThemedView
        style={{
          flexDirection: "row",
          gap: 8,
          padding: 12,
          borderRadius: 16,
          backgroundColor: theme.surfaceVariant,
        }}
      >
        {(["x", "y", "z"] as const).map((axis) => (
          <ThemedView
            key={axis}
            style={{
              flex: 1,
              alignItems: "center",
              backgroundColor: "transparent",
            }}
          >
            <ThemedText type={TextType.SM} style={{ color: theme.textTint }}>
              {t(`sensor.axis-${axis}`)}
            </ThemedText>
            <ThemedText type={TextType.L} bold>
              {axes[axis].toFixed(2)}
            </ThemedText>
            <ThemedText type={TextType.XSM} style={{ color: theme.textTint }}>
              m/s²
            </ThemedText>
          </ThemedView>
        ))}
      </ThemedView>
      <ThemedText type={TextType.SM} style={{ color: theme.textTint }}>
        {t("sensor.approximate-reading")}
      </ThemedText>
      <ThemedView style={{ flexDirection: "row", gap: 10 }}>
        <ActionButton
          icon={running ? "pause-circle-outline" : "play-circle-outline"}
          label={running ? t("sensor.pause") : t("sensor.start")}
          onPress={() => setRunning(!running)}
        />
        <ActionButton
          icon="refresh-outline"
          label={t("sensor.reset")}
          onPress={onReset}
          secondary
        />
      </ThemedView>
    </Panel>
  );
}

function LineGraph({ values }: { values: number[] }) {
  const { t } = useTranslation();
  const { theme } = useTheme();
  const [width, setWidth] = useState(0);
  const height = 132;
  const onLayout = useCallback(
    (event: { nativeEvent: { layout: { width: number } } }) => {
      setWidth(event.nativeEvent.layout.width);
    },
    [],
  );
  const points = values.map((value, index) => ({
    x: values.length < 2 ? width / 2 : (index / (values.length - 1)) * width,
    y: height - 8 - clamp(value / 8, 0, 1) * (height - 16),
  }));
  return (
    <ThemedView style={{ gap: 8 }}>
      <ThemedView
        style={{
          flexDirection: "row",
          justifyContent: "space-between",
          backgroundColor: "transparent",
        }}
      >
        <ThemedText type={TextType.SM} style={{ color: theme.textTint }}>
          {t("sensor.vibration-history")}
        </ThemedText>
        <ThemedText type={TextType.SM} style={{ color: theme.textTint }}>
          {t("sensor.graph-scale")}
        </ThemedText>
      </ThemedView>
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
          const length = Math.sqrt(dx * dx + dy * dy);
          const angle = (Math.atan2(dy, dx) * 180) / Math.PI;
          return (
            <View
              key={`${index}-${values.length}`}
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
        {points.length === 1 && (
          <View
            style={{
              position: "absolute",
              left: points[0].x - 3,
              top: points[0].y - 3,
              width: 6,
              height: 6,
              borderRadius: 3,
              backgroundColor: theme.primary,
            }}
          />
        )}
      </View>
    </ThemedView>
  );
}

function AlertSettings({
  haptics,
  sound,
  onToggleHaptics,
  onToggleSound,
}: {
  haptics: boolean;
  sound: boolean;
  onToggleHaptics: () => void;
  onToggleSound: () => void;
}) {
  const { t } = useTranslation();
  return (
    <Panel>
      <ThemedText type={TextType.L} bold>
        {t("sensor.alert-options")}
      </ThemedText>
      <ThemedView style={{ flexDirection: "row", gap: 10 }}>
        <ActionButton
          icon={haptics ? "phone-portrait" : "phone-portrait-outline"}
          label={`${t("sensor.vibration-alert")}: ${t(haptics ? "sensor.on" : "sensor.off")}`}
          onPress={onToggleHaptics}
          secondary={!haptics}
        />
        <ActionButton
          icon={sound ? "volume-high" : "volume-mute"}
          label={`${t("sensor.sound-alert")}: ${t(sound ? "sensor.on" : "sensor.off")}`}
          onPress={onToggleSound}
          secondary={!sound}
        />
      </ThemedView>
    </Panel>
  );
}

function ActionButton({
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
      <Ionicons
        name={icon}
        size={18}
        color={
          secondary ? theme.onSecondaryContainer : theme.onPrimaryContainer
        }
      />
      <ThemedText
        type={TextType.SM}
        bold
        style={{
          textAlign: "center",
          color: secondary
            ? theme.onSecondaryContainer
            : theme.onPrimaryContainer,
          flexShrink: 1,
        }}
      >
        {label}
      </ThemedText>
    </TouchableOpacity>
  );
}

function Chip({
  label,
  selected,
  onPress,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
}) {
  const { theme } = useTheme();
  return (
    <TouchableOpacity
      accessibilityRole="button"
      accessibilityState={{ selected }}
      onPress={onPress}
      style={{
        flex: 1,
        alignItems: "center",
        paddingVertical: 10,
        borderRadius: 14,
        backgroundColor: selected
          ? theme.primaryContainer
          : theme.surfaceVariant,
      }}
    >
      <ThemedText
        type={TextType.SM}
        bold={selected}
        style={{
          color: selected ? theme.onPrimaryContainer : theme.textTint,
        }}
      >
        {label}
      </ThemedText>
    </TouchableOpacity>
  );
}

function Notice({ message }: { message: string }) {
  const { theme } = useTheme();
  return (
    <ThemedView
      style={{
        flexDirection: "row",
        alignItems: "center",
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
