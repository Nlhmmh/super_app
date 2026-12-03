import { TextType, ThemedText } from "@/components/ThemedText";
import { ThemedView } from "@/components/ThemedView";
import { useTheme } from "@/theme/ThemeContext";
import { Ionicons } from "@expo/vector-icons";
import {
  requestRecordingPermissionsAsync,
  useAudioStream,
  type AudioStreamBuffer,
} from "expo-audio";
import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import TouchableOpacity from "@/components/PressedButton";
import { Linking, View } from "react-native";

const MIN_DBFS = -100;
const MAX_SAMPLES = 60;

type MeterStatus = "stopped" | "requesting" | "active" | "denied" | "error";

export default function SoundMeter({
  active,
  appActive,
}: {
  active: boolean;
  appActive: boolean;
}) {
  const { t } = useTranslation();
  const { theme } = useTheme();
  const [status, setStatus] = useState<MeterStatus>("stopped");
  const [current, setCurrent] = useState(MIN_DBFS);
  const [average, setAverage] = useState(MIN_DBFS);
  const [peak, setPeak] = useState(MIN_DBFS);
  const [samples, setSamples] = useState<number[]>([]);
  const [measurementCount, setMeasurementCount] = useState(0);
  const [settingsOpenError, setSettingsOpenError] = useState(false);
  const [startError, setStartError] = useState<string | null>(null);
  const activeRef = useRef(active);
  const appActiveRef = useRef(appActive);
  const autoStartAttemptedRef = useRef(false);
  const mountedRef = useRef(true);
  const countRef = useRef(0);
  const averageRef = useRef(0);
  const smoothedRef = useRef(MIN_DBFS);
  const handleBuffer = useCallback((buffer: AudioStreamBuffer) => {
    const pcm = new Int16Array(buffer.data);
    if (pcm.length === 0) return;
    let sumSquares = 0;
    for (let index = 0; index < pcm.length; index += 1) {
      const sample = pcm[index] / 32768;
      sumSquares += sample * sample;
    }
    const rms = Math.sqrt(sumSquares / pcm.length);
    const dbfs = Math.max(
      MIN_DBFS,
      Math.min(0, 20 * Math.log10(Math.max(rms, 1e-5))),
    );
    const smoothed = smoothedRef.current + 0.3 * (dbfs - smoothedRef.current);
    smoothedRef.current = smoothed;
    countRef.current += 1;
    averageRef.current += (smoothed - averageRef.current) / countRef.current;
    setCurrent(smoothed);
    setAverage(averageRef.current);
    setPeak((value) => Math.max(value, smoothed));
    setMeasurementCount(countRef.current);
    setSamples((values) => [...values.slice(-(MAX_SAMPLES - 1)), smoothed]);
    setStatus("active");
  }, []);
  const { stream, isStreaming } = useAudioStream({
    sampleRate: 16_000,
    channels: 1,
    encoding: "int16",
    onBuffer: handleBuffer,
  });

  activeRef.current = active;
  appActiveRef.current = appActive;

  useEffect(() => {
    if (!active && isStreaming) {
      stream.stop();
      setStatus("stopped");
      return;
    }
    if (appActive || !isStreaming) return;
    const stopTimer = setTimeout(() => {
      if (!appActiveRef.current && activeRef.current) {
        stream.stop();
        setStatus("stopped");
      }
    }, 2500);
    return () => clearTimeout(stopTimer);
  }, [active, appActive, isStreaming, stream]);

  useEffect(
    () => () => {
      mountedRef.current = false;
      stream.stop();
    },
    [stream],
  );

  const start = useCallback(async () => {
    if (!activeRef.current || !appActiveRef.current) return;
    setStatus("requesting");
    setStartError(null);
    try {
      const permission = await requestRecordingPermissionsAsync();
      if (!mountedRef.current) return;
      if (!permission.granted) {
        setStatus("denied");
        return;
      }
      if (!activeRef.current) {
        setStatus("stopped");
        return;
      }
      await stream.start();
      if (!activeRef.current) {
        stream.stop();
        if (mountedRef.current) setStatus("stopped");
        return;
      }
      if (mountedRef.current) setStatus("active");
    } catch (error) {
      console.error("Failed to start sound measurement:", error);
      if (mountedRef.current) {
        setStartError(error instanceof Error ? error.message : String(error));
        setStatus("error");
      }
    }
  }, [stream]);

  useEffect(() => {
    if (!active) {
      autoStartAttemptedRef.current = false;
      return;
    }
    if (!appActive || autoStartAttemptedRef.current) return;
    autoStartAttemptedRef.current = true;
    void start();
  }, [active, appActive, start]);

  const stop = useCallback(() => {
    stream.stop();
    setStatus("stopped");
  }, [stream]);

  const reset = useCallback(() => {
    countRef.current = 0;
    averageRef.current = 0;
    smoothedRef.current = MIN_DBFS;
    setMeasurementCount(0);
    setCurrent(MIN_DBFS);
    setAverage(MIN_DBFS);
    setPeak(MIN_DBFS);
    setSamples([]);
  }, []);

  const bars = Math.max(0, Math.min(1, (current - MIN_DBFS) / -MIN_DBFS));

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
      <ThemedView
        style={{ flexDirection: "row", alignItems: "center", gap: 7 }}
      >
        <Ionicons
          name={status === "active" ? "radio-button-on" : "mic-outline"}
          size={18}
          color={status === "active" ? theme.tertiary : theme.textTint}
        />
        <ThemedText type={TextType.SM} style={{ color: theme.textTint }}>
          {t(`sensor.sound.status-${status}`)}
        </ThemedText>
      </ThemedView>
      {status === "denied" && (
        <>
          <Notice message={t("sensor.sound.permission-denied")} />
          <ActionButton
            icon="settings-outline"
            label={t("sensor.sound.open-settings")}
            onPress={() => {
              void Linking.openSettings()
                .then(() => setSettingsOpenError(false))
                .catch((error) => {
                  console.error("Failed to open microphone settings:", error);
                  setSettingsOpenError(true);
                });
            }}
          />
          {settingsOpenError && (
            <Notice message={t("sensor.sound.settings-error")} />
          )}
        </>
      )}
      {status === "error" && (
        <ThemedView style={{ gap: 6 }}>
          <Notice message={t("sensor.sound.measurement-error")} />
          <ThemedText type={TextType.SM} style={{ color: theme.textTint }}>
            {t("sensor.sound.retry-help")}
          </ThemedText>
          {startError && (
            <ThemedText
              type={TextType.XSM}
              selectable
              style={{ color: theme.textTint }}
            >
              {startError}
            </ThemedText>
          )}
        </ThemedView>
      )}
      <ThemedView style={{ alignItems: "center", gap: 3 }}>
        <ThemedText type={TextType.SM} style={{ color: theme.textTint }}>
          {t("sensor.sound.current-level")}
        </ThemedText>
        <ThemedText type={TextType.XXL} bold style={{ color: theme.primary }}>
          {current.toFixed(1)}
          <ThemedText type={TextType.M} bold style={{ color: theme.primary }}>
            {" "}
            dBFS
          </ThemedText>
        </ThemedText>
      </ThemedView>
      <ThemedView
        style={{
          height: 22,
          overflow: "hidden",
          borderRadius: 12,
          backgroundColor: theme.surfaceVariant,
        }}
      >
        <ThemedView
          style={{
            width: `${bars * 100}%`,
            height: "100%",
            borderRadius: 12,
            backgroundColor: current > -20 ? theme.error : theme.primary,
          }}
        />
      </ThemedView>
      <ThemedView style={{ flexDirection: "row", gap: 8 }}>
        <ValueCard label={t("sensor.average")} value={average.toFixed(1)} />
        <ValueCard
          label={t("sensor.peak")}
          value={measurementCount ? peak.toFixed(1) : "—"}
        />
      </ThemedView>
      <SoundGraph samples={samples} />
      <ThemedView style={{ flexDirection: "row", gap: 8 }}>
        <ActionButton
          icon={isStreaming ? "pause-circle-outline" : "play-circle-outline"}
          label={t(isStreaming ? "sensor.pause" : "sensor.start")}
          onPress={() => {
            if (isStreaming) stop();
            else void start();
          }}
          disabled={!active || !appActive || status === "requesting"}
        />
        <ActionButton
          icon="refresh-outline"
          label={t("sensor.reset")}
          onPress={reset}
          secondary
        />
      </ThemedView>
      <ThemedText
        type={TextType.SM}
        style={{ color: theme.textTint, textAlign: "center" }}
      >
        {t("sensor.sound.accuracy-note")}
      </ThemedText>
    </ThemedView>
  );
}

function SoundGraph({ samples }: { samples: number[] }) {
  const { t } = useTranslation();
  const { theme } = useTheme();
  const [width, setWidth] = useState(0);
  const height = 115;
  const points = samples.map((value, index) => ({
    x: samples.length < 2 ? width / 2 : (index / (samples.length - 1)) * width,
    y:
      height -
      6 -
      Math.max(0, Math.min(1, (value - MIN_DBFS) / -MIN_DBFS)) * (height - 12),
  }));
  return (
    <ThemedView style={{ gap: 6 }}>
      <ThemedText type={TextType.SM} style={{ color: theme.textTint }}>
        {t("sensor.sound.recent-levels")}
      </ThemedText>
      <View
        onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
        style={{
          height,
          overflow: "hidden",
          borderRadius: 14,
          backgroundColor: theme.surfaceVariant,
        }}
      >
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
    </ThemedView>
  );
}

function ValueCard({ label, value }: { label: string; value: string }) {
  const { theme } = useTheme();
  return (
    <ThemedView
      style={{
        flex: 1,
        alignItems: "center",
        gap: 3,
        padding: 12,
        borderRadius: 14,
        backgroundColor: theme.surfaceVariant,
      }}
    >
      <ThemedText type={TextType.SM} style={{ color: theme.textTint }}>
        {label}
      </ThemedText>
      <ThemedText type={TextType.L} bold>
        {value} dBFS
      </ThemedText>
    </ThemedView>
  );
}

function ActionButton({
  icon,
  label,
  onPress,
  disabled = false,
  secondary = false,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  onPress: () => void;
  disabled?: boolean;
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
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={{
        flex: 1,
        minHeight: 48,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        gap: 6,
        paddingHorizontal: 10,
        borderRadius: 14,
        backgroundColor: secondary
          ? theme.secondaryContainer
          : theme.primaryContainer,
        opacity: disabled ? 0.55 : 1,
      }}
    >
      <Ionicons name={icon} size={18} color={foreground} />
      <ThemedText
        type={TextType.SM}
        bold
        style={{ color: foreground, textAlign: "center" }}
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
        padding: 12,
        borderRadius: 14,
        backgroundColor: theme.errorContainer,
      }}
    >
      <ThemedText style={{ color: theme.onErrorContainer }}>
        {message}
      </ThemedText>
    </ThemedView>
  );
}
