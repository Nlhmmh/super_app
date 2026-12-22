import IconButton from "@/components/IconButton";
import TouchableOpacity from "@/components/PressedButton";
import { TextType, ThemedText } from "@/components/ThemedText";
import type { MediaDownload } from "@/services/media-tools/mediaDatabase";
import { useTheme } from "@/theme/ThemeContext";
import { motion } from "@/theme/motion";
import { Ionicons } from "@expo/vector-icons";
import { memo } from "react";
import { useTranslation } from "react-i18next";
import { StyleSheet, View } from "react-native";
import Animated, { FadeOut, ZoomIn } from "react-native-reanimated";
import {
  formatMediaMeta,
  MediaThumbnail,
  useDownloadsMotion,
} from "./shared";

type ItemProps = {
  item: MediaDownload;
  selectionMode: boolean;
  selected: boolean;
  onPress: (item: MediaDownload) => void;
  onLongPress: (item: MediaDownload) => void;
  onPlay: (item: MediaDownload) => void;
  onMore: (item: MediaDownload) => void;
};

function SelectionMark({ selected }: { selected: boolean }) {
  const { theme } = useTheme();
  const { enabled } = useDownloadsMotion();
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{
        width: 26,
        height: 26,
        borderRadius: 13,
        borderWidth: selected ? 0 : 2,
        borderColor: theme.outline,
        backgroundColor: selected ? theme.primary : "transparent",
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      {selected ? (
        <Animated.View
          entering={
            enabled ? ZoomIn.duration(motion.duration.fast) : undefined
          }
        >
          <Ionicons name="checkmark" size={17} color={theme.onPrimary} />
        </Animated.View>
      ) : null}
    </View>
  );
}

function useItemAccessibility(item: MediaDownload, selectionMode: boolean) {
  const { t } = useTranslation();
  const meta = formatMediaMeta(item);
  const type =
    item.mediaType === "audio" ? t("mediaTools.audio") : t("mediaTools.video");
  return {
    label: [item.filename, type, meta].filter(Boolean).join(", "),
    hint: selectionMode
      ? t("mediaTools.downloadsUi.toggleSelectionHint")
      : t("mediaTools.downloadsUi.itemHint"),
  };
}

export const MediaListItem = memo(function MediaListItem({
  item,
  selectionMode,
  selected,
  onPress,
  onLongPress,
  onPlay,
  onMore,
}: ItemProps) {
  const { t } = useTranslation();
  const { theme } = useTheme();
  const { enabled } = useDownloadsMotion();
  const accessibility = useItemAccessibility(item, selectionMode);
  return (
    <Animated.View
      exiting={enabled ? FadeOut.duration(motion.duration.fast) : undefined}
      style={{
        borderBottomWidth: StyleSheet.hairlineWidth,
        borderBottomColor: theme.outlineVariant,
      }}
    >
      <TouchableOpacity
        accessibilityRole="button"
        accessibilityLabel={accessibility.label}
        accessibilityHint={accessibility.hint}
        accessibilityState={selectionMode ? { selected } : undefined}
        onPress={() => onPress(item)}
        onLongPress={() => onLongPress(item)}
        animatePress
        hapticFeedback={selectionMode ? "selection" : undefined}
        showShadow={false}
        pressedBackgroundColor={theme.secondaryContainer}
        style={{
          minHeight: 68,
          flexDirection: "row",
          alignItems: "center",
          gap: 12,
          paddingVertical: 8,
          paddingHorizontal: 4,
          borderRadius: 12,
          backgroundColor: selected ? theme.primaryContainer : "transparent",
        }}
      >
        {selectionMode ? <SelectionMark selected={selected} /> : null}
        <MediaThumbnail mediaType={item.mediaType} size={52} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <ThemedText
            type={TextType.M}
            numberOfLines={2}
            style={{ color: theme.onBackground, lineHeight: 20 }}
          >
            {item.filename}
          </ThemedText>
          <ThemedText
            type={TextType.XSM}
            numberOfLines={1}
            style={{ color: theme.textTint }}
          >
            {formatMediaMeta(item)}
          </ThemedText>
        </View>
        {selectionMode ? null : (
          <View style={{ flexDirection: "row", alignItems: "center" }}>
            <IconButton
              onIcon="play-circle"
              offIcon="play-circle"
              size={28}
              touchTargetSize={44}
              accessibilityLabel={t("mediaTools.downloadsUi.playItem", {
                name: item.filename,
              })}
              onPress={() => onPlay(item)}
              animatePress
              hapticFeedback="light"
              showShadow={false}
              color={theme.primary}
            />
            <IconButton
              onIcon="ellipsis-vertical"
              offIcon="ellipsis-vertical"
              size={18}
              touchTargetSize={44}
              accessibilityLabel={t("mediaTools.downloadsUi.moreActions", {
                name: item.filename,
              })}
              onPress={() => onMore(item)}
              animatePress
              hapticFeedback="selection"
              showShadow={false}
              color={theme.onSurfaceVariant}
            />
          </View>
        )}
      </TouchableOpacity>
    </Animated.View>
  );
});

export const MediaGridItem = memo(function MediaGridItem({
  item,
  selectionMode,
  selected,
  onPress,
  onLongPress,
  onPlay,
  onMore,
  width,
}: ItemProps & { width: number }) {
  const { t } = useTranslation();
  const { theme } = useTheme();
  const { enabled } = useDownloadsMotion();
  const accessibility = useItemAccessibility(item, selectionMode);
  return (
    <Animated.View
      exiting={enabled ? FadeOut.duration(motion.duration.fast) : undefined}
      style={{ width }}
    >
      <TouchableOpacity
        accessibilityRole="button"
        accessibilityLabel={accessibility.label}
        accessibilityHint={accessibility.hint}
        accessibilityState={selectionMode ? { selected } : undefined}
        onPress={() => onPress(item)}
        onLongPress={() => onLongPress(item)}
        animatePress
        hapticFeedback={selectionMode ? "selection" : undefined}
        showShadow={false}
        pressedBackgroundColor="transparent"
        style={{ gap: 6, backgroundColor: "transparent", borderRadius: 14 }}
      >
        <MediaThumbnail
          mediaType={item.mediaType}
          style={
            selected
              ? { borderWidth: 3, borderColor: theme.primary }
              : undefined
          }
        >
          {selectionMode ? (
            <View style={{ position: "absolute", top: 8, left: 8 }}>
              <SelectionMark selected={selected} />
            </View>
          ) : (
            <View style={{ position: "absolute", right: 4, bottom: 4 }}>
              <IconButton
                onIcon="play-circle"
                offIcon="play-circle"
                size={32}
                touchTargetSize={44}
                accessibilityLabel={t("mediaTools.downloadsUi.playItem", {
                  name: item.filename,
                })}
                onPress={() => onPlay(item)}
                animatePress
                hapticFeedback="light"
                showShadow={false}
                color={
                  item.mediaType === "audio"
                    ? theme.onTertiaryContainer
                    : theme.onPrimaryContainer
                }
              />
            </View>
          )}
        </MediaThumbnail>
        <View style={{ flexDirection: "row", alignItems: "flex-start" }}>
          <View style={{ flex: 1, minWidth: 0, paddingLeft: 2 }}>
            <ThemedText
              type={TextType.SM}
              bold
              numberOfLines={2}
              style={{ color: theme.onBackground, lineHeight: 17, minHeight: 34 }}
            >
              {item.filename}
            </ThemedText>
            <ThemedText
              type={TextType.XSM}
              numberOfLines={1}
              style={{ color: theme.textTint }}
            >
              {formatMediaMeta(item)}
            </ThemedText>
          </View>
          {selectionMode ? null : (
            <IconButton
              onIcon="ellipsis-vertical"
              offIcon="ellipsis-vertical"
              size={18}
              touchTargetSize={44}
              accessibilityLabel={t("mediaTools.downloadsUi.moreActions", {
                name: item.filename,
              })}
              onPress={() => onMore(item)}
              animatePress
              hapticFeedback="selection"
              showShadow={false}
              color={theme.onSurfaceVariant}
              style={{ marginRight: -10, marginTop: -6 }}
            />
          )}
        </View>
      </TouchableOpacity>
    </Animated.View>
  );
});
