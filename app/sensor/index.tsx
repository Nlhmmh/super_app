import BackBtnWithTitle from "@/components/BackBtnWithTitle";
import CustomScrollView from "@/components/CustomScrollView";
import { TextType, ThemedText } from "@/components/ThemedText";
import { ThemedView } from "@/components/ThemedView";
import { useTheme } from "@/theme/ThemeContext";
import { Ionicons } from "@expo/vector-icons";
import {
  Accelerometer,
  Barometer,
  Gyroscope,
  LightSensor,
  Magnetometer,
  Pedometer,
} from "expo-sensors";
import * as Location from "expo-location";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import TouchableOpacity from "@/components/PressedButton";
import { AppState } from "react-native";
import { useFeatureUsage } from "@/features/useFeatureUsage";

const SENSOR_GROUPS = [
  {
    id: "orientation-motion",
    tools: [
      { id: "compass", icon: "compass-outline", sensor: "magnetometer" },
      { id: "level", icon: "git-compare-outline", sensor: "accelerometer" },
      { id: "rotation", icon: "sync-outline", sensor: "gyroscope" },
      {
        id: "inclinometer",
        icon: "speedometer-outline",
        sensor: "accelerometer",
      },
      { id: "motion", icon: "walk-outline", sensor: "accelerometer" },
      { id: "vibration", icon: "pulse-outline", sensor: "accelerometer" },
    ],
  },
  {
    id: "activity",
    tools: [{ id: "steps", icon: "walk-outline", sensor: "steps" }],
  },
  {
    id: "environmental",
    tools: [
      { id: "magnetic", icon: "magnet-outline", sensor: "magnetometer" },
      { id: "light", icon: "sunny-outline", sensor: "light" },
      { id: "barometer", icon: "speedometer-outline", sensor: "barometer" },
    ],
  },
  {
    id: "gps-location",
    tools: [
      { id: "gps", icon: "navigate-outline", sensor: "location" },
      { id: "speedometer", icon: "speedometer-outline", sensor: "location" },
      { id: "distance", icon: "trail-sign-outline", sensor: "location" },
      { id: "altimeter", icon: "airplane-outline", sensor: "location" },
    ],
  },
  {
    id: "audio",
    tools: [{ id: "sound", icon: "mic-outline", sensor: "microphone" }],
  },
] as const;

type Availability = "checking" | "available" | "unavailable";

export default function SensorIndex() {
  useFeatureUsage("sensor");
  const { t } = useTranslation();
  const { theme } = useTheme();
  const [availability, setAvailability] = useState({
    accelerometer: "checking" as Availability,
    steps: "checking" as Availability,
    magnetometer: "checking" as Availability,
    light: "checking" as Availability,
    barometer: "checking" as Availability,
    gyroscope: "checking" as Availability,
    location: "checking" as Availability,
    microphone: "available" as Availability,
  });

  useEffect(() => {
    let cancelled = false;
    const checkAvailability = () => {
      setAvailability((current) => ({
        ...current,
        accelerometer: "checking",
        steps: "checking",
        magnetometer: "checking",
        light: "checking",
        barometer: "checking",
        gyroscope: "checking",
        location: "checking",
      }));
      void Promise.allSettled([
        Accelerometer.isAvailableAsync(),
        Pedometer.isAvailableAsync(),
        Barometer.isAvailableAsync(),
        Gyroscope.isAvailableAsync(),
        Magnetometer.isAvailableAsync(),
        LightSensor.isAvailableAsync(),
        Location.getProviderStatusAsync(),
      ]).then(
        ([
          accelerometer,
          pedometer,
          barometer,
          gyroscope,
          magnetometer,
          light,
          location,
        ]) => {
          if (cancelled) return;
          if (accelerometer.status === "rejected") {
            console.error(
              "Failed to check accelerometer availability:",
              accelerometer.reason,
            );
          }
          if (magnetometer.status === "rejected") {
            console.error(
              "Failed to check magnetometer availability:",
              magnetometer.reason,
            );
          }
          if (pedometer.status === "rejected") {
            console.error(
              "Failed to check pedometer availability:",
              pedometer.reason,
            );
          }
          if (barometer.status === "rejected") {
            console.error(
              "Failed to check barometer availability:",
              barometer.reason,
            );
          }
          if (gyroscope.status === "rejected") {
            console.error(
              "Failed to check gyroscope availability:",
              gyroscope.reason,
            );
          }
          if (light.status === "rejected") {
            console.error(
              "Failed to check light sensor availability:",
              light.reason,
            );
          }
          if (location.status === "rejected") {
            console.error(
              "Failed to check location provider availability:",
              location.reason,
            );
          }
          setAvailability((current) => ({
            ...current,
            accelerometer:
              accelerometer.status === "fulfilled" && accelerometer.value
                ? "available"
                : "unavailable",
            steps:
              (pedometer.status === "fulfilled" && pedometer.value) ||
              (accelerometer.status === "fulfilled" && accelerometer.value)
                ? "available"
                : "unavailable",
            barometer:
              barometer.status === "fulfilled" && barometer.value
                ? "available"
                : "unavailable",
            gyroscope:
              gyroscope.status === "fulfilled" && gyroscope.value
                ? "available"
                : "unavailable",
            magnetometer:
              magnetometer.status === "fulfilled" && magnetometer.value
                ? "available"
                : "unavailable",
            light:
              light.status === "fulfilled" && light.value
                ? "available"
                : "unavailable",
            location:
              location.status === "fulfilled" &&
              location.value.locationServicesEnabled &&
              (location.value.gpsAvailable || location.value.networkAvailable)
                ? "available"
                : "unavailable",
          }));
        },
      );
    };
    checkAvailability();
    const appStateSubscription = AppState.addEventListener(
      "change",
      (state) => {
        if (state === "active") checkAvailability();
      },
    );
    return () => {
      cancelled = true;
      appStateSubscription.remove();
    };
  }, []);

  return (
    <ThemedView style={{ flex: 1 }} useTheme>
      <BackBtnWithTitle title={t("sensor.toolkit-title")} />
      <CustomScrollView>
        <ThemedView
          style={{
            paddingHorizontal: 16,
            paddingTop: 16,
            paddingBottom: 28,
            gap: 16,
          }}
        >
          <ThemedView
            style={{
              flexDirection: "row",
              alignItems: "center",
              gap: 14,
              padding: 18,
              borderRadius: 22,
              backgroundColor: theme.primaryContainer,
            }}
          >
            <ThemedView
              style={{
                width: 58,
                height: 58,
                alignItems: "center",
                justifyContent: "center",
                borderRadius: 19,
                backgroundColor: theme.background,
              }}
            >
              <Ionicons
                name="hardware-chip-outline"
                size={30}
                color={theme.onPrimaryContainer}
              />
            </ThemedView>
            <ThemedView
              style={{ flex: 1, gap: 2, backgroundColor: "transparent" }}
            >
              <ThemedText
                type={TextType.XL}
                bold
                style={{ color: theme.onPrimaryContainer }}
              >
                {t("sensor.toolkit-title")}
              </ThemedText>
              <ThemedText
                type={TextType.SM}
                style={{ color: theme.onPrimaryContainer }}
              >
                {t("sensor.toolkit-description")}
              </ThemedText>
            </ThemedView>
          </ThemedView>

          {SENSOR_GROUPS.map((group) => (
            <ThemedView key={group.id} style={{ gap: 10 }}>
              <ThemedText type={TextType.L} bold>
                {t(`sensor.category.${group.id}`)}
              </ThemedText>
              <ThemedView
                style={{ flexDirection: "row", flexWrap: "wrap", gap: 12 }}
              >
                {group.tools.map(({ id, icon, sensor }) => {
                  const status = availability[sensor];
                  const disabled = status !== "available";
                  const iconColor = disabled ? theme.textTint : theme.primary;
                  return (
                    <TouchableOpacity
                      key={id}
                      accessibilityRole="button"
                      accessibilityLabel={t(`sensor.tool.${id}.title`)}
                      accessibilityState={{ disabled }}
                      disabled={disabled}
                      activeOpacity={0.78}
                      onPress={() =>
                        router.push({
                          pathname: "/sensor/[tool]",
                          params: { tool: id },
                        })
                      }
                      style={{
                        width: "46%",
                        minHeight: 150,
                        padding: 14,
                        gap: 10,
                        borderWidth: 1,
                        borderColor: theme.outlineVariant,
                        borderRadius: 20,
                        backgroundColor: theme.surface,
                        opacity: disabled ? 0.62 : 1,
                      }}
                    >
                      <ThemedView
                        style={{
                          width: 46,
                          height: 46,
                          alignItems: "center",
                          justifyContent: "center",
                          borderRadius: 16,
                          backgroundColor: theme.surfaceVariant,
                        }}
                      >
                        <Ionicons
                          name={icon as keyof typeof Ionicons.glyphMap}
                          size={25}
                          color={iconColor}
                        />
                      </ThemedView>
                      <ThemedView
                        style={{ gap: 2, backgroundColor: "transparent" }}
                      >
                        <ThemedText type={TextType.L} bold numberOfLines={1}>
                          {t(`sensor.tool.${id}.title`)}
                        </ThemedText>
                        <ThemedText
                          type={TextType.XSM}
                          style={{ color: theme.textTint }}
                          numberOfLines={2}
                        >
                          {disabled
                            ? status === "checking"
                              ? t("sensor.status-checking")
                              : sensor === "location"
                                ? t("sensor.location.services-disabled")
                                : t("sensor.tool-unavailable")
                            : t(`sensor.tool.${id}.short-description`)}
                        </ThemedText>
                      </ThemedView>
                      <Ionicons
                        name={disabled ? "ban-outline" : "chevron-forward"}
                        size={18}
                        color={theme.textTint}
                        style={{ position: "absolute", right: 12, top: 16 }}
                      />
                    </TouchableOpacity>
                  );
                })}
              </ThemedView>
            </ThemedView>
          ))}
        </ThemedView>
      </CustomScrollView>
    </ThemedView>
  );
}
