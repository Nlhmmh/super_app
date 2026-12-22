import { TextType, ThemedText } from "@/components/ThemedText";
import { cinemaColors as C, cinemaGradients } from "@/theme/cinemaTokens";
import { motion } from "@/theme/motion";
import {
  SEEK_STEP_SECONDS,
  type PlaybackRate,
  type VideoAspectMode,
} from "@/utils/media-tools/videoPlayback";
import type { VideoPlayer } from "expo-video";
import { memo, useEffect, useMemo } from "react";
import { useTranslation } from "react-i18next";
import { ActivityIndicator, View } from "react-native";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { useDownloadsMotion } from "../downloads/shared";
import { CinemaIconButton } from "./cinemaUi";
import VideoProgressBar, { type SeekHint } from "./VideoProgressBar";

const FILL = { position: "absolute", top: 0, right: 0, bottom: 0, left: 0 } as const;

export type VideoControlsProps = {
  visible: boolean;
  title: string;
  fullscreen: boolean;
  isPlaying: boolean;
  isBuffering: boolean;
  player: VideoPlayer;
  duration: number;
  seekHint: SeekHint | null;
  rate: PlaybackRate;
  showRemaining: boolean;
  aspect: VideoAspectMode;
  subtitlesAvailable: boolean;
  subtitlesOn: boolean;
  pipSupported: boolean;
  /** Horizontal safe-area insets (cutouts) in full screen. */
  sideInsets: { left: number; right: number };
  onTogglePlay: () => void;
  onSeekBy: (deltaSeconds: number) => void;
  onScrubStart: () => void;
  onScrubEnd: (seconds: number) => void;
  onToggleRemaining: () => void;
  onOpenSettings: () => void;
  onToggleSubtitles: () => void;
  onToggleAspect: () => void;
  onToggleFullscreen: () => void;
  onPictureInPicture: () => void;
  onLock: () => void;
  /** Any control interaction (restarts the auto-hide timer). */
  onInteract: () => void;
};

function VideoControlsOverlay({
  visible,
  title,
  fullscreen,
  isPlaying,
  isBuffering,
  player,
  duration,
  seekHint,
  rate,
  showRemaining,
  aspect,
  subtitlesAvailable,
  subtitlesOn,
  pipSupported,
  sideInsets,
  onTogglePlay,
  onSeekBy,
  onScrubStart,
  onScrubEnd,
  onToggleRemaining,
  onOpenSettings,
  onToggleSubtitles,
  onToggleAspect,
  onToggleFullscreen,
  onPictureInPicture,
  onLock,
  onInteract,
}: VideoControlsProps) {
  const { t } = useTranslation();
  const { enabled } = useDownloadsMotion();
  const opacity = useSharedValue(visible ? 1 : 0);
  useEffect(() => {
    opacity.value = enabled
      ? withTiming(visible ? 1 : 0, { duration: motion.duration.fast })
      : visible
        ? 1
        : 0;
  }, [enabled, opacity, visible]);
  const fadeStyle = useAnimatedStyle(() => ({ opacity: opacity.value }));

  // Stable toolbar element so time updates inside the progress bar do not
  // re-render these buttons.
  const toolbar = useMemo(() => {
    const run = (action: () => void) => () => {
      onInteract();
      action();
    };
    return (
      <>
        <CinemaIconButton
          icon="play-speed"
          label={t("mediaTools.videoPlayer.speedValue", { rate })}
          onPress={run(onOpenSettings)}
          size={22}
          color={rate === 1 ? C.text : C.accent}
        />
        {subtitlesAvailable ? (
          <CinemaIconButton
            icon={subtitlesOn ? "subtitles" : "subtitles-outline"}
            label={t("mediaTools.videoPlayer.subtitles")}
            selected={subtitlesOn}
            onPress={run(onToggleSubtitles)}
            size={22}
          />
        ) : null}
        <CinemaIconButton
          icon="cog-outline"
          label={t("mediaTools.videoPlayer.playbackSettings")}
          onPress={run(onOpenSettings)}
          size={22}
        />
        {pipSupported ? (
          <CinemaIconButton
            icon="picture-in-picture-bottom-right"
            label={t("mediaTools.videoPlayer.pictureInPicture")}
            onPress={run(onPictureInPicture)}
            size={22}
          />
        ) : null}
        {fullscreen ? (
          <CinemaIconButton
            icon={aspect === "fill" ? "fit-to-screen-outline" : "aspect-ratio"}
            label={
              aspect === "fill"
                ? t("mediaTools.videoPlayer.aspectFitAction")
                : t("mediaTools.videoPlayer.aspectFillAction")
            }
            onPress={run(onToggleAspect)}
            size={22}
          />
        ) : null}
        <CinemaIconButton
          icon={fullscreen ? "fullscreen-exit" : "fullscreen"}
          label={
            fullscreen
              ? t("mediaTools.videoPlayer.exitFullscreen")
              : t("mediaTools.videoPlayer.enterFullscreen")
          }
          onPress={run(onToggleFullscreen)}
          size={26}
        />
      </>
    );
  }, [
    aspect,
    fullscreen,
    onInteract,
    onOpenSettings,
    onPictureInPicture,
    onToggleAspect,
    onToggleFullscreen,
    onToggleSubtitles,
    pipSupported,
    rate,
    subtitlesAvailable,
    subtitlesOn,
    t,
  ]);

  const playIcon = isPlaying ? "pause" : "play";
  const playLabel = isPlaying ? t("mediaTools.pause") : t("mediaTools.play");
  const seekSize = fullscreen ? 56 : 48;
  const playSize = fullscreen ? 76 : 64;

  return (
    <Animated.View
      pointerEvents={visible ? "box-none" : "none"}
      accessibilityElementsHidden={!visible}
      importantForAccessibility={visible ? "auto" : "no-hide-descendants"}
      style={[FILL, fadeStyle]}
    >
      <View
        pointerEvents="none"
        style={[FILL, { backgroundColor: "rgba(0,0,0,0.18)" }]}
      />
      {fullscreen ? (
        <View
          pointerEvents="none"
          style={{
            position: "absolute",
            top: 0,
            left: 0,
            right: 0,
            height: 120,
            backgroundImage: cinemaGradients.top,
          }}
        />
      ) : null}
      <View
        pointerEvents="none"
        style={{
          position: "absolute",
          bottom: 0,
          left: 0,
          right: 0,
          height: fullscreen ? 150 : 110,
          backgroundImage: cinemaGradients.bottom,
        }}
      />

      {fullscreen ? (
        <View
          pointerEvents="box-none"
          style={{
            position: "absolute",
            top: 8,
            left: sideInsets.left + 8,
            right: sideInsets.right + 8,
            flexDirection: "row",
            alignItems: "center",
            gap: 4,
          }}
        >
          <CinemaIconButton
            icon="arrow-left"
            label={t("mediaTools.videoPlayer.exitFullscreen")}
            onPress={() => {
              onInteract();
              onToggleFullscreen();
            }}
          />
          <ThemedText
            type={TextType.M}
            bold
            numberOfLines={1}
            style={{ flex: 1, color: C.text }}
          >
            {title}
          </ThemedText>
          <CinemaIconButton
            icon="lock-outline"
            label={t("mediaTools.videoPlayer.lockScreen")}
            onPress={() => {
              onInteract();
              onLock();
            }}
          />
        </View>
      ) : null}

      <View
        pointerEvents="box-none"
        style={[
          FILL,
          {
            // Keep the centre row clear of the bottom toolbar.
            paddingBottom: fullscreen ? 0 : 60,
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "center",
            gap: fullscreen ? 48 : 28,
          },
        ]}
      >
        <CinemaIconButton
          icon="rewind-10"
          label={t("mediaTools.videoPlayer.seekBack", {
            seconds: SEEK_STEP_SECONDS,
          })}
          onPress={() => {
            onInteract();
            onSeekBy(-SEEK_STEP_SECONDS);
          }}
          size={fullscreen ? 32 : 28}
          target={seekSize}
          hapticFeedback="light"
          filled
        />
        <View
          style={{
            width: playSize,
            height: playSize,
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          {isBuffering ? (
            <ActivityIndicator
              size="large"
              color={C.text}
              accessibilityLabel={t("mediaTools.videoPlayer.loading")}
            />
          ) : (
            <CinemaIconButton
              icon={playIcon}
              label={playLabel}
              onPress={() => {
                onInteract();
                onTogglePlay();
              }}
              size={fullscreen ? 44 : 38}
              target={playSize}
              hapticFeedback="light"
              filled
            />
          )}
        </View>
        <CinemaIconButton
          icon="fast-forward-10"
          label={t("mediaTools.videoPlayer.seekForward", {
            seconds: SEEK_STEP_SECONDS,
          })}
          onPress={() => {
            onInteract();
            onSeekBy(SEEK_STEP_SECONDS);
          }}
          size={fullscreen ? 32 : 28}
          target={seekSize}
          hapticFeedback="light"
          filled
        />
      </View>

      <View
        pointerEvents="box-none"
        style={{
          position: "absolute",
          left: sideInsets.left + 12,
          right: sideInsets.right + 4,
          bottom: fullscreen ? 8 : 0,
        }}
      >
        <VideoProgressBar
          player={player}
          duration={duration}
          active={visible}
          showRemaining={showRemaining}
          seekHint={seekHint}
          trailing={toolbar}
          onToggleRemaining={() => {
            onInteract();
            onToggleRemaining();
          }}
          onScrubStart={() => {
            onInteract();
            onScrubStart();
          }}
          onScrubEnd={onScrubEnd}
          onSeekBy={(delta) => {
            onInteract();
            onSeekBy(delta);
          }}
        />
      </View>
    </Animated.View>
  );
}

export default memo(VideoControlsOverlay);
