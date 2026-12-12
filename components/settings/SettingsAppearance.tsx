import Toggle from "@/components/Toggle";
import { useInteractionPreferences } from "@/contexts/InteractionPreferencesContext";
import { useTheme } from "@/theme/ThemeContext";
import { THEMES } from "@/utils/constants";
import { router } from "expo-router";
import { useTranslation } from "react-i18next";
import { Alert, ColorSchemeName, Switch } from "react-native";

import { SettingCard, SettingsSection } from "./SettingsLayout";
import { SettingsLanguage } from "./SettingsLanguage";

export function SettingsAppearance() {
  const { t } = useTranslation();
  const { theme, scheme, saveScheme } = useTheme();
  const { hapticsEnabled, hapticsReady, setHapticsEnabled } =
    useInteractionPreferences();
  return (
    <SettingsSection title={t("settings.appearance-section")}>
      <SettingCard
        title={t("general.theme")}
        subtitle={t("settings.theme-description")}
        icon="color-palette"
      >
        <Toggle
          options={THEMES}
          initSel={THEMES.find((t) => t.value === scheme) || THEMES[0]}
          onChange={(value) => void saveScheme(value.value as ColorSchemeName)}
        />
      </SettingCard>

      <SettingsLanguage />

      <SettingCard
        title={t("featurePreferences.editDashboard")}
        subtitle={t("featurePreferences.editDashboardDescription")}
        icon="grid"
        onPress={() => router.push("/dashboard")}
        animatePress
        hapticFeedback="light"
        pressCooldownMs={400}
        pressedBackgroundColor={theme.surfaceVariant}
      />
      <SettingCard
        title={t("settings.hapticsTitle")}
        subtitle={t("settings.hapticsDescription")}
        icon="phone-portrait"
      >
        <Switch
          accessibilityRole="switch"
          accessibilityLabel={t("settings.hapticsTitle")}
          accessibilityState={{ checked: hapticsEnabled }}
          value={hapticsEnabled}
          disabled={!hapticsReady}
          onValueChange={(enabled) => {
            void setHapticsEnabled(enabled).catch((error: unknown) => {
              console.error(
                "Could not save haptic feedback preference:",
                error,
              );
              Alert.alert(t("settings.hapticsSaveError"));
            });
          }}
          trackColor={{
            false: theme.outlineVariant,
            true: theme.primary,
          }}
          thumbColor={hapticsEnabled ? theme.onPrimary : theme.surface}
        />
      </SettingCard>
    </SettingsSection>
  );
}
