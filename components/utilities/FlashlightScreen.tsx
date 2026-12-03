import AsyncStorage from "@react-native-async-storage/async-storage";
import { Ionicons } from "@expo/vector-icons";
import * as Battery from "expo-battery";
import { CameraView, useCameraPermissions } from "expo-camera";
import * as Haptics from "expo-haptics";
import { activateKeepAwakeAsync, deactivateKeepAwake } from "expo-keep-awake";
import { useFocusEffect } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import type { TFunction } from "i18next";
import {
  ActivityIndicator,
  Alert,
  AppState,
  Switch,
  TextInput,
} from "react-native";
import BackBtnWithTitle from "@/components/BackBtnWithTitle";
import CustomScrollView from "@/components/CustomScrollView";
import { TextType, ThemedText } from "@/components/ThemedText";
import { ThemedView } from "@/components/ThemedView";
import TouchableOpacity from "@/components/PressedButton";
import { createSosPattern, getAutoOffDeadline, remainingTimeSeconds } from "@/services/flashlight";
import { useTheme } from "@/theme/ThemeContext";

const STORAGE_KEY = "flashlight.preferences.v1";
const KEEP_AWAKE_TAG = "device-utilities-flashlight";
const DURATION_OPTIONS = [30, 60, 300, 600, 900, 1800] as const;
const BATTERY_THRESHOLDS = [0, 5, 10, 15, 20] as const;

type Preferences = {
  durationSeconds: number;
  lowBatteryThreshold: number;
  keepAwake: boolean;
  haptics: boolean;
};

const DEFAULT_PREFERENCES: Preferences = {
  durationSeconds: 300,
  lowBatteryThreshold: 0,
  keepAwake: true,
  haptics: true,
};

function isPreferences(value: unknown): value is Preferences {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Partial<Preferences>;
  return (
    Number.isInteger(candidate.durationSeconds) &&
    (candidate.durationSeconds ?? 0) > 0 &&
    (candidate.durationSeconds ?? 0) <= 180 * 60 &&
    BATTERY_THRESHOLDS.includes(candidate.lowBatteryThreshold as (typeof BATTERY_THRESHOLDS)[number]) &&
    typeof candidate.keepAwake === "boolean" &&
    typeof candidate.haptics === "boolean"
  );
}

function formatDuration(seconds: number, t: TFunction) {
  if (seconds < 60) return t("utilities.flashlight.seconds", { count: seconds });
  return t("utilities.flashlight.minutes", { count: Math.ceil(seconds / 60) });
}

export default function FlashlightScreen() {
  const { t } = useTranslation();
  const { theme } = useTheme();
  const [permission, requestCameraPermission] = useCameraPermissions();
  const [preferences, setPreferences] = useState(DEFAULT_PREFERENCES);
  const [customMinutes, setCustomMinutes] = useState("5");
  const [active, setActive] = useState(false);
  const [cameraSessionActive, setCameraSessionActive] = useState(false);
  const [cameraTorchEnabled, setCameraTorchEnabled] = useState(false);
  const [remainingSeconds, setRemainingSeconds] = useState(0);
  const [loading, setLoading] = useState(true);
  const [preferencesLoaded, setPreferencesLoaded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [sosActive, setSosActive] = useState(false);
  const deadlineRef = useRef<number | null>(null);
  const focusedRef = useRef(false);
  const enabledRef = useRef(false);
  const busyRef = useRef(false);
  const sosRef = useRef(false);
  const cameraSessionRef = useRef(false);
  const cameraReadyRef = useRef(false);
  const pendingStartRef = useRef<{ sos: boolean } | null>(null);
  const cameraMountTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const operationRef = useRef<Promise<void>>(Promise.resolve());
  const preferencesRef = useRef(preferences);
  preferencesRef.current = preferences;

  const updatePreferences = useCallback((updates: Partial<Preferences>) => {
    setPreferences((current) => ({ ...current, ...updates }));
  }, []);

  useEffect(() => {
    let activeRequest = true;
    void (async () => {
      try {
        const stored = await AsyncStorage.getItem(STORAGE_KEY);
        if (!activeRequest) return;
        if (stored) {
          const parsed: unknown = JSON.parse(stored);
          if (isPreferences(parsed)) {
            setPreferences(parsed);
            setCustomMinutes(String(Math.max(1, Math.ceil(parsed.durationSeconds / 60))));
          }
        }
      } catch (loadError) {
        console.error("Failed to load flashlight settings:", loadError);
        if (activeRequest) setError(t("utilities.flashlight.load-error"));
      } finally {
        if (activeRequest) {
          setLoading(false);
          setPreferencesLoaded(true);
        }
      }
    })();
    return () => {
      activeRequest = false;
    };
  }, [t]);

  useEffect(() => {
    if (!preferencesLoaded) return;
    void AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(preferences)).catch((saveError) => {
      console.error("Failed to save flashlight settings:", saveError);
      setError(t("utilities.flashlight.save-error"));
    });
  }, [preferences, preferencesLoaded, t]);

  const stop = useCallback(async () => {
    pendingStartRef.current = null;
    deadlineRef.current = null;
    enabledRef.current = false;
    sosRef.current = false;
    cameraReadyRef.current = false;
    cameraSessionRef.current = false;
    if (cameraMountTimeoutRef.current) {
      clearTimeout(cameraMountTimeoutRef.current);
      cameraMountTimeoutRef.current = null;
    }
    setRemainingSeconds(0);
    setActive(false);
    setSosActive(false);
    setCameraTorchEnabled(false);
    setCameraSessionActive(false);
    busyRef.current = false;
    setBusy(false);
  }, []);

  const enqueueOperation = useCallback((operation: () => Promise<void>) => {
    operationRef.current = operationRef.current
      .catch(() => undefined)
      .then(operation);
    return operationRef.current;
  }, []);

  const stopQueued = useCallback(() => enqueueOperation(stop), [enqueueOperation, stop]);

  useFocusEffect(
    useCallback(() => {
      focusedRef.current = true;
      const subscription = AppState.addEventListener("change", (nextState) => {
        if (nextState !== "active") void stopQueued();
      });
      return () => {
        focusedRef.current = false;
        subscription.remove();
        void stopQueued();
      };
    }, [stopQueued]),
  );

  const handleCameraReady = useCallback(() => {
    cameraReadyRef.current = true;
    if (cameraMountTimeoutRef.current) {
      clearTimeout(cameraMountTimeoutRef.current);
      cameraMountTimeoutRef.current = null;
    }
    const pendingStart = pendingStartRef.current;
    if (!pendingStart) return;
    pendingStartRef.current = null;
    if (!focusedRef.current || AppState.currentState !== "active") {
      void stopQueued();
      return;
    }

    enabledRef.current = true;
    setCameraTorchEnabled(true);
    setActive(true);
    setBusy(false);
    busyRef.current = false;
    deadlineRef.current = getAutoOffDeadline(preferencesRef.current.durationSeconds);
    setRemainingSeconds(preferencesRef.current.durationSeconds);
    if (preferencesRef.current.haptics) {
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch((hapticError) =>
        console.error("Failed to provide flashlight haptic feedback:", hapticError),
      );
    }
    if (pendingStart.sos) {
      sosRef.current = true;
      setSosActive(true);
    }
  }, [stopQueued]);

  const handleCameraError = useCallback(
    (event: { message: string }) => {
      console.error("Expo Camera could not start the flashlight camera session:", event.message);
      pendingStartRef.current = null;
      setError(t("utilities.flashlight.camera-error"));
      void stopQueued();
    },
    [stopQueued, t],
  );

  useEffect(() => {
    if ((!active && !sosActive) || !preferences.keepAwake) return;
    let cancelled = false;
    void activateKeepAwakeAsync(KEEP_AWAKE_TAG)
      .then(() => {
        if (cancelled || (!enabledRef.current && !sosRef.current)) {
          return deactivateKeepAwake(KEEP_AWAKE_TAG);
        }
      })
      .catch((awakeError) => {
        console.error("Failed to keep the screen awake:", awakeError);
        setError(t("utilities.flashlight.keep-awake-error"));
      });
    return () => {
      cancelled = true;
      void deactivateKeepAwake(KEEP_AWAKE_TAG).catch((awakeError) => {
        console.error("Failed to release keep-awake mode:", awakeError);
      });
    };
  }, [active, preferences.keepAwake, sosActive, t]);

  useEffect(() => {
    if (!active && !sosActive) return;
    const updateCountdown = () => {
      const deadline = deadlineRef.current;
      if (deadline === null) return;
      const seconds = remainingTimeSeconds(deadline);
      setRemainingSeconds(seconds);
      if (seconds === 0) {
        deadlineRef.current = null;
        void stopQueued();
      }
    };
    updateCountdown();
    const interval = setInterval(updateCountdown, 500);
    return () => clearInterval(interval);
  }, [active, sosActive, stopQueued]);

  useEffect(() => {
    if ((!active && !sosActive) || preferences.lowBatteryThreshold === 0) return;
    let cancelled = false;
    const checkBattery = async () => {
      try {
        const level = await Battery.getBatteryLevelAsync();
        if (
          !cancelled &&
          level >= 0 &&
          level * 100 <= preferencesRef.current.lowBatteryThreshold
        ) {
          setError(t("utilities.flashlight.low-battery-stopped"));
          void stopQueued();
        }
      } catch (batteryError) {
        console.error("Failed to check battery level for flashlight:", batteryError);
      }
    };
    void checkBattery();
    const interval = setInterval(() => void checkBattery(), 15_000);
    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, [active, preferences.lowBatteryThreshold, sosActive, stopQueued, t]);

  useEffect(() => {
    if (!sosActive || !cameraReadyRef.current) return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const pattern = createSosPattern();
    let index = 0;
    const pulse = () => {
      if (cancelled || !sosRef.current) return;
      if (!focusedRef.current || AppState.currentState !== "active") {
        void stopQueued();
        return;
      }
      const current = pattern[index];
      enabledRef.current = current.on;
      setCameraTorchEnabled(current.on);
      index = (index + 1) % pattern.length;
      timer = setTimeout(pulse, current.durationMs);
    };
    pulse();
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [sosActive, stopQueued]);

  const start = useCallback(
    async (sos = false) => {
      if (busyRef.current || enabledRef.current || sosRef.current || !focusedRef.current) return;
      busyRef.current = true;
      setBusy(true);
      setError("");
      try {
        const permissionResponse = await requestCameraPermission();
        if (!permissionResponse.granted) {
          setError(t("utilities.flashlight.permission-denied"));
          return;
        }
        if (!focusedRef.current || AppState.currentState !== "active") return;
        if (preferencesRef.current.lowBatteryThreshold > 0) {
          const level = await Battery.getBatteryLevelAsync();
          if (level >= 0 && level * 100 <= preferencesRef.current.lowBatteryThreshold) {
            setError(t("utilities.flashlight.low-battery"));
            return;
          }
        }
        if (!focusedRef.current || AppState.currentState !== "active") return;
        pendingStartRef.current = { sos };
        cameraReadyRef.current = false;
        cameraSessionRef.current = true;
        setCameraSessionActive(true);
        cameraMountTimeoutRef.current = setTimeout(() => {
          if (pendingStartRef.current) {
            handleCameraError({ message: "Camera initialization timed out." });
          }
        }, 10_000);
      } catch (startError) {
        console.error("Failed to start flashlight camera session:", startError);
        setError(t("utilities.flashlight.start-error"));
      } finally {
        if (pendingStartRef.current === null) {
          busyRef.current = false;
          setBusy(false);
        }
      }
    },
    [handleCameraError, requestCameraPermission, t],
  );

  const flashlightActive = active || sosActive;

  const toggle = () => {
    if (preferences.haptics) {
      void Haptics.selectionAsync().catch((hapticError) =>
        console.error("Failed to provide flashlight haptic feedback:", hapticError),
      );
    }
    if (flashlightActive || pendingStartRef.current) void stopQueued();
    else void start();
  };

  const confirmSos = () => {
    Alert.alert(
      t("utilities.flashlight.sos-warning-title"),
      t("utilities.flashlight.sos-warning"),
      [
        { text: t("utilities.flashlight.cancel"), style: "cancel" },
        {
          text: t("utilities.flashlight.start-sos"),
          style: "destructive",
          onPress: () => void start(true),
        },
      ],
    );
  };

  const selectDuration = (seconds: number) => {
    updatePreferences({ durationSeconds: seconds });
    setCustomMinutes(String(Math.ceil(seconds / 60)));
  };

  const saveCustomDuration = () => {
    const minutes = Number(customMinutes);
    if (!Number.isInteger(minutes) || minutes < 1 || minutes > 180) {
      setError(t("utilities.flashlight.invalid-duration"));
      return;
    }
    updatePreferences({ durationSeconds: minutes * 60 });
    setError("");
  };

  const formatCountdown = (seconds: number) => {
    const minutes = Math.floor(seconds / 60);
    const remainder = seconds % 60;
    return `${String(minutes).padStart(2, "0")}:${String(remainder).padStart(2, "0")}`;
  };

  return (
    <ThemedView style={{ flex: 1 }} useTheme>
      {cameraSessionActive && (
        <CameraView
          accessibilityElementsHidden
          active={cameraSessionActive}
          enableTorch={cameraTorchEnabled}
          facing="back"
          importantForAccessibility="no-hide-descendants"
          onCameraReady={handleCameraReady}
          onMountError={handleCameraError}
          pointerEvents="none"
          style={{
            position: "absolute",
            left: 0,
            top: 0,
            width: 1,
            height: 1,
            opacity: 0,
            zIndex: -1,
          }}
        />
      )}
      <BackBtnWithTitle title={t("utilities.flashlight.title")} />
      <CustomScrollView>
        <ThemedView style={{ padding: 16, gap: 16 }}>
          <ThemedView
            style={{
              padding: 16,
              borderRadius: 18,
              gap: 8,
              backgroundColor: theme.surfaceVariant,
            }}
          >
            <ThemedText type={TextType.SM}>
              {t("utilities.flashlight.disclosure")}
            </ThemedText>
            <ThemedText type={TextType.XSM}>
              {t("utilities.flashlight.camera-note")}
            </ThemedText>
          </ThemedView>
          <ThemedView
            style={{
              alignItems: "center",
              gap: 12,
              padding: 24,
              borderRadius: 20,
              backgroundColor: theme.surface,
            }}
          >
            <Ionicons
              name={flashlightActive ? "flashlight" : "flashlight-outline"}
              size={60}
              color={flashlightActive ? theme.primary : theme.onSurfaceVariant}
            />
            <ThemedText type={TextType.XXL} bold>
              {sosActive
                ? t("utilities.flashlight.sos-active")
                : active
                  ? formatCountdown(remainingSeconds)
                  : t("utilities.flashlight.off")}
            </ThemedText>
            {sosActive && (
              <ThemedText type={TextType.SM}>
                {t("utilities.flashlight.auto-off-in", {
                  duration: formatCountdown(remainingSeconds),
                })}
              </ThemedText>
            )}
            <ThemedText type={TextType.SM}>
              {flashlightActive
                ? t("utilities.flashlight.on")
                : t("utilities.flashlight.off")}
            </ThemedText>
          </ThemedView>
          {loading ? (
            <ActivityIndicator color={theme.primary} />
          ) : (
            <>
              <ThemedView style={{ gap: 8, backgroundColor: "transparent" }}>
                <ThemedText type={TextType.L} bold>
                  {t("utilities.flashlight.duration")}
                </ThemedText>
                <ThemedView
                  style={{
                    flexDirection: "row",
                    flexWrap: "wrap",
                    gap: 8,
                    backgroundColor: "transparent",
                  }}
                >
                  {DURATION_OPTIONS.map((seconds) => (
                    <TouchableOpacity
                      key={seconds}
                      accessibilityRole="button"
                      accessibilityState={{
                        selected: preferences.durationSeconds === seconds,
                        disabled: flashlightActive || busy,
                      }}
                      disabled={flashlightActive || busy}
                      onPress={() => selectDuration(seconds)}
                      style={{
                        minHeight: 44,
                        minWidth: 68,
                        paddingHorizontal: 12,
                        alignItems: "center",
                        justifyContent: "center",
                        borderRadius: 14,
                        backgroundColor:
                          preferences.durationSeconds === seconds
                            ? theme.primaryContainer
                            : theme.surfaceVariant,
                      }}
                    >
                      <ThemedText type={TextType.SM} bold>
                        {formatDuration(seconds, t)}
                      </ThemedText>
                    </TouchableOpacity>
                  ))}
                </ThemedView>
                <ThemedView
                  style={{
                    flexDirection: "row",
                    gap: 8,
                    alignItems: "center",
                    backgroundColor: "transparent",
                  }}
                >
                  <TextInput
                    value={customMinutes}
                    onChangeText={setCustomMinutes}
                    keyboardType="number-pad"
                    accessibilityLabel={t("utilities.flashlight.custom-minutes")}
                    editable={!flashlightActive && !busy}
                    placeholder={t("utilities.flashlight.custom-minutes")}
                    placeholderTextColor={theme.onSurfaceVariant}
                    style={{
                      flex: 1,
                      minHeight: 44,
                      color: theme.onSurface,
                      borderColor: theme.outlineVariant,
                      borderWidth: 1,
                      borderRadius: 12,
                      paddingHorizontal: 12,
                    }}
                  />
                  <TouchableOpacity
                    accessibilityRole="button"
                    disabled={flashlightActive || busy}
                    onPress={saveCustomDuration}
                    style={{
                      minHeight: 44,
                      paddingHorizontal: 16,
                      alignItems: "center",
                      justifyContent: "center",
                      borderRadius: 12,
                      backgroundColor: theme.secondaryContainer,
                    }}
                  >
                    <ThemedText
                      type={TextType.SM}
                      bold
                      style={{ color: theme.onSecondaryContainer }}
                    >
                      {t("utilities.flashlight.set-custom")}
                    </ThemedText>
                  </TouchableOpacity>
                </ThemedView>
              </ThemedView>
              <ThemedView style={{ gap: 8, backgroundColor: "transparent" }}>
                <ThemedText type={TextType.L} bold>
                  {t("utilities.flashlight.low-battery-threshold")}
                </ThemedText>
                <ThemedView
                  style={{
                    flexDirection: "row",
                    flexWrap: "wrap",
                    gap: 8,
                    backgroundColor: "transparent",
                  }}
                >
                  {BATTERY_THRESHOLDS.map((threshold) => (
                    <TouchableOpacity
                      key={threshold}
                      accessibilityRole="button"
                      accessibilityState={{
                        selected: preferences.lowBatteryThreshold === threshold,
                      }}
                      onPress={() =>
                        updatePreferences({ lowBatteryThreshold: threshold })
                      }
                      style={{
                        minHeight: 44,
                        minWidth: 60,
                        paddingHorizontal: 12,
                        alignItems: "center",
                        justifyContent: "center",
                        borderRadius: 14,
                        backgroundColor:
                          preferences.lowBatteryThreshold === threshold
                            ? theme.primaryContainer
                            : theme.surfaceVariant,
                      }}
                    >
                      <ThemedText type={TextType.SM} bold>
                        {threshold === 0
                          ? t("utilities.flashlight.disabled")
                          : `${threshold}%`}
                      </ThemedText>
                    </TouchableOpacity>
                  ))}
                </ThemedView>
              </ThemedView>
              <PreferenceSwitch
                label={t("utilities.flashlight.keep-awake")}
                value={preferences.keepAwake}
                theme={theme}
                onValueChange={(keepAwake) => updatePreferences({ keepAwake })}
              />
              <PreferenceSwitch
                label={t("utilities.flashlight.haptics")}
                value={preferences.haptics}
                theme={theme}
                onValueChange={(haptics) => updatePreferences({ haptics })}
              />
            </>
          )}
          {error !== "" && <ThemedText type={TextType.ERROR}>{error}</ThemedText>}
          {!permission?.granted && !loading && (
            <ThemedText type={TextType.XSM}>
              {t("utilities.flashlight.permission-note")}
            </ThemedText>
          )}
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityState={{ disabled: loading || busy }}
            disabled={loading || busy}
            onPress={toggle}
            style={{
              minHeight: 54,
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "center",
              gap: 10,
              borderRadius: 16,
              backgroundColor: flashlightActive
                ? theme.errorContainer
                : theme.primaryContainer,
              opacity: loading || busy ? 0.6 : 1,
            }}
          >
            {busy && (
              <ActivityIndicator
                color={
                  flashlightActive
                    ? theme.onErrorContainer
                    : theme.onPrimaryContainer
                }
              />
            )}
            <ThemedText
              bold
              style={{
                color: flashlightActive
                  ? theme.onErrorContainer
                  : theme.onPrimaryContainer,
              }}
            >
              {flashlightActive
                ? t("utilities.flashlight.stop")
                : busy
                  ? t("utilities.flashlight.starting")
                  : t("utilities.flashlight.start")}
            </ThemedText>
          </TouchableOpacity>
          <TouchableOpacity
            accessibilityRole="button"
            disabled={loading || busy || flashlightActive}
            onPress={confirmSos}
            style={{
              minHeight: 48,
              alignItems: "center",
              justifyContent: "center",
              borderRadius: 14,
              backgroundColor: theme.surfaceVariant,
              opacity: loading || busy || flashlightActive ? 0.6 : 1,
            }}
          >
            <ThemedText bold>{t("utilities.flashlight.sos")}</ThemedText>
          </TouchableOpacity>
        </ThemedView>
      </CustomScrollView>
    </ThemedView>
  );
}

function PreferenceSwitch({
  label,
  value,
  theme,
  onValueChange,
}: {
  label: string;
  value: boolean;
  theme: ReturnType<typeof useTheme>["theme"];
  onValueChange: (value: boolean) => void;
}) {
  return (
    <ThemedView
      style={{
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        paddingHorizontal: 4,
        backgroundColor: "transparent",
      }}
    >
      <ThemedText type={TextType.L}>{label}</ThemedText>
      <Switch
        value={value}
        onValueChange={onValueChange}
        trackColor={{ false: theme.outlineVariant, true: theme.primary }}
        thumbColor={theme.surface}
      />
    </ThemedView>
  );
}
