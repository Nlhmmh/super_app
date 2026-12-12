import {
  getCorrectedAngles,
  getLevelReferenceAngles,
  getLinearMeasurement,
  getMotionThreshold,
  isWithinLevelTolerance,
} from "@/utils/sensorMeasurement";
import { TextType, ThemedText } from "@/components/ThemedText";
import { ThemedView } from "@/components/ThemedView";
import Compass from "@/components/sensor/Compass";
import SensorHelp from "@/components/sensor/SensorHelp";
import { useTheme } from "@/theme/ThemeContext";
import { getSensorAngles } from "@/utils/sensorMath";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { Ionicons } from "@expo/vector-icons";
import { createAudioPlayer, type AudioPlayer } from "expo-audio";
import * as Haptics from "expo-haptics";
import { useFocusEffect, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { AppState, Vibration } from "react-native";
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
import { LevelTool } from "./measurement/LevelTool";
import { InclinometerTool } from "./measurement/InclinometerTool";
import { MotionTool } from "./measurement/MotionTool";
import { VibrationTool } from "./measurement/VibrationTool";
import { Notice, AlertSettings } from "./measurement/measurementUi";
import { type AxisValues, clamp } from "@/utils/sensorMeasurement";

const SETTINGS_KEY = "sensor_toolkit_settings_v1";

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
  const levelReferenceAngles = getLevelReferenceAngles(rawAngles, levelMode);
  const measurementAngles = tool === "level" ? levelReferenceAngles : rawAngles;
  const calibration = settings.calibration[tool] ?? { pitch: 0, roll: 0 };
  const zero = settings.zero[tool] ?? { pitch: 0, roll: 0 };
  const correctedAngles = getCorrectedAngles(
    measurementAngles,
    calibration,
    zero,
  );
  const { linear, linearMagnitude, motionIntensity } = getLinearMeasurement(
    reading?.linear,
  );
  const motionThreshold = getMotionThreshold(settings.sensitivity);
  const isLevelled = isWithinLevelTolerance(correctedAngles, levelMode);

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
    const value = motionIntensity;
    vibrationTotalRef.current += value;
    vibrationCountRef.current += 1;
    setVibrationAverage(vibrationTotalRef.current / vibrationCountRef.current);
    setVibrationPeak((peak) => Math.max(peak, value));
    setVibrationSamples((samples) => [...samples.slice(-47), value]);
  }, [motionIntensity, reading, tool, vibrationRunning]);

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
