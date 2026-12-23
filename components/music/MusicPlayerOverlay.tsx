import { MusicMiniProgress,MusicProgressBar } from "./MusicPlayerProgress";
import MusicQueuePanel from "./MusicQueuePanel";
import MusicPlaybackControls from "./MusicPlaybackControls";
import MusicPlayerDisplay from "./MusicPlayerDisplay";
import CustomModal from "@/components/CustomModal";
import CustomButton from "@/components/CustomButton";
import IconButton from "@/components/IconButton";
import MarqueeText from "@/components/MarqueeText";
import { TextType,ThemedText } from "@/components/ThemedText";
import { ThemedView } from "@/components/ThemedView";
import MusicTrackArtwork from "@/components/music/MusicTrackArtwork";
import MusicTrackDetailsSheet from "@/components/music/MusicTrackDetailsSheet";
import SmartTaggerSettings from "@/components/music/ai-tagging/SmartTaggerSettings";
import {
  MINI_PLAYER_CARD_HEIGHT,
  MINI_PLAYER_CORNER_RADIUS,
  MINI_PLAYER_HEIGHT,
} from "@/components/music/miniPlayerLayout";
import {
getMusicPlayerHeightAfterGesture,
getMusicPlayerSheetTranslateY,
shouldExpandMusicPlayerAfterGesture,
} from "@/components/music/musicMotionUtils";
import {
VISUALIZER_QUALITY_MODES,
type VisualizerQualityMode,
} from "@/components/music/visualizerProcessing";
import AsyncStorage from "@react-native-async-storage/async-storage";
import {
addTracksToPlaylist,
createPlaylist,
listPlaylists,
type Playlist,
} from "@/services/music/playlistStore";
import CreatePlaylistEmptyState from "@/components/music/CreatePlaylistEmptyState";
import { type AudioTrack } from "@/contexts/AudioPlayerContext";
import { useInteractionPreferences } from "@/contexts/InteractionPreferencesContext";
import { useTheme } from "@/theme/ThemeContext";
import { motion,resolveMusicMotionPreferences } from "@/theme/motion";
import { useCommonStyles } from "@/utils/useCommonStyles";
import { triggerHapticFeedback } from "@/utils/haptics";
import { Ionicons } from "@expo/vector-icons";
import { Image } from "expo-image";
import type { AudioPlayer,AudioPlaylistLoopMode } from "expo-audio";
import { memo, useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import {
GestureDetector,
useNativeGesture,
usePanGesture,
} from "react-native-gesture-handler";
import {
ActivityIndicator,
AppState,
Alert,
BackHandler,
FlatList,
Pressable,
ScrollView,
StyleSheet,
Switch,
useWindowDimensions,
View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import TouchableOpacity from "@/components/PressedButton";
import { scheduleOnRN } from "react-native-worklets";
import Animated,{
Easing,
FadeIn,
FadeInDown,
FadeInUp,
cancelAnimation,
useDerivedValue,
useAnimatedScrollHandler,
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
  /**
   * Changing this value expands the player (e.g. a screen outside Music
   * started playback and navigated here). Undefined/0 never expands.
   */
  expandRequestKey?: number;
  /** "Remember playback session" preference (owned by AudioPlayerContext). */
  rememberSession: boolean;
  onRememberSessionChange: (enabled: boolean) => Promise<void>;
};

const VISUALIZER_SCROLL_LIMIT = 240;
const DISPLAY_MODE_KEY = "music.player.displayMode";
const VISUALIZER_STYLE_KEY = "music.player.visualizerStyle";
const VISUALIZER_QUALITY_KEY = "music.visualizer.quality";
const ARTWORK_PRESENTATION_KEY = "music.player.artworkPresentation";
const VISUALIZER_ALLOWED_KEY = "music.player.visualizerAllowed";

type ArtworkPresentationStyle = "static" | "vinyl";

const isVisualizerQualityMode = (
  value: string | null,
): value is VisualizerQualityMode =>
  VISUALIZER_QUALITY_MODES.some((mode) => mode === value);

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
  expandRequestKey,
  rememberSession,
  onRememberSessionChange,
}: MusicPlayerOverlayProps) => {
  const { theme } = useTheme();
  const insets = useSafeAreaInsets();
  const { width: windowWidth } = useWindowDimensions();
  const commonStyles = useCommonStyles();
  const { t } = useTranslation();
  const { hapticsEnabled, hapticsReady, motionPreferences, reducedMotion } =
    useInteractionPreferences();
  const motionSettings = resolveMusicMotionPreferences(
    motionPreferences,
    reducedMotion,
  );
  const [expanded, setExpanded] = useState(false);
  useEffect(() => {
    if (expandRequestKey) setExpanded(true);
  }, [expandRequestKey]);
  // True only once the expand animation has finished; heavy expanded-only
  // work (visualizer handoff, vinyl rotation, marquee) waits for it so it
  // never competes with the sheet spring.
  const [expandedSettled, setExpandedSettled] = useState(false);
  const [appActive, setAppActive] = useState(
    AppState.currentState === "active",
  );
  const [queueOpen, setQueueOpen] = useState(false);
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
  const [displayMode, setDisplayMode] = useState<"artwork" | "visualizer">(
    "artwork",
  );
  const [displaySegmentWidth, setDisplaySegmentWidth] = useState(0);
  const [artworkPresentation, setArtworkPresentation] =
    useState<ArtworkPresentationStyle>("vinyl");
  const [artworkPreferenceError, setArtworkPreferenceError] = useState(false);
  const [visualizerStyle, setVisualizerStyle] = useState<
    "spectrum" | "symmetric" | "circular" | "minimal"
  >("circular");
  const [visualizerQuality, setVisualizerQuality] =
    useState<VisualizerQualityMode>("highQuality");
  const [visualizerQualityLoaded, setVisualizerQualityLoaded] = useState(false);
  const [
    visualizerQualityPreferenceError,
    setVisualizerQualityPreferenceError,
  ] = useState(false);
  const visualizerQualityWasChangedRef = useRef(false);
  // User switch to turn the visualizer on. Off by default: the player shows
  // artwork and never starts audio sampling until the user opts in.
  const [visualizerAllowed, setVisualizerAllowed] = useState(false);
  const [visualizerAllowedError, setVisualizerAllowedError] = useState(false);
  const [rememberSessionError, setRememberSessionError] = useState(false);
  const [visualizerInViewport, setVisualizerInViewport] = useState(true);
  const [containerHeight, setContainerHeight] = useState(0);
  const [expandedContentHeight, setExpandedContentHeight] = useState(0);
  const scrollOffset = useSharedValue(0);
  const visualizerInViewportValue = useSharedValue(true);
  const gestureStartHeight = useSharedValue(MINI_PLAYER_HEIGHT);
  const isDraggingPlayer = useRef(false);
  const sheetHeight = useSharedValue(MINI_PLAYER_HEIGHT);
  const displayModeProgress = useSharedValue(0);
  const maxExpandedHeight = Math.max(
    MINI_PLAYER_HEIGHT,
    Math.min(containerHeight * 0.9, 760),
  );
  // Keep the scroll viewport stable while the outer sheet reveals its contents.
  const expandedHeight = expandedContentHeight > 0
    ? Math.min(maxExpandedHeight, Math.max(MINI_PLAYER_HEIGHT, expandedContentHeight + 96))
    : maxExpandedHeight;
  // Slide a fixed-height sheet instead of animating its height, so drag and
  // spring frames never re-run layout for the expanded content.
  const sheetStyle = useAnimatedStyle(() => ({
    transform: [
      {
        translateY: getMusicPlayerSheetTranslateY(
          maxExpandedHeight,
          sheetHeight.value,
          expandedHeight,
        ),
      },
    ],
  }));
  const expansion = useDerivedValue(() => {
    const travel = Math.max(1, expandedHeight - MINI_PLAYER_HEIGHT);
    return Math.min(1, Math.max(0, (sheetHeight.value - MINI_PLAYER_HEIGHT) / travel));
  });
  const animateSheet = motionSettings.enabled;
  // Crossfade over the first part of the drag so the sheet never looks empty.
  const reveal = useDerivedValue(() =>
    Math.min(1, Math.max(0, (expansion.value - 0.04) / 0.2)),
  );
  const miniStyle = useAnimatedStyle(() => ({
    opacity: 1 - reveal.value,
    transform: [{ translateY: animateSheet ? -reveal.value * 12 : 0 }],
  }));
  const expandedStyle = useAnimatedStyle(() => ({
    opacity: reveal.value,
    transform: [{ translateY: animateSheet ? (1 - reveal.value) * 18 : 0 }],
  }));
  // The sheet surface is transparent while collapsed so only the floating
  // mini card is visible; it fades in together with the expanded content.
  const sheetSurfaceStyle = useAnimatedStyle(() => ({
    opacity: reveal.value,
  }));
  const backdropStyle = useAnimatedStyle(() => ({
    opacity: expansion.value * 0.3,
  }));
  const displayModeIndicatorStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: displayModeProgress.value * displaySegmentWidth },
    ],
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
    if (!expanded) setExpandedSettled(false);
    if (isDraggingPlayer.current) return;
    const targetHeight = expanded ? expandedHeight : MINI_PLAYER_HEIGHT;
    if (!motionSettings.enabled) {
      sheetHeight.value = targetHeight;
      if (expanded) setExpandedSettled(true);
      return;
    }
    sheetHeight.value = withSpring(
      targetHeight,
      motion.music.playerSpring,
      (finished) => {
        "worklet";
        if (finished && expanded) scheduleOnRN(setExpandedSettled, true);
      },
    );
  }, [expanded, expandedHeight, motionSettings.enabled, sheetHeight]);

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

  const requestVisualizerAllowed = (allowed: boolean) => {
    setVisualizerAllowed(allowed);
    setVisualizerAllowedError(false);
    void AsyncStorage.setItem(VISUALIZER_ALLOWED_KEY, String(allowed)).catch(
      (error: unknown) => {
        console.error("Could not save visualizer on/off preference:", error);
        setVisualizerAllowedError(true);
      },
    );
    triggerHapticFeedback("selection", hapticsReady && hapticsEnabled);
  };
  const requestRememberSession = (enabled: boolean) => {
    setRememberSessionError(false);
    void onRememberSessionChange(enabled).catch((error: unknown) => {
      console.error("Could not save the playback session preference:", error);
      setRememberSessionError(true);
    });
    triggerHapticFeedback("selection", hapticsReady && hapticsEnabled);
  };
  const effectiveDisplayMode = visualizerAllowed ? displayMode : "artwork";

  const updatePlayerDragging = useCallback((isDragging: boolean) => {
    isDraggingPlayer.current = isDragging;
  }, []);
  const finishPlayerPan = useCallback(
    (nextExpanded: boolean | null, shouldHaptic: boolean) => {
      isDraggingPlayer.current = false;
      if (shouldHaptic) {
        triggerHapticFeedback("light", hapticsReady && hapticsEnabled);
      }
      if (nextExpanded !== null) setExpanded(nextExpanded);
    },
    [hapticsEnabled, hapticsReady],
  );
  const scrollGesture = useNativeGesture();
  const scrollHandler = useAnimatedScrollHandler({
    onScroll: (event) => {
      "worklet";
      const offset = event.contentOffset.y;
      scrollOffset.value = offset;
      const visible = offset < VISUALIZER_SCROLL_LIMIT;
      if (visualizerInViewportValue.value !== visible) {
        visualizerInViewportValue.value = visible;
        scheduleOnRN(setVisualizerInViewport, visible);
      }
    },
  });
  const panGesture = usePanGesture({
    activeOffsetY: expanded ? 8 : -8,
    failOffsetX: [-8, 8],
    simultaneousWith: scrollGesture,
    onActivate: () => {
      "worklet";
      cancelAnimation(sheetHeight);
      gestureStartHeight.value = sheetHeight.value;
      scheduleOnRN(updatePlayerDragging, true);
    },
    onUpdate: (event) => {
      "worklet";
      if (expanded && scrollOffset.value > 1) return;
      sheetHeight.value = getMusicPlayerHeightAfterGesture(
        gestureStartHeight.value,
        event.translationY,
        MINI_PLAYER_HEIGHT,
        expandedHeight,
      );
    },
    onDeactivate: (event) => {
      "worklet";
      if (event.canceled) {
        const target = expanded ? expandedHeight : MINI_PLAYER_HEIGHT;
        sheetHeight.value = motionSettings.enabled
          ? withSpring(target, motion.music.playerSpring)
          : target;
        scheduleOnRN(finishPlayerPan, null, false);
        return;
      }

      const releaseHeight = getMusicPlayerHeightAfterGesture(
        gestureStartHeight.value,
        event.translationY,
        MINI_PLAYER_HEIGHT,
        expandedHeight,
      );
      if (expanded && scrollOffset.value > 1) {
        sheetHeight.value = motionSettings.enabled
          ? withSpring(expandedHeight, motion.music.playerSpring)
          : expandedHeight;
        scheduleOnRN(finishPlayerPan, null, false);
        return;
      }

      const shouldExpand = shouldExpandMusicPlayerAfterGesture(
        releaseHeight - MINI_PLAYER_HEIGHT,
        expandedHeight - MINI_PLAYER_HEIGHT,
        event.velocityY / 1000,
        expanded,
      );
      if (shouldExpand === expanded) {
        const target = expanded ? expandedHeight : MINI_PLAYER_HEIGHT;
        sheetHeight.value = motionSettings.enabled
          ? withSpring(target, motion.music.playerSpring)
          : target;
      }
      scheduleOnRN(
        finishPlayerPan,
        shouldExpand,
        shouldExpand !== expanded,
      );
    },
  });

  useEffect(() => {
    let active = true;
    void Promise.all([
      AsyncStorage.getItem(DISPLAY_MODE_KEY),
      AsyncStorage.getItem(VISUALIZER_STYLE_KEY),
      AsyncStorage.getItem(VISUALIZER_QUALITY_KEY),
      AsyncStorage.getItem(ARTWORK_PRESENTATION_KEY),
      AsyncStorage.getItem(VISUALIZER_ALLOWED_KEY),
    ])
      .then(
        ([
          savedDisplayMode,
          savedVisualizerStyle,
          savedVisualizerQuality,
          savedArtworkPresentation,
          savedVisualizerAllowed,
        ]) => {
          if (!active) return;
          if (savedVisualizerAllowed === "true") setVisualizerAllowed(true);
          if (
            savedDisplayMode === "artwork" ||
            savedDisplayMode === "visualizer"
          ) {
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
            savedArtworkPresentation === "vinyl"
          ) {
            setArtworkPresentation(savedArtworkPresentation);
          }
        },
      )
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
    if (!visualizerQualityLoaded) return;
    let active = true;
    void AsyncStorage.setItem(ARTWORK_PRESENTATION_KEY, artworkPresentation)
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
    if (!visualizerQualityLoaded || !visualizerQualityWasChangedRef.current) {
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
    const subscription = BackHandler.addEventListener(
      "hardwareBackPress",
      () => {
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
      },
    );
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
  const visualizerDisplaySize = Math.min(
    Math.max(containerHeight - 400, 160),
    Math.max(160, windowWidth - 96),
    260,
  );
  const showBackdropArtwork =
    expandedSettled && !!track.artwork && motionSettings.artworkAnimations;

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

      <View
        pointerEvents="box-none"
        // Clip the portion of the sheet that slides below the safe area.
        style={{
          position: "absolute",
          top: 0,
          bottom: insets.bottom,
          left: 0,
          right: 0,
          overflow: "hidden",
        }}
      >
      <GestureDetector gesture={panGesture}>
        <Animated.View
          style={[
            {
              position: "absolute",
              // Keep the sheet's layout inside the host for hit testing.
              // Its top stays fixed as the content height is measured.
              bottom: maxExpandedHeight - expandedHeight,
              left: 0,
              right: 0,
              height: expandedHeight,
              paddingHorizontal: 12,
              paddingTop: 10,
              paddingBottom: 10,
              borderTopLeftRadius: 24,
              borderTopRightRadius: 24,
              overflow: "hidden",
              // Only the expanded surface casts a shadow; the floating card
              // owns its own elevation while collapsed.
              ...(expanded ? commonStyles.lightShadow : null),
            },
            sheetStyle,
          ]}
        >
        <Animated.View
          pointerEvents="none"
          style={[
            StyleSheet.absoluteFill,
            { backgroundColor: theme.secondaryContainer },
            sheetSurfaceStyle,
          ]}
        />
        {showBackdropArtwork && (
          <Animated.View
            pointerEvents="none"
            style={[
              { position: "absolute", top: 0, left: 0, right: 0, bottom: 0 },
              expandedStyle,
            ]}
          >
            <Image
              source={{ uri: track.artwork }}
              blurRadius={40}
              contentFit="cover"
              transition={motion.music.artworkCrossfadeDuration}
              style={{ flex: 1, opacity: 0.22 }}
              accessibilityElementsHidden
            />
          </Animated.View>
        )}
        <Animated.View
          pointerEvents={expanded ? "none" : "auto"}
          entering={
            motionSettings.entranceAnimations
              ? FadeInUp.duration(motionSettings.transitionDuration)
              : undefined
          }
          style={[
            {
              position: "absolute",
              // The sheet is translated down, so only its TOP slice is on
              // screen when collapsed. Yoga adds the sheet's padding to
              // absolute insets: left/right 0 keeps the 12dp side margins,
              // and top -10 cancels the top padding so the card fills the
              // slice flush with the safe-area line. Only the top corners
              // are rounded.
              left: 0,
              right: 0,
              top: -10,
              height: MINI_PLAYER_CARD_HEIGHT,
              borderTopLeftRadius: MINI_PLAYER_CORNER_RADIUS,
              borderTopRightRadius: MINI_PLAYER_CORNER_RADIUS,
              backgroundColor: theme.miniPlayerBackground,
              shadowColor: theme.shadow,
              shadowOffset: { width: 0, height: 4 },
              shadowOpacity: 0.18,
              shadowRadius: 10,
              elevation: 6,
            },
            miniStyle,
          ]}
        >
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t("music.expand-player")}
            onPress={() => setExpanded(true)}
            hitSlop={8}
            style={{
              alignSelf: "center",
              paddingTop: 10,
              paddingBottom: 4,
              paddingHorizontal: 16,
            }}
          >
            <View
              style={{
                width: 36,
                height: 4,
                borderRadius: 2,
                backgroundColor: theme.miniPlayerHandle,
              }}
            />
          </Pressable>
          <View
            style={{
              flex: 1,
              flexDirection: "row",
              alignItems: "center",
              gap: 10,
              paddingHorizontal: 16,
              paddingBottom: 14,
            }}
          >
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel={t("music.expand-player")}
              onPress={() => setExpanded(true)}
              animatePress
              showShadow={false}
              style={{ borderRadius: 12 }}
            >
              <MusicTrackArtwork
                uri={track.uri}
                artwork={track.artwork}
                size={52}
                borderRadius={12}
                active={!expanded && isPlaying}
                motionActive={false}
                presentationStyle={artworkPresentation}
              />
            </TouchableOpacity>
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
                entering={motionSettings.activeTrackTransitions && !expanded
                  ? FadeInDown.duration(motionSettings.transitionDuration)
                  : undefined}
              >
                <ThemedText
                  type={TextType.XSM}
                  oneLineMode
                  style={{
                    color: theme.miniPlayerSecondaryText,
                    fontSize: 10,
                    letterSpacing: 0.8,
                    textTransform: "uppercase",
                  }}
                >
                  {isPlaying
                    ? t("music.now-playing")
                    : t("music.mini-player-paused")}
                </ThemedText>
                <TitleText
                  title={track.title ?? ""}
                  trackId={track.uri}
                  active={!expanded && isPlaying}
                  color={theme.miniPlayerForeground}
                  fontSize={15}
                />
                <ThemedText
                  type={TextType.XSM}
                  oneLineMode
                  style={{ color: theme.miniPlayerSecondaryText }}
                >
                  {artist}
                </ThemedText>
              </Animated.View>
            </TouchableOpacity>
            {isLoading ? (
              <View
                style={{
                  width: 44,
                  height: 44,
                  borderRadius: 22,
                  backgroundColor: theme.miniPlayerAccent,
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <ActivityIndicator
                  size="small"
                  color={theme.miniPlayerOnAccent}
                />
              </View>
            ) : (
              <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel={
                  isPlaying ? t("music.pause") : t("music.play")
                }
                onPress={onPlayPause}
                animatePress
                hapticFeedback="light"
                showShadow={false}
                pressedBackgroundColor="transparent"
                style={{
                  width: 44,
                  height: 44,
                  borderRadius: 22,
                  backgroundColor: theme.miniPlayerAccent,
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <Animated.View
                  key={isPlaying ? "pause" : "play"}
                  entering={
                    motionSettings.enabled
                      ? FadeIn.duration(motion.duration.fast)
                      : undefined
                  }
                >
                  <Ionicons
                    name={isPlaying ? "pause" : "play"}
                    size={24}
                    color={theme.miniPlayerOnAccent}
                  />
                </Animated.View>
              </TouchableOpacity>
            )}
            <IconButton
              onIcon="play-skip-forward"
              offIcon="play-skip-forward"
              size={22}
              color={theme.miniPlayerForeground}
              onPress={onNext}
              animatePress
              hapticFeedback="light"
              accessibilityRole="button"
              accessibilityLabel={t("music.next")}
            />
          </View>
          {!expanded && track.kind !== "radio" && !track.station && (
            <MusicMiniProgress
              duration={duration}
              playing={isPlaying}
              color={theme.miniPlayerAccent}
              trackColor={theme.miniPlayerProgressTrack}
              height={3}
              inset={16}
              bottom={8}
              trackId={track.uri}
            />
          )}
        </Animated.View>

        <Animated.View
          pointerEvents={expanded ? "auto" : "none"}
          style={[
            {
              position: "absolute",
              top: 10,
              left: 12,
              right: 12,
              height: Math.max(0, expandedHeight - 22),
            },
            expandedStyle,
          ]}
        >
          <ThemedView
            style={{
              flex: 1,
              backgroundColor: "transparent",
              paddingHorizontal: 12,
              paddingBottom: 12,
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
            <GestureDetector gesture={scrollGesture}>
              <Animated.ScrollView
                style={{ flex: 1 }}
                showsVerticalScrollIndicator={false}
                scrollEventThrottle={16}
                onScroll={scrollHandler}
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
              <Animated.View
                key={track.uri}
                entering={motionSettings.activeTrackTransitions && expanded
                  ? FadeInDown.duration(motionSettings.transitionDuration)
                  : undefined}
                style={{ width: "100%", alignItems: "center" }}
              >
                <TitleText
                  title={track.title ?? ""}
                  trackId={track.uri}
                  active={expandedSettled && isPlaying}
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
                    color: theme.textTint,
                  }}
                >
                  {artist}
                </ThemedText>
              </Animated.View>

              <ThemedView
                style={{ width: "100%", alignItems: "center", gap: 8 }}
              >
                {visualizerAllowed && (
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
                        mode === "artwork"
                          ? "music.artwork"
                          : "music.visualizer",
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
                            console.error(
                              "Could not save player display mode:",
                              error,
                            ),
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
                        {t(
                          mode === "artwork"
                            ? "music.artwork"
                            : "music.visualizer",
                        )}
                      </ThemedText>
                    </Pressable>
                  ))}
                </ThemedView>
                )}
                <MusicPlayerDisplay
                  displayMode={effectiveDisplayMode}
                  uri={track.uri}
                  artwork={track.artwork}
                  artworkPresentation={artworkPresentation}
                  visualizerDisplaySize={visualizerDisplaySize}
                  expanded={expandedSettled}
                  appActive={appActive}
                  isPlaying={isPlaying}
                  visualizerInViewport={visualizerInViewport}
                  visualizerEnabled={visualizerEnabled}
                  visualizerPlayer={visualizerPlayer}
                  visualizerError={visualizerError}
                  visualizerQuality={visualizerQuality}
                  visualizerStyle={visualizerStyle}
                />
              </ThemedView>

              <MusicProgressBar
                duration={duration}
                trackId={track.uri}
                onSeek={onSeek}
              />

              <MusicPlaybackControls
                isPlaying={isPlaying}
                isLoading={isLoading}
                shuffleEnabled={shuffleEnabled}
                repeatMode={repeatMode}
                volume={volume}
                onShuffleChange={onShuffleChange}
                onPrevious={onPrevious}
                onPlayPause={onPlayPause}
                onNext={onNext}
                onRepeatModeChange={onRepeatModeChange}
                onVolumeChange={onVolumeChange}
              />

              <ThemedView
                style={{
                  width: "100%",
                  flexDirection: "row",
                  alignItems: "center",
                  justifyContent: "space-around",
                }}
              >
                <IconButton
                  touchTargetSize={44}
                  onIcon="information-circle-outline"
                  offIcon="information-circle-outline"
                  size={22}
                  color={theme.onSecondaryContainer}
                  accessibilityLabel={t("music.track-details")}
                  onPress={() => setTrackDetailsOpen(true)}
                  animatePress
                  hapticFeedback="light"
                />
                <IconButton
                  touchTargetSize={44}
                  onIcon="add-circle-outline"
                  offIcon="add-circle-outline"
                  size={22}
                  color={theme.onSecondaryContainer}
                  accessibilityLabel={t("music.add-to-playlist")}
                  onPress={() => {
                    setPlaylistActionFailed(false);
                    setPlaylistPickerOpen(true);
                  }}
                  animatePress
                  hapticFeedback="light"
                />
                {queue.length > 1 && (
                  <IconButton
                    touchTargetSize={44}
                    onIcon="list"
                    offIcon="list-outline"
                    size={22}
                    color={theme.onSecondaryContainer}
                    accessibilityLabel={t("music.playback-queue")}
                    onPress={() => setQueueOpen(true)}
                    animatePress
                    hapticFeedback="light"
                  />
                )}
                <IconButton
                  touchTargetSize={44}
                  onIcon="options-outline"
                  offIcon="options-outline"
                  size={22}
                  color={theme.onSecondaryContainer}
                  accessibilityLabel={t("music.player-settings")}
                  onPress={() => setPlayerSettingsOpen(true)}
                  animatePress
                  hapticFeedback="light"
                />
              </ThemedView>
              </Animated.ScrollView>
            </GestureDetector>
          </ThemedView>
        </Animated.View>
      </Animated.View>
      </GestureDetector>
      </View>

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
          <ScrollView
            style={{ maxHeight: 560 }}
            showsVerticalScrollIndicator={false}
          >
          <ThemedView style={{ gap: 16 }}>
            <ThemedText type={TextType.SM} bold>
              {t("music.artwork-presentation")}
            </ThemedText>
            <ThemedView
              style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}
            >
              {(
                ["static", "vinyl"] as const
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
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                gap: 12,
                minHeight: 44,
              }}
            >
              <ThemedView style={{ flex: 1, gap: 2 }}>
                <ThemedText type={TextType.SM} bold>
                  {t("music.visualizer-enabled")}
                </ThemedText>
                <ThemedText
                  type={TextType.XSM}
                  style={{ color: theme.textTint }}
                >
                  {t("music.visualizer-enabled-description")}
                </ThemedText>
              </ThemedView>
              <Switch
                value={visualizerAllowed}
                onValueChange={requestVisualizerAllowed}
                accessibilityLabel={t("music.visualizer-enabled")}
              />
            </View>
            {visualizerAllowedError && (
              <ThemedText type={TextType.ERROR}>
                {t("music.visualizer-enabled-error")}
              </ThemedText>
            )}
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                gap: 12,
                minHeight: 44,
              }}
            >
              <ThemedView style={{ flex: 1, gap: 2 }}>
                <ThemedText type={TextType.SM} bold>
                  {t("music.remember-session")}
                </ThemedText>
                <ThemedText
                  type={TextType.XSM}
                  style={{ color: theme.textTint }}
                >
                  {t("music.remember-session-description")}
                </ThemedText>
              </ThemedView>
              <Switch
                value={rememberSession}
                onValueChange={requestRememberSession}
                accessibilityLabel={t("music.remember-session")}
              />
            </View>
            {rememberSessionError && (
              <ThemedText type={TextType.ERROR}>
                {t("music.remember-session-error")}
              </ThemedText>
            )}
            {visualizerAllowed && (
            <>
            <ThemedText type={TextType.SM} bold>
              {t("music.visualizer-style")}
            </ThemedText>
            <ThemedView
              style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}
            >
              {(["spectrum", "symmetric", "circular", "minimal"] as const).map(
                (styleMode) => (
                  <TouchableOpacity
                    key={styleMode}
                    accessibilityRole="radio"
                    accessibilityLabel={t(
                      `music.visualizer-style-${styleMode}`,
                    )}
                    accessibilityState={{
                      checked: visualizerStyle === styleMode,
                    }}
                    onPress={() => {
                      triggerHapticFeedback(
                        "selection",
                        hapticsReady && hapticsEnabled,
                      );
                      setVisualizerStyle(styleMode);
                      void AsyncStorage.setItem(
                        VISUALIZER_STYLE_KEY,
                        styleMode,
                      ).catch((error: unknown) =>
                        console.error(
                          "Could not save visualizer style:",
                          error,
                        ),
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
                ),
              )}
            </ThemedView>
            <ThemedText type={TextType.SM} bold>
              {t("music.visualizer-quality")}
            </ThemedText>
            <ThemedView
              style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}
            >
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
            </>
            )}
            <SmartTaggerSettings />
          </ThemedView>
          </ScrollView>
        }
      />

      <MusicQueuePanel
        open={queueOpen}
        onClose={() => setQueueOpen(false)}
        queue={queue}
        currentTrackUri={track.uri}
        onSelectQueueTrack={onSelectQueueTrack}
        onMoveQueueTrack={onMoveQueueTrack}
        onRemoveFromQueue={onRemoveFromQueue}
        onClearUpcomingQueue={onClearUpcomingQueue}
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
            <CreatePlaylistEmptyState
              onCreate={async (name) => {
                const playlistId = await createPlaylist(name);
                await addTracksToPlaylist(playlistId, [track]);
                triggerHapticFeedback("success", hapticsReady && hapticsEnabled);
                setPlaylistPickerOpen(false);
                Alert.alert(
                  t("music.playlist-add-success-title"),
                  t("music.playlist-add-success-message", {
                    track:
                      track.title?.trim() ||
                      track.uri.split("/").pop() ||
                      track.uri,
                    playlist: name,
                  }),
                );
              }}
            />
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

export default memo(MusicPlayerOverlay);
