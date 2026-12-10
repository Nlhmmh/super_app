import { TextType, ThemedText } from "@/components/ThemedText";
import { ThemedView } from "@/components/ThemedView";
import {
  SensorActionButton,
  SensorLineGraph,
  SensorMetric,
  SensorModeButton,
  SensorPanel,
  SensorProgress,
  SensorStatus,
} from "@/components/sensor/Phase5SensorUI";
import { useTheme } from "@/theme/ThemeContext";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { Ionicons } from "@expo/vector-icons";
import { Barometer } from "expo-sensors";
import type { EventSubscription } from "expo";
import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { TextInput } from "react-native";

const STORAGE_KEY = "sensor_barometer_v1";
const MAX_SAMPLES = 90;
const MAX_SAVED_SESSIONS = 20;

const UNITS = ["hPa", "mbar", "kPa", "mmHg", "inHg"] as const;
type PressureUnit = (typeof UNITS)[number];
type Status = "checking" | "active" | "paused" | "unavailable" | "error";
type SavedSession = {
  id: string;
  savedAt: number;
  current: number;
  minimum: number;
  average: number;
  maximum: number;
  reference: number | null;
  samples: number[];
};
type StoredData = {
  unit: PressureUnit;
  reference: number | null;
  sessions: SavedSession[];
};

const DEFAULT_DATA: StoredData = { unit: "hPa", reference: null, sessions: [] };

function isPressureUnit(value: unknown): value is PressureUnit {
  return UNITS.some((unit) => unit === value);
}

function sanitizeStoredData(value: unknown): StoredData {
  if (!value || typeof value !== "object") return DEFAULT_DATA;
  const parsed = value as Record<string, unknown>;
  const sessions = Array.isArray(parsed.sessions)
    ? parsed.sessions
        .filter(
          (item): item is SavedSession =>
            Boolean(item) &&
            typeof item === "object" &&
            typeof (item as SavedSession).id === "string" &&
            Number.isFinite((item as SavedSession).savedAt) &&
            Number.isFinite((item as SavedSession).current) &&
            Number.isFinite((item as SavedSession).minimum) &&
            Number.isFinite((item as SavedSession).average) &&
            Number.isFinite((item as SavedSession).maximum) &&
            Array.isArray((item as SavedSession).samples),
        )
        .slice(0, MAX_SAVED_SESSIONS)
    : [];
  return {
    unit: isPressureUnit(parsed.unit) ? parsed.unit : "hPa",
    reference:
      typeof parsed.reference === "number" &&
      Number.isFinite(parsed.reference) &&
      parsed.reference >= 300 &&
      parsed.reference <= 1100
        ? parsed.reference
        : null,
    sessions,
  };
}

function convertPressure(pressure: number, unit: PressureUnit) {
  switch (unit) {
    case "mbar":
      return pressure;
    case "kPa":
      return pressure / 10;
    case "mmHg":
      return pressure * 0.75006156;
    case "inHg":
      return pressure * 0.02952998;
    default:
      return pressure;
  }
}

function pressureToHectopascals(pressure: number, unit: PressureUnit) {
  switch (unit) {
    case "kPa":
      return pressure * 10;
    case "mmHg":
      return pressure / 0.75006156;
    case "inHg":
      return pressure / 0.02952998;
    default:
      return pressure;
  }
}

function altitudeFromPressure(pressure: number, reference: number) {
  return 44_330 * (1 - (pressure / reference) ** 0.190294957);
}

function average(values: number[]) {
  return values.length
    ? values.reduce((sum, value) => sum + value, 0) / values.length
    : null;
}

export default function BarometerTool({ active }: { active: boolean }) {
  const { t } = useTranslation();
  const { theme } = useTheme();
  const [status, setStatus] = useState<Status>("checking");
  const [running, setRunning] = useState(true);
  const [pressure, setPressure] = useState<number | null>(null);
  const [samples, setSamples] = useState<number[]>([]);
  const [minimum, setMinimum] = useState<number | null>(null);
  const [maximum, setMaximum] = useState<number | null>(null);
  const [mean, setMean] = useState<number | null>(null);
  const [stored, setStored] = useState<StoredData>(DEFAULT_DATA);
  const storedRef = useRef<StoredData>(DEFAULT_DATA);
  const [loaded, setLoaded] = useState(false);
  const [referenceInput, setReferenceInput] = useState("");
  const [referenceError, setReferenceError] = useState(false);
  const [storageError, setStorageError] = useState(false);
  const [saveMessage, setSaveMessage] = useState(false);
  const smoothingRef = useRef<number | null>(null);
  const sumRef = useRef(0);
  const countRef = useRef(0);
  const saveMessageTimerRef = useRef<ReturnType<typeof setTimeout> | null>(
    null,
  );

  const replaceStored = useCallback((next: StoredData) => {
    storedRef.current = next;
    setStored(next);
  }, []);

  useEffect(() => {
    let cancelled = false;
    void AsyncStorage.getItem(STORAGE_KEY)
      .then((value) => {
        if (!value || cancelled) return;
        const parsed: unknown = JSON.parse(value);
        const next = sanitizeStoredData(parsed);
        storedRef.current = next;
        setStored(next);
        setReferenceInput(
          next.reference === null
            ? ""
            : convertPressure(next.reference, next.unit).toFixed(2),
        );
      })
      .catch((error) => {
        console.error("Failed to load barometer settings:", error);
        if (!cancelled) setStorageError(true);
      })
      .finally(() => {
        if (!cancelled) setLoaded(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!loaded) return;
    void AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(stored))
      .then(() => setStorageError(false))
      .catch((error) => {
        console.error("Failed to save barometer settings:", error);
        setStorageError(true);
      });
  }, [loaded, stored]);

  useEffect(
    () => () => {
      if (saveMessageTimerRef.current)
        clearTimeout(saveMessageTimerRef.current);
    },
    [],
  );

  useEffect(() => {
    let cancelled = false;
    let subscription: EventSubscription | null = null;
    if (!active || !running) {
      setStatus("paused");
      return;
    }
    setStatus("checking");
    void (async () => {
      try {
        if (!(await Barometer.isAvailableAsync())) {
          if (!cancelled) setStatus("unavailable");
          return;
        }
        if (cancelled) return;
        Barometer.setUpdateInterval(500);
        subscription = Barometer.addListener((measurement) => {
          if (
            !Number.isFinite(measurement.pressure) ||
            measurement.pressure < 300 ||
            measurement.pressure > 1100
          ) {
            return;
          }
          const previous = smoothingRef.current;
          const next =
            previous === null
              ? measurement.pressure
              : previous + 0.2 * (measurement.pressure - previous);
          smoothingRef.current = next;
          setPressure(next);
          setSamples((current) => [...current.slice(-(MAX_SAMPLES - 1)), next]);
          setMinimum((current) =>
            current === null ? next : Math.min(current, next),
          );
          setMaximum((current) =>
            current === null ? next : Math.max(current, next),
          );
          sumRef.current += next;
          countRef.current += 1;
          setMean(sumRef.current / countRef.current);
          setStatus("active");
        });
      } catch (error) {
        console.error("Failed to start barometer:", error);
        if (!cancelled) setStatus("error");
      }
    })();
    return () => {
      cancelled = true;
      subscription?.remove();
    };
  }, [active, running]);

  const reset = useCallback(() => {
    setSamples([]);
    setMinimum(null);
    setMaximum(null);
    setMean(null);
    sumRef.current = 0;
    countRef.current = 0;
  }, []);

  const setReference = useCallback(
    (value: number | null) => {
      setReferenceError(false);
      setReferenceInput(
        value === null
          ? ""
          : convertPressure(value, storedRef.current.unit).toFixed(2),
      );
      replaceStored({ ...storedRef.current, reference: value });
    },
    [replaceStored],
  );

  const applyReferenceInput = useCallback(() => {
    const enteredValue = Number(referenceInput);
    const value = pressureToHectopascals(enteredValue, storedRef.current.unit);
    if (!Number.isFinite(value) || value < 300 || value > 1100) {
      setReferenceError(true);
      return;
    }
    setReference(value);
  }, [referenceInput, setReference]);

  const saveSession = useCallback(() => {
    if (
      pressure === null ||
      minimum === null ||
      maximum === null ||
      mean === null ||
      countRef.current === 0
    ) {
      return;
    }
    const session: SavedSession = {
      id: `${Date.now()}-${Math.round(Math.random() * 1_000_000)}`,
      savedAt: Date.now(),
      current: pressure,
      minimum,
      average: mean,
      maximum,
      reference: storedRef.current.reference,
      samples,
    };
    replaceStored({
      ...storedRef.current,
      sessions: [session, ...storedRef.current.sessions].slice(
        0,
        MAX_SAVED_SESSIONS,
      ),
    });
    setSaveMessage(true);
    if (saveMessageTimerRef.current) clearTimeout(saveMessageTimerRef.current);
    saveMessageTimerRef.current = setTimeout(() => {
      setSaveMessage(false);
      saveMessageTimerRef.current = null;
    }, 1800);
  }, [maximum, mean, minimum, pressure, replaceStored, samples]);

  const deleteSession = useCallback(
    (id: string) => {
      replaceStored({
        ...storedRef.current,
        sessions: storedRef.current.sessions.filter(
          (session) => session.id !== id,
        ),
      });
    },
    [replaceStored],
  );

  const unit = stored.unit;
  const displayPressure =
    pressure === null ? null : convertPressure(pressure, unit);
  const displayStats = {
    minimum: minimum === null ? null : convertPressure(minimum, unit),
    mean: mean === null ? null : convertPressure(mean, unit),
    maximum: maximum === null ? null : convertPressure(maximum, unit),
  };
  const gaugeMinimum = convertPressure(800, unit);
  const gaugeMaximum = convertPressure(1100, unit);
  const gaugeProgress =
    displayPressure === null
      ? 0
      : (displayPressure - gaugeMinimum) / (gaugeMaximum - gaugeMinimum);
  const lastReadings = samples.slice(-Math.min(6, samples.length));
  const firstAverage = average(samples.slice(0, Math.min(6, samples.length)));
  const lastAverage = average(lastReadings);
  const difference =
    firstAverage === null || lastAverage === null
      ? 0
      : lastAverage - firstAverage;
  const trend =
    samples.length < 12 || Math.abs(difference) < 0.12
      ? "stable"
      : difference > 0
        ? "rising"
        : "falling";
  const relativeAltitude =
    pressure !== null && stored.reference !== null
      ? altitudeFromPressure(pressure, stored.reference)
      : null;
  const statusLabel =
    status === "active"
      ? t("sensor.barometer.status-active")
      : status === "checking"
        ? t("sensor.barometer.status-checking")
        : status === "paused"
          ? t("sensor.barometer.status-paused")
          : status === "unavailable"
            ? t("sensor.barometer.status-unavailable")
            : t("sensor.barometer.status-error");

  return (
    <SensorPanel>
      <SensorStatus label={statusLabel} active={status === "active"} />
      {status === "unavailable" || status === "error" ? (
        <ThemedText type={TextType.SM} style={{ color: theme.error }}>
          {t("sensor.barometer.unavailable")}
        </ThemedText>
      ) : (
        <>
          <ThemedView style={{ alignItems: "center", gap: 3 }}>
            <ThemedText type={TextType.SM} style={{ color: theme.textTint }}>
              {t("sensor.barometer.current-pressure")}
            </ThemedText>
            <ThemedText
              type={TextType.XXL}
              bold
              style={{ color: theme.primary }}
            >
              {displayPressure === null ? "—" : displayPressure.toFixed(2)}
              {displayPressure === null ? "" : ` ${unit}`}
            </ThemedText>
          </ThemedView>
          <SensorProgress
            progress={gaugeProgress}
            label={t("sensor.barometer.gauge-range", {
              minimum: gaugeMinimum.toFixed(0),
              maximum: gaugeMaximum.toFixed(0),
              unit,
            })}
          />
          <ThemedView style={{ flexDirection: "row", gap: 7 }}>
            {UNITS.map((value) => (
              <SensorModeButton
                key={value}
                label={value}
                selected={unit === value}
                onPress={() => {
                  const reference = storedRef.current.reference;
                  setReferenceInput(
                    reference === null
                      ? ""
                      : convertPressure(reference, value).toFixed(2),
                  );
                  replaceStored({ ...storedRef.current, unit: value });
                }}
              />
            ))}
          </ThemedView>
          <ThemedView style={{ flexDirection: "row", gap: 7 }}>
            <SensorMetric
              label={t("sensor.current")}
              value={
                displayPressure === null ? "—" : displayPressure.toFixed(2)
              }
              unit={displayPressure === null ? "" : ` ${unit}`}
            />
            <SensorMetric
              label={t("sensor.minimum")}
              value={
                displayStats.minimum === null
                  ? "—"
                  : displayStats.minimum.toFixed(2)
              }
              unit={displayStats.minimum === null ? "" : ` ${unit}`}
            />
          </ThemedView>
          <ThemedView style={{ flexDirection: "row", gap: 7 }}>
            <SensorMetric
              label={t("sensor.average")}
              value={
                displayStats.mean === null ? "—" : displayStats.mean.toFixed(2)
              }
              unit={displayStats.mean === null ? "" : ` ${unit}`}
            />
            <SensorMetric
              label={t("sensor.maximum")}
              value={
                displayStats.maximum === null
                  ? "—"
                  : displayStats.maximum.toFixed(2)
              }
              unit={displayStats.maximum === null ? "" : ` ${unit}`}
            />
          </ThemedView>
          <ThemedView
            style={{
              flexDirection: "row",
              alignItems: "center",
              gap: 7,
              padding: 12,
              borderRadius: 14,
              backgroundColor: theme.surfaceVariant,
            }}
          >
            <Ionicons
              name={
                trend === "rising"
                  ? "trending-up-outline"
                  : trend === "falling"
                    ? "trending-down-outline"
                    : "remove-outline"
              }
              size={22}
              color={theme.primary}
            />
            <ThemedText type={TextType.SM} bold>
              {t(`sensor.barometer.trend-${trend}`)}
            </ThemedText>
            <ThemedText
              type={TextType.XSM}
              style={{ color: theme.textTint, marginLeft: "auto" }}
            >
              {difference > 0 ? "+" : ""}
              {convertPressure(difference, unit).toFixed(2)} {unit}
            </ThemedText>
          </ThemedView>
          <SensorLineGraph
            title={t("sensor.barometer.pressure-history")}
            values={samples.map((value) => convertPressure(value, unit))}
            unit={unit}
          />
          <ThemedView style={{ flexDirection: "row", gap: 8 }}>
            <SensorMetric
              label={t("sensor.barometer.relative-altitude")}
              value={
                relativeAltitude === null ? "—" : relativeAltitude.toFixed(1)
              }
              unit={relativeAltitude === null ? "" : " m"}
            />
            <SensorMetric
              label={t("sensor.barometer.reference-pressure")}
              value={
                stored.reference === null
                  ? "—"
                  : convertPressure(stored.reference, unit).toFixed(2)
              }
              unit={stored.reference === null ? "" : ` ${unit}`}
            />
          </ThemedView>
        </>
      )}

      <ThemedView
        style={{
          padding: 12,
          gap: 9,
          borderRadius: 16,
          backgroundColor: theme.surfaceVariant,
        }}
      >
        <ThemedText type={TextType.SM} bold>
          {t("sensor.barometer.calibration")}
        </ThemedText>
        <TextInput
          accessibilityLabel={t("sensor.barometer.reference-pressure")}
          keyboardType="decimal-pad"
          value={referenceInput}
          onChangeText={setReferenceInput}
          placeholder={t("sensor.barometer.reference-placeholder", { unit })}
          placeholderTextColor={theme.textTint}
          style={{
            minHeight: 44,
            paddingHorizontal: 12,
            borderRadius: 12,
            color: theme.onBackground,
            backgroundColor: theme.background,
          }}
        />
        {referenceError && (
          <ThemedText type={TextType.XSM} style={{ color: theme.error }}>
            {t("sensor.barometer.reference-error")}
          </ThemedText>
        )}
        <ThemedView style={{ flexDirection: "row", gap: 8 }}>
          <SensorActionButton
            icon="checkmark-circle-outline"
            label={t("sensor.barometer.apply-reference")}
            onPress={applyReferenceInput}
          />
          <SensorActionButton
            icon="locate-outline"
            label={t("sensor.barometer.use-current")}
            onPress={() => pressure !== null && setReference(pressure)}
            disabled={pressure === null}
            secondary
          />
        </ThemedView>
        <SensorActionButton
          icon="refresh-outline"
          label={t("sensor.barometer.reset-reference")}
          onPress={() => setReference(null)}
          destructive
        />
      </ThemedView>

      <ThemedView style={{ gap: 8 }}>
        <ThemedText type={TextType.XSM} style={{ color: theme.textTint }}>
          {t("sensor.barometer.altitude-note")}
        </ThemedText>
        <ThemedText type={TextType.XSM} style={{ color: theme.textTint }}>
          {t("sensor.barometer.weather-note")}
        </ThemedText>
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
          onPress={reset}
          destructive
        />
      </ThemedView>
      <ThemedView style={{ flexDirection: "row", gap: 8 }}>
        <SensorActionButton
          icon="bookmark-outline"
          label={t("sensor.barometer.save-session")}
          onPress={saveSession}
          disabled={countRef.current === 0}
          secondary
        />
        {saveMessage && (
          <ThemedText
            type={TextType.XSM}
            style={{ alignSelf: "center", color: theme.tertiary }}
          >
            {t("sensor.barometer.session-saved")}
          </ThemedText>
        )}
      </ThemedView>
      {storageError && (
        <ThemedText type={TextType.XSM} style={{ color: theme.error }}>
          {t("sensor.barometer.storage-error")}
        </ThemedText>
      )}
      <ThemedView style={{ gap: 8 }}>
        <ThemedText type={TextType.M} bold>
          {t("sensor.barometer.saved-sessions")}
        </ThemedText>
        {stored.sessions.length === 0 ? (
          <ThemedText type={TextType.XSM} style={{ color: theme.textTint }}>
            {t("sensor.barometer.no-sessions")}
          </ThemedText>
        ) : (
          stored.sessions.map((session) => (
            <ThemedView
              key={session.id}
              style={{
                flexDirection: "row",
                alignItems: "center",
                gap: 8,
                padding: 10,
                borderRadius: 14,
                backgroundColor: theme.surfaceVariant,
              }}
            >
              <ThemedView style={{ flex: 1, backgroundColor: "transparent" }}>
                <ThemedText type={TextType.SM} bold>
                  {new Date(session.savedAt).toLocaleString()}
                </ThemedText>
                <ThemedText
                  type={TextType.XSM}
                  style={{ color: theme.textTint }}
                >
                  {t("sensor.barometer.session-summary", {
                    pressure: convertPressure(session.average, unit).toFixed(2),
                    unit,
                    points: session.samples.length,
                  })}
                </ThemedText>
              </ThemedView>
              <SensorActionButton
                icon="trash-outline"
                label={t("sensor.barometer.delete-session")}
                onPress={() => deleteSession(session.id)}
                destructive
              />
            </ThemedView>
          ))
        )}
      </ThemedView>
    </SensorPanel>
  );
}
