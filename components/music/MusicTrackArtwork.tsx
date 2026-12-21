import { ThemedView } from "@/components/ThemedView";
import { useInteractionPreferences } from "@/contexts/InteractionPreferencesContext";
import { useTheme } from "@/theme/ThemeContext";
import {
  motion,
  resolveMusicMotionPreferences,
} from "@/theme/motion";
import { Ionicons } from "@expo/vector-icons";
import { Image } from "expo-image";
import { useEffect, useMemo } from "react";
import { View } from "react-native";
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from "react-native-reanimated";

type ArtworkPresentationStyle = "static" | "vinyl";

type MusicTrackArtworkProps = {
  uri: string;
  artwork?: string;
  size: number | "100%";
  borderRadius?: number;
  recyclingKey?: string;
  active?: boolean;
  motionActive?: boolean;
  presentationStyle?: ArtworkPresentationStyle;
};

const hashTrack = (value: string) => {
  let hash = 0;
  for (let index = 0; index < value.length; index += 1) {
    hash = (hash * 31 + value.charCodeAt(index)) >>> 0;
  }
  return hash;
};

export default function MusicTrackArtwork({
  uri,
  artwork,
  size,
  borderRadius = 12,
  recyclingKey,
  active = false,
  motionActive = active,
  presentationStyle = "static",
}: MusicTrackArtworkProps) {
  const { theme } = useTheme();
  const { motionPreferences, reducedMotion } = useInteractionPreferences();
  const motionSettings = resolveMusicMotionPreferences(
    motionPreferences,
    reducedMotion,
  );
  const fallbackIndex = useMemo(() => hashTrack(uri) % 3, [uri]);
  const fallbackColor =
    fallbackIndex === 0
      ? theme.secondaryContainer
      : fallbackIndex === 1
        ? theme.surfaceVariant
        : theme.primaryContainer;
  const fallbackTextColor =
    fallbackIndex === 1 ? theme.onSurfaceVariant : theme.onSecondaryContainer;
  const rotation = useSharedValue(0);
  const artworkStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${rotation.value}deg` }],
  }));

  const canAnimateStyle =
    motionActive &&
    motionSettings.artworkAnimations &&
    presentationStyle === "vinyl";

  useEffect(() => {
    cancelAnimation(rotation);
    if (!canAnimateStyle) return;

    rotation.value = withRepeat(
      withTiming(rotation.value + 360, {
        duration: motion.music.vinylRotationDuration,
        easing: Easing.linear,
      }),
      -1,
    );

    return () => {
      cancelAnimation(rotation);
    };
  }, [canAnimateStyle, rotation]);

  const artworkContent = (
    <ArtworkContent
      uri={uri}
      artwork={artwork}
      fallbackIndex={fallbackIndex}
      fallbackColor={fallbackColor}
      fallbackTextColor={fallbackTextColor}
      active={active}
      size={size}
      borderRadius={borderRadius}
      recyclingKey={recyclingKey}
      transitionDuration={motionSettings.enabled ? motion.music.artworkCrossfadeDuration : 0}
    />
  );

  if (
    presentationStyle === "vinyl" &&
    motionSettings.artworkAnimations &&
    typeof size === "number" &&
    size >= 96
  ) {
    const labelSize = size * 0.44;
    return (
      <Animated.View
        style={[
          {
            width: size,
            height: size,
            borderRadius: size / 2,
            alignItems: "center",
            justifyContent: "center",
            backgroundColor: theme.onSurface,
            borderWidth: 1,
            borderColor: theme.outline,
          },
          artworkStyle,
        ]}
      >
        {[0.25, 0.4, 0.55, 0.7, 0.85].map((ratio) => (
          <View
            key={ratio}
            style={{
              position: "absolute",
              width: size * ratio,
              height: size * ratio,
              borderRadius: size * ratio,
              borderWidth: 1,
              borderColor: theme.outline,
            }}
          />
        ))}
        <ArtworkContent
          uri={uri}
          artwork={artwork}
          fallbackIndex={fallbackIndex}
          fallbackColor={fallbackColor}
          fallbackTextColor={fallbackTextColor}
          active={active}
          size={labelSize}
          borderRadius={labelSize / 2}
          recyclingKey={recyclingKey}
          transitionDuration={
            motionSettings.enabled ? motion.music.artworkCrossfadeDuration : 0
          }
        />
      </Animated.View>
    );
  }

  return (
    <Animated.View
      style={[
        {
          width: size,
          height: size,
          borderRadius,
          overflow: "hidden",
        },
        artworkStyle,
      ]}
    >
      {artworkContent}
    </Animated.View>
  );
}

function ArtworkContent({
  uri,
  artwork,
  fallbackIndex,
  fallbackColor,
  fallbackTextColor,
  active,
  size,
  borderRadius,
  recyclingKey,
  transitionDuration,
}: {
  uri: string;
  artwork?: string;
  fallbackIndex: number;
  fallbackColor: string;
  fallbackTextColor: string;
  active: boolean;
  size: number | "100%";
  borderRadius: number;
  recyclingKey?: string;
  transitionDuration: number;
}) {
  const { theme } = useTheme();
  const style = { width: size, height: size, borderRadius };

  if (artwork) {
    return (
      <Image
        source={{ uri: artwork }}
        style={style}
        contentFit="cover"
        cachePolicy="memory-disk"
        recyclingKey={recyclingKey ?? uri}
        transition={transitionDuration}
      />
    );
  }

  return (
    <ThemedView
      style={[
        style,
        {
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: fallbackColor,
        },
      ]}
    >
      <Ionicons
        name={
          fallbackIndex === 0
            ? "musical-notes"
            : fallbackIndex === 1
              ? "radio-outline"
              : "musical-note"
        }
        size={Math.min(typeof size === "number" ? size * 0.42 : 32, 44)}
        color={active ? theme.primary : fallbackTextColor}
      />
    </ThemedView>
  );
}
