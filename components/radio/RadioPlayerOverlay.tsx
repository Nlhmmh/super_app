import IconButton from "@/components/IconButton";
import MarqueeText from "@/components/MarqueeText";
import { TextType, ThemedText } from "@/components/ThemedText";
import { ThemedView } from "@/components/ThemedView";
import type { AudioTrack } from "@/contexts/AudioPlayerContext";
import { useTheme } from "@/theme/ThemeContext";
import { useCommonStyles } from "@/utils/useCommonStyles";
import { Image } from "expo-image";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { PanResponder, Pressable, ScrollView, View } from "react-native";
import TouchableOpacity from "@/components/PressedButton";
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { Ionicons } from "@expo/vector-icons";

type RadioPlayerOverlayProps = {
  track: AudioTrack;
  isPlaying: boolean;
  isLoading: boolean;
  isFavourite: boolean;
  onPlayPause: () => void;
  onToggleFavourite: () => void;
};

const MINI_PLAYER_HEIGHT = 96;
const EXPANSION_THRESHOLD = 48;

const RadioPlayerOverlay = ({
  track,
  isPlaying,
  isLoading,
  isFavourite,
  onPlayPause,
  onToggleFavourite,
}: RadioPlayerOverlayProps) => {
  const { theme } = useTheme();
  const commonStyles = useCommonStyles();
  const { t } = useTranslation();
  const [expanded, setExpanded] = useState(false);
  const [containerHeight, setContainerHeight] = useState(0);
  const [contentHeight, setContentHeight] = useState(0);
  const sheetHeight = useSharedValue(MINI_PLAYER_HEIGHT);
  const miniOpacity = useSharedValue(1);
  const expandedOpacity = useSharedValue(0);
  const backdropOpacity = useSharedValue(0);
  const maxExpandedHeight = Math.max(
    MINI_PLAYER_HEIGHT,
    Math.min(containerHeight * 0.88, 680),
  );
  const expandedHeight = Math.min(
    maxExpandedHeight,
    Math.max(MINI_PLAYER_HEIGHT, contentHeight + 96),
  );

  const sheetStyle = useAnimatedStyle(() => ({
    height: sheetHeight.value,
  }));
  const miniStyle = useAnimatedStyle(() => ({
    opacity: miniOpacity.value,
  }));
  const expandedStyle = useAnimatedStyle(() => ({
    opacity: expandedOpacity.value,
  }));
  const backdropStyle = useAnimatedStyle(() => ({
    opacity: backdropOpacity.value,
  }));

  useEffect(() => {
    sheetHeight.value = withTiming(
      expanded ? expandedHeight : MINI_PLAYER_HEIGHT,
      { duration: 320, easing: Easing.out(Easing.cubic) },
    );
    miniOpacity.value = withTiming(expanded ? 0 : 1, {
      duration: expanded ? 180 : 240,
      easing: Easing.out(Easing.quad),
    });
    expandedOpacity.value = withTiming(expanded ? 1 : 0, {
      duration: expanded ? 240 : 160,
      easing: Easing.out(Easing.quad),
    });
    backdropOpacity.value = withTiming(expanded ? 0.48 : 0, {
      duration: 280,
      easing: Easing.out(Easing.quad),
    });
  }, [
    backdropOpacity,
    expanded,
    expandedHeight,
    expandedOpacity,
    miniOpacity,
    sheetHeight,
  ]);

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_event, gestureState) =>
          Math.abs(gestureState.dy) > 8 &&
          Math.abs(gestureState.dy) > Math.abs(gestureState.dx),
        onPanResponderRelease: (_event, gestureState) => {
          if (gestureState.dy < -EXPANSION_THRESHOLD) setExpanded(true);
          if (gestureState.dy > EXPANSION_THRESHOLD) setExpanded(false);
        },
      }),
    [],
  );

  const handleContainerLayout = useCallback(
    (event: { nativeEvent: { layout: { height: number } } }) => {
      const { height } = event.nativeEvent.layout;
      setContainerHeight((previousHeight) =>
        previousHeight === height ? previousHeight : height,
      );
    },
    [],
  );
  const station = track.station;
  if (!station) return null;

  const stationLocation = [station.country, station.language]
    .filter(Boolean)
    .join(" | ");

  return (
    <View
      pointerEvents="box-none"
      onLayout={handleContainerLayout}
      style={{
        position: "absolute",
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        zIndex: 5,
      }}
    >
      <Animated.View
        pointerEvents={expanded ? "auto" : "none"}
        style={[
          {
            position: "absolute",
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            backgroundColor: "rgba(0,0,0,0.5)",
          },
          backdropStyle,
        ]}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t("music.collapse-player")}
          style={{ flex: 1 }}
          onPress={() => setExpanded(false)}
        />
      </Animated.View>

      <Animated.View
        style={[
          {
            position: "absolute",
            bottom: 0,
            left: 0,
            right: 0,
            height: MINI_PLAYER_HEIGHT,
            paddingHorizontal: 12,
            paddingTop: 10,
            paddingBottom: 10,
            backgroundColor: theme.secondary,
            borderTopLeftRadius: 24,
            borderTopRightRadius: 24,
            overflow: "hidden",
            ...commonStyles.shadow,
          },
          sheetStyle,
        ]}
      >
        <Animated.View
          pointerEvents={expanded ? "none" : "auto"}
          style={[
            {
              position: "absolute",
              left: 12,
              right: 12,
              bottom: 12,
              height: 72,
            },
            miniStyle,
          ]}
          {...panResponder.panHandlers}
        >
          <ThemedView
            style={{
              flex: 1,
              flexDirection: "row",
              alignItems: "center",
              gap: 10,
              padding: 8,
              borderRadius: 18,
              backgroundColor: theme.secondaryContainer,
            }}
          >
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel={t("music.expand-player")}
              onPress={() => setExpanded(true)}
              style={{
                width: 52,
                height: 52,
                minWidth: 44,
                minHeight: 44,
                borderRadius: 12,
                overflow: "hidden",
                alignItems: "center",
                justifyContent: "center",
                backgroundColor: theme.primaryContainer,
              }}
            >
              <StationArtwork track={track} size={52} />
            </TouchableOpacity>
            <View style={{ flex: 1, minWidth: 0 }} />
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel={t("music.expand-player")}
              onPress={() => setExpanded(true)}
              style={{
                position: "absolute",
                left: 90,
                right: 90,
                top: 0,
                bottom: 0,
                justifyContent: "center",
                alignItems: "center",
                zIndex: 1,
              }}
            >
              <StationTitle
                name={station.name}
                uri={track.uri}
                isPlaying={isPlaying}
                color={theme.onSecondaryContainer}
                fontSize={14}
                textAlign="center"
              />
              <ThemedText
                type={TextType.SM}
                oneLineMode
                style={{
                  width: "100%",
                  color: theme.onSecondaryContainer,
                  textAlign: "center",
                }}
              >
                {stationLocation || t("radio.live")}
              </ThemedText>
            </TouchableOpacity>
            <IconButton
              isOn={isPlaying}
              onIcon="pause"
              offIcon="play"
              loading={isLoading}
              size={32}
              color={theme.onSecondaryContainer}
              onPress={onPlayPause}
              accessibilityRole="button"
              accessibilityLabel={
                isPlaying ? t("music.pause") : t("music.play")
              }
            />
            <IconButton
              onIcon="chevron-up"
              offIcon="chevron-up"
              size={26}
              color={theme.onSecondaryContainer}
              onPress={() => setExpanded(true)}
              accessibilityRole="button"
              accessibilityLabel={t("music.expand-player")}
            />
          </ThemedView>
        </Animated.View>

        <Animated.View
          pointerEvents={expanded ? "auto" : "none"}
          style={[
            {
              position: "absolute",
              top: 10,
              left: 12,
              right: 12,
              bottom: 12,
            },
            expandedStyle,
          ]}
        >
          <ThemedView
            style={{
              flex: 1,
              backgroundColor: theme.secondaryContainer,
              borderRadius: 24,
              paddingHorizontal: 20,
              paddingBottom: 16,
              overflow: "hidden",
            }}
          >
            <View
              {...panResponder.panHandlers}
              style={{
                height: 36,
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <View
                style={{
                  width: 38,
                  height: 4,
                  borderRadius: 2,
                  backgroundColor: theme.outline,
                }}
              />
              <IconButton
                onIcon="chevron-down"
                offIcon="chevron-down"
                size={26}
                color={theme.onSecondaryContainer}
                onPress={() => setExpanded(false)}
                accessibilityRole="button"
                accessibilityLabel={t("music.collapse-player")}
                style={{ position: "absolute", right: 0, width: 36 }}
              />
            </View>
            <ScrollView
              style={{ flex: 1 }}
              showsVerticalScrollIndicator={false}
              onContentSizeChange={(_width, height) =>
                setContentHeight((previousHeight) =>
                  previousHeight === height ? previousHeight : height,
                )
              }
              contentContainerStyle={{
                alignItems: "center",
                gap: 12,
                paddingBottom: 8,
              }}
            >
              <StationArtwork track={track} size={180} borderRadius={20} />
              <ThemedView style={{ width: "100%", alignItems: "center" }}>
                <StationTitle
                  name={station.name}
                  uri={track.uri}
                  isPlaying={isPlaying}
                  color={theme.onSecondaryContainer}
                  fontSize={18}
                  textAlign="center"
                />
                <ThemedText
                  type={TextType.SM}
                  style={{
                    width: "100%",
                    textAlign: "center",
                    color: theme.onSecondaryContainer,
                  }}
                >
                  {stationLocation}
                </ThemedText>
                {station.tags ? (
                  <ThemedText
                    type={TextType.SM}
                    oneLineMode
                    style={{
                      width: "100%",
                      textAlign: "center",
                      color: theme.onSecondaryContainer,
                    }}
                  >
                    {station.tags}
                  </ThemedText>
                ) : null}
              </ThemedView>

              <ThemedView
                style={{
                  flexDirection: "row",
                  flexWrap: "wrap",
                  justifyContent: "center",
                  gap: 8,
                }}
              >
                {station.codec ? (
                  <ThemedText
                    type={TextType.SM}
                    style={{
                      color: theme.onSecondaryContainer,
                      backgroundColor: theme.primaryContainer,
                      borderRadius: 16,
                      paddingHorizontal: 12,
                      paddingVertical: 6,
                    }}
                  >
                    {station.codec.toUpperCase()}
                  </ThemedText>
                ) : null}
                {station.bitrate > 0 ? (
                  <ThemedText
                    type={TextType.SM}
                    style={{
                      color: theme.onSecondaryContainer,
                      backgroundColor: theme.primaryContainer,
                      borderRadius: 16,
                      paddingHorizontal: 12,
                      paddingVertical: 6,
                    }}
                  >
                    {station.bitrate} kbps
                  </ThemedText>
                ) : null}
              </ThemedView>

              <ThemedView
                style={{
                  width: "100%",
                  flexDirection: "row",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: 28,
                }}
              >
                <IconButton
                  isOn={isFavourite}
                  onIcon="heart"
                  offIcon="heart-outline"
                  size={28}
                  color={theme.primary}
                  onPress={onToggleFavourite}
                  accessibilityRole="button"
                  accessibilityLabel={
                    isFavourite
                      ? t("radio.remove-favourite")
                      : t("radio.add-favourite")
                  }
                />
                <IconButton
                  isOn={isPlaying}
                  onIcon="pause-circle"
                  offIcon="play-circle"
                  loading={isLoading}
                  size={64}
                  color={theme.primary}
                  onPress={onPlayPause}
                  accessibilityRole="button"
                  accessibilityLabel={
                    isPlaying ? t("music.pause") : t("music.play")
                  }
                />
              </ThemedView>
            </ScrollView>
          </ThemedView>
        </Animated.View>
      </Animated.View>
    </View>
  );
};

const StationTitle = ({
  name,
  uri,
  isPlaying,
  color,
  fontSize,
  textAlign,
}: {
  name: string;
  uri: string;
  isPlaying: boolean;
  color: string;
  fontSize: number;
  textAlign?: "left" | "center";
}) => (
  <MarqueeText
    text={name}
    resetKey={uri}
    active={isPlaying}
    containerStyle={{ width: "100%" }}
    style={{
      fontSize,
      fontWeight: "700",
      lineHeight: fontSize + 12,
      color,
      textAlign,
    }}
  />
);

const StationArtwork = ({
  track,
  size,
  borderRadius = 12,
}: {
  track: AudioTrack;
  size: number;
  borderRadius?: number;
}) => {
  const { theme } = useTheme();
  const commonStyles = useCommonStyles();
  const [imageFailedForUri, setImageFailedForUri] = useState<string | null>(
    null,
  );
  const imageFailed = imageFailedForUri === track.uri;
  const fallbackImage = track.station?.fallbackImage;
  const source =
    !imageFailed && track.artwork ? { uri: track.artwork } : fallbackImage;

  return (
    <ThemedView
      style={{
        width: size,
        height: size,
        borderRadius,
        overflow: "hidden",
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: theme.primaryContainer,
        ...commonStyles.lightShadow,
      }}
    >
      {source ? (
        <Image
          source={source}
          style={{ width: size, height: size }}
          contentFit="cover"
          cachePolicy="memory"
          recyclingKey={track.uri}
          onError={() => setImageFailedForUri(track.uri)}
        />
      ) : (
        <Ionicons
          name="radio"
          size={Math.min(size * 0.45, 64)}
          color={theme.onPrimaryContainer}
        />
      )}
    </ThemedView>
  );
};

export default RadioPlayerOverlay;
