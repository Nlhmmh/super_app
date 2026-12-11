import IconButton from "@/components/IconButton";
import { ThemedText } from "@/components/ThemedText";
import { useTheme } from "@/theme/ThemeContext";
import React from "react";
import { useTranslation } from "react-i18next";
import { TextInput, View } from "react-native";

type Props = {
  value: string;
  onChangeText: (value: string) => void;
  onSend: () => void;
  onStop: () => void;
  generating: boolean;
  canSend: boolean;
  modelLabel?: string;
};

export function MessageComposer({
  value,
  onChangeText,
  onSend,
  onStop,
  generating,
  canSend,
  modelLabel,
}: Props) {
  const { theme } = useTheme();
  const { t } = useTranslation();

  return (
    <View
      style={{
        paddingHorizontal: 12,
        paddingTop: 10,
        paddingBottom: 12,
        borderTopWidth: 1,
        borderTopColor: theme.outlineVariant,
        backgroundColor: theme.background,
        gap: 8,
      }}
    >
      <View
        style={{
          borderWidth: 1,
          borderColor: theme.outlineVariant,
          backgroundColor: theme.surface,
          borderRadius: 24,
          paddingHorizontal: 14,
          paddingTop: 10,
          paddingBottom: 8,
          marginBottom: 0,
        }}
      >
        <TextInput
          value={value}
          onChangeText={onChangeText}
          placeholder={t("aiAssistant.messagePlaceholder")}
          placeholderTextColor={theme.onSurfaceVariant}
          editable={!generating}
          multiline
          textAlignVertical="top"
          style={{
            minHeight: 44,
            maxHeight: 140,
            color: theme.onSurface,
            fontSize: 16,
            lineHeight: 22,
            paddingTop: 0,
            paddingBottom: 8,
          }}
        />
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
          <ThemedText numberOfLines={1} style={{ flex: 1, fontSize: 12, color: theme.onSurfaceVariant }}>
            {generating ? t("aiAssistant.generating") : modelLabel ?? ""}
          </ThemedText>
          {generating ? (
            <IconButton
              onIcon="stop"
              offIcon="stop"
              onPress={onStop}
              accessibilityLabel={t("aiAssistant.stop")}
              variant="primary"
              size={18}
              style={{ backgroundColor: theme.errorContainer, borderWidth: 0 }}
              color={theme.onErrorContainer}
            />
          ) : (
            <IconButton
              onIcon="arrow-up"
              offIcon="arrow-up"
              onPress={onSend}
              accessibilityLabel={t("aiAssistant.send")}
              variant="primary"
              size={20}
              disabled={!canSend}
              style={{
                backgroundColor: canSend ? theme.primary : theme.surfaceVariant,
                borderWidth: 0,
              }}
              color={canSend ? theme.onPrimary : theme.onSurfaceVariant}
            />
          )}
        </View>
      </View>
    </View>
  );
}
