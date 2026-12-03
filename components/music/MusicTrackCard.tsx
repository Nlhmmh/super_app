import MarqueeText from "@/components/MarqueeText";
import { TextType, ThemedText } from "@/components/ThemedText";
import { ThemedView } from "@/components/ThemedView";
import type { AudioTrack } from "@/contexts";
import { useTheme } from "@/theme/ThemeContext";
import { formatMillisecondsToTime } from "@/utils/utils";
import { Ionicons } from "@expo/vector-icons";
import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import TouchableOpacity from "@/components/PressedButton";
import { ActivityIndicator } from "react-native";
import { formatMusicTrackTitle } from "./musicLibraryUtils";
import MusicTrackArtwork from "./MusicTrackArtwork";

type MusicTrackCardProps = {
  track: AudioTrack;
  layout: "grid" | "list";
  isCurrent: boolean;
  isPlaying: boolean;
  isLoading: boolean;
  isFavorite: boolean;
  favoritesLoaded: boolean;
  onPress: () => void;
  onToggleFavorite: () => void;
  onMoreActions: () => void;
};

const MusicTrackCard = ({
  track,
  layout,
  isCurrent,
  isPlaying,
  isLoading,
  isFavorite,
  favoritesLoaded,
  onPress,
  onToggleFavorite,
  onMoreActions,
}: MusicTrackCardProps) => {
  const { t } = useTranslation();
  const { theme } = useTheme();
  const playRequestActiveRef = useRef(false);
  const [pressedLoading, setPressedLoading] = useState(false);
  const showLoading = isLoading || pressedLoading;
  const isHighlighted = isCurrent && (isPlaying || isLoading);
  const displayTitle = formatMusicTrackTitle(track.title);
  const artistName = !track.artist ? t("music.unknown-artist") : track.artist;

  const handlePress = async () => {
    if (isCurrent && isPlaying) {
      await onPress();
      return;
    }

    playRequestActiveRef.current = true;
    setPressedLoading(true);
    try {
      await new Promise<void>((resolve) =>
        requestAnimationFrame(() => resolve()),
      );
      await onPress();
    } finally {
      playRequestActiveRef.current = false;
      setPressedLoading(false);
    }
  };

  return (
    <ThemedView
      style={[
        {
          width: layout === "grid" ? "48%" : "100%",
          borderWidth: 0,
          borderRadius: 14,
          borderColor: "transparent",
          backgroundColor: isHighlighted
            ? theme.primaryContainer
            : "transparent",
          paddingHorizontal: layout === "grid" ? 6 : 4,
          paddingVertical: layout === "grid" ? 6 : 8,
          flexDirection: layout === "grid" ? "column" : "row",
          gap: 8,
          alignItems: layout === "grid" ? "stretch" : "center",
        },
      ]}
    >
      <TouchableOpacity
        accessibilityRole="button"
        accessibilityState={{ selected: isCurrent, busy: showLoading }}
        onPressIn={() => {
          if (!isCurrent || !isPlaying) setPressedLoading(true);
        }}
        onPressOut={() => {
          requestAnimationFrame(() => {
            if (!playRequestActiveRef.current) setPressedLoading(false);
          });
        }}
        onPress={() => void handlePress()}
        activeOpacity={0.8}
        style={{
          flex: 1,
          minWidth: 0,
          flexDirection: layout === "grid" ? "column" : "row",
          gap: 8,
          alignItems: "center",
        }}
      >
        <MusicTrackArtwork
          uri={track.uri}
          artwork={track.artwork}
          size={layout === "grid" ? "100%" : 64}
          borderRadius={layout === "grid" ? 12 : 10}
          recyclingKey={track.uri}
          active={isCurrent && isPlaying}
        />
        <ThemedView
          style={{ flex: 1, width: layout === "grid" ? "100%" : undefined }}
        >
          {isCurrent && isPlaying ? (
            <MarqueeText
              text={displayTitle}
              resetKey={track.uri}
              containerStyle={{ width: "100%" }}
              style={{
                fontSize: 14,
                fontWeight: "700",
                lineHeight: 24,
                color: isHighlighted
                  ? theme.onPrimaryContainer
                  : theme.onBackground,
              }}
            />
          ) : (
            <ThemedText
              type={TextType.M}
              bold={isCurrent}
              oneLineMode
              style={{
                color: isHighlighted
                  ? theme.onPrimaryContainer
                  : theme.onBackground,
              }}
            >
              {displayTitle}
            </ThemedText>
          )}
          <ThemedText
            type={TextType.SM}
            oneLineMode
            style={{ color: isHighlighted ? theme.onPrimaryContainer : theme.textTint }}
          >
            {artistName}
            {typeof track.duration === "number" && track.duration > 0
              ? ` · ${formatMillisecondsToTime(
                  track.duration * 1000,
                  (unit, value) => t(`music.duration-${unit}`, { value }),
                )}`
              : ""}
          </ThemedText>
        </ThemedView>
      </TouchableOpacity>
      <ThemedView
        style={{
          flexDirection: "row",
          alignSelf: layout === "grid" ? "flex-end" : undefined,
          alignItems: "center",
          justifyContent: "center",
          gap: 0,
        }}
      >
        {showLoading ? (
          <ActivityIndicator size="small" color={theme.onPrimaryContainer} />
        ) : null}
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel={t(
            isFavorite ? "music.remove-favorite" : "music.add-favorite",
          )}
          accessibilityState={{
            selected: isFavorite,
            disabled: !favoritesLoaded,
          }}
          disabled={!favoritesLoaded}
          onPress={() => void onToggleFavorite()}
          hitSlop={8}
          style={{
            width: 44,
            height: 44,
            alignItems: "flex-end",
            justifyContent: "center",
            paddingRight: 4,
          }}
        >
          <Ionicons
            name={isFavorite ? "heart" : "heart-outline"}
            size={22}
            color={isFavorite ? theme.error : theme.onBackground}
          />
        </TouchableOpacity>
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel={t("music.track-actions")}
          onPress={onMoreActions}
          style={{
            width: 44,
            height: 44,
            alignItems: "flex-start",
            justifyContent: "center",
            paddingLeft: 4,
          }}
        >
          <Ionicons
            name="ellipsis-vertical"
            size={20}
            color={theme.onBackground}
          />
        </TouchableOpacity>
      </ThemedView>
    </ThemedView>
  );
};

export default MusicTrackCard;
