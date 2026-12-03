import CustomModal from "@/components/CustomModal";
import IconButton from "@/components/IconButton";
import MarqueeText from "@/components/MarqueeText";
import { TextType, ThemedText } from "@/components/ThemedText";
import { ThemedView } from "@/components/ThemedView";
import MusicVisualizerPanel from "@/components/music/MusicVisualizerPanel";
import MusicTrackArtwork from "@/components/music/MusicTrackArtwork";
import MusicTrackDetailsSheet from "@/components/music/MusicTrackDetailsSheet";
import {
  VISUALIZER_QUALITY_MODES,
  type VisualizerQualityMode,
} from "@/components/music/visualizerProcessing";
import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  addTracksToPlaylist,
  listPlaylists,
  type Playlist,
} from "@/components/music/playlistStore";
import {
  useAudioPosition,
  type AudioTrack,
} from "@/contexts/AudioPlayerContext";
import { useTheme } from "@/theme/ThemeContext";
import { useCommonStyles } from "@/utils/useCommonStyles";
import { formatMillisecondsToClockTime } from "@/utils/utils";
import Slider from "@react-native-community/slider";
import { Ionicons } from "@expo/vector-icons";
import type { AudioPlayer, AudioPlaylistLoopMode } from "expo-audio";
import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  ActivityIndicator,
  Alert,
  BackHandler,
  FlatList,
  PanResponder,
  Pressable,
  ScrollView,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import TouchableOpacity from "@/components/PressedButton";
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";

type MusicPlayerOverlayProps = {
  track: AudioTrack;
  queue: AudioTrack[];
  isPlaying: boolean;
  visualizerEnabled: boolean;
  visualizerPlayer: AudioPlayer;
  visualizerError: string | null;
  isLoading: boolean;
  duration: number;
  volume: number;
  repeatMode: AudioPlaylistLoopMode;
  shuffleEnabled: boolean;
  onPlayPause: () => void;
  onSeek: (position: number) => void;
  onPrevious: () => void;
  onNext: () => void;
  onVolumeChange: (volume: number) => void;
  onRepeatModeChange: (mode: AudioPlaylistLoopMode) => void;
  onShuffleChange: (enabled: boolean) => void;
  onSelectQueueTrack: (track: AudioTrack) => void;
  onRemoveFromQueue: (uri: string) => Promise<void>;
  onClearUpcomingQueue: () => Promise<void>;
  onMoveQueueTrack: (fromUri: string, toIndex: number) => Promise<void>;
};

const MINI_PLAYER_HEIGHT = 80;
const EXPANSION_THRESHOLD = 48;
const VISUALIZER_SCROLL_LIMIT = 240;
const QUEUE_ROW_HEIGHT = 64;
const DISPLAY_MODE_KEY = "music.player.displayMode";
const VISUALIZER_STYLE_KEY = "music.player.visualizerStyle";
const VISUALIZER_QUALITY_KEY = "music.visualizer.quality";

const isVisualizerQualityMode = (
  value: string | null,
): value is VisualizerQualityMode =>
  VISUALIZER_QUALITY_MODES.some((mode) => mode === value);

const MusicProgressBar = memo(function MusicProgressBar({
  duration,
  onSeek,
}: {
  duration: number;
  onSeek: (position: number) => void;
}) {
  const position = useAudioPosition();
  const { theme } = useTheme();

  return (
    <ThemedView style={{ width: "100%", gap: 2 }}>
      <Slider
        minimumValue={0}
        maximumValue={duration || 1}
        value={Math.min(position, duration || position)}
        disabled={!duration}
        onSlidingComplete={onSeek}
        minimumTrackTintColor={theme.primary}
        maximumTrackTintColor={theme.outline}
        thumbTintColor={theme.primary}
      />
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
          {formatMillisecondsToClockTime(position)}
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

const MusicPlayerOverlay = ({
  track,
  queue,
  isPlaying,
  visualizerEnabled,
  visualizerPlayer,
  visualizerError,
  isLoading,
  duration,
  volume,
  repeatMode,
  shuffleEnabled,
  onPlayPause,
  onSeek,
  onPrevious,
  onNext,
  onVolumeChange,
  onRepeatModeChange,
  onShuffleChange,
  onSelectQueueTrack,
  onRemoveFromQueue,
  onClearUpcomingQueue,
  onMoveQueueTrack,
}: MusicPlayerOverlayProps) => {
  const { theme } = useTheme();
  const insets = useSafeAreaInsets();
  const commonStyles = useCommonStyles();
  const { t } = useTranslation();
  const [expanded, setExpanded] = useState(false);
  const [queueOpen, setQueueOpen] = useState(false);
  const queueListRef = useRef<FlatList<AudioTrack>>(null);
  const [playlistPickerOpen, setPlaylistPickerOpen] = useState(false);
  const [playlists, setPlaylists] = useState<Playlist[]>([]);
  const [playlistsLoading, setPlaylistsLoading] = useState(false);
  const [playlistLoadFailed, setPlaylistLoadFailed] = useState(false);
  const [playlistActionFailed, setPlaylistActionFailed] = useState(false);
  const [addingToPlaylistId, setAddingToPlaylistId] = useState<string | null>(
    null,
  );
  const [playlistLoadAttempt, setPlaylistLoadAttempt] = useState(0);
  const [trackDetailsOpen, setTrackDetailsOpen] = useState(false);
  const [playerSettingsOpen, setPlayerSettingsOpen] = useState(false);
  const [displayMode, setDisplayMode] = useState<"artwork" | "visualizer">("artwork");
  const [visualizerStyle, setVisualizerStyle] = useState<
    "spectrum" | "symmetric" | "circular" | "minimal"
  >("circular");
  const [visualizerQuality, setVisualizerQuality] =
    useState<VisualizerQualityMode>("highQuality");
  const [visualizerQualityLoaded, setVisualizerQualityLoaded] =
    useState(false);
  const [visualizerQualityPreferenceError, setVisualizerQualityPreferenceError] =
    useState(false);
  const visualizerQualityWasChangedRef = useRef(false);
  const [visualizerInViewport, setVisualizerInViewport] = useState(true);
  const [containerHeight, setContainerHeight] = useState(0);
  const [expandedContentHeight, setExpandedContentHeight] = useState(0);
  const currentQueueIndex = queue.findIndex(
    (queuedTrack) => queuedTrack.uri === track.uri,
  );
  const scrollOffsetRef = useRef(0);
  const visualizerInViewportRef = useRef(true);
  const sheetHeight = useSharedValue(MINI_PLAYER_HEIGHT);
  const miniOpacity = useSharedValue(1);
  const expandedOpacity = useSharedValue(0);
  const backdropOpacity = useSharedValue(0);
  const maxExpandedHeight = Math.max(
    MINI_PLAYER_HEIGHT,
    Math.min(containerHeight * 0.9, 760),
  );
  const expandedHeight = Math.min(
    maxExpandedHeight,
    Math.max(MINI_PLAYER_HEIGHT, expandedContentHeight + 96),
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
    if (!queueOpen || currentQueueIndex < 0) return;

    let secondFrame = 0;
    const firstFrame = requestAnimationFrame(() => {
      secondFrame = requestAnimationFrame(() => {
        queueListRef.current?.scrollToIndex({
          index: currentQueueIndex,
          animated: false,
          viewPosition: 0.5,
        });
      });
    });

    return () => {
      cancelAnimationFrame(firstFrame);
      if (secondFrame) cancelAnimationFrame(secondFrame);
    };
  }, [currentQueueIndex, queueOpen]);

  useEffect(() => {
    const config = { duration: 320, easing: Easing.out(Easing.cubic) };
    sheetHeight.value = withTiming(
      expanded ? expandedHeight : MINI_PLAYER_HEIGHT,
      config,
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
        onMoveShouldSetPanResponderCapture: (_event, gestureState) => {
          const vertical =
            Math.abs(gestureState.dy) > 8 &&
            Math.abs(gestureState.dy) > Math.abs(gestureState.dx);
          if (!vertical) return false;
          return expanded
            ? gestureState.dy > 8 && scrollOffsetRef.current <= 1
            : gestureState.dy < -8;
        },
        onMoveShouldSetPanResponder: (_event, gestureState) => {
          const vertical =
            Math.abs(gestureState.dy) > 8 &&
            Math.abs(gestureState.dy) > Math.abs(gestureState.dx);
          if (!vertical) return false;
          return expanded
            ? gestureState.dy > 8 && scrollOffsetRef.current <= 1
            : gestureState.dy < -8;
        },
        onPanResponderRelease: (_event, gestureState) => {
          if (!expanded && gestureState.dy < -EXPANSION_THRESHOLD) {
            setExpanded(true);
          }
          if (
            expanded &&
            gestureState.dy > EXPANSION_THRESHOLD &&
            scrollOffsetRef.current <= 1
          ) {
            setExpanded(false);
          }
        },
      }),
    [expanded],
  );

  useEffect(() => {
    let active = true;
    void Promise.all([
      AsyncStorage.getItem(DISPLAY_MODE_KEY),
      AsyncStorage.getItem(VISUALIZER_STYLE_KEY),
      AsyncStorage.getItem(VISUALIZER_QUALITY_KEY),
    ])
      .then(([savedDisplayMode, savedVisualizerStyle, savedVisualizerQuality]) => {
        if (!active) return;
        if (savedDisplayMode === "artwork" || savedDisplayMode === "visualizer") {
          setDisplayMode(savedDisplayMode);
        }
        if (
          savedVisualizerStyle === "spectrum" ||
          savedVisualizerStyle === "symmetric" ||
          savedVisualizerStyle === "circular" ||
          savedVisualizerStyle === "minimal"
        ) {
          setVisualizerStyle(savedVisualizerStyle);
        }
        if (
          !visualizerQualityWasChangedRef.current &&
          isVisualizerQualityMode(savedVisualizerQuality)
        ) {
          setVisualizerQuality(savedVisualizerQuality);
        } else if (
          !visualizerQualityWasChangedRef.current &&
          savedVisualizerQuality === "automatic"
        ) {
          visualizerQualityWasChangedRef.current = true;
          setVisualizerQuality("highQuality");
        }
      })
      .catch((error: unknown) => {
        console.error("Could not load music player appearance:", error);
        if (active) setVisualizerQualityPreferenceError(true);
      })
      .finally(() => {
        if (active) setVisualizerQualityLoaded(true);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (
      !visualizerQualityLoaded ||
      !visualizerQualityWasChangedRef.current
    ) {
      return;
    }
    let active = true;
    void AsyncStorage.setItem(VISUALIZER_QUALITY_KEY, visualizerQuality)
      .then(() => {
        if (active) setVisualizerQualityPreferenceError(false);
      })
      .catch((error: unknown) => {
        console.error("Could not save visualizer quality preference:", error);
        if (active) setVisualizerQualityPreferenceError(true);
      });
    return () => {
      active = false;
    };
  }, [visualizerQuality, visualizerQualityLoaded]);

  useEffect(() => {
    const subscription = BackHandler.addEventListener("hardwareBackPress", () => {
      if (trackDetailsOpen) {
        setTrackDetailsOpen(false);
        return true;
      }
      if (playerSettingsOpen) {
        setPlayerSettingsOpen(false);
        return true;
      }
      if (queueOpen) {
        setQueueOpen(false);
        return true;
      }
      if (expanded) {
        setExpanded(false);
        return true;
      }
      return false;
    });
    return () => subscription.remove();
  }, [expanded, playerSettingsOpen, queueOpen, trackDetailsOpen]);

  const handleContainerLayout = useCallback(
    (event: { nativeEvent: { layout: { height: number } } }) => {
      const { height } = event.nativeEvent.layout;
      setContainerHeight((previousHeight) =>
        previousHeight === height ? previousHeight : height,
      );
    },
    [],
  );
  const artist = track.artist || track.album || t("music.unknown-artist");
  const nextRepeatMode: AudioPlaylistLoopMode =
    repeatMode === "none" ? "all" : repeatMode === "all" ? "single" : "none";
  const repeatLabel =
    repeatMode === "single"
      ? t("music.repeat-one")
      : repeatMode === "all"
        ? t("music.repeat-all")
        : t("music.repeat-off");
  const visualizerDisplaySize = Math.min(
    Math.max(containerHeight - 420, 144),
    220,
  );

  useEffect(() => {
    if (!playlistPickerOpen) return;
    let active = true;
    setPlaylistsLoading(true);
    setPlaylistLoadFailed(false);
    void listPlaylists()
      .then((savedPlaylists) => {
        if (active) setPlaylists(savedPlaylists);
      })
      .catch((error) => {
        console.error("Failed to load playlists from music player:", error);
        if (active) setPlaylistLoadFailed(true);
      })
      .finally(() => {
        if (active) setPlaylistsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [playlistLoadAttempt, playlistPickerOpen]);

  const addCurrentTrackToPlaylist = async (playlist: Playlist) => {
    setPlaylistActionFailed(false);
    setAddingToPlaylistId(playlist.id);
    try {
      await addTracksToPlaylist(playlist.id, [track]);
      setPlaylistPickerOpen(false);
      Alert.alert(
        t("music.playlist-add-success-title"),
        t("music.playlist-add-success-message", {
          track: track.title?.trim() || track.uri.split("/").pop() || track.uri,
          playlist: playlist.name,
        }),
      );
    } catch (error) {
      console.error("Failed to add current track to playlist:", error);
      setPlaylistActionFailed(true);
    } finally {
      setAddingToPlaylistId(null);
    }
  };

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
        <Pressable style={{ flex: 1 }} onPress={() => setExpanded(false)} />
      </Animated.View>

      <Animated.View
        style={[
          {
            position: "absolute",
            bottom: insets.bottom,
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
        {...panResponder.panHandlers}
      >
        <Animated.View
          pointerEvents={expanded ? "none" : "auto"}
          style={[
            {
              position: "absolute",
              left: 12,
              right: 12,
              bottom: 8,
              height: 64,
            },
            miniStyle,
          ]}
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
            <MusicTrackArtwork
              uri={track.uri}
              artwork={track.artwork}
              size={48}
              borderRadius={10}
              active={!expanded && isPlaying}
            />
            <TouchableOpacity
              onPress={() => setExpanded(true)}
              style={{ flex: 1, minWidth: 0, justifyContent: "center" }}
            >
              <TitleText
                title={track.title ?? ""}
                trackId={track.uri}
                active={!expanded && isPlaying}
                color={theme.onSecondaryContainer}
                fontSize={14}
              />
              <ThemedText
                type={TextType.SM}
                oneLineMode
                style={{ color: theme.onSecondaryContainer }}
              >
                {artist}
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
              onIcon="play-skip-forward"
              offIcon="play-skip-forward"
              size={24}
              color={theme.onSecondaryContainer}
              onPress={onNext}
              accessibilityRole="button"
              accessibilityLabel={t("music.next")}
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
              scrollEventThrottle={16}
              onScroll={(event) => {
                const offset = event.nativeEvent.contentOffset.y;
                scrollOffsetRef.current = offset;
                const visible = offset < VISUALIZER_SCROLL_LIMIT;
                if (visualizerInViewportRef.current !== visible) {
                  visualizerInViewportRef.current = visible;
                  setVisualizerInViewport(visible);
                }
              }}
              onContentSizeChange={(_width, height) =>
                setExpandedContentHeight((previousHeight) =>
                  previousHeight === height ? previousHeight : height,
                )
              }
              contentContainerStyle={{
                alignItems: "center",
                gap: 12,
                paddingBottom: 8,
              }}
            >
              <ThemedView style={{ width: "100%", alignItems: "center" }}>
                <TitleText
                  title={track.title ?? ""}
                  trackId={track.uri}
                  active={expanded && isPlaying}
                  color={theme.onSecondaryContainer}
                  fontSize={18}
                  textAlign="center"
                />
                <ThemedText
                  type={TextType.SM}
                  oneLineMode
                  style={{
                    width: "100%",
                    textAlign: "center",
                    color: theme.onSecondaryContainer,
                  }}
                >
                  {artist}
                </ThemedText>
              </ThemedView>

              <ThemedView style={{ width: "100%", alignItems: "center", gap: 8 }}>
                <ThemedView
                  style={{
                    flexDirection: "row",
                    padding: 3,
                    borderRadius: 18,
                    backgroundColor: theme.surface,
                    width: 220,
                  }}
                >
                  {(["artwork", "visualizer"] as const).map((mode) => (
                    <Pressable
                      key={mode}
                      accessibilityRole="radio"
                      accessibilityState={{ checked: displayMode === mode }}
                      onPress={() => {
                        setDisplayMode(mode);
                        void AsyncStorage.setItem(DISPLAY_MODE_KEY, mode).catch(
                          (error: unknown) =>
                            console.error("Could not save player display mode:", error),
                        );
                      }}
                      style={{
                        flex: 1,
                        minHeight: 36,
                        alignItems: "center",
                        justifyContent: "center",
                        borderRadius: 15,
                        backgroundColor:
                          displayMode === mode
                            ? theme.primaryContainer
                            : "transparent",
                      }}
                    >
                      <ThemedText
                        type={TextType.XSM}
                        bold={displayMode === mode}
                        style={{
                          color:
                            displayMode === mode
                              ? theme.onPrimaryContainer
                              : theme.onSurface,
                        }}
                      >
                        {t(mode === "artwork" ? "music.artwork" : "music.visualizer")}
                      </ThemedText>
                    </Pressable>
                  ))}
                </ThemedView>
                {displayMode === "artwork" ? (
                  <MusicTrackArtwork
                    uri={track.uri}
                    artwork={track.artwork}
                    size={visualizerDisplaySize}
                    borderRadius={20}
                    active={isPlaying}
                  />
                ) : (
                  <MusicVisualizerPanel
                    active={expanded && visualizerInViewport}
                    isPlaying={isPlaying}
                    visualizerEnabled={visualizerEnabled}
                    visualizerPlayer={visualizerPlayer}
                    visualizerError={visualizerError}
                    qualityMode={visualizerQuality}
                    displaySize={visualizerDisplaySize}
                    styleMode={visualizerStyle}
                  />
                )}
              </ThemedView>

              {expanded ? (
                <MusicProgressBar duration={duration} onSeek={onSeek} />
              ) : null}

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
                  color={
                    shuffleEnabled ? theme.primary : theme.onSecondaryContainer
                  }
                  onPress={() => void onShuffleChange(!shuffleEnabled)}
                  accessibilityRole="button"
                  accessibilityLabel={
                    shuffleEnabled
                      ? t("music.shuffle-on")
                      : t("music.shuffle-off")
                  }
                />
                <IconButton
                  onIcon="play-skip-back"
                  offIcon="play-skip-back"
                  size={28}
                  color={theme.onSecondaryContainer}
                  onPress={onPrevious}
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
                  accessibilityRole="button"
                  accessibilityLabel={
                    isPlaying ? t("music.pause") : t("music.play")
                  }
                />
                <IconButton
                  onIcon="play-skip-forward"
                  offIcon="play-skip-forward"
                  size={28}
                  color={theme.onSecondaryContainer}
                  onPress={onNext}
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
                      repeatMode !== "none"
                        ? theme.primary
                        : theme.onSecondaryContainer
                    }
                    onPress={() => onRepeatModeChange(nextRepeatMode)}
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
                  name={
                    volume === 0 ? "volume-mute-outline" : "volume-low-outline"
                  }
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

              <ThemedView
                style={{
                  width: "100%",
                  flexDirection: "row",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 8,
                }}
              >
                <IconButton
                  touchTargetSize={44}
                  onIcon="information-circle-outline"
                  offIcon="information-circle-outline"
                  size={22}
                  color={theme.onSurface}
                  accessibilityLabel={t("music.track-details")}
                  onPress={() => setTrackDetailsOpen(true)}
                  style={{ width: 44 }}
                />

                <TouchableOpacity
                  accessibilityRole="button"
                  accessibilityLabel={t("music.add-to-playlist")}
                  onPress={() => {
                    setPlaylistActionFailed(false);
                    setPlaylistPickerOpen(true);
                  }}
                  style={{
                    minHeight: 44,
                    flexDirection: "row",
                    alignItems: "center",
                    justifyContent: "center",
                    gap: 8,
                    paddingHorizontal: 16,
                    borderRadius: 22,
                    backgroundColor: theme.primaryContainer,
                  }}
                >
                  <Ionicons
                    name="add-circle-outline"
                    size={20}
                    color={theme.onPrimaryContainer}
                  />
                  <ThemedText subBold style={{ color: theme.onPrimaryContainer }}>
                    {t("music.add-to-playlist")}
                  </ThemedText>
                </TouchableOpacity>

                <IconButton
                  touchTargetSize={44}
                  onIcon="options-outline"
                  offIcon="options-outline"
                  size={22}
                  color={theme.onSurface}
                  accessibilityLabel={t("music.player-settings")}
                  onPress={() => setPlayerSettingsOpen(true)}
                  style={{ width: 44 }}
                />
              </ThemedView>

              {queue.length > 1 && (
                <TouchableOpacity
                  onPress={() => setQueueOpen(true)}
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    gap: 8,
                    paddingHorizontal: 16,
                    paddingVertical: 8,
                    borderRadius: 20,
                    backgroundColor: theme.primaryContainer,
                  }}
                >
                  <Ionicons
                    name="list-outline"
                    size={20}
                    color={theme.onPrimaryContainer}
                  />
                  <ThemedText
                    subBold
                    style={{ color: theme.onPrimaryContainer }}
                  >
                    {t("music.playback-queue")}
                  </ThemedText>
                </TouchableOpacity>
              )}
            </ScrollView>
          </ThemedView>
        </Animated.View>
      </Animated.View>

      <MusicTrackDetailsSheet
        open={trackDetailsOpen}
        onClose={() => setTrackDetailsOpen(false)}
        track={track}
      />

      <CustomModal
        open={playerSettingsOpen}
        onClose={() => setPlayerSettingsOpen(false)}
        title={t("music.player-settings")}
        centered
        flexStart
        body={
          <ThemedView style={{ gap: 16 }}>
            <ThemedText type={TextType.SM} bold>{t("music.visualizer-style")}</ThemedText>
            <ThemedView style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
              {(["spectrum", "symmetric", "circular", "minimal"] as const).map((styleMode) => (
                <TouchableOpacity
                  key={styleMode}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: visualizerStyle === styleMode }}
                  onPress={() => {
                    setVisualizerStyle(styleMode);
                    void AsyncStorage.setItem(VISUALIZER_STYLE_KEY, styleMode).catch(
                      (error: unknown) =>
                        console.error("Could not save visualizer style:", error),
                    );
                  }}
                  style={{
                    minHeight: 44,
                    justifyContent: "center",
                    borderRadius: 16,
                    paddingHorizontal: 12,
                    backgroundColor:
                      visualizerStyle === styleMode
                        ? theme.primaryContainer
                        : theme.surface,
                  }}
                >
                  <ThemedText
                    type={TextType.XSM}
                    bold={visualizerStyle === styleMode}
                    style={{
                      color:
                        visualizerStyle === styleMode
                          ? theme.onPrimaryContainer
                          : theme.onSurface,
                    }}
                  >
                    {t(`music.visualizer-style-${styleMode}`)}
                  </ThemedText>
                </TouchableOpacity>
              ))}
            </ThemedView>
            <ThemedText type={TextType.SM} bold>
              {t("music.visualizer-quality")}
            </ThemedText>
            <ThemedView style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
              {VISUALIZER_QUALITY_MODES.map((qualityMode) => (
                <Pressable
                  key={qualityMode}
                  accessibilityRole="radio"
                  accessibilityState={{
                    checked: visualizerQuality === qualityMode,
                  }}
                  onPress={() => {
                    visualizerQualityWasChangedRef.current = true;
                    setVisualizerQuality(qualityMode);
                    setVisualizerQualityPreferenceError(false);
                  }}
                  style={{
                    minHeight: 44,
                    alignItems: "center",
                    justifyContent: "center",
                    borderRadius: 16,
                    paddingHorizontal: 12,
                    backgroundColor:
                      visualizerQuality === qualityMode
                        ? theme.primaryContainer
                        : theme.surface,
                  }}
                >
                  <ThemedText
                    type={TextType.XSM}
                    bold={visualizerQuality === qualityMode}
                    style={{
                      color:
                        visualizerQuality === qualityMode
                          ? theme.onPrimaryContainer
                          : theme.onSurface,
                    }}
                  >
                    {t(
                      qualityMode === "batterySaver"
                        ? "music.visualizer-quality-battery"
                        : "music.visualizer-quality-high",
                    )}
                  </ThemedText>
                </Pressable>
              ))}
            </ThemedView>
            {visualizerQualityPreferenceError && (
              <ThemedText type={TextType.ERROR}>
                {t("music.visualizer-preference-error")}
              </ThemedText>
            )}
          </ThemedView>
        }
      />

      <CustomModal
        open={queueOpen}
        onClose={() => setQueueOpen(false)}
        title={t("music.playback-queue")}
        centered
        flexStart
        body={
          <ThemedView style={{ width: "100%" }}>
            {queue.length > 1 && (
              <TouchableOpacity
                accessibilityRole="button"
                onPress={() => void onClearUpcomingQueue()}
                style={{ alignSelf: "flex-end", minHeight: 44, justifyContent: "center", paddingHorizontal: 8 }}
              >
                <ThemedText type={TextType.SM} bold style={{ color: theme.error }}>
                  {t("music.clear-upcoming")}
                </ThemedText>
              </TouchableOpacity>
            )}
          <FlatList
            ref={queueListRef}
            data={queue}
            extraData={track.uri}
            keyExtractor={(item, index) => `${item.uri}:${index}`}
            style={{ maxHeight: 420 }}
            initialNumToRender={12}
            maxToRenderPerBatch={12}
            getItemLayout={(_data, index) => ({
              length: QUEUE_ROW_HEIGHT,
              offset: QUEUE_ROW_HEIGHT * index,
              index,
            })}
            onScrollToIndexFailed={({ index, averageItemLength }) => {
              queueListRef.current?.scrollToOffset({
                offset: averageItemLength * index,
                animated: false,
              });
            }}
            renderItem={({ item, index }) => {
              const isCurrent = item.uri === track.uri;
              return (
                <ThemedView
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    paddingVertical: 10,
                    gap: 10,
                  }}
                >
                  <TouchableOpacity
                    onPress={() => {
                      setQueueOpen(false);
                      onSelectQueueTrack(item);
                    }}
                    style={{ flex: 1, flexDirection: "row", alignItems: "center", gap: 10 }}
                  >
                    <MusicTrackArtwork uri={item.uri} artwork={item.artwork} size={44} borderRadius={8} active={isCurrent} />
                    <ThemedView style={{ flex: 1, minWidth: 0 }}>
                      <ThemedText oneLineMode bold={isCurrent}>
                        {item.title || item.uri}
                      </ThemedText>
                      {item.artist && (
                        <ThemedText type={TextType.SM} oneLineMode>
                          {item.artist}
                        </ThemedText>
                      )}
                    </ThemedView>
                  </TouchableOpacity>
                  {!isCurrent && (
                    <ThemedView style={{ flexDirection: "row", alignItems: "center" }}>
                      <TouchableOpacity
                        accessibilityRole="button"
                        accessibilityLabel={t("music.move-up")}
                        disabled={index === 0}
                        onPress={() => void onMoveQueueTrack(item.uri, index - 1)}
                        style={{ width: 44, height: 44, alignItems: "center", justifyContent: "center" }}
                      >
                        <Ionicons name="chevron-up" size={22} color={index === 0 ? theme.outline : theme.onBackground} />
                      </TouchableOpacity>
                      <TouchableOpacity
                        accessibilityRole="button"
                        accessibilityLabel={t("music.move-down")}
                        disabled={index >= queue.length - 1}
                        onPress={() => void onMoveQueueTrack(item.uri, index + 1)}
                        style={{ width: 44, height: 44, alignItems: "center", justifyContent: "center" }}
                      >
                        <Ionicons
                          name="chevron-down"
                          size={22}
                          color={index >= queue.length - 1 ? theme.outline : theme.onBackground}
                        />
                      </TouchableOpacity>
                      <TouchableOpacity
                        accessibilityRole="button"
                        accessibilityLabel={t("music.remove-from-queue")}
                        onPress={() => void onRemoveFromQueue(item.uri)}
                        style={{ width: 44, height: 44, alignItems: "center", justifyContent: "center" }}
                      >
                        <Ionicons name="close-circle-outline" size={22} color={theme.error} />
                      </TouchableOpacity>
                    </ThemedView>
                  )}
                </ThemedView>
              );
            }}
          />
          </ThemedView>
        }
      />

      <CustomModal
        open={playlistPickerOpen}
        onClose={() => setPlaylistPickerOpen(false)}
        title={t("music.add-to-playlist")}
        centered
        flexStart
        errMsg={
          playlistLoadFailed
            ? t("music.playlists-load-error")
            : playlistActionFailed
              ? t("music.playlist-action-error")
              : undefined
        }
        body={
          playlistsLoading ? (
            <ActivityIndicator
              color={theme.primary}
              style={{ paddingVertical: 24 }}
            />
          ) : playlistLoadFailed ? (
            <TouchableOpacity
              accessibilityRole="button"
              onPress={() => setPlaylistLoadAttempt((attempt) => attempt + 1)}
              style={{ alignSelf: "flex-end", padding: 12 }}
            >
              <ThemedText type={TextType.SM} bold>
                {t("music.retry")}
              </ThemedText>
            </TouchableOpacity>
          ) : playlists.length === 0 ? (
            <ThemedText style={{ paddingVertical: 16 }}>
              {t("music.no-playlists-to-add")}
            </ThemedText>
          ) : (
            <FlatList
              data={playlists}
              keyExtractor={(item) => item.id}
              style={{ maxHeight: 420 }}
              renderItem={({ item }) => (
                <TouchableOpacity
                  accessibilityRole="button"
                  disabled={addingToPlaylistId !== null}
                  onPress={() => void addCurrentTrackToPlaylist(item)}
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    gap: 12,
                    paddingVertical: 12,
                  }}
                >
                  <Ionicons
                    name="musical-notes-outline"
                    size={22}
                    color={theme.primary}
                  />
                  <ThemedText bold style={{ flex: 1 }}>
                    {item.name}
                  </ThemedText>
                  {addingToPlaylistId === item.id ? (
                    <ActivityIndicator color={theme.primary} />
                  ) : (
                    <Ionicons name="add" size={22} color={theme.onBackground} />
                  )}
                </TouchableOpacity>
              )}
            />
          )
        }
      />
    </View>
  );
};

const TitleText = ({
  title,
  trackId,
  active,
  color,
  fontSize,
  textAlign,
}: {
  title: string;
  trackId: string;
  active: boolean;
  color: string;
  fontSize: number;
  textAlign?: "left" | "center";
}) => (
  <MarqueeText
    text={title}
    resetKey={trackId}
    active={active}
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

export default MusicPlayerOverlay;
