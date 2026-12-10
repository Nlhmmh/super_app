import BackBtnWithTitle from "@/components/BackBtnWithTitle";
import CommonButton from "@/components/CommonButton";
import CustomScrollView from "@/components/CustomScrollView";
import CustomButton from "@/components/CustomButton";
import FilteredSelectionModal from "@/components/FilteredSelectionModal";
import ImageUploader from "@/components/ImageUploader";
import { TextType, ThemedText } from "@/components/ThemedText";
import { ThemedView } from "@/components/ThemedView";
import Toggle from "@/components/Toggle";
import { useAudioPlayer } from "@/contexts";
import { useInteractionPreferences } from "@/contexts/InteractionPreferencesContext";
import { useCountryCode } from "@/contexts/CountryCodeContext";
import { useLanguageCode } from "@/contexts/LanguageCodeContext";
import { useLanguage } from "@/contexts/LanguageContext";
import { useUser } from "@/contexts/UserContext";
import { DEVICE_LANGUAGES, isLanguageSupported } from "@/i18n";
import { useTheme } from "@/theme/ThemeContext";
import { THEMES } from "@/utils/constants";
import { labelValuePair } from "@/utils/models";
import { useCommonStyles } from "@/utils/useCommonStyles";
import {
  DEFAULT_MOTION_PREFERENCES,
  type MotionMode,
} from "@/services/motionPreferencesStore";
import { triggerHapticFeedback } from "@/utils/haptics";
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
  Switch,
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
  const {
    hapticsEnabled,
    hapticsReady,
    setHapticsEnabled,
    motionPreferences,
    motionPreferencesReady,
    setMotionPreferences,
  } = useInteractionPreferences();
  const [usernameEditable, setUsernameEditable] = useState(false);
  const [username, setUsername] = useState(user?.username || "");
  const [openDeviceLanguageModal, setOpenDeviceLanguageModal] = useState(false);

  const changeTheme = (newTheme: ColorSchemeName) => {
    saveScheme(newTheme);
  };

  const updateMotionPreferences = (
    changes: Partial<typeof motionPreferences>,
  ) => {
    void setMotionPreferences({ ...motionPreferences, ...changes }).catch(
      (error: unknown) => {
        console.error("Could not save motion preferences:", error);
        Alert.alert(t("settings.motionSaveError"));
      },
    );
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
              <CustomButton
                title={
                  DEVICE_LANGUAGES.find((v) => v.value === language)?.label ||
                  DEVICE_LANGUAGES[0].label
                }
                accessibilityLabel={t("general.device-language")}
                onPress={() => setOpenDeviceLanguageModal(true)}
                variant="primary"
                size="small"
                textType={TextType.SM}
                style={{ maxWidth: 120 }}
                showShadow={false}
              />
            </SettingCard>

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

          <SettingsSection title={t("settings.motionSection")}>
            <MotionModeSelector
              selectedMode={motionPreferences.mode}
              disabled={!motionPreferencesReady}
              onSelect={(mode) => updateMotionPreferences({ mode })}
            />
            <SettingCard
              title={t("settings.entranceAnimations")}
              subtitle={t("settings.entranceAnimationsDescription")}
            >
              <MotionSwitch
                label={t("settings.entranceAnimations")}
                value={motionPreferences.entranceAnimations}
                disabled={!motionPreferencesReady}
                onValueChange={(value) =>
                  updateMotionPreferences({ entranceAnimations: value })
                }
              />
            </SettingCard>
            <SettingCard
              title={t("settings.featureIconAnimations")}
              subtitle={t("settings.featureIconAnimationsDescription")}
            >
              <MotionSwitch
                label={t("settings.featureIconAnimations")}
                value={motionPreferences.featureIconAnimations}
                disabled={!motionPreferencesReady}
                onValueChange={(value) =>
                  updateMotionPreferences({ featureIconAnimations: value })
                }
              />
            </SettingCard>
            <SettingCard
              title={t("settings.scrollRevealAnimations")}
              subtitle={t("settings.scrollRevealAnimationsDescription")}
            >
              <MotionSwitch
                label={t("settings.scrollRevealAnimations")}
                value={motionPreferences.scrollRevealAnimations}
                disabled={!motionPreferencesReady}
                onValueChange={(value) =>
                  updateMotionPreferences({ scrollRevealAnimations: value })
                }
              />
            </SettingCard>
            <SettingCard
              title={t("settings.collapsingHeader")}
              subtitle={t("settings.collapsingHeaderDescription")}
            >
              <MotionSwitch
                label={t("settings.collapsingHeader")}
                value={motionPreferences.collapsingHeader}
                disabled={!motionPreferencesReady}
                onValueChange={(value) =>
                  updateMotionPreferences({ collapsingHeader: value })
                }
              />
            </SettingCard>
            <SettingCard
              title={t("settings.autoHideBottomNavigation")}
              subtitle={t("settings.autoHideBottomNavigationDescription")}
            >
              <MotionSwitch
                label={t("settings.autoHideBottomNavigation")}
                value={motionPreferences.autoHideBottomNavigation}
                disabled={!motionPreferencesReady}
                onValueChange={(value) =>
                  updateMotionPreferences({ autoHideBottomNavigation: value })
                }
              />
            </SettingCard>
            <SettingCard
              title={t("settings.playbackIndicator")}
              subtitle={t("settings.playbackIndicatorDescription")}
            >
              <MotionSwitch
                label={t("settings.playbackIndicator")}
                value={motionPreferences.playbackIndicator}
                disabled={!motionPreferencesReady}
                onValueChange={(value) =>
                  updateMotionPreferences({ playbackIndicator: value })
                }
              />
            </SettingCard>
            <CustomButton
              title={t("settings.resetMotionPreferences")}
              accessibilityLabel={t("settings.resetMotionPreferences")}
              variant="secondary"
              stretch
              disabled={!motionPreferencesReady}
              onPress={() =>
                updateMotionPreferences(DEFAULT_MOTION_PREFERENCES)
              }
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
            onPress={onClearSettings}
          />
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

const MOTION_MODES: MotionMode[] = [
  "performance",
  "balanced",
  "expressive",
  "none",
];

const MotionModeSelector = ({
  selectedMode,
  disabled,
  onSelect,
}: {
  selectedMode: MotionMode;
  disabled: boolean;
  onSelect: (mode: MotionMode) => void;
}) => {
  const { t } = useTranslation();
  const { theme } = useTheme();
  return (
    <ThemedView
      style={{
        padding: 14,
        borderRadius: 18,
        backgroundColor: theme.surface,
        borderWidth: 1,
        borderColor: theme.outlineVariant,
        gap: 10,
      }}
    >
      <ThemedView style={{ gap: 2 }}>
        <ThemedText type={TextType.M} bold>
          {t("settings.motionMode")}
        </ThemedText>
        <ThemedText type={TextType.SM} style={{ color: theme.textTint }}>
          {t("settings.motionModeDescription")}
        </ThemedText>
      </ThemedView>
      <ThemedView
        accessibilityRole="radiogroup"
        style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}
      >
        {MOTION_MODES.map((mode) => {
          const selected = mode === selectedMode;
          return (
            <CustomButton
              key={mode}
              title={t(`settings.motionModes.${mode}`)}
              accessibilityRole="radio"
              accessibilityLabel={t(`settings.motionModes.${mode}`)}
              accessibilityState={{ checked: selected, selected, disabled }}
              selected={selected}
              variant={selected ? "primary" : "secondary"}
              size="small"
              textType={TextType.SM}
              disabled={disabled}
              hapticFeedback="selection"
              onPress={() => onSelect(mode)}
              style={{
                minWidth: "47%",
                flexGrow: 1,
              }}
            />
          );
        })}
      </ThemedView>
    </ThemedView>
  );
};

const MotionSwitch = ({
  label,
  value,
  disabled,
  onValueChange,
}: {
  label: string;
  value: boolean;
  disabled: boolean;
  onValueChange: (value: boolean) => void;
}) => {
  const { theme } = useTheme();
  const { hapticsEnabled, hapticsReady } = useInteractionPreferences();
  return (
    <Switch
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityState={{ checked: value }}
      value={value}
      disabled={disabled}
      onValueChange={(nextValue) => {
        triggerHapticFeedback("selection", hapticsEnabled && hapticsReady);
        onValueChange(nextValue);
      }}
      trackColor={{
        false: theme.outlineVariant,
        true: theme.primary,
      }}
      thumbColor={value ? theme.onPrimary : theme.surface}
    />
  );
};

const SettingCard = ({
  icon,
  title,
  subtitle,
  children,
  onPress,
  animatePress = false,
  hapticFeedback,
  pressedBackgroundColor,
  pressCooldownMs,
}: {
  icon?: keyof typeof Ionicons.glyphMap;
  title: string;
  subtitle?: string;
  children?: React.ReactNode;
  onPress?: () => void;
  animatePress?: boolean;
  hapticFeedback?: "light" | "medium" | "selection" | "success";
  pressedBackgroundColor?: string;
  pressCooldownMs?: number;
}) => {
  const { theme } = useTheme();
  const commonStyles = useCommonStyles();
  const cardStyle = {
    padding: 14,
    borderRadius: 18,
    backgroundColor: theme.surface,
    minHeight: 76,
    justifyContent: "center" as const,
    borderWidth: 1,
    borderColor: theme.outlineVariant,
    ...commonStyles.lightShadow,
  };
  const content = (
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
  );
  return onPress ? (
    <TouchableOpacity
      animatePress={animatePress}
      hapticFeedback={hapticFeedback}
      pressedBackgroundColor={pressedBackgroundColor}
      pressCooldownMs={pressCooldownMs}
      activeOpacity={0.8}
      accessibilityRole="button"
      accessibilityLabel={title}
      style={cardStyle}
      onPress={onPress}
    >
      {content}
    </TouchableOpacity>
  ) : (
    <ThemedView style={cardStyle}>{content}</ThemedView>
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
