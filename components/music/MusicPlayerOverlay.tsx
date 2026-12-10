import CustomModal from "@/components/CustomModal";
import CommonButton from "@/components/CommonButton";
import CustomButton from "@/components/CustomButton";
import IconButton from "@/components/IconButton";
import MarqueeText from "@/components/MarqueeText";
import { TextType, ThemedText } from "@/components/ThemedText";
import { ThemedView } from "@/components/ThemedView";
import MusicVisualizerPanel from "@/components/music/MusicVisualizerPanel";
import MusicTrackArtwork from "@/components/music/MusicTrackArtwork";
import MusicTrackDetailsSheet from "@/components/music/MusicTrackDetailsSheet";
import {
  getMusicPlayerHeightAfterGesture,
  getMusicProgressRatio,
  shouldExpandMusicPlayerAfterGesture,
} from "@/components/music/musicMotionUtils";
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
import { useInteractionPreferences } from "@/contexts/InteractionPreferencesContext";
import { useTheme } from "@/theme/ThemeContext";
import { motion, resolveMusicMotionPreferences } from "@/theme/motion";
import { useCommonStyles } from "@/utils/useCommonStyles";
import { triggerHapticFeedback } from "@/utils/haptics";
import { formatMillisecondsToClockTime } from "@/utils/utils";
import Slider from "@react-native-community/slider";
import { Ionicons } from "@expo/vector-icons";
import type { AudioPlayer, AudioPlaylistLoopMode } from "expo-audio";
import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  ActivityIndicator,
  AppState,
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
  FadeInDown,
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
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
const VISUALIZER_SCROLL_LIMIT = 240;
const QUEUE_ROW_HEIGHT = 64;
const DISPLAY_MODE_KEY = "music.player.displayMode";
const VISUALIZER_STYLE_KEY = "music.player.visualizerStyle";
const VISUALIZER_QUALITY_KEY = "music.visualizer.quality";
const ARTWORK_PRESENTATION_KEY = "music.player.artworkPresentation";

type ArtworkPresentationStyle =
  | "static"
  | "breathing"
  | "vinyl"
  | "floating"
  | "ripple";

const isVisualizerQualityMode = (
  value: string | null,
): value is VisualizerQualityMode =>
  VISUALIZER_QUALITY_MODES.some((mode) => mode === value);

const MusicProgressBar = memo(function MusicProgressBar({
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

const MusicMiniProgress = memo(function MusicMiniProgress({
  duration,
  playing,
  color,
  trackId,
}: {
  duration: number;
  playing: boolean;
  color: string;
  trackId: string;
}) {
  const position = useAudioPosition();
  const previousTrackId = useRef(trackId);
  const progress = useSharedValue(0);
  const motionStyle = useAnimatedStyle(() => ({
    width: `${progress.value * 100}%`,
  }));

  useEffect(() => {
    const target = getMusicProgressRatio(position, duration);
    const trackChanged = previousTrackId.current !== trackId;
    previousTrackId.current = trackId;
    progress.value = trackChanged
      ? 0
      : !playing
        ? target
        : withTiming(target, {
            duration: 450,
            easing: Easing.linear,
          });
  }, [duration, playing, position, progress, trackId]);

  if (duration <= 0) return null;

  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no"
      style={[
        {
          position: "absolute",
          left: 8,
          right: 8,
          bottom: 0,
          height: 2,
          borderRadius: 1,
          overflow: "hidden",
          backgroundColor: "transparent",
        },
      ]}
    >
      <Animated.View
        style={[
          {
            height: "100%",
            borderRadius: 1,
            backgroundColor: color,
          },
          motionStyle,
        ]}
      />
    </View>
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
  const {
    hapticsEnabled,
    hapticsReady,
    motionPreferences,
    reducedMotion,
  } = useInteractionPreferences();
  const motionSettings = resolveMusicMotionPreferences(
    motionPreferences,
    reducedMotion,
  );
  const [expanded, setExpanded] = useState(false);
  const [appActive, setAppActive] = useState(
    AppState.currentState === "active",
  );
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
  const [displaySegmentWidth, setDisplaySegmentWidth] = useState(0);
  const [artworkPresentation, setArtworkPresentation] =
    useState<ArtworkPresentationStyle>("vinyl");
  const [artworkPreferenceError, setArtworkPreferenceError] = useState(false);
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
  const gestureStartHeight = useRef(MINI_PLAYER_HEIGHT);
  const isDraggingPlayer = useRef(false);
  const sheetHeight = useSharedValue(MINI_PLAYER_HEIGHT);
  const displayModeProgress = useSharedValue(0);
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
    opacity: interpolate(sheetHeight.value, [
      MINI_PLAYER_HEIGHT,
      expandedHeight,
    ], [1, 0]),
  }));
  const expandedStyle = useAnimatedStyle(() => ({
    opacity: interpolate(sheetHeight.value, [
      MINI_PLAYER_HEIGHT,
      expandedHeight,
    ], [0, 1]),
  }));
  const backdropStyle = useAnimatedStyle(() => ({
    opacity: interpolate(sheetHeight.value, [
      MINI_PLAYER_HEIGHT,
      expandedHeight,
    ], [0, 0.3]),
  }));
  const displayModeIndicatorStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: displayModeProgress.value * displaySegmentWidth }],
  }));

  useEffect(() => {
    displayModeProgress.value = motionSettings.enabled
      ? withTiming(displayMode === "artwork" ? 0 : 1, {
          duration: motionSettings.transitionDuration,
          easing: Easing.out(Easing.quad),
        })
      : displayMode === "artwork"
        ? 0
        : 1;
  }, [
    displayMode,
    displayModeProgress,
    motionSettings.enabled,
    motionSettings.transitionDuration,
  ]);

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
    if (isDraggingPlayer.current) return;
    const targetHeight = expanded ? expandedHeight : MINI_PLAYER_HEIGHT;
    if (!motionSettings.enabled) {
      sheetHeight.value = targetHeight;
      return;
    }
    sheetHeight.value = withSpring(targetHeight, motion.music.playerSpring);
  }, [
    expanded,
    expandedHeight,
    motionSettings.enabled,
    sheetHeight,
  ]);

  useEffect(() => {
    const subscription = AppState.addEventListener("change", (state) => {
      setAppActive(state === "active");
    });
    return () => subscription.remove();
  }, []);

  const requestArtworkPresentation = (style: ArtworkPresentationStyle) => {
    setArtworkPresentation(style);
    setArtworkPreferenceError(false);
    void AsyncStorage.setItem(ARTWORK_PRESENTATION_KEY, style).catch(
      (error: unknown) => {
        console.error("Could not save artwork presentation preference:", error);
        setArtworkPreferenceError(true);
      },
    );
    triggerHapticFeedback("selection", hapticsReady && hapticsEnabled);
  };

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onPanResponderGrant: () => {
          isDraggingPlayer.current = true;
          gestureStartHeight.current = sheetHeight.value;
        },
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
        onPanResponderMove: (_event, gestureState) => {
          sheetHeight.value = getMusicPlayerHeightAfterGesture(
            gestureStartHeight.current,
            gestureState.dy,
            MINI_PLAYER_HEIGHT,
            expandedHeight,
          );
        },
        onPanResponderRelease: (_event, gestureState) => {
          isDraggingPlayer.current = false;
          const releaseHeight = getMusicPlayerHeightAfterGesture(
            gestureStartHeight.current,
            gestureState.dy,
            MINI_PLAYER_HEIGHT,
            expandedHeight,
          );
          const draggedDistance = releaseHeight - MINI_PLAYER_HEIGHT;
          const shouldExpand = shouldExpandMusicPlayerAfterGesture(
            draggedDistance,
            expandedHeight - MINI_PLAYER_HEIGHT,
            gestureState.vy,
          );
          if (expanded && scrollOffsetRef.current > 1) {
            setExpanded(true);
            return;
          }
          if (shouldExpand !== expanded) {
            triggerHapticFeedback("light", hapticsReady && hapticsEnabled);
          } else {
            sheetHeight.value = motionSettings.enabled
              ? withSpring(
                  expanded ? expandedHeight : MINI_PLAYER_HEIGHT,
                  motion.music.playerSpring,
                )
              : expanded
                ? expandedHeight
                : MINI_PLAYER_HEIGHT;
          }
          setExpanded(shouldExpand);
        },
        onPanResponderTerminate: () => {
          isDraggingPlayer.current = false;
          sheetHeight.value = withSpring(
            expanded ? expandedHeight : MINI_PLAYER_HEIGHT,
            motion.music.playerSpring,
          );
        },
      }),
    [
      expanded,
      expandedHeight,
      hapticsEnabled,
      hapticsReady,
      motionSettings.enabled,
      sheetHeight,
    ],
  );

  useEffect(() => {
    let active = true;
    void Promise.all([
      AsyncStorage.getItem(DISPLAY_MODE_KEY),
      AsyncStorage.getItem(VISUALIZER_STYLE_KEY),
      AsyncStorage.getItem(VISUALIZER_QUALITY_KEY),
      AsyncStorage.getItem(ARTWORK_PRESENTATION_KEY),
    ])
      .then(([savedDisplayMode, savedVisualizerStyle, savedVisualizerQuality, savedArtworkPresentation]) => {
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
        if (
          savedArtworkPresentation === "static" ||
          savedArtworkPresentation === "breathing" ||
          savedArtworkPresentation === "vinyl" ||
          savedArtworkPresentation === "floating" ||
          savedArtworkPresentation === "ripple"
        ) {
          setArtworkPresentation(savedArtworkPresentation);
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
    if (!visualizerQualityLoaded || artworkPresentation === "static") return;
    let active = true;
    void AsyncStorage.setItem(
      ARTWORK_PRESENTATION_KEY,
      artworkPresentation,
    )
      .then(() => {
        if (active) setArtworkPreferenceError(false);
      })
      .catch((error: unknown) => {
        console.error("Could not save artwork presentation preference:", error);
        if (active) setArtworkPreferenceError(true);
      });
    return () => {
      active = false;
    };
  }, [artworkPresentation, visualizerQualityLoaded]);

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
      triggerHapticFeedback("success", hapticsReady && hapticsEnabled);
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
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t("music.collapse-player")}
          style={{ flex: 1 }}
          onPress={() => {
            triggerHapticFeedback("light", hapticsReady && hapticsEnabled);
            setExpanded(false);
          }}
        />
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
              overflow: "hidden",
            }}
          >
            <MusicTrackArtwork
              uri={track.uri}
              artwork={track.artwork}
              size={48}
              borderRadius={10}
              active={!expanded && isPlaying}
              motionActive={false}
              presentationStyle={artworkPresentation}
            />
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel={t("music.expand-player")}
              onPress={() => setExpanded(true)}
              style={{
                flex: 1,
                minWidth: 0,
                minHeight: 44,
                justifyContent: "center",
              }}
            >
              <Animated.View
                key={track.uri}
                entering={FadeInDown.duration(
                  motionSettings.transitionDuration,
                )}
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
              </Animated.View>
            </TouchableOpacity>
            <IconButton
              isOn={isPlaying}
              onIcon="pause"
              offIcon="play"
              loading={isLoading}
              size={32}
              color={theme.onSecondaryContainer}
              onPress={onPlayPause}
              animatePress
              hapticFeedback="light"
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
              animatePress
              hapticFeedback="light"
              accessibilityRole="button"
              accessibilityLabel={t("music.next")}
            />
            {!expanded && track.kind !== "radio" && !track.station && (
              <MusicMiniProgress
                duration={duration}
                playing={isPlaying}
                color={theme.primary}
                trackId={track.uri}
              />
            )}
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
                  onLayout={(event) =>
                    setDisplaySegmentWidth(
                      Math.max(0, (event.nativeEvent.layout.width - 6) / 2),
                    )
                  }
                  style={{
                    flexDirection: "row",
                    padding: 3,
                    borderRadius: 18,
                    backgroundColor: theme.surface,
                    width: 220,
                    position: "relative",
                  }}
                >
                  <Animated.View
                    pointerEvents="none"
                    style={[
                      {
                        position: "absolute",
                        top: 3,
                        bottom: 3,
                        left: 3,
                        borderRadius: 15,
                        backgroundColor: theme.primaryContainer,
                        width: displaySegmentWidth,
                      },
                      displayModeIndicatorStyle,
                    ]}
                  />
                  {(["artwork", "visualizer"] as const).map((mode) => (
                    <Pressable
                      key={mode}
                      accessibilityRole="radio"
                      accessibilityLabel={t(
                        mode === "artwork" ? "music.artwork" : "music.visualizer",
                      )}
                      accessibilityState={{ checked: displayMode === mode }}
                      onPress={() => {
                        triggerHapticFeedback(
                          "selection",
                          hapticsReady && hapticsEnabled,
                        );
                        setDisplayMode(mode);
                        void AsyncStorage.setItem(DISPLAY_MODE_KEY, mode).catch(
                          (error: unknown) =>
                            console.error("Could not save player display mode:", error),
                        );
                      }}
                      style={{
                        flex: 1,
                        minHeight: 44,
                        alignItems: "center",
                        justifyContent: "center",
                        borderRadius: 15,
                        backgroundColor: "transparent",
                        zIndex: 1,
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
                    motionActive={
                      expanded &&
                      appActive &&
                      isPlaying &&
                      displayMode === "artwork"
                    }
                    presentationStyle={artworkPresentation}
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
                <MusicProgressBar
                  duration={duration}
                  trackId={track.uri}
                  onSeek={onSeek}
                />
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
                  animatePress
                  hapticFeedback="selection"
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
                      repeatMode !== "none"
                        ? theme.primary
                        : theme.onSecondaryContainer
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
                  animatePress
                  hapticFeedback="light"
                  style={{ width: 44 }}
                />

                <CommonButton
                  iconName="add-circle-outline"
                  iconSize={20}
                  text={t("music.add-to-playlist")}
                  textType={TextType.SM}
                  variant="primary"
                  accessibilityLabel={t("music.add-to-playlist")}
                  onPress={() => {
                    setPlaylistActionFailed(false);
                    setPlaylistPickerOpen(true);
                  }}
                  animatePress
                  hapticFeedback="light"
                  style={{
                    minHeight: 44,
                    flexDirection: "row",
                    alignItems: "center",
                    justifyContent: "center",
                    gap: 8,
                    paddingHorizontal: 16,
                  }}
                  iconColor={theme.onPrimaryContainer}
                  bold
                />

                <IconButton
                  touchTargetSize={44}
                  onIcon="options-outline"
                  offIcon="options-outline"
                  size={22}
                  color={theme.onSurface}
                  accessibilityLabel={t("music.player-settings")}
                  onPress={() => setPlayerSettingsOpen(true)}
                  animatePress
                  hapticFeedback="light"
                  style={{ width: 44 }}
                />
              </ThemedView>

              {queue.length > 1 && (
                <CommonButton
                  iconName="list-outline"
                  iconSize={20}
                  text={t("music.playback-queue")}
                  textType={TextType.SM}
                  variant="primary"
                  accessibilityLabel={t("music.playback-queue")}
                  onPress={() => setQueueOpen(true)}
                  animatePress
                  hapticFeedback="light"
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    gap: 8,
                    paddingHorizontal: 16,
                    minHeight: 44,
                  }}
                  iconColor={theme.onPrimaryContainer}
                  textColor={theme.onPrimaryContainer}
                  bold
                />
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
            <ThemedText type={TextType.SM} bold>
              {t("music.artwork-presentation")}
            </ThemedText>
            <ThemedView
              style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}
            >
              {(
                [
                  "static",
                  "breathing",
                  "vinyl",
                  "floating",
                  "ripple",
                ] as const
              ).map((styleMode) => (
                <Pressable
                  key={styleMode}
                  accessibilityRole="radio"
                  accessibilityLabel={t(`music.artwork-style-${styleMode}`)}
                  accessibilityState={{
                    checked: artworkPresentation === styleMode,
                  }}
                  onPress={() => requestArtworkPresentation(styleMode)}
                  style={{
                    minHeight: 44,
                    alignItems: "center",
                    justifyContent: "center",
                    borderRadius: 16,
                    paddingHorizontal: 12,
                    backgroundColor:
                      artworkPresentation === styleMode
                        ? theme.primaryContainer
                        : theme.surface,
                  }}
                >
                  <ThemedText
                    type={TextType.XSM}
                    bold={artworkPresentation === styleMode}
                    style={{
                      color:
                        artworkPresentation === styleMode
                          ? theme.onPrimaryContainer
                          : theme.onSurface,
                    }}
                  >
                    {t(`music.artwork-style-${styleMode}`)}
                  </ThemedText>
                </Pressable>
              ))}
            </ThemedView>
            {artworkPreferenceError && (
              <ThemedText type={TextType.ERROR}>
                {t("music.artwork-preference-error")}
              </ThemedText>
            )}
            <ThemedText type={TextType.SM} bold>{t("music.visualizer-style")}</ThemedText>
            <ThemedView style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
              {(["spectrum", "symmetric", "circular", "minimal"] as const).map((styleMode) => (
                <TouchableOpacity
                  key={styleMode}
                  accessibilityRole="radio"
                  accessibilityLabel={t(`music.visualizer-style-${styleMode}`)}
                  accessibilityState={{ checked: visualizerStyle === styleMode }}
                  onPress={() => {
                    triggerHapticFeedback(
                      "selection",
                      hapticsReady && hapticsEnabled,
                    );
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
                  accessibilityLabel={t(
                    qualityMode === "batterySaver"
                      ? "music.visualizer-quality-battery"
                      : "music.visualizer-quality-high",
                  )}
                  accessibilityState={{
                    checked: visualizerQuality === qualityMode,
                  }}
                  onPress={() => {
                    triggerHapticFeedback(
                      "selection",
                      hapticsReady && hapticsEnabled,
                    );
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
              <CustomButton
                title={t("music.clear-upcoming")}
                variant="destructive"
                size="small"
                textType={TextType.SM}
                accessibilityLabel={t("music.clear-upcoming")}
                onPress={() => void onClearUpcomingQueue()}
                hapticFeedback="medium"
                style={{ alignSelf: "flex-end", minHeight: 44 }}
              />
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
                    accessibilityRole="button"
                    accessibilityLabel={`${item.title || item.uri}, ${item.artist ?? ""}`}
                    accessibilityState={{ selected: isCurrent }}
                    onPress={() => {
                      setQueueOpen(false);
                      onSelectQueueTrack(item);
                    }}
                    style={{
                      flex: 1,
                      minHeight: 44,
                      flexDirection: "row",
                      alignItems: "center",
                      gap: 10,
                    }}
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
                      <IconButton
                        onIcon="chevron-up"
                        offIcon="chevron-up"
                        size={22}
                        color={index === 0 ? theme.outline : theme.onBackground}
                        accessibilityLabel={t("music.move-up")}
                        disabled={index === 0}
                        onPress={() => void onMoveQueueTrack(item.uri, index - 1)}
                        touchTargetSize={44}
                      />
                      <IconButton
                        onIcon="chevron-down"
                        offIcon="chevron-down"
                        size={22}
                        color={
                          index >= queue.length - 1
                            ? theme.outline
                            : theme.onBackground
                        }
                        accessibilityLabel={t("music.move-down")}
                        disabled={index >= queue.length - 1}
                        onPress={() => void onMoveQueueTrack(item.uri, index + 1)}
                        touchTargetSize={44}
                      />
                      <IconButton
                        onIcon="close-circle-outline"
                        offIcon="close-circle-outline"
                        size={22}
                        color={theme.error}
                        accessibilityLabel={t("music.remove-from-queue")}
                        onPress={() => void onRemoveFromQueue(item.uri)}
                        touchTargetSize={44}
                      />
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
            <CustomButton
              title={t("music.retry")}
              variant="secondary"
              size="small"
              textType={TextType.SM}
              onPress={() => setPlaylistLoadAttempt((attempt) => attempt + 1)}
              style={{ alignSelf: "flex-end", minHeight: 44 }}
            />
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
                  accessibilityLabel={item.name}
                  disabled={addingToPlaylistId !== null}
                  accessibilityState={{
                    disabled: addingToPlaylistId !== null,
                    busy: addingToPlaylistId === item.id,
                  }}
                  onPress={() => void addCurrentTrackToPlaylist(item)}
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    gap: 12,
                    minHeight: 44,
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
