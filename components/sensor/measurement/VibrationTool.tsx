import { TextType, ThemedText } from "@/components/ThemedText";
import { ThemedView } from "@/components/ThemedView";
import { useTheme } from "@/theme/ThemeContext";
import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import { StyleSheet, View } from "react-native";
import { Panel, ValueReadout, ActionButton } from "./measurementUi";
import { clamp } from "@/utils/sensorMeasurement";

export function VibrationTool({
  running,
  setRunning,
  samples,
  average,
  peak,
  axes,
  current,
  onReset,
}: {
  running: boolean;
  setRunning: (running: boolean) => void;
  samples: number[];
  average: number;
  peak: number;
  axes: { x: number; y: number; z: number };
  current: number;
  onReset: () => void;
}) {
  const { t } = useTranslation();
  const { theme } = useTheme();
  return (
    <Panel>
      <LineGraph values={samples} />
      <ThemedView style={{ flexDirection: "row", gap: 8 }}>
        <ValueReadout
          label={t("sensor.current")}
          value={current.toFixed(2)}
          unit=" m/s²"
        />
        <ValueReadout
          label={t("sensor.average")}
          value={average.toFixed(2)}
          unit=" m/s²"
        />
        <ValueReadout
          label={t("sensor.peak")}
          value={peak.toFixed(2)}
          unit=" m/s²"
        />
      </ThemedView>
      <ThemedView
        style={{
          flexDirection: "row",
          gap: 8,
          padding: 12,
          borderRadius: 16,
          backgroundColor: theme.surfaceVariant,
        }}
      >
        {(["x", "y", "z"] as const).map((axis) => (
          <ThemedView
            key={axis}
            style={{
              flex: 1,
              alignItems: "center",
              backgroundColor: "transparent",
            }}
          >
            <ThemedText type={TextType.SM} style={{ color: theme.textTint }}>
              {t(`sensor.axis-${axis}`)}
            </ThemedText>
            <ThemedText type={TextType.L} bold>
              {axes[axis].toFixed(2)}
            </ThemedText>
            <ThemedText type={TextType.XSM} style={{ color: theme.textTint }}>
              m/s²
            </ThemedText>
          </ThemedView>
        ))}
      </ThemedView>
      <ThemedText type={TextType.SM} style={{ color: theme.textTint }}>
        {t("sensor.approximate-reading")}
      </ThemedText>
      <ThemedView style={{ flexDirection: "row", gap: 10 }}>
        <ActionButton
          icon={running ? "pause-circle-outline" : "play-circle-outline"}
          label={running ? t("sensor.pause") : t("sensor.start")}
          onPress={() => setRunning(!running)}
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

function LineGraph({ values }: { values: number[] }) {
  const { t } = useTranslation();
  const { theme } = useTheme();
  const [width, setWidth] = useState(0);
  const height = 132;
  const onLayout = useCallback(
    (event: { nativeEvent: { layout: { width: number } } }) => {
      setWidth(event.nativeEvent.layout.width);
    },
    [],
  );
  const points = values.map((value, index) => ({
    x: values.length < 2 ? width / 2 : (index / (values.length - 1)) * width,
    y: height - 8 - clamp(value / 8, 0, 1) * (height - 16),
  }));
  return (
    <ThemedView style={{ gap: 8 }}>
      <ThemedView
        style={{
          flexDirection: "row",
          justifyContent: "space-between",
          backgroundColor: "transparent",
        }}
      >
        <ThemedText type={TextType.SM} style={{ color: theme.textTint }}>
          {t("sensor.vibration-history")}
        </ThemedText>
        <ThemedText type={TextType.SM} style={{ color: theme.textTint }}>
          {t("sensor.graph-scale")}
        </ThemedText>
      </ThemedView>
      <View
        onLayout={onLayout}
        style={{
          height,
          overflow: "hidden",
          borderRadius: 16,
          backgroundColor: theme.surfaceVariant,
        }}
      >
        {[0.25, 0.5, 0.75].map((position) => (
          <View
            key={position}
            style={{
              position: "absolute",
              top: height * position,
              width: "100%",
              borderTopWidth: StyleSheet.hairlineWidth,
              borderColor: theme.outlineVariant,
            }}
          />
        ))}
        {points.slice(1).map((point, index) => {
          const previous = points[index];
          const dx = point.x - previous.x;
          const dy = point.y - previous.y;
          const length = Math.sqrt(dx * dx + dy * dy);
          const angle = (Math.atan2(dy, dx) * 180) / Math.PI;
          return (
            <View
              key={`${index}-${values.length}`}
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
        {points.length === 1 && (
          <View
            style={{
              position: "absolute",
              left: points[0].x - 3,
              top: points[0].y - 3,
              width: 6,
              height: 6,
              borderRadius: 3,
              backgroundColor: theme.primary,
            }}
          />
        )}
      </View>
    </ThemedView>
  );
}
