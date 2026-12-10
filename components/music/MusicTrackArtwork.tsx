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
  withSequence,
  withTiming,
} from "react-native-reanimated";

type ArtworkPresentationStyle =
  | "static"
  | "breathing"
  | "vinyl"
  | "floating"
  | "ripple";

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
  const scale = useSharedValue(1);
  const floatY = useSharedValue(0);
  const rotation = useSharedValue(0);
  const rippleOne = useSharedValue(0);
  const rippleTwo = useSharedValue(0);
  const artworkStyle = useAnimatedStyle(() => ({
    transform: [
      { translateY: floatY.value },
      { scale: scale.value },
      { rotate: `${rotation.value}deg` },
    ],
  }));
  const firstRippleStyle = useAnimatedStyle(() => ({
    opacity: 1 - rippleOne.value,
    transform: [{ scale: 0.55 + rippleOne.value * 0.45 }],
  }));
  const secondRippleStyle = useAnimatedStyle(() => ({
    opacity: 1 - rippleTwo.value,
    transform: [{ scale: 0.55 + rippleTwo.value * 0.45 }],
  }));

  const canAnimateStyle =
    motionActive &&
    motionSettings.artworkAnimations &&
    presentationStyle !== "static" &&
    (presentationStyle !== "ripple" || motionSettings.expressiveArtwork);

  useEffect(() => {
    cancelAnimation(scale);
    cancelAnimation(floatY);
    cancelAnimation(rotation);
    cancelAnimation(rippleOne);
    cancelAnimation(rippleTwo);
    if (!canAnimateStyle) return;

    if (presentationStyle === "breathing") {
      scale.value = withRepeat(
        withSequence(
          withTiming(motion.music.artworkBreathingScale, {
            duration: 1500,
            easing: Easing.inOut(Easing.sin),
          }),
          withTiming(1, {
            duration: 1500,
            easing: Easing.inOut(Easing.sin),
          }),
        ),
        -1,
      );
    } else if (presentationStyle === "floating") {
      floatY.value = withRepeat(
        withSequence(
          withTiming(-motion.music.artworkFloatDistance, {
            duration: 1500,
            easing: Easing.inOut(Easing.sin),
          }),
          withTiming(motion.music.artworkFloatDistance, {
            duration: 3000,
            easing: Easing.inOut(Easing.sin),
          }),
          withTiming(0, {
            duration: 1500,
            easing: Easing.inOut(Easing.sin),
          }),
        ),
        -1,
      );
    } else if (presentationStyle === "vinyl") {
      rotation.value = withRepeat(
        withTiming(rotation.value + 360, {
          duration: motion.music.vinylRotationDuration,
          easing: Easing.linear,
        }),
        -1,
      );
    } else if (presentationStyle === "ripple") {
      rippleOne.value = withRepeat(
        withTiming(1, { duration: 1800, easing: Easing.out(Easing.quad) }),
        -1,
      );
      rippleTwo.value = withRepeat(
        withSequence(
          withTiming(0, { duration: 700 }),
          withTiming(1, { duration: 1800, easing: Easing.out(Easing.quad) }),
        ),
        -1,
      );
    }

    return () => {
      cancelAnimation(scale);
      cancelAnimation(floatY);
      cancelAnimation(rotation);
      cancelAnimation(rippleOne);
      cancelAnimation(rippleTwo);
    };
  }, [
    canAnimateStyle,
    floatY,
    presentationStyle,
    rippleOne,
    rippleTwo,
    rotation,
    scale,
  ]);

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
      {presentationStyle === "ripple" && motionSettings.expressiveArtwork && (
        <View
          pointerEvents="none"
          style={{
            position: "absolute",
            top: 0,
            right: 0,
            bottom: 0,
            left: 0,
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          {[firstRippleStyle, secondRippleStyle].map((style, index) => (
            <Animated.View
              key={index}
              style={[
                {
                  position: "absolute",
                  width: "90%",
                  height: "90%",
                  borderRadius: 999,
                  borderWidth: 2,
                  borderColor: theme.primary,
                },
                style,
              ]}
            />
          ))}
        </View>
      )}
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
