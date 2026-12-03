import BackBtnWithTitle from "@/components/BackBtnWithTitle";
import CustomScrollView from "@/components/CustomScrollView";
import FilteredSelectionModal from "@/components/FilteredSelectionModal";
import ImageUploader from "@/components/ImageUploader";
import { TextType, ThemedText } from "@/components/ThemedText";
import { ThemedView } from "@/components/ThemedView";
import Toggle from "@/components/Toggle";
import { useAudioPlayer } from "@/contexts";
import { useCountryCode } from "@/contexts/CountryCodeContext";
import { useLanguageCode } from "@/contexts/LanguageCodeContext";
import { useLanguage } from "@/contexts/LanguageContext";
import { useUser } from "@/contexts/UserContext";
import { DEVICE_LANGUAGES, isLanguageSupported } from "@/i18n";
import { useTheme } from "@/theme/ThemeContext";
import { THEMES } from "@/utils/constants";
import { labelValuePair } from "@/utils/models";
import { useCommonStyles } from "@/utils/useCommonStyles";
import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { changeLanguage } from "i18next";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import TouchableOpacity from "@/components/PressedButton";
import {
  Alert,
  ColorSchemeName,
  Keyboard,
  TextInput,
  TouchableWithoutFeedback,
} from "react-native";

export default function SettingPage() {
  const { t } = useTranslation();
  const { theme, scheme, saveScheme, clearScheme } = useTheme();
  const commonStyles = useCommonStyles();
  const { user, saveUser, clearUser } = useUser();
  const { clearCountryCode } = useCountryCode();
  const { clearLanguageCode } = useLanguageCode();
  const { language, saveLanguage, clearLanguage } = useLanguage();
  const { clearCurrentStation } = useAudioPlayer();
  const [usernameEditable, setUsernameEditable] = useState(false);
  const [username, setUsername] = useState(user?.username || "");
  const [openDeviceLanguageModal, setOpenDeviceLanguageModal] = useState(false);

  const changeTheme = (newTheme: ColorSchemeName) => {
    saveScheme(newTheme);
  };

  const onClearSettings = () => {
    Alert.alert(
      t("settings.clear-settings-title"),
      t("settings.clear-settings-message"),
      [
        {
          text: t("general.cancel"),
          style: "cancel",
        },
        {
          text: t("general.ok"),
          onPress: async () => {
            await clearUser();
            await clearLanguage();
            await clearCountryCode();
            await clearLanguageCode();
            await clearCurrentStation();
            await clearScheme();
          },
        },
      ],
    );
  };

  const selectedDeviceLanguage =
    DEVICE_LANGUAGES.find((option) => option.value === language) ??
    DEVICE_LANGUAGES[0];

  const handleDeviceLanguageSelect = async (
    option: labelValuePair | undefined,
  ) => {
    if (!option || !isLanguageSupported(option.value)) return;
    setOpenDeviceLanguageModal(false);
    await changeLanguage(option.value);
    await saveLanguage(option.value);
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
              <TouchableOpacity
                onPress={() => setUsernameEditable(!usernameEditable)}
                activeOpacity={0.8}
                style={{
                  maxWidth: 120,
                  ...commonStyles.lightShadow,
                }}
              >
                {!usernameEditable && (
                  <ThemedText oneLineMode>
                    {user?.username || t("general.guest")}
                  </ThemedText>
                )}
                {usernameEditable && (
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
                )}
              </TouchableOpacity>
            </SettingCard>
          </SettingsSection>

          <SettingsSection title={t("settings.appearance-section")}>
            <SettingCard
              title={t("general.theme")}
              subtitle={t("settings.theme-description")}
              icon="color-palette"
            >
              <Toggle
                options={THEMES}
                initSel={THEMES.find((t) => t.value === scheme) || THEMES[0]}
                onChange={(value) =>
                  changeTheme(value.value as ColorSchemeName)
                }
              />
            </SettingCard>

            <SettingCard
              title={t("general.device-language")}
              subtitle={t("settings.language-description")}
              icon="language"
              onPress={() => setOpenDeviceLanguageModal(true)}
            >
              <TouchableOpacity
                onPress={() => setOpenDeviceLanguageModal(true)}
                activeOpacity={0.8}
                style={{
                  maxWidth: 120,
                  ...commonStyles.lightShadow,
                }}
              >
                <ThemedText
                  subBold
                  oneLineMode
                  style={{
                    color: theme.primary,
                    paddingHorizontal: 10,
                    paddingVertical: 6,
                    borderRadius: 14,
                    backgroundColor: theme.primaryContainer,
                  }}
                >
                  {DEVICE_LANGUAGES.find((v) => v.value === language)?.label ||
                    DEVICE_LANGUAGES[0].label}
                </ThemedText>
              </TouchableOpacity>
            </SettingCard>

            <SettingCard
              title={t("featurePreferences.editDashboard")}
              subtitle={t("featurePreferences.editDashboardDescription")}
              icon="grid"
              onPress={() => router.push("/dashboard")}
            />
          </SettingsSection>

          <SettingsSection title={t("settings.more-section")}>
            <SettingCard
              title={t("settings.about")}
              subtitle={t("settings.about-description")}
              icon="information-circle"
              onPress={() => router.push("/about")}
            />
          </SettingsSection>

          <TouchableOpacity
            activeOpacity={0.8}
            onPress={onClearSettings}
            style={{
              minHeight: 56,
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "center",
              gap: 10,
              paddingHorizontal: 18,
              borderRadius: 18,
              backgroundColor: theme.errorContainer,
              ...commonStyles.lightShadow,
            }}
          >
            <Ionicons
              name="trash-outline"
              size={20}
              color={theme.onErrorContainer}
            />
            <ThemedText bold style={{ color: theme.onErrorContainer }}>
              {t("settings.clear-settings-title")}
            </ThemedText>
          </TouchableOpacity>
        </CustomScrollView>
      </TouchableWithoutFeedback>

      <FilteredSelectionModal
        open={openDeviceLanguageModal}
        setOpen={setOpenDeviceLanguageModal}
        title={t("general.select-device-language")}
        placeholder={t("general.search-device-language")}
        allOptions={DEVICE_LANGUAGES}
        selectedValue={selectedDeviceLanguage}
        onSelect={handleDeviceLanguageSelect}
        defaultOption={DEVICE_LANGUAGES[0]}
        showSearch={false}
        clearOnReselect={false}
        decorationText={t("general.language-selection-hint")}
      />
    </ThemedView>
  );
}

const SettingCard = ({
  icon,
  title,
  subtitle,
  children,
  onPress,
}: {
  icon?: keyof typeof Ionicons.glyphMap;
  title: string;
  subtitle?: string;
  children?: React.ReactNode;
  onPress?: () => void;
}) => {
  const { theme } = useTheme();
  const commonStyles = useCommonStyles();
  return (
    <TouchableOpacity
      activeOpacity={0.8}
      style={{
        padding: 14,
        borderRadius: 18,
        backgroundColor: theme.surface,
        minHeight: 76,
        justifyContent: "center",
        borderWidth: 1,
        borderColor: theme.outlineVariant,
        ...commonStyles.lightShadow,
      }}
      onPress={onPress}
    >
      <ThemedView
        style={{
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 8,
        }}
      >
        <ThemedView
          style={{
            flex: 1,
            minWidth: 0,
            flexDirection: "row",
            alignItems: "center",
            gap: 12,
          }}
        >
          <ThemedView
            style={{
              width: 42,
              height: 42,
              alignItems: "center",
              justifyContent: "center",
              borderRadius: 14,
              backgroundColor: theme.primaryContainer,
            }}
          >
            <Ionicons
              name={
                icon || ("settings-outline" as keyof typeof Ionicons.glyphMap)
              }
              size={21}
              color={theme.onPrimaryContainer}
            />
          </ThemedView>
          <ThemedView style={{ flex: 1, minWidth: 0, gap: 2 }}>
            <ThemedText type={TextType.M} bold style={{ color: theme.text }}>
              {title}
            </ThemedText>
            {subtitle && (
              <ThemedText type={TextType.SM} style={{ color: theme.textTint }}>
                {subtitle}
              </ThemedText>
            )}
          </ThemedView>
        </ThemedView>
        {children && (
          <ThemedView
            style={{
              maxWidth: "48%",
              alignItems: "flex-end",
            }}
          >
            {children}
          </ThemedView>
        )}
        {!children && onPress && (
          <Ionicons name="chevron-forward" size={18} color={theme.textTint} />
        )}
      </ThemedView>
    </TouchableOpacity>
  );
};

const SettingsSection = ({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) => {
  const { theme } = useTheme();
  return (
    <ThemedView style={{ gap: 10 }}>
      <ThemedText
        type={TextType.SM}
        bold
        style={{
          color: theme.textTint,
          paddingHorizontal: 4,
          letterSpacing: 0.6,
        }}
      >
        {title.toLocaleUpperCase()}
      </ThemedText>
      <ThemedView style={{ gap: 10 }}>{children}</ThemedView>
    </ThemedView>
  );
};
