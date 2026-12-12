import IconButton from "@/components/IconButton";
import { TextType,ThemedText } from "@/components/ThemedText";
import { ThemedView } from "@/components/ThemedView";
import { useTheme } from "@/theme/ThemeContext";
import Slider from "@react-native-community/slider";
import { Ionicons } from "@expo/vector-icons";
import type { AudioPlaylistLoopMode } from "expo-audio";
import { useTranslation } from "react-i18next";

export default function MusicPlaybackControls({
  isPlaying,
  isLoading,
  shuffleEnabled,
  repeatMode,
  volume,
  onShuffleChange,
  onPrevious,
  onPlayPause,
  onNext,
  onRepeatModeChange,
  onVolumeChange,
}: {
  isPlaying: boolean;
  isLoading: boolean;
  shuffleEnabled: boolean;
  repeatMode: AudioPlaylistLoopMode;
  volume: number;
  onShuffleChange: (value: boolean) => void;
  onPrevious: () => void;
  onPlayPause: () => void;
  onNext: () => void;
  onRepeatModeChange: (value: AudioPlaylistLoopMode) => void;
  onVolumeChange: (value: number) => void;
}) {
  const { t } = useTranslation();
  const { theme } = useTheme();
  const nextRepeatMode: AudioPlaylistLoopMode =
    repeatMode === "none" ? "all" : repeatMode === "all" ? "single" : "none";
  const repeatLabel =
    repeatMode === "single"
      ? t("music.repeat-one")
      : repeatMode === "all"
        ? t("music.repeat-all")
        : t("music.repeat-off");

  return (
    <>
      <ThemedView
        style={{
          width: "100%",
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
        }}
      >
        <IconButton
          isOn={shuffleEnabled}
          onIcon="shuffle"
          offIcon="shuffle-outline"
          size={24}
          color={shuffleEnabled ? theme.primary : theme.onSecondaryContainer}
          onPress={() => void onShuffleChange(!shuffleEnabled)}
          animatePress
          hapticFeedback="selection"
          accessibilityRole="button"
          accessibilityLabel={
            shuffleEnabled ? t("music.shuffle-on") : t("music.shuffle-off")
          }
        />
        <IconButton
          onIcon="play-skip-back"
          offIcon="play-skip-back"
          size={28}
          color={theme.onSecondaryContainer}
          onPress={onPrevious}
          animatePress
          hapticFeedback="light"
          accessibilityRole="button"
          accessibilityLabel={t("music.previous")}
        />
        <IconButton
          isOn={isPlaying}
          onIcon="pause-circle"
          offIcon="play-circle"
          size={56}
          color={theme.primary}
          loading={isLoading}
          onPress={onPlayPause}
          animatePress
          hapticFeedback="light"
          accessibilityRole="button"
          accessibilityLabel={isPlaying ? t("music.pause") : t("music.play")}
        />
        <IconButton
          onIcon="play-skip-forward"
          offIcon="play-skip-forward"
          size={28}
          color={theme.onSecondaryContainer}
          onPress={onNext}
          animatePress
          hapticFeedback="light"
          accessibilityRole="button"
          accessibilityLabel={t("music.next")}
        />
        <ThemedView style={{ position: "relative" }}>
          <IconButton
            isOn={repeatMode !== "none"}
            onIcon="repeat"
            offIcon="repeat-outline"
            size={24}
            color={
              repeatMode !== "none" ? theme.primary : theme.onSecondaryContainer
            }
            onPress={() => onRepeatModeChange(nextRepeatMode)}
            animatePress
            hapticFeedback="selection"
            accessibilityRole="button"
            accessibilityLabel={repeatLabel}
          />
          {repeatMode === "single" && (
            <ThemedText
              type={TextType.XSM}
              style={{
                position: "absolute",
                right: -2,
                top: -4,
                color: theme.primary,
                fontWeight: "700",
              }}
            >
              1
            </ThemedText>
          )}
        </ThemedView>
      </ThemedView>

      <ThemedView
        style={{
          width: "100%",
          flexDirection: "row",
          alignItems: "center",
          gap: 8,
        }}
      >
        <Ionicons
          name={volume === 0 ? "volume-mute-outline" : "volume-low-outline"}
          size={20}
          color={theme.onSecondaryContainer}
        />
        <Slider
          style={{ flex: 1, height: 32 }}
          minimumValue={0}
          maximumValue={1}
          value={volume}
          onSlidingComplete={onVolumeChange}
          minimumTrackTintColor={theme.primary}
          maximumTrackTintColor={theme.outline}
          thumbTintColor={theme.primary}
          accessibilityLabel={t("music.volume")}
        />
        <Ionicons
          name="volume-high-outline"
          size={20}
          color={theme.onSecondaryContainer}
        />
      </ThemedView>
    </>
  );
}
