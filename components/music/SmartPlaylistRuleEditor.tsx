import CustomModal from "@/components/CustomModal";
import { TextType, ThemedText } from "@/components/ThemedText";
import { ThemedView } from "@/components/ThemedView";
import { useTheme } from "@/theme/ThemeContext";
import { ScrollView, TextInput } from "react-native";
import { useTranslation } from "react-i18next";

import type { SmartForm } from "@/services/music/smartPlaylistRules";

export function SmartPlaylistRuleEditor({
  open,
  editing,
  form,
  error,
  onChange,
  onClose,
  onSave,
}: {
  open: boolean;
  editing: boolean;
  form: SmartForm;
  error: string;
  onChange: (key: keyof SmartForm, value: string) => void;
  onClose: () => void;
  onSave: () => void;
}) {
  const { t } = useTranslation();
  return (
    <CustomModal
      open={open}
      onClose={onClose}
      centered
      flexStart
      title={
        editing
          ? t("music.edit-smart-playlist")
          : t("music.create-smart-playlist")
      }
      buttonTitle={t("music.save-smart-playlist")}
      onConfirm={onSave}
      errMsg={error}
      body={
        <ScrollView style={{ maxHeight: 480 }}>
          <ThemedView style={{ gap: 10 }}>
            <SmartTextField
              label={t("music.smart-name")}
              value={form.name}
              onChangeText={(value) => onChange("name", value)}
            />
            <SmartTextField
              label={t("music.smart-artist-filter")}
              value={form.artist}
              onChangeText={(value) => onChange("artist", value)}
            />
            <SmartTextField
              label={t("music.smart-genre-filter")}
              value={form.genre}
              onChangeText={(value) => onChange("genre", value)}
            />
            <SmartTextField
              label={t("music.smart-min-duration")}
              value={form.minDuration}
              onChangeText={(value) => onChange("minDuration", value)}
              keyboardType="decimal-pad"
            />
            <SmartTextField
              label={t("music.smart-max-duration")}
              value={form.maxDuration}
              onChangeText={(value) => onChange("maxDuration", value)}
              keyboardType="decimal-pad"
            />
            <SmartTextField
              label={t("music.smart-added-days")}
              value={form.addedWithin}
              onChangeText={(value) => onChange("addedWithin", value)}
              keyboardType="number-pad"
            />
            <SmartTextField
              label={t("music.smart-minimum-plays")}
              value={form.minimumPlays}
              onChangeText={(value) => onChange("minimumPlays", value)}
              keyboardType="number-pad"
            />
            <ThemedText type={TextType.XSM}>
              {t("music.smart-criteria-hint")}
            </ThemedText>
          </ThemedView>
        </ScrollView>
      }
    />
  );
}

function SmartTextField({
  label,
  value,
  onChangeText,
  keyboardType = "default",
}: {
  label: string;
  value: string;
  onChangeText: (value: string) => void;
  keyboardType?: "default" | "number-pad" | "decimal-pad";
}) {
  const { theme } = useTheme();
  return (
    <ThemedView style={{ gap: 4 }}>
      <ThemedText type={TextType.SM}>{label}</ThemedText>
      <TextInput
        value={value}
        onChangeText={onChangeText}
        keyboardType={keyboardType}
        placeholderTextColor={theme.outline}
        style={{
          color: theme.text,
          borderColor: theme.outline,
          borderWidth: 1,
          borderRadius: 12,
          paddingHorizontal: 12,
          paddingVertical: 9,
        }}
      />
    </ThemedView>
  );
}
