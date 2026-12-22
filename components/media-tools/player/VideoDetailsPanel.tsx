import TouchableOpacity from "@/components/PressedButton";
import { TextType, ThemedText } from "@/components/ThemedText";
import type { MediaDownload } from "@/services/media-tools/mediaDatabase";
import { cinemaColors as C } from "@/theme/cinemaTokens";
import {
  getFileExtension,
  getKnownFileSize,
} from "@/utils/media-tools/downloadsView";
import {
  formatPlaybackTime,
  getVideoDisplayTitle,
} from "@/utils/media-tools/videoPlayback";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { memo } from "react";
import { useTranslation } from "react-i18next";
import { ScrollView, View } from "react-native";
import { formatBytes } from "../mediaShared";
import type { CinemaIconName } from "./cinemaUi";

const MORE_VIDEOS_LIMIT = 6;

function MetaChip({ label }: { label: string }) {
  return (
    <View
      style={{
        paddingHorizontal: 8,
        paddingVertical: 3,
        borderRadius: 6,
        backgroundColor: C.elevated,
      }}
    >
      <ThemedText
        type={TextType.XSM}
        bold
        style={{ color: C.text, letterSpacing: 0.4 }}
      >
        {label}
      </ThemedText>
    </View>
  );
}

function QuickAction({
  icon,
  label,
  onPress,
  selected,
}: {
  icon: CinemaIconName;
  label: string;
  onPress: () => void;
  selected?: boolean;
}) {
  return (
    <TouchableOpacity
      accessibilityRole={selected === undefined ? "button" : "togglebutton"}
      accessibilityLabel={label}
      accessibilityState={{ selected }}
      onPress={onPress}
      animatePress
      hapticFeedback="selection"
      showShadow={false}
      pressedBackgroundColor={C.pressed}
      style={{
        flex: 1,
        minWidth: 64,
        minHeight: 64,
        paddingVertical: 8,
        paddingHorizontal: 2,
        borderRadius: 16,
        alignItems: "center",
        justifyContent: "center",
        gap: 6,
        backgroundColor: "transparent",
      }}
    >
      <View
        style={{
          width: 40,
          height: 40,
          borderRadius: 20,
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: selected ? "rgba(228,204,118,0.18)" : C.elevated,
        }}
      >
        <MaterialCommunityIcons
          name={icon}
          size={21}
          color={selected ? C.accent : C.text}
        />
      </View>
      <ThemedText
        type={TextType.XSM}
        style={{
          color: selected ? C.accent : C.textSecondary,
          textAlign: "center",
        }}
      >
        {label}
      </ThemedText>
    </TouchableOpacity>
  );
}

const MoreVideoRow = memo(function MoreVideoRow({
  item,
  onPress,
}: {
  item: MediaDownload;
  onPress: (item: MediaDownload) => void;
}) {
  const { t } = useTranslation();
  const title = getVideoDisplayTitle(item.filename);
  const size = getKnownFileSize(item);
  const meta = [
    getFileExtension(item.filename),
    size !== null ? formatBytes(size) : null,
    item.lastPosition && item.lastPosition >= 3
      ? t("mediaTools.videoPlayer.resumeFrom", {
          time: formatPlaybackTime(item.lastPosition),
        })
      : null,
  ]
    .filter(Boolean)
    .join(" · ");
  return (
    <TouchableOpacity
      accessibilityRole="button"
      accessibilityLabel={t("mediaTools.videoPlayer.playVideo", { title })}
      accessibilityHint={meta}
      onPress={() => onPress(item)}
      animatePress
      hapticFeedback="selection"
      showShadow={false}
      pressedBackgroundColor={C.pressed}
      style={{
        minHeight: 64,
        flexDirection: "row",
        alignItems: "center",
        gap: 12,
        paddingVertical: 8,
        paddingHorizontal: 8,
        borderRadius: 14,
        backgroundColor: "transparent",
      }}
    >
      <View
        style={{
          width: 80,
          height: 48,
          borderRadius: 10,
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: C.elevated,
        }}
      >
        <MaterialCommunityIcons name="play-circle-outline" size={24} color={C.accent} />
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <ThemedText type={TextType.SM} numberOfLines={2} style={{ color: C.text }}>
          {title}
        </ThemedText>
        {meta ? (
          <ThemedText
            type={TextType.XSM}
            numberOfLines={1}
            style={{ color: C.textSecondary }}
          >
            {meta}
          </ThemedText>
        ) : null}
      </View>
    </TouchableOpacity>
  );
});

/** Portrait content below the video. */
function VideoDetailsPanel({
  item,
  resolution,
  duration,
  repeat,
  pipSupported,
  moreVideos,
  onRestart,
  onToggleRepeat,
  onPictureInPicture,
  onShare,
  onMore,
  onSelectVideo,
  onViewAll,
}: {
  item: MediaDownload;
  resolution: string | null;
  duration: number;
  repeat: boolean;
  pipSupported: boolean;
  moreVideos: readonly MediaDownload[];
  onRestart: () => void;
  onToggleRepeat: () => void;
  onPictureInPicture: () => void;
  onShare: () => void;
  onMore: () => void;
  onSelectVideo: (item: MediaDownload) => void;
  onViewAll: () => void;
}) {
  const { t } = useTranslation();
  const extension = getFileExtension(item.filename);
  const size = getKnownFileSize(item);
  const facts = [
    size !== null ? formatBytes(size) : null,
    duration > 0 ? formatPlaybackTime(duration) : null,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: C.background }}
      contentContainerStyle={{ paddingBottom: 32 }}
    >
      <View style={{ paddingHorizontal: 16, paddingTop: 16, gap: 8 }}>
        <ThemedText
          type={TextType.L}
          bold
          numberOfLines={3}
          accessibilityRole="header"
          style={{ color: C.text }}
        >
          {getVideoDisplayTitle(item.filename)}
        </ThemedText>
        <View
          style={{
            flexDirection: "row",
            flexWrap: "wrap",
            alignItems: "center",
            gap: 6,
          }}
        >
          {resolution ? <MetaChip label={resolution} /> : null}
          {extension ? <MetaChip label={extension} /> : null}
          {facts ? (
            <ThemedText type={TextType.SM} style={{ color: C.textSecondary }}>
              {facts}
            </ThemedText>
          ) : null}
        </View>
      </View>

      <View
        style={{
          flexDirection: "row",
          paddingHorizontal: 8,
          paddingTop: 12,
          paddingBottom: 8,
        }}
      >
        <QuickAction
          icon="restart"
          label={t("mediaTools.videoPlayer.restart")}
          onPress={onRestart}
        />
        <QuickAction
          icon={repeat ? "repeat-once" : "repeat"}
          label={t("mediaTools.videoPlayer.loop")}
          selected={repeat}
          onPress={onToggleRepeat}
        />
        {pipSupported ? (
          <QuickAction
            icon="picture-in-picture-bottom-right"
            label={t("mediaTools.videoPlayer.miniPlayer")}
            onPress={onPictureInPicture}
          />
        ) : null}
        <QuickAction
          icon="share-variant-outline"
          label={t("mediaTools.videoPlayer.share")}
          onPress={onShare}
        />
        <QuickAction
          icon="dots-horizontal"
          label={t("mediaTools.videoPlayer.more")}
          onPress={onMore}
        />
      </View>

      {moreVideos.length > 0 ? (
        <View style={{ paddingTop: 8 }}>
          <View
            style={{
              height: 1,
              backgroundColor: C.divider,
              marginHorizontal: 16,
              marginBottom: 8,
            }}
          />
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              paddingLeft: 16,
              paddingRight: 4,
            }}
          >
            <ThemedText
              type={TextType.M}
              bold
              accessibilityRole="header"
              style={{ flex: 1, color: C.text }}
            >
              {t("mediaTools.videoPlayer.moreVideos")}
            </ThemedText>
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel={t("mediaTools.videoPlayer.viewAllVideos")}
              onPress={onViewAll}
              animatePress
              hapticFeedback="selection"
              showShadow={false}
              pressedBackgroundColor={C.pressed}
              style={{
                minHeight: 44,
                paddingHorizontal: 12,
                borderRadius: 22,
                justifyContent: "center",
                backgroundColor: "transparent",
              }}
            >
              <ThemedText type={TextType.SM} bold style={{ color: C.accent }}>
                {t("mediaTools.videoPlayer.viewAll")}
              </ThemedText>
            </TouchableOpacity>
          </View>
          <View style={{ paddingHorizontal: 8 }}>
            {moreVideos.slice(0, MORE_VIDEOS_LIMIT).map((video) => (
              <MoreVideoRow key={video.id} item={video} onPress={onSelectVideo} />
            ))}
          </View>
        </View>
      ) : null}
    </ScrollView>
  );
}

export default memo(VideoDetailsPanel);
