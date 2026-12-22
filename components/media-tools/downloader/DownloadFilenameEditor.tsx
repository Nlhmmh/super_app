import IconButton from "@/components/IconButton";
import TouchableOpacity from "@/components/PressedButton";
import { TextType, ThemedText } from "@/components/ThemedText";
import { useTheme } from "@/theme/ThemeContext";
import { normalizeEditedFilename } from "@/utils/media-tools/filenameSanitizer";
import { Ionicons } from "@expo/vector-icons";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { TextInput, View } from "react-native";

/**
 * Compact file-name row. Tapping it switches to an inline editor; the
 * extension is shown as a fixed suffix so it can never be duplicated or
 * removed. Saving an empty/unchanged name returns to the generated name.
 */
export default function DownloadFilenameEditor({
  defaultName,
  customName,
  extension,
  disabled,
  onChange,
  onEditingChange,
}: {
  defaultName: string;
  customName: string | null;
  extension: string | null;
  disabled?: boolean;
  /** null restores the generated name. */
  onChange: (name: string | null) => void;
  /** Lets the screen scroll the field above the keyboard. */
  onEditingChange?: (editing: boolean) => void;
}) {
  const { t } = useTranslation();
  const { theme } = useTheme();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");
  const shown = customName ?? defaultName;

  const startEditing = () => {
    setDraft(shown);
    setEditing(true);
    onEditingChange?.(true);
  };
  const stopEditing = () => {
    setEditing(false);
    onEditingChange?.(false);
  };
  const commit = () => {
    const normalized = normalizeEditedFilename(draft);
    onChange(normalized && normalized !== defaultName ? normalized : null);
    stopEditing();
  };

  return (
    <View style={{ gap: 4 }}>
      <ThemedText type={TextType.SM} style={{ color: theme.textTint }}>
        {t("mediaTools.fileName")}
      </ThemedText>
      {editing ? (
        <View style={{ gap: 4 }}>
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              paddingLeft: 12,
              paddingRight: 2,
              borderRadius: 14,
              borderWidth: 1.5,
              borderColor: theme.primary,
              backgroundColor: theme.surface,
            }}
          >
            <TextInput
              accessibilityLabel={t("mediaTools.editFileName")}
              value={draft}
              onChangeText={setDraft}
              onSubmitEditing={commit}
              autoFocus
              selectTextOnFocus
              autoCapitalize="sentences"
              returnKeyType="done"
              maxLength={160}
              style={{ flex: 1, minHeight: 48, minWidth: 0, color: theme.text }}
            />
            {extension ? (
              <ThemedText type={TextType.M} style={{ color: theme.textTint }}>
                .{extension}
              </ThemedText>
            ) : null}
            <IconButton
              onIcon="close"
              offIcon="close"
              size={20}
              touchTargetSize={44}
              accessibilityLabel={t("mediaTools.cancel")}
              onPress={stopEditing}
              animatePress
              hapticFeedback="light"
              showShadow={false}
              color={theme.textTint}
            />
            <IconButton
              onIcon="checkmark"
              offIcon="checkmark"
              size={22}
              touchTargetSize={44}
              accessibilityLabel={t("mediaTools.save")}
              onPress={commit}
              animatePress
              hapticFeedback="light"
              showShadow={false}
              color={theme.primary}
            />
          </View>
          <ThemedText type={TextType.SM} style={{ color: theme.textTint }}>
            {t("mediaTools.fileNameHint")}
          </ThemedText>
        </View>
      ) : (
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel={`${t("mediaTools.editFileName")}: ${shown}${extension ? `.${extension}` : ""}`}
          accessibilityState={{ disabled: Boolean(disabled) }}
          disabled={disabled}
          onPress={startEditing}
          animatePress
          hapticFeedback="selection"
          showShadow={false}
          pressedBackgroundColor={theme.surfaceVariant}
          style={{
            minHeight: 48,
            flexDirection: "row",
            alignItems: "center",
            gap: 8,
            paddingHorizontal: 12,
            borderRadius: 14,
            backgroundColor: theme.secondaryContainer,
          }}
        >
          <ThemedText
            numberOfLines={1}
            ellipsizeMode="middle"
            style={{ flexShrink: 1, color: theme.onSecondaryContainer }}
          >
            {shown}
          </ThemedText>
          {extension ? (
            <ThemedText type={TextType.M} style={{ color: theme.textTint }}>
              .{extension}
            </ThemedText>
          ) : null}
          <View style={{ flex: 1 }} />
          <Ionicons name="pencil" size={16} color={theme.primary} />
        </TouchableOpacity>
      )}
    </View>
  );
}
