import { useAudioPlayer } from "@/contexts";
import { useTheme } from "@/theme/ThemeContext";
import { useCommonStyles } from "@/utils/useCommonStyles";
import { Ionicons } from "@expo/vector-icons";
import { Image } from "expo-image";
import { GlassView, isLiquidGlassAvailable } from "expo-glass-effect";
import { router } from "expo-router";
import { useState } from "react";
import TouchableOpacity from "@/components/PressedButton";
import { useWindowDimensions } from "react-native";
import { useTranslation } from "react-i18next";
import { TextType, ThemedText } from "../ThemedText";
import { ThemedView } from "../ThemedView";
import IconButton from "../IconButton";
import MarqueeText from "../MarqueeText";

const TrackPlayer = () => {
  const { theme } = useTheme();
  const { t } = useTranslation();
  const commonStyles = useCommonStyles();
  const { isPlaying, isLoading, currentTrack, play, pause } = useAudioPlayer();
  const { width } = useWindowDimensions();
  const playerWidth = Math.min(Math.max(0, width - 32), 420);
  const [pressed, setPressed] = useState(false);
  const isRadioStation = Boolean(currentTrack?.station);
  const artwork = currentTrack?.artwork || currentTrack?.station?.favicon;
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

  return (
    <GlassView
      tintColor={isLiquidGlassAvailable() ? undefined : theme.background}
      style={{
        width: playerWidth,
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
        activeOpacity={0.8}
        onPress={() =>
          isRadioStation
            ? router.push("/radio/stations")
            : router.push("/music")
        }
        onPressIn={() => setPressed(true)}
        onPressOut={() => setPressed(false)}
        style={{
          flex: 1,
          minWidth: 0,
          flexDirection: "row",
          alignItems: "center",
          gap: 12,
        }}
      >
        {artwork ? (
          <Image
            source={{ uri: artwork }}
            style={{
              width: 58,
              height: 58,
              borderRadius: 16,
              backgroundColor: theme.primaryContainer,
            }}
            contentFit="cover"
            cachePolicy="memory-disk"
            recyclingKey={currentTrack?.uri}
          />
        ) : (
          <ThemedView
            style={{
              width: 58,
              height: 58,
              alignItems: "center",
              justifyContent: "center",
              borderRadius: 16,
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
          </ThemedView>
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
        style={{ width: 48, height: 48 }}
      />
    </GlassView>
  );
};

export default TrackPlayer;
