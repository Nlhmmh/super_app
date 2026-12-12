import CustomButton from "@/components/CustomButton";
import ImageUploader from "@/components/ImageUploader";
import { TextType, ThemedText } from "@/components/ThemedText";
import { ThemedView } from "@/components/ThemedView";
import { useUser } from "@/contexts/UserContext";
import { useTheme } from "@/theme/ThemeContext";
import { useCommonStyles } from "@/utils/useCommonStyles";
import { Ionicons } from "@expo/vector-icons";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { TextInput } from "react-native";

import { SettingCard, SettingsSection } from "./SettingsLayout";

export function SettingsProfile({
  usernameEditable,
  setUsernameEditable,
}: {
  usernameEditable: boolean;
  setUsernameEditable: (editing: boolean) => void;
}) {
  const { t } = useTranslation();
  const { theme } = useTheme();
  const commonStyles = useCommonStyles();
  const { user, saveUser } = useUser();
  const [username, setUsername] = useState(user?.username || "");
  return (
    <>
      <ThemedView
        style={{
          flexDirection: "row",
          alignItems: "center",
          gap: 12,
          padding: 14,
          borderRadius: 24,
          backgroundColor: theme.secondaryContainer,
          ...commonStyles.lightShadow,
        }}
      >
        <ThemedView
          style={{
            width: 92,
            height: 92,
            overflow: "hidden",
            borderRadius: 20,
            borderWidth: 2,
            borderColor: theme.primary,
          }}
        >
          <ImageUploader size={92} />
        </ThemedView>
        <ThemedView style={{ flex: 1, gap: 4 }}>
          <Ionicons
            name="sparkles"
            size={22}
            color={theme.primary}
            style={{ marginBottom: 4 }}
          />
          <ThemedText
            type={TextType.XL}
            bold
            style={{ color: theme.onSecondaryContainer }}
          >
            {user?.username || t("general.guest")}
          </ThemedText>
          <ThemedText
            type={TextType.SM}
            style={{ color: theme.onSecondaryContainer }}
          >
            {t("settings.profile-description")}
          </ThemedText>
        </ThemedView>
      </ThemedView>

      <SettingsSection title={t("settings.account-section")}>
        <SettingCard
          title={t("general.username")}
          subtitle={t("settings.username-description")}
          icon="person"
          onPress={() => setUsernameEditable(!usernameEditable)}
        >
          {usernameEditable ? (
            <TextInput
              autoFocus
              value={username}
              onChangeText={setUsername}
              numberOfLines={1}
              onSubmitEditing={() => {
                saveUser({ ...user, username });
                setUsernameEditable(false);
              }}
              placeholder={t("general.username")}
              placeholderTextColor={theme.textTint}
              style={{
                minWidth: 96,
                paddingVertical: 2,
                color: theme.onSecondaryContainer,
                borderBottomWidth: 1,
                borderColor: theme.outline,
              }}
            />
          ) : (
            <CustomButton
              title={user?.username || t("general.guest")}
              accessibilityLabel={t("general.username")}
              onPress={() => setUsernameEditable(true)}
              variant="subtle"
              size="small"
              style={{ maxWidth: 120 }}
              showShadow={false}
            />
          )}
        </SettingCard>
      </SettingsSection>
    </>
  );
}
