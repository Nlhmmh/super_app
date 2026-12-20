import CustomButton from "@/components/CustomButton";
import { TextType, ThemedText } from "@/components/ThemedText";
import { ThemedView } from "@/components/ThemedView";
import { useInteractionPreferences } from "@/contexts/InteractionPreferencesContext";
import { useTheme } from "@/theme/ThemeContext";
import { motion, resolveMusicMotionPreferences } from "@/theme/motion";
import { Ionicons } from "@expo/vector-icons";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { TextInput } from "react-native";
import Animated, { FadeInDown } from "react-native-reanimated";

/**
 * Beautiful empty state for playlist pickers with no playlists yet:
 * animated icon, explanation, and an inline create-playlist form
 * (same name validation as PlaylistManagerScreen).
 */
export default function CreatePlaylistEmptyState({
  description,
  onCreate,
}: {
  description?: string;
  onCreate: (name: string) => Promise<void>;
}) {
  const { t } = useTranslation();
  const { theme } = useTheme();
  const { motionPreferences, reducedMotion } = useInteractionPreferences();
  const motionSettings = resolveMusicMotionPreferences(
    motionPreferences,
    reducedMotion,
  );
  const [formOpen, setFormOpen] = useState(false);
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    const trimmed = name.trim();
    if (!trimmed) {
      setError(t("music.playlist-name-required"));
      return;
    }
    if (trimmed.length > 60) {
      setError(t("music.playlist-name-too-long"));
      return;
    }
    setBusy(true);
    setError("");
    try {
      await onCreate(trimmed);
      setFormOpen(false);
      setName("");
    } catch (createError) {
      console.error("Could not create playlist:", createError);
      setError(t("music.playlist-action-error"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <ThemedView
      style={{ alignItems: "center", gap: 12, paddingVertical: 24, paddingHorizontal: 8 }}
    >
      <Animated.View
        entering={
          motionSettings.entranceAnimations
            ? FadeInDown.duration(motion.music.emptyStateDuration)
            : undefined
        }
        style={{
          width: 72,
          height: 72,
          borderRadius: 36,
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: theme.primaryContainer,
        }}
      >
        <Ionicons
          name="albums-outline"
          size={34}
          color={theme.onPrimaryContainer}
        />
      </Animated.View>
      <ThemedText bold type={TextType.XL}>
        {t("music.create-playlist")}
      </ThemedText>
      <ThemedText
        type={TextType.SM}
        style={{ textAlign: "center", color: theme.textTint }}
      >
        {description ?? t("music.no-playlists-to-add")}
      </ThemedText>

      {formOpen ? (
        <ThemedView style={{ width: "100%", gap: 10, marginTop: 4 }}>
          <TextInput
            value={name}
            onChangeText={(value) => {
              setName(value);
              setError("");
            }}
            placeholder={t("music.playlist-name-placeholder")}
            placeholderTextColor={theme.outline}
            maxLength={60}
            autoFocus
            returnKeyType="done"
            onSubmitEditing={() => void submit()}
            accessibilityLabel={t("music.playlist-name-placeholder")}
            style={{
              color: theme.text,
              borderColor: theme.outline,
              borderWidth: 1,
              borderRadius: 14,
              paddingHorizontal: 14,
              paddingVertical: 12,
              minHeight: 52,
              backgroundColor: theme.surface,
            }}
          />
          {error ? (
            <ThemedText type={TextType.ERROR}>{error}</ThemedText>
          ) : null}
          <ThemedView style={{ flexDirection: "row", gap: 8 }}>
            <CustomButton
              title={t("general.cancel")}
              variant="secondary"
              size="small"
              disabled={busy}
              onPress={() => {
                setFormOpen(false);
                setName("");
                setError("");
              }}
              style={{ flex: 1, minHeight: 48 }}
            />
            <CustomButton
              title={t("music.create")}
              size="small"
              iconName="add"
              loading={busy}
              disabled={busy}
              onPress={() => void submit()}
              style={{ flex: 1, minHeight: 48 }}
            />
          </ThemedView>
        </ThemedView>
      ) : (
        <CustomButton
          title={t("music.create-playlist")}
          iconName="add"
          large
          onPress={() => setFormOpen(true)}
          style={{ minHeight: 52, width: "100%", marginTop: 4 }}
        />
      )}
    </ThemedView>
  );
}
