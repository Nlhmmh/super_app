import { TextType, ThemedText } from "@/components/ThemedText";
import { ThemedView } from "@/components/ThemedView";
import { useTheme } from "@/theme/ThemeContext";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Animated, View } from "react-native";
import { Panel, ValueReadout, ActionButton, Chip } from "./measurementUi";
import { type AxisValues, clamp } from "@/utils/sensorMeasurement";

export function InclinometerTool({
  angle,
  onCalibrate,
  onSetZero,
  onResetZero,
  onResetMeasurement,
}: {
  angle: AxisValues;
  onCalibrate: () => void;
  onSetZero: () => void;
  onResetZero: () => void;
  onResetMeasurement: () => void;
}) {
  const { t } = useTranslation();
  const { theme } = useTheme();
  const indicator = useRef(new Animated.Value(0)).current;
  const [axis, setAxis] = useState<"pitch" | "roll">("pitch");
  const measuredAngle = angle[axis];

  useEffect(() => {
    Animated.spring(indicator, {
      toValue: clamp(measuredAngle, -90, 90),
      useNativeDriver: true,
      stiffness: 100,
      damping: 18,
    }).start();
  }, [indicator, measuredAngle]);

  const rotate = indicator.interpolate({
    inputRange: [-90, 90],
    outputRange: ["-90deg", "90deg"],
    extrapolate: "clamp",
  });
  return (
    <Panel>
      <ThemedView style={{ flexDirection: "row", gap: 8 }}>
        {(["pitch", "roll"] as const).map((value) => (
          <Chip
            key={value}
            label={t(`sensor.${value}`)}
            selected={axis === value}
            onPress={() => setAxis(value)}
          />
        ))}
      </ThemedView>
      <ThemedView
        style={{
          height: 176,
          alignItems: "center",
          justifyContent: "flex-end",
          overflow: "hidden",
          borderRadius: 20,
          backgroundColor: theme.surfaceVariant,
        }}
      >
        <View
          style={{
            position: "absolute",
            top: 4,
            width: 216,
            height: 216,
            borderWidth: 9,
            borderColor: theme.outline,
            borderRadius: 108,
          }}
        />
        <ThemedView
          style={{
            position: "absolute",
            bottom: 35,
            width: 12,
            height: 12,
            borderRadius: 6,
            backgroundColor: theme.primary,
            zIndex: 2,
          }}
        />
        <Animated.View
          style={{
            position: "absolute",
            bottom: 40,
            width: 4,
            height: 90,
            borderRadius: 4,
            backgroundColor: theme.error,
            transform: [{ rotate }],
          }}
        />
        <ThemedText
          type={TextType.SM}
          style={{
            position: "absolute",
            left: 22,
            bottom: 18,
            color: theme.textTint,
          }}
        >
          -90°
        </ThemedText>
        <ThemedText
          type={TextType.SM}
          style={{
            position: "absolute",
            right: 22,
            bottom: 18,
            color: theme.textTint,
          }}
        >
          +90°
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
      <ThemedView style={{ flexDirection: "row", gap: 8 }}>
        <ActionButton
          icon="locate-outline"
          label={t("sensor.calibrate")}
          onPress={onCalibrate}
        />
        <ActionButton
          icon="radio-button-on-outline"
          label={t("sensor.set-zero")}
          onPress={onSetZero}
          secondary
        />
      </ThemedView>
      <ThemedView style={{ flexDirection: "row", gap: 8 }}>
        <ActionButton
          icon="refresh-outline"
          label={t("sensor.reset-zero")}
          onPress={onResetZero}
          destructive
        />
        <ActionButton
          icon="trash-outline"
          label={t("sensor.reset-measurement")}
          onPress={onResetMeasurement}
          destructive
          secondary
        />
      </ThemedView>
    </Panel>
  );
}
