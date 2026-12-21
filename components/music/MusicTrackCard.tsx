import { Ionicons } from "@expo/vector-icons";
import MarqueeText from "@/components/MarqueeText";
import { TextType, ThemedText } from "@/components/ThemedText";
import { ThemedView } from "@/components/ThemedView";
import IconButton from "@/components/IconButton";
import type { AudioTrack } from "@/contexts";
import { useTheme } from "@/theme/ThemeContext";
import { formatMillisecondsToClockTime } from "@/utils/utils";
import { memo, useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import TouchableOpacity from "@/components/PressedButton";
import { ActivityIndicator } from "react-native";
import { getMusicDisplayTitle } from "./musicLibraryUtils";
import MusicTrackArtwork from "./MusicTrackArtwork";
import AnimatedFavouriteIcon from "@/components/animations/AnimatedFavouriteIcon";
import PlaybackIndicator from "@/components/animations/PlaybackIndicator";
import { useInteractionPreferences } from "@/contexts/InteractionPreferencesContext";
import {
  motion,
  resolveMusicMotionPreferences,
} from "@/theme/motion";
import Animated, {
  FadeInDown,
  interpolateColor,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";

type MusicTrackCardProps = {
  track: AudioTrack;
  layout: "grid" | "list";
  isCurrent: boolean;
  isPlaying: boolean;
  isLoading: boolean;
  isFavorite: boolean;
  favoritesLoaded: boolean;
  isVisible: boolean;
  animateEntrance: boolean;
  entranceDelay: number;
  onPressTrack: (track: AudioTrack) => void;
  onToggleFavoriteTrack: (uri: string) => void;
  onMoreActions: (track: AudioTrack) => void;
  /**
   * Selection contexts (e.g. playlist add-songs picker): when defined, the
   * card acts as a selectable row — selected highlight + check badge, no
   * press-loading spinner, and the ⋯ menu can be hidden.
   */
  isSelected?: boolean;
  hideMoreActions?: boolean;
};

function MusicTrackCard(props: MusicTrackCardProps) {
  const {
    track,
    layout,
    isCurrent,
    isPlaying,
    isLoading,
    isFavorite,
    favoritesLoaded,
    isVisible,
    animateEntrance,
    entranceDelay,
    onPressTrack,
    onToggleFavoriteTrack,
    onMoreActions,
    isSelected,
    hideMoreActions = false,
  } = props;
  const selectionMode = isSelected !== undefined;
  const { t } = useTranslation();
  const { theme } = useTheme();
  const { motionPreferences, reducedMotion } = useInteractionPreferences();
  const motionSettings = resolveMusicMotionPreferences(
    motionPreferences,
    reducedMotion,
  );
  const playRequestActiveRef = useRef(false);
  const [pressedLoading, setPressedLoading] = useState(false);
  const showLoading = isLoading || pressedLoading;
  const isHighlighted =
    (isCurrent && (isPlaying || isLoading)) || isSelected === true;
  const highlightProgress = useSharedValue(isHighlighted ? 1 : 0);
  const cardAnimatedStyle = useAnimatedStyle(() => ({
    backgroundColor: interpolateColor(
      highlightProgress.value,
      [0, 1],
      [theme.secondaryContainer, theme.primaryContainer],
    ),
  }), [theme.primaryContainer, theme.secondaryContainer]);
  const onPress = useCallback(
    () => onPressTrack(track),
    [onPressTrack, track],
  );
  const onToggleFavorite = useCallback(
    () => onToggleFavoriteTrack(track.uri),
    [onToggleFavoriteTrack, track.uri],
  );
  const onOpenActions = useCallback(
    () => onMoreActions(track),
    [onMoreActions, track],
  );
  const displayTitle = getMusicDisplayTitle(
    track.title,
    track.metadataOverridden === true,
  );
  const durationLabel =
    typeof track.duration === "number" && track.duration > 0
      ? formatMillisecondsToClockTime(track.duration * 1000)
      : "";
  const artistName = !track.artist ? t("music.unknown-artist") : track.artist;

  useEffect(() => {
    highlightProgress.value = motionSettings.activeTrackTransitions
      ? withTiming(isHighlighted ? 1 : 0, {
          duration: motion.music.trackHighlightDuration,
        })
      : isHighlighted
        ? 1
        : 0;
  }, [highlightProgress, isHighlighted, motionSettings.activeTrackTransitions]);

  const handlePress = async () => {
    if (selectionMode) {
      onPress();
      return;
    }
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
    <Animated.View
      entering={
        animateEntrance && motionSettings.entranceAnimations
          ? FadeInDown.duration(motion.music.playlistTransitionDuration).delay(
              entranceDelay,
            )
          : undefined
      }
      style={[
        cardAnimatedStyle,
        {
          width: layout === "grid" ? "48%" : "100%",
          minWidth: 0,
          borderWidth: isSelected ? 1.5 : 0,
          borderRadius: 12,
          borderColor: theme.primary,
          paddingHorizontal: layout === "grid" ? 6 : 6,
          paddingVertical: layout === "grid" ? 6 : 4,
          flexDirection: layout === "grid" ? "column" : "row",
          gap: layout === "grid" ? 6 : 4,
          alignItems: layout === "grid" ? "stretch" : "center",
        },
      ]}
    >
      <TouchableOpacity
        accessibilityRole="button"
        accessibilityLabel={`${displayTitle}, ${artistName}`}
        accessibilityState={{
          selected: isCurrent || isSelected === true,
          busy: showLoading,
          checked: selectionMode ? isSelected === true : undefined,
        }}
        onPressIn={() => {
          if (!selectionMode && (!isCurrent || !isPlaying)) {
            setPressedLoading(true);
          }
        }}
        onPressOut={() => {
          requestAnimationFrame(() => {
            if (!playRequestActiveRef.current) setPressedLoading(false);
          });
        }}
        onPress={() => void handlePress()}
        animatePress
        hapticFeedback="light"
        showShadow={false}
        pressedBackgroundColor={theme.primaryContainer}
        activeOpacity={0.8}
        style={{
          flex: layout === "list" ? 1 : undefined,
          width: layout === "grid" ? "100%" : undefined,
          minHeight: 44,
          minWidth: 0,
          flexDirection: layout === "grid" ? "column" : "row",
          gap: layout === "grid" ? 8 : 6,
          alignItems: "center",
        }}
      >
        {layout === "grid" ? (
          <ThemedView style={{ width: "100%", aspectRatio: 1 }}>
            <MusicTrackArtwork
              uri={track.uri}
              artwork={track.artwork}
              size="100%"
              borderRadius={10}
              recyclingKey={track.uri}
              active={isCurrent && isPlaying}
            />
          </ThemedView>
        ) : (
          <MusicTrackArtwork
            uri={track.uri}
            artwork={track.artwork}
            size={52}
            borderRadius={8}
            recyclingKey={track.uri}
            active={isCurrent && isPlaying}
          />
        )}
        <ThemedView
          style={{
            flex: layout === "list" ? 1 : undefined,
            width: layout === "grid" ? "100%" : undefined,
            minWidth: 0,
          }}
        >
          <ThemedView
            style={{
              flexDirection: "row",
              alignItems: "center",
              gap: 6,
              backgroundColor: "transparent",
            }}
          >
            <ThemedView style={{ flex: 1, minWidth: 0, backgroundColor: "transparent" }}>
              {isCurrent && isPlaying ? (
                <MarqueeText
                  text={displayTitle}
                  resetKey={track.uri}
                  active={isVisible}
                  containerStyle={{ width: "100%" }}
                  style={{
                    fontSize: 14,
                    fontWeight: "700",
                    lineHeight: 24,
                    color: theme.onPrimaryContainer,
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
                      : isCurrent
                        ? theme.primary
                        : theme.onBackground,
                  }}
                >
                  {displayTitle}
                </ThemedText>
              )}
            </ThemedView>
            {isCurrent && isPlaying && (
              <PlaybackIndicator
                playing={isPlaying}
                visible={isVisible}
                enabled={motionSettings.playbackIndicator}
                color={theme.primary}
              />
            )}
          </ThemedView>
          <ThemedText
            type={TextType.XSM}
            oneLineMode
            style={{
              color: isHighlighted ? theme.onPrimaryContainer : theme.textTint,
              opacity: isHighlighted ? 0.85 : 1,
            }}
          >
            {artistName}
            {layout === "grid" && durationLabel ? ` · ${durationLabel}` : ""}
          </ThemedText>
        </ThemedView>
      </TouchableOpacity>
      {layout === "list" && durationLabel ? (
        <ThemedText
          type={TextType.XSM}
          style={{
            color: isHighlighted ? theme.onPrimaryContainer : theme.textTint,
            fontVariant: ["tabular-nums"],
            minWidth: 40,
            textAlign: "right",
          }}
        >
          {durationLabel}
        </ThemedText>
      ) : null}
      <ThemedView
        style={{
          flexDirection: "row",
          alignSelf: layout === "grid" ? "stretch" : undefined,
          alignItems: "center",
          justifyContent: layout === "grid" ? "flex-end" : "center",
          gap: 0,
        }}
      >
        {isSelected ? (
          <Ionicons
            name="checkmark-circle"
            size={22}
            color={theme.primary}
            accessibilityElementsHidden
          />
        ) : null}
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
          animatePress
          hapticFeedback="light"
          showShadow={false}
          pressedBackgroundColor={theme.primaryContainer}
          style={{
            width: 44,
            height: 44,
            borderRadius: 22,
            marginHorizontal: -5,
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <AnimatedFavouriteIcon
            favourite={isFavorite}
            size={22}
            color={isFavorite ? theme.error : theme.onBackground}
          />
        </TouchableOpacity>
        {!hideMoreActions && (
          <IconButton
            onIcon="ellipsis-vertical"
            offIcon="ellipsis-vertical"
            size={20}
            accessibilityLabel={t("music.track-actions")}
            onPress={onOpenActions}
            animatePress
            hapticFeedback="light"
            showShadow={false}
            pressedBackgroundColor={theme.primaryContainer}
            color={theme.onBackground}
            touchTargetSize={44}
            style={{ marginHorizontal: -5 }}
          />
        )}
      </ThemedView>
    </Animated.View>
  );
}

export default memo(MusicTrackCard);
