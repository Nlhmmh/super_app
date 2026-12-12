import { Stack, usePathname } from "expo-router";
import { useTranslation } from "react-i18next";
import { ActivityIndicator } from "react-native";
import { ThemedText } from "@/components/ThemedText";
import { ThemedView } from "@/components/ThemedView";
import { useAIAssistant } from "@/contexts/AIAssistantContext";
import { useTheme } from "@/theme/ThemeContext";

export default function AIAssistantLayout() {
  const { ready } = useAIAssistant();
  const { t } = useTranslation();
  const { theme } = useTheme();

  const isChat = usePathname().startsWith("/ai-assistant/chat/");
  if (!ready && !isChat) {
    return (
      <ThemedView
        useTheme
        style={{
          flex: 1,
          alignItems: "center",
          justifyContent: "center",
          gap: 12,
        }}
      >
        <ActivityIndicator color={theme.primary} />
        <ThemedText accessibilityLiveRegion="polite">
          {t("general.loading")}
        </ThemedText>
      </ThemedView>
    );
  }

  return <Stack screenOptions={{ headerShown: false }} />;
}
