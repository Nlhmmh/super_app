import { TextType,ThemedText } from "@/components/ThemedText";
import { ThemedView } from "@/components/ThemedView";
import { getMusicProgressDuration, getMusicProgressRatio } from "@/components/music/musicMotionUtils";
import { useAudioPosition } from "@/contexts/AudioPlayerContext";
import { useInteractionPreferences } from "@/contexts/InteractionPreferencesContext";
import { useTheme } from "@/theme/ThemeContext";
import { motion,resolveMusicMotionPreferences } from "@/theme/motion";
import { formatMillisecondsToClockTime } from "@/utils/utils";
import Slider from "@react-native-community/slider";
import { memo,useEffect,useRef,useState } from "react";
import { useTranslation } from "react-i18next";
import { View } from "react-native";
import Animated,{
Easing,
useAnimatedStyle,
useSharedValue,
withTiming,
} from "react-native-reanimated";

export const MusicProgressBar = memo(function MusicProgressBar({
  duration,
  trackId,
  onSeek,
}: {
  duration: number;
  trackId: string;
  onSeek: (position: number) => void;
}) {
  const position = useAudioPosition();
  const { theme } = useTheme();
  const { t } = useTranslation();
  const { motionPreferences, reducedMotion } = useInteractionPreferences();
  const sliderMotion = resolveMusicMotionPreferences(
    motionPreferences,
    reducedMotion,
  );
  const [seeking, setSeeking] = useState(false);
  const [previewPosition, setPreviewPosition] = useState(position);
  const thumbScale = useSharedValue(1);
  const thumbStyle = useAnimatedStyle(() => ({
    transform: [{ scale: thumbScale.value }],
  }));

  useEffect(() => {
    setSeeking(false);
    setPreviewPosition(0);
    thumbScale.value = 1;
  }, [thumbScale, trackId]);

  return (
    <ThemedView style={{ width: "100%", gap: 2 }}>
      <ThemedView style={{ width: "100%", position: "relative" }}>
        {seeking && (
          <Animated.View
            style={[
              {
                position: "absolute",
                top: -20,
                alignSelf: "center",
                paddingHorizontal: 8,
                paddingVertical: 3,
                borderRadius: 10,
                backgroundColor: theme.primaryContainer,
              },
              thumbStyle,
            ]}
          >
            <ThemedText
              type={TextType.XSM}
              style={{ color: theme.onPrimaryContainer }}
            >
              {formatMillisecondsToClockTime(previewPosition)}
            </ThemedText>
          </Animated.View>
        )}
        <Slider
          minimumValue={0}
          maximumValue={duration || 1}
          value={Math.min(
            seeking ? previewPosition : position,
            duration || position,
          )}
          disabled={!duration}
          onSlidingStart={() => {
            setPreviewPosition(position);
            setSeeking(true);
            thumbScale.value = withTiming(1.3, {
              duration: motion.music.sliderTooltipDuration,
            });
          }}
          onValueChange={setPreviewPosition}
          onSlidingComplete={(value) => {
            onSeek(value);
            setSeeking(false);
            thumbScale.value = sliderMotion.enabled
              ? withTiming(1, { duration: motion.music.sliderTooltipDuration })
              : 1;
          }}
          minimumTrackTintColor={theme.primary}
          maximumTrackTintColor={theme.outline}
          thumbTintColor={theme.primary}
          accessibilityLabel={t("music.playback-progress")}
        />
      </ThemedView>
      <ThemedView
        style={{
          width: "100%",
          flexDirection: "row",
          justifyContent: "space-between",
        }}
      >
        <ThemedText
          type={TextType.SM}
          style={{ color: theme.onSecondaryContainer }}
        >
          {formatMillisecondsToClockTime(seeking ? previewPosition : position)}
        </ThemedText>
        <ThemedText
          type={TextType.SM}
          style={{ color: theme.onSecondaryContainer }}
        >
          {formatMillisecondsToClockTime(duration)}
        </ThemedText>
      </ThemedView>
    </ThemedView>
  );
});

export const MusicMiniProgress = memo(function MusicMiniProgress({
  duration,
  playing,
  color,
  trackId,
  trackColor,
  height = 2,
  inset = 8,
  bottom = 0,
}: {
  duration: number;
  playing: boolean;
  color: string;
  trackId: string;
  /** Muted color of the remaining duration; transparent when omitted. */
  trackColor?: string;
  height?: number;
  /** Horizontal inset from the card edges. */
  inset?: number;
  bottom?: number;
}) {
  const position = useAudioPosition();
  const { motionPreferences, reducedMotion } = useInteractionPreferences();
  const { enabled } = resolveMusicMotionPreferences(motionPreferences, reducedMotion);
  const previous = useRef({ trackId, position, duration });
  const progress = useSharedValue(0);
  // Scale a full-width bar instead of animating width: this runs for the
  // whole time music plays, and width changes force a layout every frame.
  const motionStyle = useAnimatedStyle(() => ({
    transform: [{ scaleX: progress.value }],
  }));

  useEffect(() => {
    const target = getMusicProgressRatio(position, duration);
    const last = previous.current;
    previous.current = { trackId, position, duration };
    const interval = enabled && playing && last.trackId === trackId &&
      last.duration === duration && duration > 0
      ? getMusicProgressDuration(last.position, position)
      : 0;
    progress.value = interval
      ? withTiming(target, { duration: interval, easing: Easing.linear })
      : target;
  }, [duration, enabled, playing, position, progress, trackId]);

  // Unknown duration keeps the track visible with an empty fill instead of
  // unmounting the bar.
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no"
      style={[
        {
          position: "absolute",
          left: inset,
          right: inset,
          bottom,
          height,
          borderRadius: height / 2,
          overflow: "hidden",
          backgroundColor: trackColor ?? "transparent",
        },
      ]}
    >
      <Animated.View
        style={[
          {
            width: "100%",
            height: "100%",
            backgroundColor: color,
            transformOrigin: "left",
          },
          motionStyle,
        ]}
      />
    </View>
  );
});
