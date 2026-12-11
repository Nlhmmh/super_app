import IconButton from "@/components/IconButton";
import { ThemedText } from "@/components/ThemedText";
import { useTheme } from "@/theme/ThemeContext";
import { router } from "expo-router";
import React from "react";
import { useTranslation } from "react-i18next";
import { View } from "react-native";

type Props = {
  title: string;
  subtitle: string;
  ready: boolean;
  onPressModel: () => void;
  onPressNew: () => void;
  onPressMenu: () => void;
};

export function ChatHeader({
  title,
  subtitle,
  ready,
  onPressModel,
  onPressNew,
  onPressMenu,
}: Props) {
  const { theme } = useTheme();
  const { t } = useTranslation();

  return (
    <View
      style={{
        paddingTop: 8,
        paddingHorizontal: 12,
        paddingBottom: 10,
        borderBottomWidth: 1,
        borderBottomColor: theme.outlineVariant,
        backgroundColor: theme.background,
      }}
    >
      <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
        <IconButton
          onIcon="chevron-back"
          offIcon="chevron-back"
          onPress={() => router.back()}
          accessibilityLabel={t("general.back")}
          variant="subtle"
          size={24}
        />
        <View style={{ flex: 1, minWidth: 0 }}>
          <ThemedText bold numberOfLines={1} style={{ fontSize: 17, lineHeight: 24 }}>
            {title || t("aiAssistant.chat")}
          </ThemedText>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
            <View
              style={{
                width: 7,
                height: 7,
                borderRadius: 4,
                backgroundColor: ready ? "#2E9B5F" : theme.outline,
              }}
            />
            <ThemedText
              numberOfLines={1}
              style={{ fontSize: 12, lineHeight: 16, color: theme.onSurfaceVariant, flex: 1 }}
            >
              {subtitle}
            </ThemedText>
          </View>
        </View>
        <IconButton
          onIcon="chevron-down"
          offIcon="chevron-down"
          onPress={onPressModel}
          accessibilityLabel={t("aiAssistant.models")}
          variant="subtle"
        />
        <IconButton
          onIcon="add"
          offIcon="add"
          onPress={onPressNew}
          accessibilityLabel={t("aiAssistant.newConversation")}
          variant="subtle"
        />
        <IconButton
          onIcon="ellipsis-horizontal"
          offIcon="ellipsis-horizontal"
          onPress={onPressMenu}
          accessibilityLabel={t("general.more")}
          variant="subtle"
        />
      </View>
    </View>
  );
}
