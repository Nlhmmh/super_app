import BackBtnWithTitle from "@/components/BackBtnWithTitle";
import CommonButton from "@/components/CommonButton";
import CustomScrollView from "@/components/CustomScrollView";
import { ThemedView } from "@/components/ThemedView";
import { router } from "expo-router";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Alert, Keyboard, TouchableWithoutFeedback } from "react-native";

import { SettingsProfile } from "@/components/settings/SettingsProfile";
import { SettingsAppearance } from "@/components/settings/SettingsAppearance";
import { SettingsMotion } from "@/components/settings/SettingsMotion";
import {
  SettingCard,
  SettingsSection,
} from "@/components/settings/SettingsLayout";
import { useSettingsReset } from "@/hooks/settings/useSettingsReset";

export default function SettingPage() {
  const { t } = useTranslation();
  const [usernameEditable, setUsernameEditable] = useState(false);
  const { resetting, clearSettings } = useSettingsReset();

  const onClearSettings = () => {
    Alert.alert(
      t("settings.clear-settings-title"),
      t("settings.clear-settings-message"),
      [
        { text: t("general.cancel"), style: "cancel" },
        {
          text: t("general.ok"),
          style: "destructive",
          onPress: async () => {
            const failures = await clearSettings();
            if (!failures.length) return;
            console.error("Failed to clear settings:", failures);
            Alert.alert(t("general.error"), t("settings.clear-settings-error"));
          },
        },
      ],
    );
  };

  return (
    <ThemedView style={{ flex: 1 }} useTheme>
      <BackBtnWithTitle title={t("settings.settings")} showBack={false} />

      <TouchableWithoutFeedback
        onPress={() => {
          setUsernameEditable(false);
          Keyboard.dismiss();
        }}
      >
        <CustomScrollView
          contentContainerStyle={{ padding: 16, gap: 16, paddingBottom: 120 }}
        >
          <SettingsProfile
            usernameEditable={usernameEditable}
            setUsernameEditable={setUsernameEditable}
          />
          <SettingsAppearance />
          <SettingsMotion />

          <SettingsSection title={t("settings.more-section")}>
            <SettingCard
              title={t("settings.about")}
              subtitle={t("settings.about-description")}
              icon="information-circle"
              onPress={() => router.push("/about")}
            />
          </SettingsSection>

          <CommonButton
            iconName="trash-outline"
            text={t("settings.clear-settings-title")}
            accessibilityLabel={t("settings.clear-settings-title")}
            variant="destructive"
            size="large"
            bold
            style={{
              minHeight: 56,
              flexDirection: "row",
              gap: 10,
              borderRadius: 18,
            }}
            disabled={resetting}
            onPress={onClearSettings}
          />
        </CustomScrollView>
      </TouchableWithoutFeedback>
    </ThemedView>
  );
}
