import { memo, useCallback, useEffect } from "react";
import { StyleSheet, View, type LayoutChangeEvent } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { Image } from "expo-image";
import { router } from "expo-router";
import { useTranslation } from "react-i18next";
import Animated, { FadeInDown, FadeOutDown } from "react-native-reanimated";
import PlaybackIndicator from "@/components/animations/PlaybackIndicator";
import IconButton from "@/components/IconButton";
import MarqueeText from "@/components/MarqueeText";
import MusicTrackArtwork from "@/components/music/MusicTrackArtwork";
import { MusicMiniProgress } from "@/components/music/MusicPlayerProgress";
import TouchableOpacity from "@/components/PressedButton";
import { TextType, ThemedText } from "@/components/ThemedText";
import { useAudioPlayer } from "@/contexts";
import { useTheme } from "@/theme/ThemeContext";
import { getMiniPlayerStatus } from "@/utils/home/homeSummaries";

const ARTWORK_SIZE = 46;

type Props = {
  /** Distance from the screen's bottom safe-area edge. */
  bottom: number;
  visible: boolean;
  transitionDuration: number;
  playbackIndicator: boolean;
  /** Reports the rendered height (0 when hidden) for scroll padding. */
  onHeightChange: (height: number) => void;
};

/**
 * Home mini-player on the shared charcoal mini-player surface. It is the only
 * part of Home subscribed to playback state; progress comes from the isolated
 * position context (music only — radio never shows duration or progress).
 * Uses the existing AudioPlayerContext player; hidden without a session.
 */
function HomeMiniPlayer({
  bottom,
  visible,
  transitionDuration,
  playbackIndicator,
  onHeightChange,
}: Props) {
  const { t } = useTranslation();
  const { theme } = useTheme();
  const { currentTrack, isPlaying, isLoading, duration, queue, play, pause, next } =
    useAudioPlayer();
  const handleLayout = useCallback(
    (event: LayoutChangeEvent) =>
      onHeightChange(Math.round(event.nativeEvent.layout.height)),
    [onHeightChange],
  );
  const hasTrack = currentTrack !== null;
  // A hidden player never lays out again, so report its absence explicitly.
  useEffect(() => {
    if (!hasTrack) onHeightChange(0);
  }, [hasTrack, onHeightChange]);

  if (!currentTrack) return null;
  const isRadio = Boolean(currentTrack.station);
  const status = getMiniPlayerStatus({ isRadio, isPlaying, isLoading });
  const statusLabel =
    status === "now-playing"
      ? t("music.now-playing")
      : status === "paused"
        ? t("music.mini-player-paused")
        : status === "live"
          ? t("home.miniPlayer.live")
          : t("home.miniPlayer.connecting");
  const title = currentTrack.title || currentTrack.filename || "";
  const subtitle =
    currentTrack.station?.name ||
    currentTrack.artist ||
    currentTrack.album ||
    t("music.unknown-artist");
  const radioArtwork = currentTrack.artwork || currentTrack.station?.favicon;
  const canSkip = !isRadio && queue.length > 1;

  const openPlayer = () =>
    isRadio
      ? router.push("/radio/stations")
      : router.push({ pathname: "/music", params: { player: "expanded" } });
  const togglePlayback = () => {
    void (isPlaying ? pause() : play(currentTrack));
  };

  return (
    <Animated.View
      onLayout={handleLayout}
      entering={
        transitionDuration > 0
          ? FadeInDown.duration(transitionDuration)
          : undefined
      }
      exiting={
        transitionDuration > 0
          ? FadeOutDown.duration(transitionDuration)
          : undefined
      }
      style={[styles.host, { bottom }]}
    >
      <View
        style={[
          styles.card,
          {
            backgroundColor: theme.miniPlayerBackground,
            shadowColor: theme.shadow,
          },
        ]}
      >
        <TouchableOpacity
          animatePress
          hapticFeedback="light"
          pressCooldownMs={400}
          showShadow={false}
          activeOpacity={0.9}
          accessibilityRole="button"
          accessibilityLabel={`${statusLabel}. ${title}, ${subtitle}`}
          accessibilityHint={
            isRadio ? t("home.miniPlayer.openRadio") : t("home.miniPlayer.openMusic")
          }
          onPress={openPlayer}
          style={styles.info}
        >
          {isRadio ? (
            <View
              style={[
                styles.artwork,
                { backgroundColor: theme.miniPlayerProgressTrack },
              ]}
            >
              {radioArtwork ? (
                <Image
                  source={{ uri: radioArtwork }}
                  style={StyleSheet.absoluteFill}
                  contentFit="cover"
                  cachePolicy="memory-disk"
                  recyclingKey={currentTrack.uri}
                />
              ) : (
                <Ionicons name="radio" size={22} color={theme.miniPlayerForeground} />
              )}
            </View>
          ) : (
            <MusicTrackArtwork
              uri={currentTrack.uri}
              artwork={currentTrack.artwork}
              size={ARTWORK_SIZE}
              borderRadius={12}
              active={isPlaying && visible}
              motionActive={false}
            />
          )}
          <View style={styles.copy}>
            <View style={styles.statusRow}>
              <ThemedText
                type={TextType.XSM}
                bold
                numberOfLines={1}
                style={[styles.status, { color: theme.miniPlayerAccent }]}
              >
                {statusLabel}
              </ThemedText>
              {isPlaying && playbackIndicator && (
                <PlaybackIndicator
                  playing={isPlaying}
                  visible={visible}
                  enabled={playbackIndicator}
                  color={theme.miniPlayerAccent}
                />
              )}
            </View>
            <MarqueeText
              text={title}
              resetKey={currentTrack.uri}
              active={isPlaying && visible}
              containerStyle={{ width: "100%" }}
              style={{
                fontSize: 15,
                fontWeight: "700",
                lineHeight: 20,
                color: theme.miniPlayerForeground,
              }}
            />
            <ThemedText
              type={TextType.XSM}
              numberOfLines={1}
              style={{ color: theme.miniPlayerSecondaryText }}
            >
              {subtitle}
            </ThemedText>
          </View>
        </TouchableOpacity>
        <IconButton
          isOn={isPlaying}
          onIcon="pause"
          offIcon="play"
          size={24}
          color={theme.miniPlayerOnAccent}
          loading={isLoading}
          onPress={togglePlayback}
          accessibilityLabel={isPlaying ? t("music.pause") : t("music.play")}
          accessibilityState={{ busy: isLoading }}
          hapticFeedback="light"
          showShadow={false}
          style={[styles.control, { backgroundColor: theme.miniPlayerAccent }]}
        />
        {canSkip && (
          <IconButton
            onIcon="play-skip-forward"
            offIcon="play-skip-forward"
            size={22}
            color={theme.miniPlayerForeground}
            onPress={() => void next()}
            accessibilityLabel={t("music.next")}
            hapticFeedback="light"
            showShadow={false}
            style={styles.control}
          />
        )}
        {!isRadio && (
          <MusicMiniProgress
            duration={duration}
            playing={isPlaying}
            color={theme.miniPlayerAccent}
            trackColor={theme.miniPlayerProgressTrack}
            trackId={currentTrack.uri}
            height={3}
            inset={14}
            bottom={6}
          />
        )}
      </View>
    </Animated.View>
  );
}

export default memo(HomeMiniPlayer);

const styles = StyleSheet.create({
  host: {
    position: "absolute",
    left: 16,
    right: 16,
    alignItems: "center",
  },
  card: {
    width: "100%",
    maxWidth: 480,
    minHeight: 68,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingLeft: 10,
    paddingRight: 10,
    paddingTop: 8,
    paddingBottom: 14,
    borderRadius: 20,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.18,
    shadowRadius: 10,
    elevation: 6,
  },
  info: {
    flex: 1,
    minWidth: 0,
    minHeight: 48,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: "transparent",
  },
  artwork: {
    width: ARTWORK_SIZE,
    height: ARTWORK_SIZE,
    borderRadius: 12,
    overflow: "hidden",
    alignItems: "center",
    justifyContent: "center",
  },
  copy: {
    flex: 1,
    minWidth: 0,
  },
  statusRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  status: {
    letterSpacing: 0.8,
    textTransform: "uppercase",
    flexShrink: 1,
  },
  control: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: "center",
    justifyContent: "center",
  },
});
