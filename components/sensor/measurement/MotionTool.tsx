import { TextType, ThemedText } from "@/components/ThemedText";
import { ThemedView } from "@/components/ThemedView";
import { useTheme } from "@/theme/ThemeContext";
import { Ionicons } from "@expo/vector-icons";
import Slider from "@react-native-community/slider";
import { useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import { Animated, Dimensions, View } from "react-native";
import { Panel, ValueReadout, ActionButton } from "./measurementUi";
import { clamp } from "@/utils/sensorMeasurement";

export function MotionTool({
  running,
  setRunning,
  moving,
  intensity,
  peak,
  sensitivity,
  setSensitivity,
  onReset,
}: {
  running: boolean;
  setRunning: (running: boolean) => void;
  moving: boolean;
  intensity: number;
  peak: number;
  sensitivity: number;
  setSensitivity: (value: number) => void;
  onReset: () => void;
}) {
  const { t } = useTranslation();
  const { theme } = useTheme();
  const screenWidth = Dimensions.get("window").width;
  const barWidth = Math.min(screenWidth - 80, 320);
  const barAnim = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(barAnim, {
      toValue: clamp(intensity / 6, 0, 1),
      duration: 120,
      useNativeDriver: false,
    }).start();
  }, [barAnim, intensity]);
  const width = barAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0, barWidth],
  });

  return (
    <Panel>
      <ThemedView
        style={{
          alignItems: "center",
          gap: 6,
          paddingVertical: 14,
          borderRadius: 20,
          backgroundColor: moving ? theme.errorContainer : theme.surfaceVariant,
        }}
      >
        <Ionicons
          name={moving ? "walk" : "pause-circle-outline"}
          size={44}
          color={moving ? theme.error : theme.tertiary}
        />
        <ThemedText
          type={TextType.XL}
          bold
          style={{ color: moving ? theme.error : theme.tertiary }}
        >
          {moving ? t("sensor.moving") : t("sensor.stationary")}
        </ThemedText>
        <ThemedText type={TextType.SM} style={{ color: theme.textTint }}>
          {running ? t("sensor.motion-active") : t("sensor.motion-stopped")}
        </ThemedText>
      </ThemedView>
      <ThemedView style={{ alignItems: "center", gap: 10 }}>
        <ThemedText type={TextType.SM} style={{ color: theme.textTint }}>
          {t("sensor.motion-intensity")}
        </ThemedText>
        <ThemedText type={TextType.XXL} bold style={{ color: theme.primary }}>
          {intensity.toFixed(2)} m/s²
        </ThemedText>
        <View
          style={{
            width: barWidth,
            height: 12,
            overflow: "hidden",
            borderRadius: 8,
            backgroundColor: theme.surfaceVariant,
          }}
        >
          <Animated.View
            style={{
              width,
              height: "100%",
              borderRadius: 8,
              backgroundColor: moving ? theme.error : theme.tertiary,
            }}
          />
        </View>
      </ThemedView>
      <ThemedView style={{ flexDirection: "row", gap: 10 }}>
        <ValueReadout
          label={t("sensor.current")}
          value={intensity.toFixed(2)}
          unit=" m/s²"
        />
        <ValueReadout
          label={t("sensor.peak")}
          value={peak.toFixed(2)}
          unit=" m/s²"
        />
      </ThemedView>
      <ThemedView style={{ gap: 4 }}>
        <ThemedView
          style={{
            flexDirection: "row",
            justifyContent: "space-between",
            backgroundColor: "transparent",
          }}
        >
          <ThemedText type={TextType.SM}>{t("sensor.sensitivity")}</ThemedText>
          <ThemedText type={TextType.SM} style={{ color: theme.textTint }}>
            {sensitivity}%
          </ThemedText>
        </ThemedView>
        <Slider
          minimumValue={0}
          maximumValue={100}
          step={1}
          value={sensitivity}
          onValueChange={setSensitivity}
          minimumTrackTintColor={theme.primary}
          maximumTrackTintColor={theme.outlineVariant}
          thumbTintColor={theme.primary}
          accessibilityLabel={t("sensor.sensitivity")}
        />
      </ThemedView>
      <ThemedView style={{ flexDirection: "row", gap: 10 }}>
        <ActionButton
          icon={running ? "stop-circle-outline" : "play-circle-outline"}
          label={running ? t("sensor.stop") : t("sensor.start")}
          onPress={() => {
            setRunning(!running);
            if (running) onReset();
          }}
          selected={running}
        />
        <ActionButton
          icon="refresh-outline"
          label={t("sensor.reset")}
          onPress={onReset}
          destructive
        />
      </ThemedView>
    </Panel>
  );
}
