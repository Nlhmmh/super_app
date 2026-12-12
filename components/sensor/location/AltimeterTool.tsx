import { useStoredPreference } from "@/hooks/sensor/useStoredPreference";
import { useLocationFeed } from "@/hooks/sensor/useLocationFeed";
import { TextType, ThemedText } from "@/components/ThemedText";
import { ThemedView } from "@/components/ThemedView";
import { useTheme } from "@/theme/ThemeContext";
import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { View } from "react-native";
import {
  LocationStatus,
  LocationIssue,
  ToolPanel,
  ValueCard,
  ToolButton,
  ToolChip,
  Notice,
  formatNullable,
} from "./locationUi";

const ALTIMETER_SETTINGS_KEY = "sensor_altimeter_settings_v1";

type AltimeterSettings = { unit: "m" | "ft"; reference: number | null };

export function AltimeterTool({ active }: { active: boolean }) {
  const { t } = useTranslation();
  const { theme } = useTheme();
  const { location, status, retry } = useLocationFeed(active);
  const [settings, setSettings, preferenceError] = useStoredPreference(
    ALTIMETER_SETTINGS_KEY,
    { unit: "m" as const, reference: null },
    isAltimeterSettings,
  );
  const { unit, reference } = settings;
  const [minimum, setMinimum] = useState<number | null>(null);
  const [maximum, setMaximum] = useState<number | null>(null);
  const [gain, setGain] = useState(0);
  const [loss, setLoss] = useState(0);
  const [samples, setSamples] = useState<number[]>([]);
  const previousAltitudeRef = useRef<number | null>(null);
  const previousLocationTimestampRef = useRef(0);
  const altitude = location?.coords.altitude ?? null;

  useEffect(() => {
    if (
      altitude === null ||
      !Number.isFinite(altitude) ||
      (location &&
        previousLocationTimestampRef.current === location.timestamp) ||
      (location && (location.coords.altitudeAccuracy ?? Infinity) > 60)
    ) {
      return;
    }
    setMinimum((current) =>
      current === null ? altitude : Math.min(current, altitude),
    );
    setMaximum((current) =>
      current === null ? altitude : Math.max(current, altitude),
    );
    setSamples((current) => [...current.slice(-47), altitude]);
    const previous = previousAltitudeRef.current;
    const timeDelta = location
      ? location.timestamp - previousLocationTimestampRef.current
      : 0;
    if (previous !== null && timeDelta > 0 && timeDelta < 10000) {
      const delta = altitude - previous;
      if (delta > 1.5) setGain((current) => current + delta);
      else if (delta < -1.5) setLoss((current) => current - delta);
    }
    previousAltitudeRef.current = altitude;
    if (location) previousLocationTimestampRef.current = location.timestamp;
  }, [altitude, location]);

  const factor = unit === "m" ? 1 : 3.28084;
  const relative =
    altitude !== null && reference !== null ? altitude - reference : null;
  const reset = useCallback(() => {
    setMinimum(null);
    setMaximum(null);
    setSettings((current) => ({ ...current, reference: null }));
    setGain(0);
    setLoss(0);
    setSamples([]);
    previousAltitudeRef.current = null;
    previousLocationTimestampRef.current = 0;
  }, [setSettings]);

  return (
    <ToolPanel>
      <LocationStatus status={status} />
      <LocationIssue status={status} onRetry={retry} />
      {altitude === null && status === "active" ? (
        <Notice message={t("sensor.location.altitude-unavailable")} />
      ) : altitude !== null ? (
        <>
          <ThemedView style={{ alignItems: "center", gap: 4 }}>
            <ThemedText type={TextType.SM} style={{ color: theme.textTint }}>
              {t("sensor.location.altitude")}
            </ThemedText>
            <ThemedText
              type={TextType.XXL}
              bold
              style={{ color: theme.primary }}
            >
              {((relative ?? altitude) * factor).toFixed(1)} {unit}
            </ThemedText>
            {relative !== null && (
              <ThemedText type={TextType.SM} style={{ color: theme.textTint }}>
                {t("sensor.location.relative-altitude")}
              </ThemedText>
            )}
          </ThemedView>
          <ThemedView style={{ flexDirection: "row", gap: 8 }}>
            <ValueCard
              label={t("sensor.minimum")}
              value={formatNullable(
                minimum === null ? null : minimum * factor,
                1,
              )}
              unit={` ${unit}`}
            />
            <ValueCard
              label={t("sensor.maximum")}
              value={formatNullable(
                maximum === null ? null : maximum * factor,
                1,
              )}
              unit={` ${unit}`}
            />
          </ThemedView>
          <ThemedView style={{ flexDirection: "row", gap: 8 }}>
            <ValueCard
              label={t("sensor.location.elevation-gain")}
              value={(gain * factor).toFixed(1)}
              unit={` ${unit}`}
            />
            <ValueCard
              label={t("sensor.location.elevation-loss")}
              value={(loss * factor).toFixed(1)}
              unit={` ${unit}`}
            />
            <ValueCard
              label={t("sensor.location.vertical-accuracy")}
              value={formatNullable(
                location?.coords.altitudeAccuracy ?? null,
                1,
              )}
              unit=" m"
            />
          </ThemedView>
          <AltitudeGraph samples={samples} />
        </>
      ) : null}
      <ThemedView style={{ flexDirection: "row", gap: 8 }}>
        <ToolChip
          label={t("sensor.location.unit-meters")}
          selected={unit === "m"}
          onPress={() => setSettings((current) => ({ ...current, unit: "m" }))}
        />
        <ToolChip
          label={t("sensor.location.unit-feet")}
          selected={unit === "ft"}
          onPress={() => setSettings((current) => ({ ...current, unit: "ft" }))}
        />
      </ThemedView>
      <ThemedView style={{ flexDirection: "row", gap: 8 }}>
        <ToolButton
          icon="radio-button-on-outline"
          label={t("sensor.location.set-reference")}
          onPress={() => {
            if (altitude !== null) {
              setSettings((current) => ({ ...current, reference: altitude }));
            }
          }}
          disabled={altitude === null}
        />
        <ToolButton
          icon="refresh-outline"
          label={t("sensor.reset")}
          onPress={reset}
          destructive
        />
      </ThemedView>
      {preferenceError && (
        <Notice message={t("sensor.location.settings-error")} />
      )}
      <Notice message={t("sensor.location.altimeter-limitation")} />
    </ToolPanel>
  );
}

function AltitudeGraph({ samples }: { samples: number[] }) {
  const { t } = useTranslation();
  const { theme } = useTheme();
  const [width, setWidth] = useState(0);
  const height = 120;
  const min = samples.length ? Math.min(...samples) : 0;
  const max = samples.length ? Math.max(...samples) : 1;
  const range = Math.max(1, max - min);
  const points = samples.map((value, index) => ({
    x: samples.length < 2 ? width / 2 : (index / (samples.length - 1)) * width,
    y: height - 8 - ((value - min) / range) * (height - 16),
  }));
  return (
    <ThemedView style={{ gap: 6 }}>
      <ThemedText type={TextType.SM} style={{ color: theme.textTint }}>
        {t("sensor.location.elevation-history")}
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
      <ThemedText type={TextType.XSM} style={{ color: theme.textTint }}>
        {t("sensor.location.gps-altitude-note")}
      </ThemedText>
    </ThemedView>
  );
}

function isAltimeterSettings(value: unknown): value is AltimeterSettings {
  if (!value || typeof value !== "object") return false;
  const settings = value as Partial<AltimeterSettings>;
  return (
    (settings.unit === "m" || settings.unit === "ft") &&
    (settings.reference === null ||
      (typeof settings.reference === "number" &&
        Number.isFinite(settings.reference)))
  );
}
