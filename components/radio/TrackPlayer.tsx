import { useAudioPlayer } from "@/contexts";
import { useTheme } from "@/theme/ThemeContext";
import { useCommonStyles } from "@/utils/useCommonStyles";
import { Ionicons } from "@expo/vector-icons";
import { Image } from "expo-image";
import { GlassView, isLiquidGlassAvailable } from "expo-glass-effect";
import { router } from "expo-router";
import { useState } from "react";
import TouchableOpacity from "@/components/PressedButton";
import { useInteractionPreferences } from "@/contexts/InteractionPreferencesContext";
import { motion, resolveMotionPreferences } from "@/theme/motion";
import { useWindowDimensions } from "react-native";
import Animated, {
  FadeIn,
  FadeOut,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import PlaybackIndicator from "@/components/animations/PlaybackIndicator";
import { useTranslation } from "react-i18next";
import { TextType, ThemedText } from "../ThemedText";
import { ThemedView } from "../ThemedView";
import IconButton from "../IconButton";
import MarqueeText from "../MarqueeText";

const TrackPlayer = ({ isHomeVisible = true }: { isHomeVisible?: boolean }) => {
  const { theme } = useTheme();
  const { t } = useTranslation();
  const commonStyles = useCommonStyles();
  const { isPlaying, isLoading, currentTrack, play, pause } = useAudioPlayer();
  const { reducedMotion, motionPreferences } = useInteractionPreferences();
  const motionSettings = resolveMotionPreferences(
    motionPreferences,
    reducedMotion,
  );
  const { width } = useWindowDimensions();
  const playerWidth = Math.min(Math.max(0, width - 32), 420);
  const [pressed, setPressed] = useState(false);
  const scale = useSharedValue(1);
  const translateY = useSharedValue(0);
  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: translateY.value }, { scale: scale.value }],
  }));
  const isRadioStation = Boolean(currentTrack?.station);
  const artwork = currentTrack?.artwork || currentTrack?.station?.favicon;
  const artworkTransitionDuration =
    motionSettings.transitionDuration > 0
      ? Math.min(
          motion.layout.artworkCrossfade,
          motionSettings.transitionDuration,
        )
      : 0;
  const subtitle =
    currentTrack?.station?.name ||
    currentTrack?.artist ||
    currentTrack?.album ||
    t("music.unknown-artist");

  const onPressPlayPause = async () => {
    if (!currentTrack) return;
    if (isPlaying) {
      await pause();
    } else {
      await play(currentTrack);
    }
  };

  const handlePressIn = () => {
    setPressed(true);
    if (!motionSettings.pressAnimations) return;
    const performanceMode = motionPreferences.mode === "performance";
    scale.value = withTiming(performanceMode ? 0.99 : motion.scale.pressed, {
      duration: performanceMode
        ? motionSettings.transitionDuration
        : motion.duration.press,
    });
    translateY.value = withTiming(
      performanceMode ? 0 : motion.translation.pressedY,
      {
        duration: performanceMode
          ? motionSettings.transitionDuration
          : motion.duration.press,
      },
    );
  };

  const handlePressOut = () => {
    setPressed(false);
    scale.value = !motionSettings.pressAnimations
      ? 1
      : withSpring(1, motion.spring.responsive);
    translateY.value = !motionSettings.pressAnimations
      ? 0
      : withSpring(0, motion.spring.responsive);
  };

  return (
    <Animated.View style={[{ width: playerWidth }, animatedStyle]}>
      <GlassView
        tintColor={isLiquidGlassAvailable() ? undefined : theme.background}
        style={{
          width: "100%",
          flexDirection: "row",
          alignItems: "center",
          gap: 12,
          padding: 12,
          borderRadius: 24,
          borderWidth: 1,
          borderColor: theme.outlineVariant,
          backgroundColor: theme.secondaryContainer,
          ...(!pressed ? commonStyles.lightShadow : undefined),
        }}
      >
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel={`${currentTrack?.title ?? t("music.now-playing")}, ${subtitle}`}
          hapticFeedback="light"
          pressCooldownMs={400}
          showShadow={false}
          activeOpacity={1}
          onPress={() =>
            isRadioStation
              ? router.push("/radio/stations")
              : router.push("/music")
          }
          onPressIn={handlePressIn}
          onPressOut={handlePressOut}
          style={{
            flex: 1,
            minHeight: 44,
            minWidth: 0,
            flexDirection: "row",
            alignItems: "center",
            gap: 12,
            borderRadius: 16,
            backgroundColor: "transparent",
          }}
        >
          <Animated.View
            key={currentTrack?.uri ?? "current-artwork"}
            entering={
              artworkTransitionDuration
                ? FadeIn.duration(artworkTransitionDuration)
                : undefined
            }
            exiting={
              artworkTransitionDuration
                ? FadeOut.duration(artworkTransitionDuration)
                : undefined
            }
            style={{
              width: 58,
              height: 58,
              overflow: "hidden",
              borderRadius: 16,
              backgroundColor: theme.primaryContainer,
            }}
          >
            {artwork ? (
              <Image
                source={{ uri: artwork }}
                style={{ width: "100%", height: "100%" }}
                contentFit="cover"
                cachePolicy="memory-disk"
                recyclingKey={currentTrack?.uri}
              />
            ) : (
              <ThemedView
                style={{
                  width: "100%",
                  height: "100%",
                  alignItems: "center",
                  justifyContent: "center",
                  backgroundColor: theme.primaryContainer,
                }}
              >
                <Ionicons
                  name={isRadioStation ? "radio" : "musical-notes"}
                  size={26}
                  color={theme.onPrimaryContainer}
                />
              </ThemedView>
            )}
          </Animated.View>
          <ThemedView style={{ flex: 1, minWidth: 0, gap: 2 }}>
            <ThemedView
              style={{
                flexDirection: "row",
                alignItems: "center",
                gap: 5,
                backgroundColor: "transparent",
              }}
            >
              <Ionicons
                name={isRadioStation ? "radio" : "musical-note"}
                size={14}
                color={theme.primary}
              />
              <ThemedText
                type={TextType.SM}
                bold
                style={{ color: theme.primary }}
              >
                {t("music.now-playing")}
              </ThemedText>
              {isPlaying && motionSettings.playbackIndicator && (
                <PlaybackIndicator
                  playing={isPlaying}
                  visible={isHomeVisible}
                  enabled={motionSettings.playbackIndicator}
                  color={theme.primary}
                />
              )}
            </ThemedView>
            <Animated.View
              key={currentTrack?.uri ?? "current-metadata"}
              entering={
                artworkTransitionDuration
                  ? FadeIn.duration(artworkTransitionDuration)
                  : undefined
              }
              exiting={
                artworkTransitionDuration
                  ? FadeOut.duration(artworkTransitionDuration)
                  : undefined
              }
              style={{ minWidth: 0, gap: 2 }}
            >
              <MarqueeText
                text={currentTrack?.title ?? ""}
                resetKey={currentTrack?.uri}
                active={isPlaying}
                containerStyle={{ width: "100%" }}
                style={{
                  fontSize: 15,
                  fontWeight: "700",
                  lineHeight: 22,
                  color: theme.onSecondaryContainer,
                }}
              />
              <ThemedText
                type={TextType.SM}
                oneLineMode
                style={{ color: theme.textTint }}
              >
                {subtitle}
              </ThemedText>
            </Animated.View>
          </ThemedView>
        </TouchableOpacity>
        <IconButton
          isOn={isPlaying}
          onIcon="pause-circle"
          offIcon="play-circle"
          size={48}
          color={theme.primary}
          loading={isLoading}
          onPress={() => onPressPlayPause()}
          accessibilityRole="button"
          accessibilityLabel={isPlaying ? t("music.pause") : t("music.play")}
          hapticFeedback="light"
          animateIcon={motionSettings.pressAnimations}
          showShadow={false}
          onPressIn={handlePressIn}
          onPressOut={handlePressOut}
          pressedBackgroundColor={theme.primaryContainer}
          style={{
            width: 48,
            height: 48,
            borderRadius: 24,
            backgroundColor: theme.primaryContainer,
          }}
        />
      </GlassView>
    </Animated.View>
  );
};

export default TrackPlayer;
