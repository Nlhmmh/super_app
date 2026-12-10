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
import { Ionicons } from "@expo/vector-icons";
import CommonButton from "@/components/CommonButton";
import { useTheme } from "@/theme/ThemeContext";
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

function ModuleCard({
  title,
  description,
  icon,
  route,
}: {
  title: string;
  description: string;
  icon: keyof typeof Ionicons.glyphMap;
  route: string;
}) {
  const { theme } = useTheme();
  return (
    <HealthCard
      style={{
        borderWidth: 2,
        borderColor: theme.primary,
        gap: 14,
      }}
    >
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
        <View
          style={{
            width: 52,
            height: 52,
            borderRadius: 16,
            alignItems: "center",
            justifyContent: "center",
            backgroundColor: theme.primaryContainer,
          }}
        >
          <Ionicons
            name={icon}
            size={28}
            color={theme.onPrimaryContainer}
          />
        </View>
        <HealthHeading>{title}</HealthHeading>
      </View>
      <ThemedText type={TextType.SM}>{description}</ThemedText>
      <CommonButton
        text={title}
        variant="primary"
        onPress={() => router.push(route as never)}
        style={{ width: "100%", minHeight: 52 }}
      />
    </HealthCard>
  );
}

function moduleCard(
  title: string,
  description: string,
  icon: keyof typeof Ionicons.glyphMap,
  route: string,
) {
  return (
    <ModuleCard
      key={route}
      title={title}
      description={description}
      icon={icon}
      route={route}
    />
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
