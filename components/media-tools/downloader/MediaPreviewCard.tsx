import TouchableOpacity from "@/components/PressedButton";
import { TextType, ThemedText } from "@/components/ThemedText";
import { motion } from "@/theme/motion";
import { useTheme } from "@/theme/ThemeContext";
import {
  formatMediaDuration,
  formatUploadDate,
} from "@/utils/media-tools/formatGroups";
import { Ionicons } from "@expo/vector-icons";
import { Image } from "expo-image";
import { memo, useState } from "react";
import { useTranslation } from "react-i18next";
import { View } from "react-native";
import Animated from "react-native-reanimated";
import { formatBytes } from "../mediaShared";
import { useDownloaderMotion } from "./useDownloaderMotion";

type Props = {
  thumbnailUrl?: string | null;
  title: string;
  creator?: string | null;
  uploadDate?: string | null;
  durationSeconds?: number | null;
  description?: string | null;
  /** Direct links only: server-reported type and size. */
  mimeType?: string | null;
  sizeBytes?: number | null;
};

const LONG_TITLE_LENGTH = 80;

/**
 * Compact analyzed-media preview: thumbnail (or media placeholder) with a
 * duration badge, title/creator/date lines, and collapsible details. Only
 * values actually returned by the analysis are rendered.
 */
function MediaPreviewCard({
  thumbnailUrl,
  title,
  creator,
  uploadDate,
  durationSeconds,
  description,
  mimeType,
  sizeBytes,
}: Props) {
  const { t, i18n } = useTranslation();
  const { theme } = useTheme();
  const { animate, fadeIn, fadeOut, layout } = useDownloaderMotion();
  const [open, setOpen] = useState(false);
  const isAudio = mimeType?.startsWith("audio/") ?? false;
  const duration = formatMediaDuration(durationSeconds ?? null);
  const metaLine = [
    creator ?? null,
    formatUploadDate(uploadDate ?? null, i18n.language),
    duration || null,
  ]
    .filter(Boolean)
    .join(" · ");
  const technicalLine = [
    mimeType ?? null,
    sizeBytes ? formatBytes(sizeBytes) : null,
  ]
    .filter(Boolean)
    .join(" · ");
  const expandable =
    Boolean(description) ||
    Boolean(technicalLine) ||
    title.length > LONG_TITLE_LENGTH;

  return (
    <Animated.View
      layout={layout}
      style={{
        borderRadius: 20,
        overflow: "hidden",
        backgroundColor: theme.surfaceVariant,
      }}
    >
      {thumbnailUrl ? (
        <View>
          <Image
            source={{ uri: thumbnailUrl }}
            accessibilityLabel={t("mediaTools.thumbnail")}
            contentFit="cover"
            transition={animate ? motion.music.artworkCrossfadeDuration : 0}
            style={{
              width: "100%",
              aspectRatio: 16 / 9,
              backgroundColor: theme.secondaryContainer,
            }}
          />
          {duration ? (
            <View
              style={{
                position: "absolute",
                right: 8,
                bottom: 8,
                paddingHorizontal: 6,
                paddingVertical: 2,
                borderRadius: 6,
                backgroundColor: theme.miniPlayerBackground,
              }}
            >
              <ThemedText
                type={TextType.SM}
                style={{
                  color: theme.miniPlayerForeground,
                  fontVariant: ["tabular-nums"],
                }}
              >
                {duration}
              </ThemedText>
            </View>
          ) : null}
        </View>
      ) : (
        <View
          style={{
            height: 96,
            alignItems: "center",
            justifyContent: "center",
            backgroundColor: theme.secondaryContainer,
          }}
        >
          <Ionicons
            name={isAudio ? "musical-notes" : "videocam"}
            size={34}
            color={theme.primary}
          />
          {duration ? (
            <ThemedText
              type={TextType.SM}
              style={{ color: theme.textTint, marginTop: 2 }}
            >
              {duration}
            </ThemedText>
          ) : null}
        </View>
      )}
      <View style={{ padding: 14, gap: 3 }}>
        <ThemedText
          bold
          numberOfLines={open ? undefined : 3}
          style={{ color: theme.onSurfaceVariant }}
        >
          {title}
        </ThemedText>
        {metaLine ? (
          <ThemedText type={TextType.SM} style={{ color: theme.textTint }}>
            {metaLine}
          </ThemedText>
        ) : null}
        {open ? (
          <Animated.View
            entering={fadeIn}
            exiting={fadeOut}
            style={{ gap: 6, marginTop: 6 }}
          >
            {technicalLine ? (
              <ThemedText type={TextType.SM} style={{ color: theme.textTint }}>
                {technicalLine}
              </ThemedText>
            ) : null}
            {description ? (
              <ThemedText
                type={TextType.SM}
                style={{ color: theme.onSurfaceVariant }}
              >
                {description}
              </ThemedText>
            ) : null}
          </Animated.View>
        ) : null}
        {expandable ? (
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel={t("mediaTools.details")}
            accessibilityState={{ expanded: open }}
            onPress={() => setOpen((value) => !value)}
            animatePress
            hapticFeedback="selection"
            showShadow={false}
            pressedBackgroundColor={theme.secondaryContainer}
            style={{
              alignSelf: "flex-end",
              flexDirection: "row",
              alignItems: "center",
              gap: 2,
              minHeight: 44,
              paddingHorizontal: 8,
              borderRadius: 10,
            }}
          >
            <ThemedText
              type={TextType.SM}
              bold
              style={{ color: theme.primary }}
            >
              {t("mediaTools.details")}
            </ThemedText>
            <Ionicons
              name={open ? "chevron-up" : "chevron-down"}
              size={14}
              color={theme.primary}
            />
          </TouchableOpacity>
        ) : null}
      </View>
    </Animated.View>
  );
}

export default memo(MediaPreviewCard);
