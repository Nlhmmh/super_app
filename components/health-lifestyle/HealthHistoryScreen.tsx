import { TextType, ThemedText } from "@/components/ThemedText";
import {
  clearHealthHistory,
  deleteBmiHistoryEntry,
  deleteCalorieHistoryEntry,
  listBmiHistory,
  listCalorieHistory,
} from "@/services/health-lifestyle/healthDatabase";
import { useTheme } from "@/theme/ThemeContext";
import type {
  BmiHistoryEntry,
  CalorieHistoryEntry,
} from "@/utils/health-lifestyle/healthTypes";
import { router, useFocusEffect } from "expo-router";
import { useCallback, useMemo, useState } from "react";
import { Alert, View } from "react-native";
import { useTranslation } from "react-i18next";
import {
  HealthButton,
  HealthCard,
  HealthChoice,
  HealthHeading,
  HealthNotice,
  HealthPage,
} from "./HealthUI";
import { HealthTrendChart } from "./HealthCharts";

type HistoryKind = "bmi" | "calories";
type DateRange = "week" | "month" | "threeMonths" | "all";
type TrendKind = "bmi" | "weight" | "bmr" | "tdee";

const DATE_RANGES: DateRange[] = ["week", "month", "threeMonths", "all"];

function inRange(timestamp: number, range: DateRange, now: number): boolean {
  if (range === "all") return true;
  const days = range === "week" ? 7 : range === "month" ? 30 : 90;
  return timestamp >= now - days * 24 * 60 * 60 * 1000;
}

export default function HealthHistoryScreen() {
  const { t } = useTranslation();
  const { theme } = useTheme();
  const [kind, setKind] = useState<HistoryKind>("bmi");
  const [range, setRange] = useState<DateRange>("all");
  const [trend, setTrend] = useState<TrendKind>("bmi");
  const [bmiEntries, setBmiEntries] = useState<BmiHistoryEntry[]>([]);
  const [calorieEntries, setCalorieEntries] = useState<CalorieHistoryEntry[]>([]);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [error, setError] = useState(false);

  const refresh = useCallback(() => {
    let active = true;
    void Promise.all([listBmiHistory(), listCalorieHistory()])
      .then(([bmi, calories]) => {
        if (!active) return;
        setBmiEntries(bmi);
        setCalorieEntries(calories);
        setError(false);
      })
      .catch((cause: unknown) => {
        if (!active) return;
        console.error("Could not load health calculation history:", cause);
        setError(true);
      });
    return () => {
      active = false;
    };
  }, []);

  useFocusEffect(refresh);

  const filteredBmi = useMemo(
    () => bmiEntries.filter((entry) => inRange(entry.calculatedAt, range, Date.now())),
    [bmiEntries, range],
  );
  const filteredCalories = useMemo(
    () =>
      calorieEntries.filter((entry) =>
        inRange(entry.calculatedAt, range, Date.now()),
      ),
    [calorieEntries, range],
  );

  const chartPoints = useMemo(() => {
    if (trend === "bmi" || trend === "weight") {
      return [...filteredBmi]
        .reverse()
        .map((entry) => ({
          label: new Date(entry.calculatedAt).toLocaleDateString(),
          value: trend === "bmi" ? entry.bmi : entry.weightKg,
        }));
    }
    return [...filteredCalories]
      .reverse()
      .map((entry) => ({
        label: new Date(entry.calculatedAt).toLocaleDateString(),
        value: trend === "bmr" ? entry.bmr : entry.tdee,
      }));
  }, [filteredBmi, filteredCalories, trend]);

  function confirmDeleteAll() {
    Alert.alert(
      t("healthLifestyle.clearHistory"),
      t("healthLifestyle.clearHistoryConfirm"),
      [
        { text: t("general.cancel"), style: "cancel" },
        {
          text: t("healthLifestyle.clearHistory"),
          style: "destructive",
          onPress: () => {
            void clearHealthHistory()
              .then(() => {
                setBmiEntries([]);
                setCalorieEntries([]);
                setExpandedId(null);
                setError(false);
              })
              .catch((cause: unknown) => {
                console.error("Could not clear health history:", cause);
                setError(true);
              });
          },
        },
      ],
    );
  }

  function confirmDeleteEntry(entryId: string, entryKind: HistoryKind) {
    Alert.alert(
      t("healthLifestyle.deleteRecord"),
      t("healthLifestyle.deleteRecordConfirm"),
      [
        { text: t("general.cancel"), style: "cancel" },
        {
          text: t("healthLifestyle.deleteRecord"),
          style: "destructive",
          onPress: () => {
            const remove =
              entryKind === "bmi"
                ? deleteBmiHistoryEntry(entryId)
                : deleteCalorieHistoryEntry(entryId);
            void remove
              .then(() => {
                setBmiEntries((current) =>
                  current.filter((entry) => entry.id !== entryId),
                );
                setCalorieEntries((current) =>
                  current.filter((entry) => entry.id !== entryId),
                );
                setExpandedId(null);
              })
              .catch((cause: unknown) => {
                console.error("Could not delete health history record:", cause);
                setError(true);
              });
          },
        },
      ],
    );
  }

  const entries =
    kind === "bmi" ? filteredBmi : filteredCalories;
  const trendOptions: TrendKind[] =
    kind === "bmi" ? ["bmi", "weight"] : ["bmr", "tdee"];

  return (
    <HealthPage title={t("healthLifestyle.historyTitle")} showHelp>
      {error ? (
        <HealthNotice tone="error">
          {t("healthLifestyle.historyLoadError")}
        </HealthNotice>
      ) : null}
      <HealthCard>
        <HealthHeading>{t("healthLifestyle.dateRange")}</HealthHeading>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
          {DATE_RANGES.map((value) => (
            <HealthChoice
              key={value}
              compact
              label={t(`healthLifestyle.dateRanges.${value}`)}
              selected={range === value}
              onPress={() => setRange(value)}
            />
          ))}
        </View>
        <View style={{ flexDirection: "row", gap: 8 }}>
          <HealthChoice
            label={t("healthLifestyle.bmi.title")}
            selected={kind === "bmi"}
            onPress={() => {
              setKind("bmi");
              setTrend("bmi");
              setExpandedId(null);
            }}
          />
          <HealthChoice
            label={t("healthLifestyle.calories.title")}
            selected={kind === "calories"}
            onPress={() => {
              setKind("calories");
              setTrend("bmr");
              setExpandedId(null);
            }}
          />
        </View>
      </HealthCard>
      <HealthCard>
        <HealthHeading>{t("healthLifestyle.trends")}</HealthHeading>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
          {trendOptions.map((value) => (
            <HealthChoice
              key={value}
              compact
              label={t(`healthLifestyle.trendLabels.${value}`)}
              selected={trend === value}
              onPress={() => setTrend(value)}
            />
          ))}
        </View>
        <HealthTrendChart
          title={t(`healthLifestyle.trendLabels.${trend}`)}
          points={chartPoints}
          unit={
            trend === "bmi"
              ? "BMI"
              : trend === "weight"
                ? t("healthLifestyle.units.kg")
                : t("healthLifestyle.units.kcal")
          }
        />
      </HealthCard>
      <View style={{ flexDirection: "row", gap: 8 }}>
        <HealthButton
          label={t("healthLifestyle.clearHistory")}
          variant="tertiary"
          onPress={confirmDeleteAll}
          disabled={bmiEntries.length === 0 && calorieEntries.length === 0}
        />
        <HealthButton
          label={t("healthLifestyle.settingsTitle")}
          variant="secondary"
          onPress={() => router.push("/health-lifestyle/settings" as never)}
        />
      </View>
      {!entries.length ? (
        <HealthCard>
          <ThemedText>{t("healthLifestyle.noHistory")}</ThemedText>
          <ThemedText type={TextType.SM}>
            {t("healthLifestyle.historyEmptyDescription")}
          </ThemedText>
        </HealthCard>
      ) : null}
      {kind === "bmi"
        ? filteredBmi.map((entry) => (
            <BmiHistoryCard
              key={entry.id}
              entry={entry}
              expanded={expandedId === entry.id}
              onToggle={() =>
                setExpandedId(expandedId === entry.id ? null : entry.id)
              }
              onDelete={() => confirmDeleteEntry(entry.id, "bmi")}
            />
          ))
        : filteredCalories.map((entry) => (
            <CalorieHistoryCard
              key={entry.id}
              entry={entry}
              expanded={expandedId === entry.id}
              onToggle={() =>
                setExpandedId(expandedId === entry.id ? null : entry.id)
              }
              onDelete={() => confirmDeleteEntry(entry.id, "calories")}
              onReuse={() =>
                router.push({
                  pathname: "/health-lifestyle/calories-calculator",
                  params: { reuseId: entry.id },
                } as never)
              }
              theme={theme}
            />
          ))}
    </HealthPage>
  );
}

function BmiHistoryCard({
  entry,
  expanded,
  onToggle,
  onDelete,
}: {
  entry: BmiHistoryEntry;
  expanded: boolean;
  onToggle: () => void;
  onDelete: () => void;
}) {
  const { t } = useTranslation();
  return (
    <HealthCard>
      <HealthButton
        label={`${entry.bmi.toFixed(1)} · ${t(`healthLifestyle.bmi.classifications.${entry.classification}`)}`}
        variant="secondary"
        onPress={onToggle}
      />
      <ThemedText type={TextType.SM}>
        {new Date(entry.calculatedAt).toLocaleString()}
      </ThemedText>
      {expanded ? (
        <>
          <ThemedText>
            {t("healthLifestyle.age")}: {entry.age}{" "}
            {t("healthLifestyle.units.years")}
          </ThemedText>
          <ThemedText>
            {t("healthLifestyle.height")}: {entry.heightCm.toFixed(1)}{" "}
            {t("healthLifestyle.units.cm")}
          </ThemedText>
          <ThemedText>
            {t("healthLifestyle.weight")}: {entry.weightKg.toFixed(1)}{" "}
            {t("healthLifestyle.units.kg")}
          </ThemedText>
          <ThemedText>
            {t("healthLifestyle.bmi.formula")}
          </ThemedText>
          <HealthButton
            label={t("healthLifestyle.deleteRecord")}
            variant="tertiary"
            onPress={onDelete}
          />
        </>
      ) : null}
    </HealthCard>
  );
}

function CalorieHistoryCard({
  entry,
  expanded,
  onToggle,
  onDelete,
  onReuse,
  theme,
}: {
  entry: CalorieHistoryEntry;
  expanded: boolean;
  onToggle: () => void;
  onDelete: () => void;
  onReuse: () => void;
  theme: ReturnType<typeof useTheme>["theme"];
}) {
  const { t } = useTranslation();
  return (
    <HealthCard>
      <HealthButton
        label={
          entry.targetKcal === null
            ? t(`healthLifestyle.suppression.${entry.suppressionReason}`)
            : `${entry.targetKcal.toLocaleString()} ${t("healthLifestyle.units.kcal")}`
        }
        variant="secondary"
        onPress={onToggle}
      />
      <ThemedText type={TextType.SM}>
        {new Date(entry.calculatedAt).toLocaleString()}
      </ThemedText>
      {expanded ? (
        <>
          <ThemedText>
            {t("healthLifestyle.bmr")}: {Math.round(entry.bmr).toLocaleString()}{" "}
            {t("healthLifestyle.units.kcal")}
          </ThemedText>
          <ThemedText>
            {t("healthLifestyle.tdee")}: {Math.round(entry.tdee).toLocaleString()}{" "}
            {t("healthLifestyle.units.kcal")}
          </ThemedText>
          <ThemedText>
            {t("healthLifestyle.weightGoal")}:{" "}
            {t(`healthLifestyle.goals.${entry.goal}`)}
          </ThemedText>
          <ThemedText>
            {t("healthLifestyle.activityLevel")}:{" "}
            {t(`healthLifestyle.activity.${entry.activityLevel}.title`)}
          </ThemedText>
          <ThemedText style={{ color: theme.textTint }}>
            {t("healthLifestyle.macros.distribution")}:{" "}
            {entry.macroPercentages.carbohydrates}/
            {entry.macroPercentages.protein}/{entry.macroPercentages.fat}%
          </ThemedText>
          <HealthButton
            label={t("healthLifestyle.reuseInputs")}
            onPress={onReuse}
          />
          <HealthButton
            label={t("healthLifestyle.deleteRecord")}
            variant="tertiary"
            onPress={onDelete}
          />
        </>
      ) : null}
    </HealthCard>
  );
}
