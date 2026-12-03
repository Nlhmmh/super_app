import { TextType, ThemedText } from "@/components/ThemedText";
import { ThemedView } from "@/components/ThemedView";
import { useTheme } from "@/theme/ThemeContext";
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Clipboard from "expo-clipboard";
import * as Location from "expo-location";
import type { LocationObject, LocationSubscription } from "expo-location";
import { createAudioPlayer, type AudioPlayer } from "expo-audio";
import { Ionicons } from "@expo/vector-icons";
import Slider from "@react-native-community/slider";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type Dispatch,
  type SetStateAction,
} from "react";
import { useTranslation } from "react-i18next";
import TouchableOpacity from "@/components/PressedButton";
import {
  Animated,
  Linking,
  Share,
  Vibration,
  View,
} from "react-native";

const HISTORY_STORAGE_KEY = "sensor_distance_sessions_v1";
const LOCATION_FIX_TIMEOUT_MS = 60_000;
const MAX_ROUTE_POINTS = 600;
const MAX_ACCEPTED_ACCURACY_METERS = 40;
const MAX_PLAUSIBLE_SPEED_MPS = 60;
const SPEED_SETTINGS_KEY = "sensor_speedometer_settings_v1";
const DISTANCE_SETTINGS_KEY = "sensor_distance_settings_v1";
const ALTIMETER_SETTINGS_KEY = "sensor_altimeter_settings_v1";

type ToolStatus =
  | "stopped"
  | "checking"
  | "permission-denied"
  | "services-disabled"
  | "searching"
  | "active"
  | "error";
type LocationTool = "gps" | "speedometer" | "distance" | "altimeter";
type RoutePoint = { latitude: number; longitude: number };
type TrackSession = {
  id: string;
  startedAt: number;
  durationMs: number;
  distanceMeters: number;
  route: RoutePoint[];
};
type SpeedSettings = {
  unit: "kmh" | "mph" | "mps";
  speedLimit: number;
  vibrationAlert: boolean;
  soundAlert: boolean;
};
type DistanceSettings = { unit: "km" | "m" | "mi" };
type AltimeterSettings = { unit: "m" | "ft"; reference: number | null };

function isLocationTool(value: string): value is LocationTool {
  return ["gps", "speedometer", "distance", "altimeter"].includes(value);
}

export default function LocationToolScreen({
  tool,
  active,
  screenFocused,
}: {
  tool: LocationTool;
  active: boolean;
  screenFocused: boolean;
}) {
  if (!isLocationTool(tool)) return null;
  if (tool === "gps") return <GpsInfoTool active={active} />;
  if (tool === "speedometer") return <SpeedometerTool active={active} />;
  if (tool === "distance") {
    return <DistanceTool active={active} screenFocused={screenFocused} />;
  }
  return <AltimeterTool active={active} />;
}

function useLocationFeed(enabled: boolean) {
  const [location, setLocation] = useState<LocationObject | null>(null);
  const [status, setStatus] = useState<ToolStatus>("stopped");
  const [updatedAt, setUpdatedAt] = useState<number | null>(null);
  const [retryCount, setRetryCount] = useState(0);
  const retry = useCallback(() => setRetryCount((count) => count + 1), []);

  useEffect(() => {
    let cancelled = false;
    let subscription: LocationSubscription | null = null;
    let firstFixTimeout: ReturnType<typeof setTimeout> | null = null;
    let receivedFix = false;
    let feedFailed = false;
    const clearFirstFixTimeout = () => {
      if (firstFixTimeout === null) return;
      clearTimeout(firstFixTimeout);
      firstFixTimeout = null;
    };
    setLocation(null);
    setUpdatedAt(null);

    if (!enabled) {
      setStatus("stopped");
      return;
    }

    setStatus("checking");
    void (async () => {
      try {
        const permission = await Location.requestForegroundPermissionsAsync();
        if (cancelled) return;
        if (!permission.granted) {
          setStatus("permission-denied");
          return;
        }

        if (!(await Location.hasServicesEnabledAsync())) {
          setStatus("services-disabled");
          return;
        }
        if (cancelled) return;

        setStatus("searching");
        const nextSubscription = await Location.watchPositionAsync(
          {
            accuracy: Location.Accuracy.High,
            distanceInterval: 1,
            timeInterval: 1000,
          },
          (next) => {
            if (cancelled || feedFailed) return;
            receivedFix = true;
            clearFirstFixTimeout();
            setLocation(next);
            setUpdatedAt(next.timestamp);
            setStatus("active");
          },
          (reason) => {
            feedFailed = true;
            clearFirstFixTimeout();
            subscription?.remove();
            subscription = null;
            console.error("Location update failed:", reason);
            if (!cancelled) setStatus("error");
          },
        );
        subscription = nextSubscription;
        if (cancelled || feedFailed) {
          nextSubscription.remove();
          subscription = null;
        } else if (!receivedFix) {
          firstFixTimeout = setTimeout(() => {
            firstFixTimeout = null;
            feedFailed = true;
            subscription?.remove();
            subscription = null;
            setStatus("error");
          }, LOCATION_FIX_TIMEOUT_MS);
        }
      } catch (error) {
        clearFirstFixTimeout();
        console.error("Failed to start location updates:", error);
        if (!cancelled) setStatus("error");
      }
    })();

    return () => {
      cancelled = true;
      clearFirstFixTimeout();
      subscription?.remove();
    };
  }, [enabled, retryCount]);

  return { location, status, updatedAt, retry };
}

function GpsInfoTool({ active }: { active: boolean }) {
  const { t } = useTranslation();
  const { theme } = useTheme();
  const { location, status, updatedAt, retry } = useLocationFeed(active);
  const [actionError, setActionError] = useState(false);
  const coords = location?.coords;
  const coordinateText = coords
    ? `${coords.latitude.toFixed(6)}, ${coords.longitude.toFixed(6)}`
    : null;
  const altitude = coords?.altitude ?? null;
  const altitudeAccuracy = coords?.altitudeAccuracy ?? null;
  const speed = coords?.speed ?? null;
  const heading = coords?.heading ?? null;

  const copyCoordinates = useCallback(async () => {
    if (!coordinateText) return;
    try {
      await Clipboard.setStringAsync(coordinateText);
      setActionError(false);
    } catch (error) {
      console.error("Failed to copy location coordinates:", error);
      setActionError(true);
    }
  }, [coordinateText]);

  const shareCoordinates = useCallback(async () => {
    if (!coordinateText) return;
    try {
      await Share.share({ message: coordinateText });
      setActionError(false);
    } catch (error) {
      console.error("Failed to share location coordinates:", error);
      setActionError(true);
    }
  }, [coordinateText]);

  const openMap = useCallback(async () => {
    if (!coords) return;
    try {
      await Linking.openURL(
        `geo:${coords.latitude},${coords.longitude}?q=${coords.latitude},${coords.longitude}`,
      );
      setActionError(false);
    } catch (error) {
      console.error("Failed to open external map:", error);
      setActionError(true);
    }
  }, [coords]);

  return (
    <ToolPanel>
      <LocationStatus status={status} />
      {coords ? (
        <>
          <ThemedView style={{ alignItems: "center", gap: 2 }}>
            <ThemedText type={TextType.SM} style={{ color: theme.textTint }}>
              {t("sensor.location.coordinates")}
            </ThemedText>
            <ThemedText
              type={TextType.XL}
              bold
              style={{ textAlign: "center", color: theme.primary }}
            >
              {coordinateText}
            </ThemedText>
          </ThemedView>
          <ThemedView
            style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}
          >
            <ValueCard
              label={t("sensor.location.altitude")}
              value={formatNullable(altitude, 1)}
              unit=" m"
            />
            <ValueCard
              label={t("sensor.location.horizontal-accuracy")}
              value={formatNullable(coords.accuracy, 1)}
              unit=" m"
            />
            <ValueCard
              label={t("sensor.location.vertical-accuracy")}
              value={formatNullable(altitudeAccuracy, 1)}
              unit=" m"
            />
            <ValueCard
              label={t("sensor.location.speed")}
              value={formatNullable(speed === null ? null : speed * 3.6, 1)}
              unit=" km/h"
            />
            <ValueCard
              label={t("sensor.location.heading")}
              value={formatNullable(heading, 0)}
              unit="°"
            />
          </ThemedView>
          <ThemedText type={TextType.SM} style={{ color: theme.textTint }}>
            {updatedAt
              ? t("sensor.location.last-updated", {
                  time: new Date(updatedAt).toLocaleTimeString(),
                })
              : t("sensor.location.waiting-fix")}
          </ThemedText>
          <ThemedView style={{ flexDirection: "row", gap: 8 }}>
            <ToolButton
              icon="copy-outline"
              label={t("sensor.location.copy")}
              onPress={() => void copyCoordinates()}
              disabled={!coords}
            />
            <ToolButton
              icon="share-outline"
              label={t("sensor.location.share")}
              onPress={() => void shareCoordinates()}
              secondary
              disabled={!coords}
            />
          </ThemedView>
          <ToolButton
            icon="map-outline"
            label={t("sensor.location.open-map")}
            onPress={() => void openMap()}
            disabled={!coords}
          />
        </>
      ) : (
        <>
          <Notice message={t(locationMessageKey(status))} />
          {status === "permission-denied" && (
            <ToolButton
              icon="settings-outline"
              label={t("sensor.location.open-settings")}
              onPress={() => void openLocationSettings(setActionError)}
            />
          )}
          {(status === "searching" ||
            status === "permission-denied" ||
            status === "services-disabled" ||
            status === "error") && (
            <ToolButton
              icon="refresh-outline"
              label={t("sensor.location.retry")}
              onPress={retry}
              secondary
            />
          )}
        </>
      )}
      {actionError && <Notice message={t("sensor.location.action-error")} />}
    </ToolPanel>
  );
}

function SpeedometerTool({ active }: { active: boolean }) {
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
        require("../../assets/audio/sensor-alert.wav"),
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

function DistanceTool({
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
    if (previousLocationRef.current?.timestamp === location.timestamp) return;
    if (!isAccurate(location)) {
      previousLocationRef.current = null;
      return;
    }
    if (
      location.coords.speed !== null &&
      Number.isFinite(location.coords.speed) &&
      location.coords.speed <= MAX_PLAUSIBLE_SPEED_MPS
    ) {
      const speed = Math.max(0, location.coords.speed);
      setLatestSpeedMps(speed);
      setMaxSpeedMps((current) => Math.max(current, speed));
    }
    const point = toRoutePoint(location);
    const previous = previousLocationRef.current;
    let updatePreviousLocation = previous === null;
    if (previous && isAccurate(previous)) {
      const dt = Math.max(0, (location.timestamp - previous.timestamp) / 1000);
      const meters = haversineMeters(toRoutePoint(previous), point);
      const noiseGate = Math.max(
        2,
        ((previous.coords.accuracy ?? 0) + (location.coords.accuracy ?? 0)) *
          0.2,
      );
      if (
        dt > 0 &&
        dt < 120 &&
        meters >= noiseGate &&
        meters / dt <= MAX_PLAUSIBLE_SPEED_MPS
      ) {
        totalDistanceRef.current += meters;
        setDistanceMeters(totalDistanceRef.current);
        updatePreviousLocation = true;
        if (
          routeRef.current.length === 0 ||
          routeRef.current[routeRef.current.length - 1] !== point
        ) {
          routeRef.current = [
            ...routeRef.current.slice(-(MAX_ROUTE_POINTS - 1)),
            point,
          ];
          setRoute(routeRef.current);
        }
      }
      if (dt >= 120) updatePreviousLocation = true;
    }
    if (updatePreviousLocation) previousLocationRef.current = location;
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
          secondary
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
            onPress={() =>
              setExpandedSession((current) =>
                current === session.id ? null : session.id,
              )
            }
            style={{ flexDirection: "row", alignItems: "center", gap: 8 }}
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
            secondary
          />
        </ThemedView>
      ))}
    </ToolPanel>
  );
}

function AltimeterTool({ active }: { active: boolean }) {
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
          secondary
        />
      </ThemedView>
      {preferenceError && (
        <Notice message={t("sensor.location.settings-error")} />
      )}
      <Notice message={t("sensor.location.altimeter-limitation")} />
    </ToolPanel>
  );
}

function LocationStatus({ status }: { status: ToolStatus }) {
  const { t } = useTranslation();
  const { theme } = useTheme();
  const color =
    status === "active"
      ? theme.tertiary
      : status === "searching" || status === "checking"
        ? theme.accentBlue
        : status === "stopped"
          ? theme.textTint
          : theme.error;
  return (
    <ThemedView style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
      <Ionicons
        name={status === "active" ? "navigate-circle" : "location-outline"}
        size={18}
        color={color}
      />
      <ThemedText type={TextType.SM} style={{ color: theme.textTint }}>
        {t(`sensor.location.status-${status}`)}
      </ThemedText>
    </ThemedView>
  );
}

function LocationIssue({
  status,
  onRetry,
}: {
  status: ToolStatus;
  onRetry: () => void;
}) {
  const { t } = useTranslation();
  const [actionError, setActionError] = useState(false);
  if (
    status !== "permission-denied" &&
    status !== "services-disabled" &&
    status !== "error"
  ) {
    return null;
  }
  return (
    <>
      <Notice message={t(locationMessageKey(status))} />
      {status !== "error" && (
        <ToolButton
          icon="settings-outline"
          label={t("sensor.location.open-settings")}
          onPress={() => void openLocationSettings(setActionError)}
        />
      )}
      <ToolButton
        icon="refresh-outline"
        label={t("sensor.location.retry")}
        onPress={onRetry}
        secondary
      />
      {actionError && <Notice message={t("sensor.location.action-error")} />}
    </>
  );
}

function ToolPanel({ children }: { children: React.ReactNode }) {
  const { theme } = useTheme();
  return (
    <ThemedView
      style={{
        padding: 16,
        gap: 14,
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

function ValueCard({
  label,
  value,
  unit,
}: {
  label: string;
  value: string;
  unit: string;
}) {
  const { theme } = useTheme();
  return (
    <ThemedView
      style={{
        flex: 1,
        minWidth: "28%",
        alignItems: "center",
        gap: 2,
        padding: 10,
        borderRadius: 14,
        backgroundColor: theme.surfaceVariant,
      }}
    >
      <ThemedText
        type={TextType.XSM}
        style={{ color: theme.textTint, textAlign: "center" }}
      >
        {label}
      </ThemedText>
      <ThemedText type={TextType.M} bold style={{ textAlign: "center" }}>
        {value}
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
  disabled = false,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  onPress: () => void;
  secondary?: boolean;
  disabled?: boolean;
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
        opacity: disabled ? 0.5 : 1,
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

function ToolChip({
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
        padding: 10,
        borderRadius: 14,
        backgroundColor: selected
          ? theme.primaryContainer
          : theme.surfaceVariant,
      }}
    >
      <ThemedText
        type={TextType.SM}
        bold={selected}
        style={{ color: selected ? theme.onPrimaryContainer : theme.textTint }}
      >
        {label}
      </ThemedText>
    </TouchableOpacity>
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

function Notice({ message }: { message: string }) {
  const { theme } = useTheme();
  return (
    <ThemedView
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: 8,
        padding: 12,
        borderRadius: 14,
        backgroundColor: theme.errorContainer,
      }}
    >
      <Ionicons
        name="information-circle-outline"
        size={20}
        color={theme.error}
      />
      <ThemedText style={{ flex: 1, color: theme.onErrorContainer }}>
        {message}
      </ThemedText>
    </ThemedView>
  );
}

function useStoredPreference<T>(
  key: string,
  initialValue: T,
  isValid: (value: unknown) => value is T,
): [T, Dispatch<SetStateAction<T>>, boolean] {
  const [value, setValue] = useState(initialValue);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState(false);

  useEffect(() => {
    let cancelled = false;
    void AsyncStorage.getItem(key)
      .then((stored) => {
        if (!stored || cancelled) return;
        const parsed: unknown = JSON.parse(stored);
        if (!isValid(parsed)) {
          throw new Error(`Invalid stored preference: ${key}`);
        }
        setValue(parsed);
      })
      .catch((reason) => {
        console.error(`Failed to load preference ${key}:`, reason);
        if (!cancelled) setError(true);
      })
      .finally(() => {
        if (!cancelled) setLoaded(true);
      });
    return () => {
      cancelled = true;
    };
  }, [isValid, key]);

  useEffect(() => {
    if (!loaded) return;
    void AsyncStorage.setItem(key, JSON.stringify(value)).catch((reason) => {
      console.error(`Failed to save preference ${key}:`, reason);
      setError(true);
    });
  }, [key, loaded, value]);

  return [value, setValue, error];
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

function isDistanceSettings(value: unknown): value is DistanceSettings {
  if (!value || typeof value !== "object") return false;
  const settings = value as Partial<DistanceSettings>;
  return (
    settings.unit === "km" || settings.unit === "m" || settings.unit === "mi"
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

function locationMessageKey(status: ToolStatus) {
  if (status === "permission-denied")
    return "sensor.location.permission-denied";
  if (status === "services-disabled")
    return "sensor.location.services-disabled";
  if (status === "searching" || status === "checking")
    return "sensor.location.searching";
  if (status === "error") return "sensor.location.error";
  return "sensor.location.waiting-fix";
}

async function openLocationSettings(onError: (failed: boolean) => void) {
  try {
    await Linking.openSettings();
    onError(false);
  } catch (error) {
    console.error("Failed to open location settings:", error);
    onError(true);
  }
}

function isAccurate(location: LocationObject) {
  return (
    Number.isFinite(location.coords.latitude) &&
    Number.isFinite(location.coords.longitude) &&
    location.coords.accuracy !== null &&
    location.coords.accuracy <= MAX_ACCEPTED_ACCURACY_METERS
  );
}

function toRoutePoint(location: LocationObject): RoutePoint {
  return {
    latitude: location.coords.latitude,
    longitude: location.coords.longitude,
  };
}

function haversineMeters(start: RoutePoint, end: RoutePoint) {
  const radius = 6_371_000;
  const radians = (value: number) => (value * Math.PI) / 180;
  const latDelta = radians(end.latitude - start.latitude);
  const lngDelta = radians(end.longitude - start.longitude);
  const haversine =
    Math.sin(latDelta / 2) ** 2 +
    Math.cos(radians(start.latitude)) *
      Math.cos(radians(end.latitude)) *
      Math.sin(lngDelta / 2) ** 2;
  return (
    2 * radius * Math.atan2(Math.sqrt(haversine), Math.sqrt(1 - haversine))
  );
}

function formatNullable(value: number | null, decimals: number) {
  return value === null || !Number.isFinite(value)
    ? "—"
    : value.toFixed(decimals);
}

function formatDuration(seconds: number) {
  const total = Math.max(0, Math.floor(seconds));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  return hours > 0
    ? `${hours}:${String(minutes).padStart(2, "0")}:${String(secs).padStart(2, "0")}`
    : `${minutes}:${String(secs).padStart(2, "0")}`;
}

function formatDistance(meters: number, unit: "km" | "m" | "mi") {
  if (unit === "m") return `${meters.toFixed(0)} m`;
  if (unit === "mi") return `${(meters / 1609.344).toFixed(2)} mi`;
  return `${(meters / 1000).toFixed(2)} km`;
}

function isTrackSession(value: unknown): value is TrackSession {
  if (!value || typeof value !== "object") return false;
  const session = value as Record<string, unknown>;
  return (
    typeof session.id === "string" &&
    typeof session.startedAt === "number" &&
    Number.isFinite(session.startedAt) &&
    typeof session.durationMs === "number" &&
    Number.isFinite(session.durationMs) &&
    session.durationMs >= 0 &&
    typeof session.distanceMeters === "number" &&
    Number.isFinite(session.distanceMeters) &&
    session.distanceMeters >= 0 &&
    Array.isArray(session.route) &&
    session.route.length <= MAX_ROUTE_POINTS &&
    session.route.every(isRoutePoint)
  );
}

function isRoutePoint(value: unknown): value is RoutePoint {
  if (!value || typeof value !== "object") return false;
  const point = value as Partial<RoutePoint>;
  return (
    typeof point.latitude === "number" &&
    Number.isFinite(point.latitude) &&
    point.latitude >= -90 &&
    point.latitude <= 90 &&
    typeof point.longitude === "number" &&
    Number.isFinite(point.longitude) &&
    point.longitude >= -180 &&
    point.longitude <= 180
  );
}
