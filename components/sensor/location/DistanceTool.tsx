import { useStoredPreference } from "@/hooks/sensor/useStoredPreference";
import { useLocationFeed } from "@/hooks/sensor/useLocationFeed";
import { TextType, ThemedText } from "@/components/ThemedText";
import { ThemedView } from "@/components/ThemedView";
import { useTheme } from "@/theme/ThemeContext";
import AsyncStorage from "@react-native-async-storage/async-storage";
import type { LocationObject } from "expo-location";
import { Ionicons } from "@expo/vector-icons";
import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import TouchableOpacity from "@/components/PressedButton";
import { View } from "react-native";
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
  type RoutePoint,
  type TrackSession,
  appendRoutePoint,
  evaluateDistanceSample,
  isTrackSession,
} from "@/utils/locationTracking";

const HISTORY_STORAGE_KEY = "sensor_distance_sessions_v1";

const DISTANCE_SETTINGS_KEY = "sensor_distance_settings_v1";

type DistanceSettings = { unit: "km" | "m" | "mi" };

export function DistanceTool({
  active,
  screenFocused,
}: {
  active: boolean;
  screenFocused: boolean;
}) {
  const { t } = useTranslation();
  const { theme } = useTheme();
  const [settings, setSettings, preferenceError] = useStoredPreference(
    DISTANCE_SETTINGS_KEY,
    { unit: "km" as const },
    isDistanceSettings,
  );
  const { unit } = settings;
  const [running, setRunning] = useState(false);
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [elapsedMs, setElapsedMs] = useState(0);
  const [distanceMeters, setDistanceMeters] = useState(0);
  const [maxSpeedMps, setMaxSpeedMps] = useState(0);
  const [latestSpeedMps, setLatestSpeedMps] = useState(0);
  const [route, setRoute] = useState<RoutePoint[]>([]);
  const [sessions, setSessions] = useState<TrackSession[]>([]);
  const [historyLoaded, setHistoryLoaded] = useState(false);
  const [storageError, setStorageError] = useState(false);
  const [expandedSession, setExpandedSession] = useState<string | null>(null);
  const routeRef = useRef<RoutePoint[]>([]);
  const totalDistanceRef = useRef(0);
  const segmentStartedRef = useRef<number | null>(null);
  const elapsedBaseRef = useRef(0);
  const previousLocationRef = useRef<LocationObject | null>(null);
  const sessionsRef = useRef<TrackSession[]>([]);
  const autoStartAttemptedRef = useRef(false);
  const { location, status, retry } = useLocationFeed(active && running);

  useEffect(() => {
    let cancelled = false;
    void AsyncStorage.getItem(HISTORY_STORAGE_KEY)
      .then((value) => {
        if (!value || cancelled) return;
        const parsed: unknown = JSON.parse(value);
        if (!Array.isArray(parsed)) return;
        const valid = parsed.filter(isTrackSession).slice(0, 30);
        sessionsRef.current = valid;
        setSessions(valid);
      })
      .catch((error) => {
        console.error("Failed to load saved location sessions:", error);
        if (!cancelled) setStorageError(true);
      })
      .finally(() => {
        if (!cancelled) setHistoryLoaded(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!running || !location) return;
    const sample = evaluateDistanceSample(
      previousLocationRef.current,
      location,
    );
    previousLocationRef.current = sample.previous;
    const { speed } = sample;
    if (speed !== null) {
      setLatestSpeedMps(speed);
      setMaxSpeedMps((current) => Math.max(current, speed));
    }
    if (sample.segment) {
      totalDistanceRef.current += sample.segment.meters;
      setDistanceMeters(totalDistanceRef.current);
      routeRef.current = appendRoutePoint(
        routeRef.current,
        sample.segment.point,
      );
      setRoute(routeRef.current);
    }
  }, [location, running]);

  useEffect(() => {
    if (!running) return;
    const timer = setInterval(() => {
      const started = segmentStartedRef.current;
      setElapsedMs(
        elapsedBaseRef.current + (started === null ? 0 : Date.now() - started),
      );
    }, 1000);
    return () => clearInterval(timer);
  }, [running]);

  const start = useCallback(() => {
    if (startedAt === null) {
      setStartedAt(Date.now());
    }
    segmentStartedRef.current = Date.now();
    previousLocationRef.current = null;
    setRunning(true);
  }, [startedAt]);

  useEffect(() => {
    if (!screenFocused) {
      autoStartAttemptedRef.current = false;
      return;
    }
    if (!active || !historyLoaded || autoStartAttemptedRef.current) return;
    autoStartAttemptedRef.current = true;
    if (!running) start();
  }, [active, historyLoaded, running, screenFocused, start]);

  const pause = useCallback(() => {
    if (segmentStartedRef.current !== null) {
      elapsedBaseRef.current += Date.now() - segmentStartedRef.current;
    }
    segmentStartedRef.current = null;
    setElapsedMs(elapsedBaseRef.current);
    setRunning(false);
    previousLocationRef.current = null;
  }, []);

  useEffect(() => {
    if (!running) return;
    if (!active) {
      const segmentStarted = segmentStartedRef.current;
      if (segmentStarted !== null) {
        elapsedBaseRef.current += Date.now() - segmentStarted;
        segmentStartedRef.current = null;
        setElapsedMs(elapsedBaseRef.current);
      }
      previousLocationRef.current = null;
      return;
    }

    if (segmentStartedRef.current === null) {
      segmentStartedRef.current = Date.now();
      previousLocationRef.current = null;
    }
  }, [active, running]);

  const reset = useCallback(() => {
    setRunning(false);
    setStartedAt(null);
    setElapsedMs(0);
    setDistanceMeters(0);
    setMaxSpeedMps(0);
    setLatestSpeedMps(0);
    setRoute([]);
    routeRef.current = [];
    totalDistanceRef.current = 0;
    segmentStartedRef.current = null;
    elapsedBaseRef.current = 0;
    previousLocationRef.current = null;
  }, []);

  const stopAndSave = useCallback(async () => {
    pause();
    if (
      startedAt === null ||
      (totalDistanceRef.current === 0 && routeRef.current.length === 0)
    ) {
      return;
    }
    const session: TrackSession = {
      id: `${Date.now()}`,
      startedAt,
      durationMs: elapsedBaseRef.current,
      distanceMeters: totalDistanceRef.current,
      route: [...routeRef.current],
    };
    const next = [session, ...sessionsRef.current].slice(0, 30);
    sessionsRef.current = next;
    setSessions(next);
    try {
      await AsyncStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(next));
    } catch (error) {
      console.error("Failed to save location session:", error);
      setStorageError(true);
    }
    reset();
  }, [pause, reset, startedAt]);

  const deleteSession = useCallback(async (id: string) => {
    const next = sessionsRef.current.filter((session) => session.id !== id);
    sessionsRef.current = next;
    setSessions(next);
    try {
      await AsyncStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(next));
    } catch (error) {
      console.error("Failed to delete saved location session:", error);
      setStorageError(true);
    }
  }, []);

  const averageSpeed = elapsedMs > 0 ? distanceMeters / (elapsedMs / 1000) : 0;

  return (
    <ToolPanel>
      <LocationStatus status={running && !active ? "stopped" : status} />
      <LocationIssue
        status={running && !active ? "stopped" : status}
        onRetry={retry}
      />
      <ThemedView style={{ flexDirection: "row", gap: 8 }}>
        <ValueCard
          label={t("sensor.location.total-distance")}
          value={formatDistance(distanceMeters, unit)}
          unit=""
        />
        <ValueCard
          label={t("sensor.location.elapsed")}
          value={formatDuration(elapsedMs / 1000)}
          unit=""
        />
      </ThemedView>
      <ThemedView style={{ flexDirection: "row", gap: 8 }}>
        <ValueCard
          label={t("sensor.current")}
          value={(latestSpeedMps * 3.6).toFixed(1)}
          unit=" km/h"
        />
        <ValueCard
          label={t("sensor.average")}
          value={(averageSpeed * 3.6).toFixed(1)}
          unit=" km/h"
        />
        <ValueCard
          label={t("sensor.maximum")}
          value={(maxSpeedMps * 3.6).toFixed(1)}
          unit=" km/h"
        />
      </ThemedView>
      <RoutePreview route={route} label={t("sensor.location.route")} />
      <ThemedView style={{ flexDirection: "row", gap: 8 }}>
        {(["km", "m", "mi"] as const).map((value) => (
          <ToolChip
            key={value}
            label={value}
            selected={unit === value}
            onPress={() => setSettings({ unit: value })}
          />
        ))}
      </ThemedView>
      <ThemedView style={{ flexDirection: "row", gap: 8 }}>
        <ToolButton
          icon={running ? "pause-circle-outline" : "play-circle-outline"}
          label={t(
            running
              ? "sensor.pause"
              : startedAt === null
                ? "sensor.start"
                : "sensor.resume",
          )}
          onPress={running ? pause : start}
          disabled={!historyLoaded || (!active && !running)}
          selected={running}
        />
        <ToolButton
          icon="stop-circle-outline"
          label={t("sensor.stop")}
          onPress={() => void stopAndSave()}
          secondary
          disabled={!running && startedAt === null}
        />
        <ToolButton
          icon="refresh-outline"
          label={t("sensor.reset")}
          onPress={reset}
          destructive
          disabled={running}
        />
      </ThemedView>
      <Notice message={t("sensor.location.gps-limitation")} />
      {(storageError || preferenceError) && (
        <Notice message={t("sensor.location.storage-error")} />
      )}
      <ThemedText type={TextType.L} bold>
        {t("sensor.location.history")}
      </ThemedText>
      {!sessions.length && (
        <ThemedText type={TextType.SM} style={{ color: theme.textTint }}>
          {t("sensor.location.history-empty")}
        </ThemedText>
      )}
      {sessions.map((session) => (
        <ThemedView
          key={session.id}
          style={{
            padding: 12,
            gap: 8,
            borderRadius: 14,
            backgroundColor: theme.surfaceVariant,
          }}
        >
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel={
              t("sensor.location.history") +
              " " +
              new Date(session.startedAt).toLocaleString()
            }
            accessibilityState={{ expanded: expandedSession === session.id }}
            onPress={() =>
              setExpandedSession((current) =>
                current === session.id ? null : session.id,
              )
            }
            style={{
              minHeight: 44,
              flexDirection: "row",
              alignItems: "center",
              gap: 8,
            }}
          >
            <ThemedView style={{ flex: 1 }}>
              <ThemedText type={TextType.SM} bold>
                {new Date(session.startedAt).toLocaleString()}
              </ThemedText>
              <ThemedText type={TextType.SM}>
                {formatDistance(session.distanceMeters, unit)} ·{" "}
                {formatDuration(session.durationMs / 1000)}
              </ThemedText>
            </ThemedView>
            <Ionicons name="chevron-down" size={18} color={theme.textTint} />
          </TouchableOpacity>
          {expandedSession === session.id && (
            <RoutePreview
              route={session.route}
              label={t("sensor.location.route")}
            />
          )}
          <ToolButton
            icon="trash-outline"
            label={t("sensor.location.delete-session")}
            onPress={() => void deleteSession(session.id)}
            destructive
          />
        </ThemedView>
      ))}
    </ToolPanel>
  );
}

function RoutePreview({
  route,
  label,
}: {
  route: RoutePoint[];
  label: string;
}) {
  const { theme } = useTheme();
  const [width, setWidth] = useState(0);
  const height = 120;
  const latitudes = route.map((point) => point.latitude);
  const longitudes = route.map((point) => point.longitude);
  const minLat = Math.min(...latitudes);
  const maxLat = Math.max(...latitudes);
  const minLng = Math.min(...longitudes);
  const maxLng = Math.max(...longitudes);
  const spanLat = Math.max(0.00001, maxLat - minLat);
  const spanLng = Math.max(0.00001, maxLng - minLng);
  const points = route.map((point) => ({
    x: 8 + ((point.longitude - minLng) / spanLng) * Math.max(0, width - 16),
    y: height - 8 - ((point.latitude - minLat) / spanLat) * (height - 16),
  }));
  return (
    <ThemedView style={{ gap: 6 }}>
      <ThemedText type={TextType.SM} style={{ color: theme.textTint }}>
        {label}
      </ThemedText>
      <View
        onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
        style={{
          height,
          overflow: "hidden",
          borderRadius: 14,
          backgroundColor: theme.surface,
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
                top: (previous.y + point.y) / 2 - 2,
                width: length,
                height: 4,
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
              left: points[0].x - 4,
              top: points[0].y - 4,
              width: 8,
              height: 8,
              borderRadius: 4,
              backgroundColor: theme.primary,
            }}
          />
        )}
      </View>
    </ThemedView>
  );
}

function isDistanceSettings(value: unknown): value is DistanceSettings {
  if (!value || typeof value !== "object") return false;
  const settings = value as Partial<DistanceSettings>;
  return (
    settings.unit === "km" || settings.unit === "m" || settings.unit === "mi"
  );
}
