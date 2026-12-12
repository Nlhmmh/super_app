import {
  ActionButton,
  DisclosurePanel,
  commonStyles,
} from "@/components/everyday-tools/ui";
import { TextType, ThemedText } from "@/components/ThemedText";
import { useTheme } from "@/theme/ThemeContext";
import { useMemo, useState } from "react";
import { View } from "react-native";
import Svg, { Circle, Line, Polyline } from "react-native-svg";
import { useTranslation } from "react-i18next";

import type { RateHistorySnapshot } from "@/services/everyday-tools/currency/types";
import { buildCurrencyHistoryChart } from "@/utils/everyday-tools/currencyConversion";

export default function CurrencyHistoryChart({
  expanded,
  onToggle,
  snapshots,
  baseCode,
  targetCode,
  hasSelectedTarget,
}: {
  expanded: boolean;
  onToggle: () => void;
  snapshots?: RateHistorySnapshot[];
  baseCode: string;
  targetCode: string;
  hasSelectedTarget: boolean;
}) {
  const { t } = useTranslation();
  const { theme } = useTheme();
  const [chartDays, setChartDays] = useState(30);
  const {
    pointCount,
    chartCoordinates,
    firstRate,
    lastRate,
    lowRate,
    highRate,
    percentChange,
    lastY,
  } = useMemo(
    () =>
      buildCurrencyHistoryChart(
        expanded && hasSelectedTarget ? (snapshots ?? []) : [],
        baseCode,
        targetCode,
        Date.now() - chartDays * 86_400_000,
      ),
    [expanded, hasSelectedTarget, snapshots, baseCode, targetCode, chartDays],
  );
  return (
    <DisclosurePanel
      title={t("everydayTools.currency.chart")}
      expanded={expanded}
      onToggle={onToggle}
    >
      <View style={[commonStyles.row, { justifyContent: "space-between" }]}>
        <View style={commonStyles.row}>
          {[7, 30, 90, 180, 365].map((days) => (
            <ActionButton
              key={days}
              label={days === 180 ? "6M" : days === 365 ? "1Y" : `${days}D`}
              variant={chartDays === days ? "primary" : "secondary"}
              selected={chartDays === days}
              onPress={() => setChartDays(days)}
            />
          ))}
        </View>
      </View>
      {pointCount > 1 ? (
        <>
          <Svg width="100%" height={126} viewBox="0 0 300 120">
            <Line
              x1="0"
              y1="110"
              x2="300"
              y2="110"
              stroke={theme.outlineVariant}
              strokeWidth="1"
            />
            <Polyline
              points={chartCoordinates}
              fill="none"
              stroke={theme.primary}
              strokeWidth="3"
            />
            <Circle cx="300" cy={lastY} r="4" fill={theme.primary} />
          </Svg>
          <ThemedText type={TextType.XSM} style={{ color: theme.textTint }}>
            {t("everydayTools.currency.localHistory")}: {pointCount} ·{" "}
            {t("everydayTools.currency.startingRate")}{" "}
            {firstRate?.toPrecision(5)} →{" "}
            {t("everydayTools.currency.endingRate")} {lastRate?.toPrecision(5)}
          </ThemedText>
          <ThemedText type={TextType.XSM} style={{ color: theme.textTint }}>
            {t("everydayTools.currency.high")} {highRate?.toPrecision(5)} ·{" "}
            {t("everydayTools.currency.low")} {lowRate?.toPrecision(5)} ·{" "}
            {t("everydayTools.currency.change")}{" "}
            {percentChange === null
              ? "—"
              : `${percentChange > 0 ? "+" : ""}${percentChange.toFixed(2)}%`}
          </ThemedText>
        </>
      ) : (
        <ThemedText type={TextType.SM} style={{ color: theme.textTint }}>
          {t("everydayTools.currency.chartEmpty")}
        </ThemedText>
      )}
    </DisclosurePanel>
  );
}
