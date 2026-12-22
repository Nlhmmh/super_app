import IconButton from "@/components/IconButton";
import { TextType, ThemedText } from "@/components/ThemedText";
import { useTheme } from "@/theme/ThemeContext";
import { motion } from "@/theme/motion";
import type { DownloadedMediaStats } from "@/utils/media-tools/dashboardStats";
import { memo } from "react";
import { useTranslation } from "react-i18next";
import { View } from "react-native";
import Animated, { FadeIn } from "react-native-reanimated";
import { formatBytes } from "../mediaShared";
import { useDownloadsMotion } from "./shared";

/**
 * Compact contrasting summary of downloaded media. Shows the real total and
 * file count only; there is no capacity bar because device capacity for this
 * folder is not known. A total with any unknown file size is withheld.
 */
function DownloadsStorageCard({
  stats,
  onNewDownload,
}: {
  stats: DownloadedMediaStats;
  onNewDownload: () => void;
}) {
  const { t } = useTranslation();
  const { theme } = useTheme();
  const { enabled } = useDownloadsMotion();
  const sizeLabel =
    stats.totalBytes !== null
      ? formatBytes(stats.totalBytes)
      : t("mediaTools.sizeUnavailable");
  const countLabel = t("mediaTools.downloadsUi.downloadedFiles", {
    count: stats.fileCount,
  });
  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: 12,
        borderRadius: 20,
        paddingVertical: 12,
        paddingLeft: 16,
        paddingRight: 12,
        backgroundColor: theme.miniPlayerBackground,
      }}
    >
      <View
        accessible
        accessibilityLabel={`${t("mediaTools.downloadsUi.storage")}: ${sizeLabel}, ${countLabel}`}
        style={{ flex: 1, minWidth: 0 }}
      >
        <ThemedText
          type={TextType.XSM}
          style={{
            color: theme.miniPlayerSecondaryText,
            textTransform: "uppercase",
            letterSpacing: 0.6,
            lineHeight: 16,
          }}
        >
          {t("mediaTools.downloadsUi.storage")}
        </ThemedText>
        <Animated.View
          key={sizeLabel}
          entering={enabled ? FadeIn.duration(motion.duration.normal) : undefined}
        >
          <ThemedText
            type={TextType.XL}
            bold
            numberOfLines={1}
            style={{
              color: theme.miniPlayerForeground,
              lineHeight: 28,
              fontVariant: ["tabular-nums"],
            }}
          >
            {sizeLabel}
          </ThemedText>
        </Animated.View>
        <ThemedText
          type={TextType.SM}
          numberOfLines={1}
          style={{ color: theme.miniPlayerSecondaryText, lineHeight: 18 }}
        >
          {countLabel}
        </ThemedText>
      </View>
      <IconButton
        onIcon="add"
        offIcon="add"
        size={24}
        touchTargetSize={48}
        accessibilityLabel={t("mediaTools.newDownload")}
        onPress={onNewDownload}
        animatePress
        hapticFeedback="light"
        showShadow={false}
        color={theme.miniPlayerOnAccent}
        style={{
          width: 48,
          height: 48,
          borderRadius: 24,
          backgroundColor: theme.miniPlayerAccent,
        }}
      />
    </View>
  );
}

export default memo(DownloadsStorageCard);
