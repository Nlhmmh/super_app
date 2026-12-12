import CustomButton from "@/components/CustomButton";
import { TextType, ThemedText } from "@/components/ThemedText";
import { ThemedView } from "@/components/ThemedView";
import { useInteractionPreferences } from "@/contexts/InteractionPreferencesContext";
import { useTheme } from "@/theme/ThemeContext";
import {
  DEFAULT_MOTION_PREFERENCES,
  type MotionMode,
} from "@/services/motionPreferencesStore";
import { triggerHapticFeedback } from "@/utils/haptics";
import { useTranslation } from "react-i18next";
import { Alert, Switch } from "react-native";

import { SettingCard, SettingsSection } from "./SettingsLayout";

export function SettingsMotion() {
  const { t } = useTranslation();
  const { motionPreferences, motionPreferencesReady, setMotionPreferences } =
    useInteractionPreferences();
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

  return (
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
        onPress={() => updateMotionPreferences(DEFAULT_MOTION_PREFERENCES)}
      />
    </SettingsSection>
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
