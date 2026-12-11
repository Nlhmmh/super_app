import { ThemedText } from "@/components/ThemedText";
import PressedButton from "@/components/PressedButton";
import { useTheme } from "@/theme/ThemeContext";
import React from "react";
import { useTranslation } from "react-i18next";
import { View } from "react-native";
import { Ionicons } from "@expo/vector-icons";

type Props = {
  modelLabel: string;
  onSelectPrompt: (prompt: string) => void;
};

export function ChatWelcome({ modelLabel, onSelectPrompt }: Props) {
  const { theme } = useTheme();
  const { t } = useTranslation();
  const prompts = [
    { icon: "create-outline" as const, label: t("aiAssistant.suggestionWrite"), value: t("aiAssistant.suggestionWrite") },
    { icon: "language-outline" as const, label: t("aiAssistant.suggestionTranslate"), value: t("aiAssistant.suggestionTranslate") },
    { icon: "bulb-outline" as const, label: t("aiAssistant.suggestionExplain"), value: t("aiAssistant.suggestionExplain") },
    { icon: "apps-outline" as const, label: t("aiAssistant.suggestionExplore"), value: t("aiAssistant.suggestionExplore") },
  ];

  return (
    <View style={{ paddingHorizontal: 20, paddingVertical: 28, gap: 18, alignItems: "center" }}>
      <View
        style={{
          width: 56,
          height: 56,
          borderRadius: 28,
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: theme.primaryContainer,
        }}
      >
        <Ionicons name="sparkles" size={28} color={theme.onPrimaryContainer} />
      </View>
      <View style={{ gap: 6, alignItems: "center" }}>
        <ThemedText bold style={{ fontSize: 28, lineHeight: 36, textAlign: "center" }}>
          {t("aiAssistant.helpPrompt")}
        </ThemedText>
        <ThemedText style={{ color: theme.onSurfaceVariant, textAlign: "center" }}>
          {t("aiAssistant.privatePrompt")}
        </ThemedText>
        <ThemedText style={{ color: theme.onSurfaceVariant, fontSize: 12, textAlign: "center" }}>
          {modelLabel}
        </ThemedText>
      </View>
      <View style={{ width: "100%", gap: 10, marginTop: 8 }}>
        {prompts.map((prompt) => (
          <PressedButton
            key={prompt.label}
            accessibilityRole="button"
            accessibilityLabel={prompt.label}
            onPress={() => onSelectPrompt(prompt.value)}
            style={{
              minHeight: 52,
              borderRadius: 16,
              borderWidth: 1,
              borderColor: theme.outlineVariant,
              backgroundColor: theme.surface,
              paddingHorizontal: 14,
              paddingVertical: 12,
              flexDirection: "row",
              alignItems: "center",
              gap: 12,
            }}
          >
            <Ionicons name={prompt.icon} size={18} color={theme.primary} />
            <ThemedText style={{ flex: 1 }}>{prompt.label}</ThemedText>
          </PressedButton>
        ))}
      </View>
    </View>
  );
}
