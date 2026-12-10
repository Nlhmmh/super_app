import { TextType, ThemedText } from "@/components/ThemedText";
import { useTheme } from "@/theme/ThemeContext";
import type { MacroPercentages } from "@/utils/health-lifestyle/healthTypes";
import Svg, { Circle, Line, Polyline } from "react-native-svg";
import { View } from "react-native";
import { useTranslation } from "react-i18next";

const MACRO_COLORS = {
  carbohydrates: "#4F87B8",
  protein: "#368C63",
  fat: "#D6A631",
} as const;

export function MacronutrientDonut({
  percentages,
}: {
  percentages: MacroPercentages;
}) {
  const { theme } = useTheme();
  const circumference = 2 * Math.PI * 42;
  const parts = [
    { key: "carbohydrates", value: percentages.carbohydrates },
    { key: "protein", value: percentages.protein },
    { key: "fat", value: percentages.fat },
  ] as const;
  let offset = 0;
  return (
    <View
      accessibilityRole="image"
      accessibilityLabel={`${percentages.carbohydrates}% carbohydrates, ${percentages.protein}% protein, ${percentages.fat}% fat`}
      style={{ alignItems: "center" }}
    >
      <Svg width={132} height={132} viewBox="0 0 120 120">
        <Circle
          cx="60"
          cy="60"
          r="42"
          fill="none"
          stroke={theme.surfaceVariant}
          strokeWidth="18"
        />
        {parts.map((part) => {
          const dash = (circumference * part.value) / 100;
          const circle = (
            <Circle
              key={part.key}
              cx="60"
              cy="60"
              r="42"
              fill="none"
              stroke={MACRO_COLORS[part.key]}
              strokeWidth="18"
              strokeDasharray={`${dash} ${circumference - dash}`}
              strokeDashoffset={-offset}
              rotation="-90"
              origin="60, 60"
            />
          );
          offset += dash;
          return circle;
        })}
      </Svg>
    </View>
  );
}

export type TrendPoint = {
  label: string;
  value: number;
};

export function HealthTrendChart({
  points,
  title,
  unit,
}: {
  points: TrendPoint[];
  title: string;
  unit: string;
}) {
  const { theme } = useTheme();
  const { t } = useTranslation();
  const visible = points.slice(-60);
  if (visible.length < 2) {
    return (
      <View style={{ minHeight: 120, justifyContent: "center" }}>
        <ThemedText type={TextType.SM}>
          {t("healthLifestyle.historyNeedMorePoints")}
        </ThemedText>
      </View>
    );
  }
  const values = visible.map((point) => point.value);
  const min = Math.min(...values);
  const max = Math.max(...values);
  const range = max - min || 1;
  const width = 300;
  const height = 112;
  const padding = 12;
  const coordinates = visible
    .map((point, index) => {
      const x =
        padding +
        (index / Math.max(1, visible.length - 1)) * (width - padding * 2);
      const y =
        height -
        padding -
        ((point.value - min) / range) * (height - padding * 2);
      return `${x},${y}`;
    })
    .join(" ");

  return (
    <View style={{ gap: 6 }}>
      <ThemedText bold>{title}</ThemedText>
      <ThemedText type={TextType.SM}>
        {min.toFixed(1)}–{max.toFixed(1)} {unit}
      </ThemedText>
      <Svg width="100%" height={height} viewBox={`0 0 ${width} ${height}`}>
        <Line
          x1={padding}
          y1={height - padding}
          x2={width - padding}
          y2={height - padding}
          stroke={theme.outlineVariant}
          strokeWidth="1"
        />
        <Polyline
          points={coordinates}
          fill="none"
          stroke={theme.primary}
          strokeWidth="3"
          strokeLinejoin="round"
          strokeLinecap="round"
        />
      </Svg>
      <ThemedText type={TextType.XSM} style={{ color: theme.textTint }}>
        {visible[0].label} — {visible[visible.length - 1].label}
      </ThemedText>
    </View>
  );
}
