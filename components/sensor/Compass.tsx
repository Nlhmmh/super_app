import { useTheme } from "@/theme/ThemeContext";
import { askMagnetometerPermission } from "@/utils/permission";
import { useCommonStyles } from "@/utils/useCommonStyles";
import { Magnetometer } from "expo-sensors";
import type { EventSubscription } from "expo";
import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Animated,
  AppState,
  Dimensions,
  Easing,
  StyleSheet,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import Pad from "../Pad";
import TextOnBorder from "../TextOnBorder";
import { TextType, ThemedText } from "../ThemedText";
import { ThemedView } from "../ThemedView";

const { width } = Dimensions.get("window");
const COMPASS_SIZE = Math.min(width * 0.8, 350);
const INNER_CIRCLE_SIZE = COMPASS_SIZE - 40;
const NEEDLE_SIZE = COMPASS_SIZE - 60;
const TICK_COUNT = 72;

export default function Compass({ active = true }: { active?: boolean }) {
  const { t } = useTranslation();
  const { theme } = useTheme();
  const commonStyles = useCommonStyles();
  const [degree, setDegree] = useState(0);
  const [sensorStatus, setSensorStatus] = useState<
    "checking" | "active" | "denied" | "unavailable"
  >("checking");
  const [appActive, setAppActive] = useState(
    AppState.currentState === "active",
  );
  const subscriptionRef = useRef<EventSubscription | null>(null);
  const needleAnim = useRef(new Animated.Value(0)).current;
  const lastNeedleAngle = useRef(0);

  const _subscribe = useCallback(() => {
    Magnetometer.setUpdateInterval(100);
    subscriptionRef.current = Magnetometer.addListener((result) => {
      const { x, y } = result;
      if (!Number.isFinite(x) || !Number.isFinite(y)) return;
      let angle = Math.atan2(-x, y) * (180 / Math.PI);
      angle = (angle + 360) % 360;
      setDegree(Math.round(angle));
      setSensorStatus("active");
    });
  }, []);

  const _unsubscribe = useCallback(() => {
    subscriptionRef.current?.remove();
    subscriptionRef.current = null;
  }, []);

  useEffect(() => {
    const subscription = AppState.addEventListener("change", (state) => {
      setAppActive(state === "active");
    });
    return () => subscription.remove();
  }, []);

  const direction =
    degree >= 337.5 || degree < 22.5
      ? "N"
      : degree >= 22.5 && degree < 67.5
        ? "NE"
        : degree >= 67.5 && degree < 112.5
          ? "E"
          : degree >= 112.5 && degree < 157.5
            ? "SE"
            : degree >= 157.5 && degree < 202.5
              ? "S"
              : degree >= 202.5 && degree < 247.5
                ? "SW"
                : degree >= 247.5 && degree < 292.5
                  ? "W"
                  : "NW";

  const changeNeedle = useCallback(() => {
    const next = degree;
    const last = lastNeedleAngle.current % 360;
    let diff = next - last;
    if (diff > 180) diff -= 360;
    if (diff < -180) diff += 360;
    const target = lastNeedleAngle.current + diff;
    lastNeedleAngle.current = target;

    Animated.timing(needleAnim, {
      toValue: target,
      duration: 280,
      easing: Easing.out(Easing.quad),
      useNativeDriver: true,
    }).start();
  }, [degree, needleAnim]);

  useEffect(() => {
    if (!active || !appActive) {
      _unsubscribe();
      return;
    }

    let cancelled = false;

    void (async () => {
      try {
        const available = await Magnetometer.isAvailableAsync();
        if (cancelled) return;
        if (!available) {
          setSensorStatus("unavailable");
          return;
        }

        const granted = await askMagnetometerPermission({
          alertTitle: t("info.permission-needed"),
          alertMessage: t("sensor.magnetometer-permission"),
        });
        if (cancelled) return;
        if (!granted) {
          setSensorStatus("denied");
          return;
        }

        _subscribe();
      } catch (error) {
        console.error("Failed to start magnetometer:", error);
        if (!cancelled) setSensorStatus("unavailable");
      }
    })();

    return () => {
      cancelled = true;
      _unsubscribe();
    };
  }, [_subscribe, _unsubscribe, active, appActive, t]);

  useEffect(() => {
    changeNeedle();
  }, [changeNeedle]);

  return (
    <ThemedView
      style={{
        borderWidth: 1,
        borderColor: theme.outline,
        borderRadius: 12,
        paddingHorizontal: 12,
        paddingVertical: 16,
        gap: 4,
        backgroundColor: theme.background,
        ...commonStyles.lightShadow,
        alignItems: "center",
      }}
    >
      <TextOnBorder text="sensor.compass" />

      <ThemedView
        style={{
          width: COMPASS_SIZE,
          height: COMPASS_SIZE,
          borderRadius: COMPASS_SIZE,
          justifyContent: "center",
          alignItems: "center",
          borderWidth: 10,
          backgroundColor: theme.surface,
          borderColor: theme.primaryContainer,
          ...commonStyles.shadow,
        }}
      >
        <ThemedView
          style={{
            position: "absolute",
            top: -6,
            width: 18,
            height: 18,
            borderRadius: 9,
            backgroundColor: theme.error,
            borderWidth: 3,
            borderColor: theme.surface,
            zIndex: 10,
            ...commonStyles.shadow,
          }}
        />
        <ThemedView
          style={{
            width: INNER_CIRCLE_SIZE,
            height: INNER_CIRCLE_SIZE,
            borderRadius: INNER_CIRCLE_SIZE,
            backgroundColor: theme.surface,
            justifyContent: "center",
            alignItems: "center",
            borderWidth: StyleSheet.hairlineWidth,
            borderColor: theme.outlineVariant,
          }}
        >
          <ThemedView
            style={{
              position: "absolute",
              width: INNER_CIRCLE_SIZE,
              height: INNER_CIRCLE_SIZE,
              borderRadius: INNER_CIRCLE_SIZE,
              backgroundColor: "transparent",
            }}
          >
            {Array.from({ length: TICK_COUNT }, (_, index) => {
              const majorTick = index % 9 === 0;
              const mediumTick = index % 3 === 0;
              return (
                <ThemedView
                  key={index}
                  style={{
                    position: "absolute",
                    width: INNER_CIRCLE_SIZE,
                    height: INNER_CIRCLE_SIZE,
                    justifyContent: "flex-start",
                    alignItems: "center",
                    backgroundColor: "transparent",
                    transform: [{ rotate: `${index * 5}deg` }],
                  }}
                >
                  <ThemedView
                    style={{
                      width: majorTick ? 3 : mediumTick ? 2 : 1,
                      height: majorTick ? 16 : mediumTick ? 10 : 6,
                      marginTop: 14,
                      borderRadius: 2,
                      backgroundColor: majorTick
                        ? theme.primary
                        : theme.outlineVariant,
                    }}
                  />
                </ThemedView>
              );
            })}
          </ThemedView>

          <Animated.View
            style={[
              {
                width: NEEDLE_SIZE,
                height: NEEDLE_SIZE,
                borderRadius: NEEDLE_SIZE,
                justifyContent: "center",
                alignItems: "center",
              },
            ]}
          >
            {/* Cardinal Directions */}
            <ThemedText
              type={TextType.XXL}
              bold
              style={{
                position: "absolute",
                top: 5,
                color: theme.error,
                zIndex: 20,
                backgroundColor: theme.surface,
                borderRadius: 12,
                paddingHorizontal: 8,
              }}
            >
              {t("sensor.cardinal.N")}
            </ThemedText>
            <ThemedText
              type={TextType.L}
              bold
              style={{
                position: "absolute",
                right: 5,
                transform: [{ rotate: "90deg" }],
                zIndex: 20,
                backgroundColor: theme.surface,
                borderRadius: 10,
                paddingHorizontal: 6,
              }}
            >
              {t("sensor.cardinal.E")}
            </ThemedText>
            <ThemedText
              type={TextType.L}
              bold
              style={{
                position: "absolute",
                bottom: 5,
                transform: [{ rotate: "360deg" }],
                zIndex: 20,
                backgroundColor: theme.surface,
                borderRadius: 10,
                paddingHorizontal: 6,
              }}
            >
              {t("sensor.cardinal.S")}
            </ThemedText>
            <ThemedText
              type={TextType.L}
              style={{
                position: "absolute",
                left: 5,
                transform: [{ rotate: "270deg" }],
                zIndex: 20,
                backgroundColor: theme.surface,
                borderRadius: 10,
                paddingHorizontal: 6,
              }}
            >
              {t("sensor.cardinal.W")}
            </ThemedText>

            {/* Intercardinal Directions */}
            <ThemedText
              type={TextType.SM}
              style={{
                position: "absolute",
                top: 52,
                right: 52,
                transform: [{ rotate: "45deg" }],
                zIndex: 20,
                backgroundColor: theme.surface,
                borderRadius: 8,
                paddingHorizontal: 4,
              }}
            >
              NE
            </ThemedText>
            <ThemedText
              type={TextType.SM}
              style={{
                position: "absolute",
                bottom: 52,
                right: 52,
                transform: [{ rotate: "135deg" }],
                zIndex: 20,
                backgroundColor: theme.surface,
                borderRadius: 8,
                paddingHorizontal: 4,
              }}
            >
              SE
            </ThemedText>
            <ThemedText
              type={TextType.SM}
              style={{
                position: "absolute",
                bottom: 52,
                left: 52,
                transform: [{ rotate: "225deg" }],
                zIndex: 20,
                backgroundColor: theme.surface,
                borderRadius: 8,
                paddingHorizontal: 4,
              }}
            >
              SW
            </ThemedText>
            <ThemedText
              type={TextType.SM}
              style={{
                position: "absolute",
                top: 52,
                left: 52,
                transform: [{ rotate: "315deg" }],
                zIndex: 20,
                backgroundColor: theme.surface,
                borderRadius: 8,
                paddingHorizontal: 4,
              }}
            >
              NW
            </ThemedText>

            {/* Needle */}
            <Animated.View
              style={[
                {
                  position: "absolute",
                  width: NEEDLE_SIZE,
                  height: NEEDLE_SIZE,
                  justifyContent: "center",
                  alignItems: "center",
                  ...commonStyles.shadow,
                },
                {
                  transform: [
                    {
                      rotate: Animated.modulo(needleAnim, 360).interpolate({
                        inputRange: [0, 360],
                        outputRange: ["0deg", "360deg"],
                        extrapolate: "clamp",
                      }),
                    },
                  ],
                },
              ]}
            >
              <ThemedView
                style={{
                  position: "absolute",
                  width: 0,
                  height: 0,
                  backgroundColor: "transparent",
                  top: 18,
                  borderLeftWidth: 8,
                  borderRightWidth: 8,
                  borderBottomWidth: NEEDLE_SIZE / 2 - 30,
                  borderLeftColor: "transparent",
                  borderRightColor: "transparent",
                  borderBottomColor: theme.error,
                  borderRadius: 4,
                }}
              />
              <ThemedView
                style={{
                  position: "absolute",
                  width: 0,
                  height: 0,
                  backgroundColor: "transparent",
                  bottom: 18,
                  borderLeftWidth: 8,
                  borderRightWidth: 8,
                  borderTopWidth: NEEDLE_SIZE / 2 - 30,
                  borderLeftColor: "transparent",
                  borderRightColor: "transparent",
                  borderTopColor: theme.accentBlue,
                  borderRadius: 4,
                }}
              />
            </Animated.View>

            {/* Center Dot */}
            <ThemedView
              style={{
                width: 20,
                height: 20,
                borderRadius: 10,
                backgroundColor: theme.primary,
                position: "absolute",
                borderWidth: 2,
                borderColor: theme.outline,
                ...commonStyles.shadow,
              }}
            />
          </Animated.View>
        </ThemedView>
      </ThemedView>
      <Pad height={16} />

      <ThemedView
        style={{
          width: "100%",
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          paddingHorizontal: 16,
          paddingVertical: 12,
          borderRadius: 18,
          borderWidth: StyleSheet.hairlineWidth,
          borderColor: theme.outlineVariant,
          backgroundColor: theme.surfaceVariant,
        }}
      >
        <ThemedView
          style={{ backgroundColor: "transparent", alignItems: "flex-start" }}
        >
          <ThemedText type={TextType.SM} style={{ color: theme.textTint }}>
            {t("sensor.heading")}
          </ThemedText>
          <ThemedView
            style={{
              backgroundColor: "transparent",
              flexDirection: "row",
              alignItems: "baseline",
              gap: 8,
            }}
          >
            <ThemedText
              type={TextType.XXL}
              bold
              style={{ color: theme.primary }}
            >
              {degree}°
            </ThemedText>
            <ThemedText type={TextType.XL} subBold>
              {direction}
            </ThemedText>
          </ThemedView>
        </ThemedView>

        <ThemedView
          style={{
            backgroundColor: "transparent",
            flexDirection: "row",
            alignItems: "center",
            gap: 6,
          }}
        >
          <Ionicons
            name={
              sensorStatus === "active"
                ? "radio-button-on"
                : sensorStatus === "checking"
                  ? "time-outline"
                  : "alert-circle-outline"
            }
            size={16}
            color={
              sensorStatus === "active"
                ? theme.tertiary
                : sensorStatus === "checking"
                  ? theme.accentBlue
                  : theme.error
            }
          />
          <ThemedText type={TextType.SM}>
            {t(`sensor.status-${sensorStatus}`)}
          </ThemedText>
        </ThemedView>
      </ThemedView>
    </ThemedView>
  );
}
