import { TextType, ThemedText } from "@/components/ThemedText";
import { ThemedView } from "@/components/ThemedView";
import { useTheme } from "@/theme/ThemeContext";
import { useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import { Animated, Dimensions } from "react-native";
import { Panel, ValueReadout, ActionButton, Chip } from "./measurementUi";
import {
  type AxisValues,
  LEVEL_TOLERANCE,
  clamp,
} from "@/utils/sensorMeasurement";

export function LevelTool({
  angle,
  levelMode,
  setLevelMode,
  isLevelled,
  hapticsEnabled,
  onToggleHaptics,
  onCalibrate,
  onReset,
}: {
  angle: AxisValues;
  levelMode: "horizontal" | "vertical" | "flat";
  setLevelMode: (mode: "horizontal" | "vertical" | "flat") => void;
  isLevelled: boolean;
  hapticsEnabled: boolean;
  onToggleHaptics: () => void;
  onCalibrate: () => void;
  onReset: () => void;
}) {
  const { t } = useTranslation();
  const { theme } = useTheme();
  const bubbleX = useRef(new Animated.Value(0)).current;
  const bubbleY = useRef(new Animated.Value(0)).current;
  const screenWidth = Dimensions.get("window").width;
  const bubbleTravel = Math.min(screenWidth * 0.28, 86);
  const horizontalBubbleLevelled =
    levelMode === "horizontal"
      ? Math.abs(angle.roll) <= LEVEL_TOLERANCE
      : levelMode === "flat"
        ? isLevelled
        : false;
  const verticalBubbleLevelled =
    levelMode === "vertical" || levelMode === "flat" ? isLevelled : false;

  useEffect(() => {
    Animated.spring(bubbleX, {
      toValue: clamp(angle.roll, -45, 45) * (bubbleTravel / 45),
      useNativeDriver: true,
      stiffness: 100,
      damping: 16,
      mass: 0.7,
    }).start();
    Animated.spring(bubbleY, {
      toValue: clamp(angle.pitch, -45, 45) * (bubbleTravel / 45),
      useNativeDriver: true,
      stiffness: 100,
      damping: 16,
      mass: 0.7,
    }).start();
  }, [angle.pitch, angle.roll, bubbleTravel, bubbleX, bubbleY]);

  const modes = ["horizontal", "vertical", "flat"] as const;
  return (
    <Panel>
      <ThemedView
        style={{ flexDirection: "row", gap: 8, backgroundColor: "transparent" }}
      >
        {modes.map((mode) => (
          <Chip
            key={mode}
            label={t(`sensor.mode-${mode}`)}
            selected={levelMode === mode}
            onPress={() => setLevelMode(mode)}
          />
        ))}
      </ThemedView>
      <ThemedView
        style={{
          height: 190,
          alignItems: "center",
          justifyContent: "center",
          overflow: "hidden",
          borderRadius: 22,
          backgroundColor: theme.surfaceVariant,
        }}
      >
        <ThemedView
          style={{
            width: "84%",
            height: 64,
            alignItems: "center",
            justifyContent: "center",
            borderWidth: 5,
            borderColor: theme.outline,
            borderRadius: 34,
            backgroundColor: theme.background,
          }}
        >
          <ThemedView
            style={{
              position: "absolute",
              width: 4,
              height: 42,
              borderRadius: 2,
              backgroundColor: theme.outlineVariant,
            }}
          />
          <Animated.View
            style={{
              position: "absolute",
              width: 38,
              height: 38,
              borderRadius: 19,
              borderWidth: 2,
              borderColor: theme.onPrimaryContainer,
              backgroundColor: horizontalBubbleLevelled
                ? theme.tertiary
                : theme.primaryContainer,
              transform: [{ translateX: bubbleX }],
              shadowColor: "#000",
              shadowOpacity: 0.22,
              shadowRadius: 5,
              elevation: 3,
            }}
          />
        </ThemedView>
        <ThemedView
          style={{
            position: "absolute",
            left: 18,
            top: 18,
            bottom: 18,
            width: 54,
            alignItems: "center",
            justifyContent: "center",
            borderWidth: 3,
            borderColor: theme.outline,
            borderRadius: 28,
            backgroundColor: theme.background,
          }}
        >
          <ThemedView
            style={{
              position: "absolute",
              width: 34,
              height: 3,
              backgroundColor: theme.outlineVariant,
            }}
          />
          <Animated.View
            style={{
              position: "absolute",
              width: 32,
              height: 32,
              borderRadius: 16,
              backgroundColor: verticalBubbleLevelled
                ? theme.tertiary
                : levelMode === "horizontal"
                  ? theme.surfaceVariant
                  : theme.primaryContainer,
              transform: [{ translateY: bubbleY }],
            }}
          />
        </ThemedView>
        <ThemedText
          type={TextType.L}
          bold
          style={{
            position: "absolute",
            bottom: 12,
            color: isLevelled ? theme.tertiary : theme.textTint,
          }}
        >
          {isLevelled ? t("sensor.levelled") : t("sensor.not-levelled")}
        </ThemedText>
      </ThemedView>
      <ThemedView style={{ flexDirection: "row", gap: 10 }}>
        <ValueReadout
          label={t("sensor.pitch")}
          value={angle.pitch.toFixed(1)}
          unit="°"
        />
        <ValueReadout
          label={t("sensor.roll")}
          value={angle.roll.toFixed(1)}
          unit="°"
        />
      </ThemedView>
      <ThemedView style={{ flexDirection: "row", gap: 10 }}>
        <ActionButton
          icon="locate-outline"
          label={t("sensor.calibrate")}
          onPress={onCalibrate}
        />
        <ActionButton
          icon="refresh-outline"
          label={t("sensor.reset-calibration")}
          onPress={onReset}
          destructive
        />
      </ThemedView>
      <ActionButton
        icon={hapticsEnabled ? "phone-portrait" : "phone-portrait-outline"}
        label={`${t("sensor.haptic-feedback")}: ${t(hapticsEnabled ? "sensor.on" : "sensor.off")}`}
        onPress={onToggleHaptics}
        secondary={!hapticsEnabled}
        selected={hapticsEnabled}
      />
    </Panel>
  );
}
