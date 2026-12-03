import BackBtnWithTitle from "@/components/BackBtnWithTitle";
import CustomScrollView from "@/components/CustomScrollView";
import { TextType, ThemedText } from "@/components/ThemedText";
import { ThemedView } from "@/components/ThemedView";
import { useTheme } from "@/theme/ThemeContext";
import { useFocusEffect } from "expo-router";
import Slider from "@react-native-community/slider";
import { Ionicons } from "@expo/vector-icons";
import * as Brightness from "expo-brightness";
import { activateKeepAwakeAsync, deactivateKeepAwake } from "expo-keep-awake";
import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { ActivityIndicator, AppState, Switch } from "react-native";
import TouchableOpacity from "@/components/PressedButton";

const KEEP_AWAKE_TAG = "device-utilities-screen-light";
const MIN_BRIGHTNESS = 0.1;
const DURATION_OPTIONS = [5, 15, 30] as const;

function formatPercent(value: number, useBurmese: boolean) {
  const formatted = String(Math.round(value * 100));
  return useBurmese
    ? formatted.replace(/[0-9]/g, (digit) => "၀၁၂၃၄၅၆၇၈၉"[Number(digit)])
    : formatted;
}

export default function ScreenLightScreen() {
  const { t, i18n } = useTranslation();
  const { theme } = useTheme();
  const useBurmese = i18n.language.toLowerCase().startsWith("my");
  const [available, setAvailable] = useState<boolean | null>(null);
  const [brightness, setBrightness] = useState(1);
  const [durationMinutes, setDurationMinutes] =
    useState<(typeof DURATION_OPTIONS)[number]>(15);
  const [keepAwake, setKeepAwake] = useState(true);
  const [active, setActive] = useState(false);
  const [remainingSeconds, setRemainingSeconds] = useState(0);
  const [loading, setLoading] = useState(true);
  const [starting, setStarting] = useState(false);
  const [stopping, setStopping] = useState(false);
  const [error, setError] = useState("");
  const originalBrightnessRef = useRef<number | null>(null);
  const endTimeRef = useRef<number | null>(null);
  const activeRef = useRef(false);
  const startingRef = useRef(false);
  const stoppingRef = useRef(false);
  const focusedRef = useRef(false);
  const keepAwakeRef = useRef(keepAwake);
  keepAwakeRef.current = keepAwake;

  useEffect(() => {
    let activeRequest = true;
    void (async () => {
      try {
        const [isAvailable, currentBrightness] = await Promise.all([
          Brightness.isAvailableAsync(),
          Brightness.getBrightnessAsync(),
        ]);
        if (!activeRequest) return;
        setAvailable(isAvailable);
        setBrightness(
          Number.isFinite(currentBrightness)
            ? Math.min(1, Math.max(MIN_BRIGHTNESS, currentBrightness))
            : 1,
        );
      } catch (loadError) {
        console.error("Failed to load screen brightness:", loadError);
        if (activeRequest) {
          setAvailable(false);
          setError(t("utilities.screen-light.load-error"));
        }
      } finally {
        if (activeRequest) setLoading(false);
      }
    })();
    return () => {
      activeRequest = false;
    };
  }, [t]);

  const stopLight = useCallback(async () => {
    if (stoppingRef.current) return;
    stoppingRef.current = true;
    setStopping(true);
    activeRef.current = false;
    setActive(false);
    setRemainingSeconds(0);
    endTimeRef.current = null;
    const originalBrightness = originalBrightnessRef.current;
    originalBrightnessRef.current = null;
    if (originalBrightness !== null) {
      try {
        await Brightness.setBrightnessAsync(originalBrightness);
      } catch (restoreError) {
        console.error("Failed to restore screen brightness:", restoreError);
        setError(t("utilities.screen-light.restore-error"));
      }
    }
    stoppingRef.current = false;
    setStopping(false);
  }, [t]);

  useFocusEffect(
    useCallback(() => {
      focusedRef.current = true;
      const subscription = AppState.addEventListener("change", (state) => {
        if (state !== "active") {
          void stopLight();
        }
      });
      return () => {
        focusedRef.current = false;
        subscription.remove();
        void stopLight();
      };
    }, [stopLight]),
  );

  useEffect(() => {
    if (!active || !keepAwake) return;
    let cancelled = false;
    void activateKeepAwakeAsync(KEEP_AWAKE_TAG)
      .then(() => {
        if (cancelled || !activeRef.current || !keepAwakeRef.current) {
          return deactivateKeepAwake(KEEP_AWAKE_TAG);
        }
      })
      .catch((awakeError) => {
        console.error("Failed to keep the screen awake:", awakeError);
        setError(t("utilities.screen-light.keep-awake-error"));
      });
    return () => {
      cancelled = true;
      void deactivateKeepAwake(KEEP_AWAKE_TAG).catch((awakeError) => {
        console.error("Failed to release keep-awake mode:", awakeError);
      });
    };
  }, [active, keepAwake, t]);

  useEffect(() => {
    if (!active) return;
    const updateCountdown = () => {
      const endTime = endTimeRef.current;
      if (endTime === null) return;
      const remaining = Math.ceil((endTime - Date.now()) / 1000);
      if (remaining <= 0) {
        void stopLight();
      } else {
        setRemainingSeconds(remaining);
      }
    };
    updateCountdown();
    const timer = setInterval(updateCountdown, 1000);
    return () => clearInterval(timer);
  }, [active, stopLight]);

  const startLight = async () => {
    if (
      available !== true ||
      activeRef.current ||
      startingRef.current ||
      stoppingRef.current ||
      AppState.currentState !== "active" ||
      !focusedRef.current
    ) {
      return;
    }
    startingRef.current = true;
    setStarting(true);
    setError("");
    try {
      const originalBrightness = await Brightness.getBrightnessAsync();
      originalBrightnessRef.current = originalBrightness;
      await Brightness.setBrightnessAsync(brightness);
      if (!focusedRef.current || AppState.currentState !== "active") {
        await stopLight();
        return;
      }
      const endTime = Date.now() + durationMinutes * 60_000;
      endTimeRef.current = endTime;
      activeRef.current = true;
      setRemainingSeconds(durationMinutes * 60);
      setActive(true);
    } catch (startError) {
      console.error("Failed to start screen light mode:", startError);
      setError(t("utilities.screen-light.start-error"));
      await stopLight();
    } finally {
      startingRef.current = false;
      setStarting(false);
    }
  };

  const changeBrightness = async (value: number) => {
    setBrightness(value);
    if (!activeRef.current) return;
    try {
      await Brightness.setBrightnessAsync(value);
    } catch (brightnessError) {
      console.error("Failed to change screen brightness:", brightnessError);
      setError(t("utilities.screen-light.change-error"));
    }
  };

  const formatCountdown = (seconds: number) => {
    const minutes = Math.floor(seconds / 60);
    const remaining = seconds % 60;
    const formatted = `${String(minutes).padStart(2, "0")}:${String(remaining).padStart(2, "0")}`;
    return useBurmese
      ? formatted.replace(/[0-9]/g, (digit) => "၀၁၂၃၄၅၆၇၈၉"[Number(digit)])
      : formatted;
  };

  return (
    <ThemedView style={{ flex: 1 }} useTheme>
      <BackBtnWithTitle title={t("utilities.screen-light.title")} />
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
              {t("utilities.screen-light.disclosure")}
            </ThemedText>
          </ThemedView>

          <ThemedView
            style={{
              alignItems: "center",
              gap: 12,
              padding: 20,
              borderRadius: 20,
              backgroundColor: theme.surface,
            }}
          >
            <Ionicons
              name={active ? "sunny" : "sunny-outline"}
              size={54}
              color={theme.primary}
            />
            <ThemedText type={TextType.XXL} bold>
              {formatCountdown(remainingSeconds)}
            </ThemedText>
            <ThemedText type={TextType.SM}>
              {active
                ? t("utilities.screen-light.active")
                : t("utilities.screen-light.inactive")}
            </ThemedText>
          </ThemedView>

          {loading ? (
            <ActivityIndicator color={theme.primary} />
          ) : available === false ? (
            <ThemedText type={TextType.ERROR}>
              {t("utilities.screen-light.unavailable")}
            </ThemedText>
          ) : (
            <>
              <ThemedView style={{ gap: 8, backgroundColor: "transparent" }}>
                <ThemedView
                  style={{
                    flexDirection: "row",
                    justifyContent: "space-between",
                    backgroundColor: "transparent",
                  }}
                >
                  <ThemedText type={TextType.L}>
                    {t("utilities.screen-light.brightness")}
                  </ThemedText>
                  <ThemedText type={TextType.L} bold>
                    {formatPercent(brightness, useBurmese)}%
                  </ThemedText>
                </ThemedView>
                <Slider
                  accessibilityLabel={t("utilities.screen-light.brightness")}
                  disabled={!active}
                  minimumValue={MIN_BRIGHTNESS}
                  maximumValue={1}
                  step={0.05}
                  value={brightness}
                  onValueChange={setBrightness}
                  onSlidingComplete={(value) => void changeBrightness(value)}
                  minimumTrackTintColor={theme.primary}
                  maximumTrackTintColor={theme.outlineVariant}
                  thumbTintColor={theme.primary}
                />
              </ThemedView>

              <ThemedView style={{ gap: 8, backgroundColor: "transparent" }}>
                <ThemedText type={TextType.L}>
                  {t("utilities.screen-light.duration")}
                </ThemedText>
                <ThemedView
                  style={{
                    flexDirection: "row",
                    gap: 8,
                    backgroundColor: "transparent",
                  }}
                >
                  {DURATION_OPTIONS.map((minutes) => (
                    <TouchableOpacity
                      key={minutes}
                      accessibilityRole="button"
                      accessibilityState={{
                        selected: durationMinutes === minutes,
                        disabled: active,
                      }}
                      disabled={active || starting}
                      onPress={() => setDurationMinutes(minutes)}
                      style={{
                        flex: 1,
                        minHeight: 44,
                        alignItems: "center",
                        justifyContent: "center",
                        borderRadius: 14,
                        backgroundColor:
                          durationMinutes === minutes
                            ? theme.primaryContainer
                            : theme.surfaceVariant,
                        opacity: active || starting ? 0.6 : 1,
                      }}
                    >
                      <ThemedText type={TextType.SM} bold>
                        {t("utilities.screen-light.minutes", {
                          count: minutes,
                        })}
                      </ThemedText>
                    </TouchableOpacity>
                  ))}
                </ThemedView>
              </ThemedView>

              <ThemedView
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  justifyContent: "space-between",
                  paddingHorizontal: 4,
                  backgroundColor: "transparent",
                }}
              >
                <ThemedView style={{ flex: 1, backgroundColor: "transparent" }}>
                  <ThemedText type={TextType.L}>
                    {t("utilities.screen-light.keep-awake")}
                  </ThemedText>
                  <ThemedText type={TextType.XSM}>
                    {t("utilities.screen-light.keep-awake-description")}
                  </ThemedText>
                </ThemedView>
                <Switch
                  value={keepAwake}
                  onValueChange={setKeepAwake}
                  trackColor={{
                    false: theme.outlineVariant,
                    true: theme.primary,
                  }}
                  thumbColor={theme.surface}
                />
              </ThemedView>
            </>
          )}

          {error !== "" && (
            <ThemedText type={TextType.ERROR}>{error}</ThemedText>
          )}

          <TouchableOpacity
            accessibilityRole="button"
            disabled={loading || starting || stopping || available === false}
            onPress={() => void (active ? stopLight() : startLight())}
            style={{
              minHeight: 54,
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "center",
              gap: 10,
              borderRadius: 16,
              backgroundColor: theme.primaryContainer,
              opacity:
                loading || starting || stopping || available === false
                  ? 0.6
                  : 1,
            }}
          >
            {(starting || stopping) && (
              <ActivityIndicator color={theme.onPrimaryContainer} />
            )}
            <ThemedText bold style={{ color: theme.onPrimaryContainer }}>
              {stopping
                ? t("utilities.screen-light.restoring")
                : active
                  ? t("utilities.screen-light.stop")
                  : t("utilities.screen-light.start")}
            </ThemedText>
          </TouchableOpacity>
        </ThemedView>
      </CustomScrollView>
    </ThemedView>
  );
}
