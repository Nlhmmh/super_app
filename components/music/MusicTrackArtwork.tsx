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
import { StyleSheet, View } from "react-native";
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from "react-native-reanimated";

const VINYL_COAST_DEGREES = 28;
const VINYL_COAST_MS = 700;
const VINYL_GROOVE_RATIOS = [0.52, 0.6, 0.68, 0.76, 0.84, 0.92] as const;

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
    if (presentationStyle !== "vinyl") {
      rotation.value = 0; // never leave flat artwork tilted
      return;
    }
    if (!canAnimateStyle) {
      // Coast to a stop from the current angle instead of freezing abruptly;
      // resuming continues from wherever the record settled.
      if (rotation.value !== 0 && motionSettings.enabled) {
        rotation.value = withTiming(rotation.value + VINYL_COAST_DEGREES, {
          duration: VINYL_COAST_MS,
          easing: Easing.out(Easing.cubic),
        });
      }
      return () => cancelAnimation(rotation);
    }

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
  }, [canAnimateStyle, motionSettings.enabled, presentationStyle, rotation]);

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
            borderWidth: StyleSheet.hairlineWidth,
            borderColor: theme.outline,
            shadowColor: "#000",
            shadowOpacity: 0.25,
            shadowRadius: 10,
            shadowOffset: { width: 0, height: 4 },
            elevation: 6,
          },
          artworkStyle,
        ]}
      >
        {VINYL_GROOVE_RATIOS.map((ratio, index) => (
          <View
            key={ratio}
            style={{
              position: "absolute",
              width: size * ratio,
              height: size * ratio,
              borderRadius: size * ratio,
              borderWidth: StyleSheet.hairlineWidth,
              borderColor: theme.outline,
              opacity: index % 2 === 0 ? 0.55 : 0.25,
            }}
          />
        ))}
        <View
          style={{
            position: "absolute",
            width: labelSize + 6,
            height: labelSize + 6,
            borderRadius: (labelSize + 6) / 2,
            backgroundColor: theme.primary,
            opacity: 0.85,
          }}
        />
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
