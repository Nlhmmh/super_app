import BackBtnWithTitle from "@/components/BackBtnWithTitle";
import HeaderActionButton from "@/components/HeaderActionButton";
import { ThemedText } from "@/components/ThemedText";
import { ThemedView } from "@/components/ThemedView";
import { useTheme } from "@/theme/ThemeContext";
import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { useTranslation } from "react-i18next";
import { FlatList, Platform } from "react-native";
import CommonButton from "@/components/CommonButton";

export function MediaToolsHome({ onOpenHelp }: { onOpenHelp: () => void }) {
  const { t } = useTranslation();
  const { theme } = useTheme();
  const links: {
    key: string;
    route: string;
    icon: keyof typeof Ionicons.glyphMap;
  }[] = [
    {
      key: "downloader",
      route: "/media-tools/downloader",
      icon: "download",
    },
    {
      key: "downloads",
      route: "/media-tools/downloads",
      icon: "cloud-download",
    },
    {
      key: "library",
      route: "/media-tools/library",
      icon: "albums",
    },
    {
      key: "player",
      route: "/media-tools/player",
      icon: "play-circle",
    },
    {
      key: "settings",
      route: "/media-tools/settings",
      icon: "settings",
    },
  ];
  return (
    <ThemedView style={{ flex: 1 }} useTheme>
      <BackBtnWithTitle
        title={t("home.media-tools")}
        rightElement={
          <HeaderActionButton
            icon="help-circle-outline"
            accessibilityLabel={t("mediaTools.help")}
            onPress={onOpenHelp}
          />
        }
      />
      <FlatList
        data={links}
        keyExtractor={(item) => item.key}
        contentContainerStyle={{ padding: 16, gap: 12, paddingBottom: 32 }}
        ListHeaderComponent={
          <ThemedText style={{ marginBottom: 12, color: theme.textTint }}>
            {t(
              Platform.OS === "android"
                ? "mediaTools.description"
                : "mediaTools.descriptionIos",
            )}
          </ThemedText>
        }
        renderItem={({ item }) => (
          <CommonButton
            text={t(`mediaTools.${item.key}`)}
            iconName={item.icon}
            iconSize={18}
            variant="secondary"
            size="small"
            style={{ minHeight: 46, flexDirection: "row" }}
            onPress={() => router.push(item.route as never)}
          />
        )}
      />
    </ThemedView>
  );
}
