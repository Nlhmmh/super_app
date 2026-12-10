import { TextType, ThemedText } from "@/components/ThemedText";
import {
  clearHealthHistory,
} from "@/services/health-lifestyle/healthDatabase";
import { deleteHealthProfile } from "@/services/health-lifestyle/healthProfileStore";
import {
  DEFAULT_HEALTH_SETTINGS,
  loadHealthSettings,
  saveHealthSettings,
  type HealthSettings,
} from "@/services/health-lifestyle/healthSettingsStore";
import { useEffect, useState } from "react";
import type { ReactNode } from "react";
import { router } from "expo-router";
import { Alert, View } from "react-native";
import { useTranslation } from "react-i18next";
import {
  HealthButton,
  HealthCard,
  HealthChoice,
  HealthHeading,
  HealthNotice,
  HealthPage,
  HealthSettingRow,
} from "./HealthUI";

export default function HealthSettingsScreen() {
  const { t } = useTranslation();
  const [settings, setSettings] =
    useState<HealthSettings>(DEFAULT_HEALTH_SETTINGS);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    void loadHealthSettings()
      .then((loaded) => {
        if (active) setSettings(loaded);
      })
      .catch((cause: unknown) => {
        if (!active) return;
        console.error("Could not load Health & Lifestyle settings:", cause);
        setError(t("healthLifestyle.settingsError"));
      });
    return () => {
      active = false;
    };
  }, [t]);

  async function updateSettings(next: HealthSettings) {
    try {
      await saveHealthSettings(next);
      setSettings(next);
      setError(null);
    } catch (cause) {
      console.error("Could not save Health & Lifestyle settings:", cause);
      setError(t("healthLifestyle.settingsError"));
    }
  }

  function confirmClearHistory() {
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
              .then(() => setError(null))
              .catch((cause: unknown) => {
                console.error("Could not clear health history:", cause);
                setError(t("healthLifestyle.historyDeleteError"));
              });
          },
        },
      ],
    );
  }

  function confirmDeleteProfile() {
    Alert.alert(
      t("healthLifestyle.deleteProfileTitle"),
      t("healthLifestyle.deleteProfileConfirm"),
      [
        { text: t("general.cancel"), style: "cancel" },
        {
          text: t("healthLifestyle.deleteProfileTitle"),
          style: "destructive",
          onPress: () => {
            void deleteHealthProfile()
              .then(() => setError(null))
              .catch((cause: unknown) => {
                console.error("Could not delete health profile:", cause);
                setError(t("healthLifestyle.profileDeleteError"));
              });
          },
        },
      ],
    );
  }

  return (
    <HealthPage title={t("healthLifestyle.settingsTitle")} showHelp={false}>
      {error ? <HealthNotice tone="error">{error}</HealthNotice> : null}
      <HealthCard>
        <HealthHeading>{t("healthLifestyle.settingsTitle")}</HealthHeading>
        <HealthSettingRow
          title={t("healthLifestyle.historySaving")}
          description={t("healthLifestyle.historySavingDescription")}
          value={settings.historyEnabled}
          onValueChange={(historyEnabled) =>
            void updateSettings({ ...settings, historyEnabled })
          }
        />
        <ThemedText type={TextType.SM}>
          {t("healthLifestyle.historyStorageNotice")}
        </ThemedText>
      </HealthCard>
      <HealthCard>
        <HealthHeading>{t("healthLifestyle.measurementSystem")}</HealthHeading>
        <ViewRow>
          {(["metric", "imperial"] as const).map((value) => (
            <HealthChoice
              key={value}
              label={t(`healthLifestyle.units.${value}`)}
              selected={settings.measurementSystem === value}
              onPress={() =>
                void updateSettings({ ...settings, measurementSystem: value })
              }
            />
          ))}
        </ViewRow>
        <HealthHeading>{t("healthLifestyle.energyUnit")}</HealthHeading>
        <ViewRow>
          {(["kcal", "kJ"] as const).map((value) => (
            <HealthChoice
              key={value}
              label={t(`healthLifestyle.units.${value}`)}
              selected={settings.energyUnit === value}
              onPress={() =>
                void updateSettings({ ...settings, energyUnit: value })
              }
            />
          ))}
        </ViewRow>
      </HealthCard>
      <HealthCard>
        <HealthHeading>{t("healthLifestyle.privacyTitle")}</HealthHeading>
        <ThemedText type={TextType.SM}>
          {t("healthLifestyle.profileStorageNotice")}
        </ThemedText>
        <HealthButton
          label={t("healthLifestyle.deleteProfileTitle")}
          variant="tertiary"
          onPress={confirmDeleteProfile}
        />
        <HealthButton
          label={t("healthLifestyle.clearHistory")}
          variant="tertiary"
          onPress={confirmClearHistory}
        />
      </HealthCard>
      <HealthCard>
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
      </HealthCard>
    </HealthPage>
  );
}

function ViewRow({ children }: { children: ReactNode }) {
  return (
    <View style={{ flexDirection: "row", gap: 8 }}>
      {children}
    </View>
  );
}
