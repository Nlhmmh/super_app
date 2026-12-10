import { useFeatureUsage } from "@/features/useFeatureUsage";
import {
  listBmiHistory,
  listCalorieHistory,
} from "@/services/health-lifestyle/healthDatabase";
import { loadHealthProfile } from "@/services/health-lifestyle/healthProfileStore";
import type {
  BmiHistoryEntry,
  CalorieHistoryEntry,
} from "@/utils/health-lifestyle/healthTypes";
import CommonButton from "@/components/CommonButton";
import type { Ionicons } from "@expo/vector-icons";
import { router, useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import { View } from "react-native";
import {
  HealthCard,
  HealthNotice,
  HealthPage,
  HealthStat,
  HealthButton,
  HealthHeading,
} from "./HealthUI";
import { TextType, ThemedText } from "@/components/ThemedText";

type LatestHealth = {
  bmi: BmiHistoryEntry | null;
  calories: CalorieHistoryEntry | null;
  hasProfile: boolean;
};

function moduleCard(
  title: string,
  description: string,
  icon: keyof typeof Ionicons.glyphMap,
  route: string,
) {
  return (
    <HealthCard key={route} style={{ flex: 1 }}>
      <CommonButton
        iconName={icon}
        text={title}
        variant="secondary"
        onPress={() => router.push(route as never)}
        style={{ minHeight: 72 }}
      />
      <ThemedText type={TextType.SM} style={{ textAlign: "center" }}>
        {description}
      </ThemedText>
    </HealthCard>
  );
}

export default function HealthDashboard() {
  useFeatureUsage("health-lifestyle");
  const { t } = useTranslation();
  const [latest, setLatest] = useState<LatestHealth>({
    bmi: null,
    calories: null,
    hasProfile: false,
  });
  const [error, setError] = useState(false);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      void Promise.all([
        listBmiHistory(),
        listCalorieHistory(),
        loadHealthProfile(),
      ])
        .then(([bmiEntries, calorieEntries, profile]) => {
          if (!active) return;
          setLatest({
            bmi: bmiEntries[0] ?? null,
            calories: calorieEntries[0] ?? null,
            hasProfile: profile !== null,
          });
          setError(false);
        })
        .catch((cause: unknown) => {
          if (!active) return;
          console.error("Could not load Health & Lifestyle summary:", cause);
          setError(true);
        });
      return () => {
        active = false;
      };
    }, []),
  );

  return (
    <HealthPage
      title={t("healthLifestyle.title")}
      showSettings
    >
      <ThemedText type={TextType.SM}>
        {t("healthLifestyle.description")}
      </ThemedText>
      {error ? (
        <HealthNotice tone="error">
          {t("healthLifestyle.loadError")}
        </HealthNotice>
      ) : null}
      {!latest.hasProfile ? (
        <HealthNotice>{t("healthLifestyle.noProfile")}</HealthNotice>
      ) : null}
      <View style={{ gap: 14 }}>
        {moduleCard(
          t("healthLifestyle.bmi.title"),
          t("healthLifestyle.bmi.description"),
          "body-outline",
          "/health-lifestyle/bmi-calculator",
        )}
        {moduleCard(
          t("healthLifestyle.calories.title"),
          t("healthLifestyle.calories.description"),
          "flame-outline",
          "/health-lifestyle/calories-calculator",
        )}
      </View>
      <HealthCard>
        <HealthHeading>{t("healthLifestyle.latestResults")}</HealthHeading>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
          <HealthStat
            label={t("healthLifestyle.bmi.title")}
            value={latest.bmi ? latest.bmi.bmi.toFixed(1) : "—"}
          />
          <HealthStat
            label={t("healthLifestyle.calorieTarget")}
            value={
              latest.calories?.targetKcal !== null &&
              latest.calories?.targetKcal !== undefined
                ? latest.calories.targetKcal.toLocaleString()
                : "—"
            }
            unit={t("healthLifestyle.units.kcal")}
          />
        </View>
        {!latest.bmi && !latest.calories ? (
          <ThemedText type={TextType.SM}>
            {t("healthLifestyle.noHistory")}
          </ThemedText>
        ) : null}
      </HealthCard>
      <HealthCard>
        <HealthHeading>{t("healthLifestyle.personalData")}</HealthHeading>
        <HealthButton
          label={t("healthLifestyle.profileTitle")}
          variant="secondary"
          onPress={() => router.push("/health-lifestyle/profile" as never)}
        />
        <HealthButton
          label={t("healthLifestyle.historyTitle")}
          variant="secondary"
          onPress={() => router.push("/health-lifestyle/history" as never)}
        />
        <HealthButton
          label={t("healthLifestyle.helpTitle")}
          variant="tertiary"
          onPress={() => router.push("/health-lifestyle/help" as never)}
        />
      </HealthCard>
      <HealthNotice>
        {t("healthLifestyle.disclaimer")}
      </HealthNotice>
    </HealthPage>
  );
}
