import BackBtnWithTitle from "@/components/BackBtnWithTitle";
import HeaderActionButton from "@/components/HeaderActionButton";
import { TextType, ThemedText } from "@/components/ThemedText";
import { ThemedView } from "@/components/ThemedView";
import { useDownloadManager } from "@/contexts/DownloadManagerContext";
import { useFeatureUsage } from "@/features/useFeatureUsage";
import { useTheme } from "@/theme/ThemeContext";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { ActivityIndicator } from "react-native";
import { MediaToolsHome } from "./MediaToolsHome";
import { Downloader } from "./MediaDownloader";
import { DownloadManager } from "./MediaDownloads";
import { MediaLibrary } from "./MediaLibrary";
import { OfflinePlayer } from "./MediaOfflinePlayer";
import { MediaSettings } from "./MediaSettings";
import { MediaHelpPopup } from "./MediaHelpPopup";

export type MediaToolsPage =
  "home" | "downloader" | "downloads" | "library" | "player" | "settings";

export default function MediaToolsScreen({ page }: { page: MediaToolsPage }) {
  const { t } = useTranslation();
  const { theme } = useTheme();
  const manager = useDownloadManager();
  const [helpVisible, setHelpVisible] = useState(false);
  const openHelp = () => setHelpVisible(true);
  const hasHelp = page === "home" || page === "downloader";
  const helpButton =
    page === "home" ? (
      <HeaderActionButton
        icon="help-circle-outline"
        accessibilityLabel={t("mediaTools.help")}
        onPress={openHelp}
      />
    ) : undefined;
  const helpPopup = hasHelp ? (
    <MediaHelpPopup
      visible={helpVisible}
      onClose={() => setHelpVisible(false)}
    />
  ) : null;
  const screenTitle =
    page === "home" ? t("home.media-tools") : t(`mediaTools.${page}`);
  const featureId =
    page === "home"
      ? "media-tools"
      : `media-tools-${page === "player" ? "player" : page}`;
  useFeatureUsage(featureId);
  if (manager.error) {
    return (
      <>
        <ThemedView style={{ flex: 1 }} useTheme>
          <BackBtnWithTitle title={screenTitle} rightElement={helpButton} />
          <ThemedView
            style={{ flex: 1, justifyContent: "center", padding: 24 }}
          >
            <ThemedText type={TextType.ERROR}>
              {t("mediaTools.initializationFailed", { message: manager.error })}
            </ThemedText>
          </ThemedView>
        </ThemedView>
        {helpPopup}
      </>
    );
  }
  if (!manager.isReady) {
    return (
      <>
        <ThemedView style={{ flex: 1 }} useTheme>
          <BackBtnWithTitle title={screenTitle} rightElement={helpButton} />
          <ThemedView
            style={{
              flex: 1,
              alignItems: "center",
              justifyContent: "center",
              gap: 12,
            }}
          >
            <ActivityIndicator color={theme.primary} />
            <ThemedText>{t("mediaTools.loading")}</ThemedText>
          </ThemedView>
        </ThemedView>
        {helpPopup}
      </>
    );
  }
  const content = {
    home: <MediaToolsHome onOpenHelp={openHelp} />,
    downloader: <Downloader onOpenHelp={openHelp} />,
    downloads: <DownloadManager />,
    library: <MediaLibrary />,
    player: <OfflinePlayer />,
    settings: <MediaSettings />,
  }[page];
  return (
    <>
      {content}
      {helpPopup}
    </>
  );
}
