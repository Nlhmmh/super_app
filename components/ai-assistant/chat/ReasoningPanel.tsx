import { ThemedText } from "@/components/ThemedText";
import PressedButton from "@/components/PressedButton";
import { useTheme } from "@/theme/ThemeContext";
import { Ionicons } from "@expo/vector-icons";
import React, { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { View } from "react-native";

type Props = {
  reasoning: string;
  isOpenByModel: boolean;
  defaultExpanded?: boolean;
};

export function ReasoningPanel({
  reasoning,
  isOpenByModel,
  defaultExpanded = false,
}: Props) {
  const { theme } = useTheme();
  const { t } = useTranslation();
  const [expanded, setExpanded] = useState(defaultExpanded);

  useEffect(() => {
    if (defaultExpanded) setExpanded(true);
  }, [defaultExpanded]);

  if (!reasoning && !isOpenByModel) return null;

  const title = isOpenByModel ? t("aiAssistant.thinking") : t("aiAssistant.reasoningComplete");

  return (
    <View
      style={{
        borderWidth: 1,
        borderColor: theme.outlineVariant,
        backgroundColor: theme.surface,
        borderRadius: 14,
        overflow: "hidden",
      }}
    >
      <PressedButton
        accessibilityRole="button"
        accessibilityLabel={title}
        onPress={() => setExpanded((value) => !value)}
        style={{
          minHeight: 44,
          paddingHorizontal: 12,
          paddingVertical: 10,
          flexDirection: "row",
          alignItems: "center",
          gap: 8,
        }}
      >
        <Ionicons
          name={isOpenByModel ? "sparkles-outline" : "checkmark-circle-outline"}
          size={16}
          color={theme.primary}
        />
        <ThemedText style={{ flex: 1, fontSize: 13, color: theme.onSurfaceVariant }}>
          {title}
        </ThemedText>
        <Ionicons
          name={expanded ? "chevron-up" : "chevron-down"}
          size={16}
          color={theme.onSurfaceVariant}
        />
      </PressedButton>
      {expanded && reasoning ? (
        <View style={{ paddingHorizontal: 12, paddingBottom: 12 }}>
          <ThemedText
            selectable
            style={{ fontSize: 13, lineHeight: 20, color: theme.onSurfaceVariant }}
          >
            {reasoning.trim()}
          </ThemedText>
        </View>
      ) : null}
    </View>
  );
}
