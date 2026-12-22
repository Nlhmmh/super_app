import BackBtnWithTitle from "@/components/BackBtnWithTitle";
import { TextType, ThemedText } from "@/components/ThemedText";
import { ThemedView } from "@/components/ThemedView";
import { useAudioPlayer } from "@/contexts/AudioPlayerContext";
import { useDownloadManager } from "@/contexts/DownloadManagerContext";
import { useInteractionPreferences } from "@/contexts/InteractionPreferencesContext";
import type { MediaDownload } from "@/services/media-tools/mediaDatabase";
import { getMediaFileInfo } from "@/services/media-tools/mediaStorage";
import {
  loadVideoPreferences,
  saveVideoPreferences,
} from "@/services/media-tools/videoPreferencesStore";
import { createScreenLightBrightness } from "@/services/screenLightBrightness";
import { cinemaColors as C } from "@/theme/cinemaTokens";
import { getKnownFileSize } from "@/utils/media-tools/downloadsView";
import {
  clampSeek,
  createSleepTimer,
  DEFAULT_VIDEO_PREFERENCES,
  formatPlaybackTime,
  getCompletionAction,
  getInlineVideoHeight,
  getResolutionLabel,
  getResumePosition,
  getVideoAspectRatio,
  getVideoDisplayTitle,
  getVideoQueue,
  LONG_PRESS_RATE,
  type SleepTimer,
  type SleepTimerOption,
  type VideoAspectMode,
  type VideoPreferences,
} from "@/utils/media-tools/videoPlayback";
import { useEventListener } from "expo";
import * as Brightness from "expo-brightness";
import * as NavigationBar from "expo-navigation-bar";
import {
  router,
  useFocusEffect,
  useIsFocused,
  useLocalSearchParams,
} from "expo-router";
import { setStatusBarHidden } from "expo-status-bar";
import {
  isPictureInPictureSupported,
  useVideoPlayer,
  VideoView,
  type AudioTrack,
  type SubtitleTrack,
  type VideoPlayer,
  type VideoPlayerStatus,
  type VideoSize,
  type VideoTrack,
} from "expo-video";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ComponentRef,
} from "react";
import { useTranslation } from "react-i18next";
import {
  AccessibilityInfo,
  Alert,
  AppState,
  BackHandler,
  Platform,
  useWindowDimensions,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { formatBytes } from "../mediaShared";
import {
  MediaDetailsDialog,
  RenameMediaDialog,
} from "../downloads/MediaFileDialogs";
import { DownloadsEmptyState, MediaDialog } from "../downloads/shared";
import { useMediaFileActions } from "../downloads/useMediaFileActions";
import { CinemaActionRow, CinemaIconButton, CinemaSheet } from "./cinemaUi";
import VideoControlsOverlay from "./VideoControlsOverlay";
import VideoDetailsPanel from "./VideoDetailsPanel";
import VideoGestureLayer from "./VideoGestureLayer";
import { VideoPicker } from "./VideoPicker";
import type { SeekHint } from "./VideoProgressBar";
import { sameTrack, VideoSettingsSheet } from "./VideoSettingsSheet";
import {
  CompletionOverlay,
  LockOverlay,
  PlaybackProblemOverlay,
  ResumeToast,
  VideoNotice,
  type PlaybackProblem,
} from "./VideoStateOverlays";

const AUTO_HIDE_MS = 3000;
const PERSIST_INTERVAL_MS = 15_000;
const UNLOCK_HINT_MS = 3000;
const AUTO_NEXT_SECONDS = 5;
const FILL = { position: "absolute", top: 0, right: 0, bottom: 0, left: 0 } as const;
const LIBRARY_HREF = {
  pathname: "/media-tools/downloads",
  params: { tab: "library", filter: "video" },
} as const;

function setSystemBarsHidden(hidden: boolean) {
  setStatusBarHidden(hidden, "fade");
  if (Platform.OS === "android") {
    void NavigationBar.setVisibilityAsync(hidden ? "hidden" : "visible").catch(
      (error: unknown) => {
        console.warn("Could not change navigation bar visibility:", error);
      },
    );
  }
}

function useScreenReaderEnabled(): boolean {
  const [enabled, setEnabled] = useState(false);
  useEffect(() => {
    let active = true;
    void AccessibilityInfo.isScreenReaderEnabled().then(
      (value) => {
        if (active) setEnabled(value);
      },
      () => undefined,
    );
    const subscription = AccessibilityInfo.addEventListener(
      "screenReaderChanged",
      setEnabled,
    );
    return () => {
      active = false;
      subscription.remove();
    };
  }, []);
  return enabled;
}

type BrightnessControl = {
  supported: boolean;
  get: () => number | null;
  begin: () => void;
  set: (level: number) => void;
};

/**
 * Window-level brightness for the left-edge gesture. Writes are serialized
 * (shared with Screen Light) and the original value is restored on blur,
 * background and unmount; Android then returns control to the system.
 */
function useVideoBrightness(): BrightnessControl {
  const supported = Platform.OS === "android" || Platform.OS === "ios";
  const session = useMemo(
    () =>
      createScreenLightBrightness({
        read: Brightness.getBrightnessAsync,
        write: Brightness.setBrightnessAsync,
      }),
    [],
  );
  const levelRef = useRef<number | null>(null);
  const activeRef = useRef(false);

  const restore = useCallback(() => {
    if (!activeRef.current) return;
    activeRef.current = false;
    levelRef.current = null;
    void session
      .stop()
      .then(() =>
        Platform.OS === "android"
          ? Brightness.restoreSystemBrightnessAsync()
          : undefined,
      )
      .catch((error: unknown) => {
        console.warn("Could not restore screen brightness:", error);
      });
  }, [session]);

  useFocusEffect(
    useCallback(() => {
      if (supported) {
        void Brightness.getBrightnessAsync().then(
          (value) => {
            if (!activeRef.current && Number.isFinite(value)) {
              levelRef.current = value;
            }
          },
          () => undefined,
        );
      }
      const subscription = AppState.addEventListener("change", (state) => {
        if (state !== "active") restore();
      });
      return () => {
        subscription.remove();
        restore();
      };
    }, [restore, supported]),
  );

  const begin = useCallback(() => {
    if (!supported || activeRef.current) return;
    activeRef.current = true;
    const start = levelRef.current ?? 0.5;
    levelRef.current = start;
    void session.start(start, () => activeRef.current).catch((error: unknown) => {
      activeRef.current = false;
      console.warn("Could not adjust screen brightness:", error);
    });
  }, [session, supported]);
  const set = useCallback(
    (level: number) => {
      if (!activeRef.current) return;
      levelRef.current = level;
      void session.change(level).catch((error: unknown) => {
        console.warn("Could not adjust screen brightness:", error);
      });
    },
    [session],
  );
  const get = useCallback(() => levelRef.current, []);
  return useMemo(
    () => ({ supported, get, begin, set }),
    [begin, get, set, supported],
  );
}

type SessionProps = {
  item: MediaDownload;
  player: VideoPlayer;
  queue: { others: MediaDownload[]; next: MediaDownload | null };
  preferences: VideoPreferences;
  onChangePreferences: (patch: Partial<VideoPreferences>) => void;
  fullscreen: boolean;
  onFullscreen: (value: boolean) => void;
  locked: boolean;
  onLocked: (value: boolean) => void;
  sleepTimer: SleepTimer;
  onSleepTimer: (timer: SleepTimer) => void;
  brightness: BrightnessControl;
};

/** Everything specific to one video; remounted when the video changes. */
function VideoSession({
  item,
  player,
  queue,
  preferences,
  onChangePreferences,
  fullscreen,
  onFullscreen,
  locked,
  onLocked,
  sleepTimer,
  onSleepTimer,
  brightness,
}: SessionProps) {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();
  const isFocused = useIsFocused();
  const screenReader = useScreenReaderEnabled();
  const { hapticsEnabled } = useInteractionPreferences();
  const manager = useDownloadManager();
  const { setLastPosition } = manager;
  const { openExternal, shareItem } = useMediaFileActions();
  const audio = useAudioPlayer();
  const audioRef = useRef(audio);
  audioRef.current = audio;
  const preferencesRef = useRef(preferences);
  preferencesRef.current = preferences;
  const sleepTimerRef = useRef(sleepTimer);
  sleepTimerRef.current = sleepTimer;
  const queueRef = useRef(queue);
  queueRef.current = queue;
  const isFocusedRef = useRef(isFocused);
  isFocusedRef.current = isFocused;

  const itemId = item.id;
  const fileUri = item.fileUri;
  // Resume target captured once per video; later saves must not move it.
  const initialPositionRef = useRef(item.lastPosition);
  const pipSupported = useMemo(() => isPictureInPictureSupported(), []);
  const videoViewRef = useRef<ComponentRef<typeof VideoView>>(null);

  // 1. Validate the file, then load it into the shared player. Events are
  //    ignored until this video's source was requested.
  const [fileState, setFileState] = useState<
    "checking" | "ready" | "missing" | "error"
  >("checking");
  const [loadFailed, setLoadFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const sourceRequestedRef = useRef(false);
  useEffect(() => {
    let active = true;
    if (!fileUri) {
      setFileState("missing");
      return;
    }
    void getMediaFileInfo(fileUri).then(
      (info) => {
        if (!active) return;
        if (!info.exists) {
          setFileState("missing");
          return;
        }
        setFileState("ready");
        sourceRequestedRef.current = true;
        void player.replaceAsync(fileUri).catch((error: unknown) => {
          console.error("Could not load downloaded video:", error);
          if (active) setLoadFailed(true);
        });
      },
      (error: unknown) => {
        console.error("Could not access downloaded video:", error);
        if (active) setFileState("error");
      },
    );
    return () => {
      active = false;
    };
  }, [attempt, fileUri, player]);

  const [status, setStatus] = useState<VideoPlayerStatus>("loading");
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [duration, setDuration] = useState(0);
  const [ended, setEnded] = useState(false);
  const [initialized, setInitialized] = useState(false);
  const [videoSize, setVideoSize] = useState<VideoSize | null>(null);
  const [unsupported, setUnsupported] = useState(false);
  const [subtitleTracks, setSubtitleTracks] = useState<SubtitleTrack[]>([]);
  const [subtitleTrack, setSubtitleTrack] = useState<SubtitleTrack | null>(null);
  const [audioTracks, setAudioTracks] = useState<AudioTrack[]>([]);
  const [audioTrack, setAudioTrack] = useState<AudioTrack | null>(null);
  const [resumedAt, setResumedAt] = useState(0);
  const [resumeToastOpen, setResumeToastOpen] = useState(false);
  const [seekHint, setSeekHint] = useState<SeekHint | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [autoNextIn, setAutoNextIn] = useState<number | null>(null);
  const positionRef = useRef(0);
  const durationRef = useRef(0);
  const endedRef = useRef(false);
  const initializedRef = useRef(false);
  const isPlayingRef = useRef(false);
  const scrubbingRef = useRef(false);
  const [scrubbing, setScrubbing] = useState(false);
  const lastSaveRef = useRef(0);
  const pipActiveRef = useRef(false);
  const [pipActive, setPipActive] = useState(false);
  const deletingRef = useRef(false);
  const boostingRef = useRef(false);

  // 2. Persist from refs only, and only once this video was loaded.
  const persist = useCallback(() => {
    if (!initializedRef.current || deletingRef.current) return;
    lastSaveRef.current = Date.now();
    const value = endedRef.current ? 0 : positionRef.current;
    void setLastPosition(itemId, value).catch((error: unknown) => {
      console.error("Could not save video playback position:", error);
    });
  }, [itemId, setLastPosition]);

  const initialize = useCallback(
    (
      loadedDuration: number,
      tracks: {
        video: VideoTrack[];
        subtitles: SubtitleTrack[];
        audio: AudioTrack[];
      } | null,
    ) => {
      if (initializedRef.current || !sourceRequestedRef.current) return;
      initializedRef.current = true;
      setInitialized(true);
      const knownDuration =
        Number.isFinite(loadedDuration) && loadedDuration > 0
          ? loadedDuration
          : 0;
      durationRef.current = knownDuration;
      setDuration(knownDuration);
      const size = tracks?.video[0]?.size ?? player.videoTrack?.size ?? null;
      if (size) setVideoSize(size);
      const videoTracks = tracks?.video ?? player.availableVideoTracks;
      if (videoTracks.length > 0 && videoTracks.every((track) => !track.isSupported)) {
        setUnsupported(true);
      }
      setSubtitleTracks(tracks?.subtitles ?? player.availableSubtitleTracks);
      setAudioTracks(tracks?.audio ?? player.availableAudioTracks);
      setSubtitleTrack(player.subtitleTrack);
      setAudioTrack(player.audioTrack);
      const resumeAt = getResumePosition(
        initialPositionRef.current,
        knownDuration,
      );
      positionRef.current = resumeAt;
      if (resumeAt > 0) {
        player.currentTime = resumeAt;
        setSeekHint({ seconds: resumeAt, key: Date.now() });
        setResumedAt(resumeAt);
        setResumeToastOpen(true);
      }
      player.playbackRate = preferencesRef.current.rate;
      if (isFocusedRef.current && AppState.currentState === "active") {
        player.play();
      }
    },
    [player],
  );

  useEventListener(player, "sourceLoad", (event) => {
    initialize(event.duration, {
      video: event.availableVideoTracks,
      subtitles: event.availableSubtitleTracks,
      audio: event.availableAudioTracks,
    });
  });
  useEventListener(player, "statusChange", (event) => {
    if (!sourceRequestedRef.current) return;
    setStatus(event.status);
    setStatusMessage(event.error?.message ?? null);
    if (event.status === "readyToPlay") initialize(player.duration, null);
  });
  useEventListener(player, "videoTrackChange", (event) => {
    if (initializedRef.current && event.videoTrack?.size) {
      setVideoSize(event.videoTrack.size);
    }
  });
  useEventListener(player, "availableSubtitleTracksChange", (event) => {
    if (sourceRequestedRef.current) setSubtitleTracks(event.availableSubtitleTracks);
  });
  useEventListener(player, "subtitleTrackChange", (event) => {
    if (sourceRequestedRef.current) setSubtitleTrack(event.subtitleTrack);
  });
  useEventListener(player, "availableAudioTracksChange", (event) => {
    if (sourceRequestedRef.current) setAudioTracks(event.availableAudioTracks);
  });
  useEventListener(player, "audioTrackChange", (event) => {
    if (sourceRequestedRef.current) setAudioTrack(event.audioTrack);
  });
  useEventListener(player, "timeUpdate", (event) => {
    if (!initializedRef.current) return;
    positionRef.current = event.currentTime;
    const playerDuration = player.duration;
    if (
      Number.isFinite(playerDuration) &&
      playerDuration > 0 &&
      Math.abs(playerDuration - durationRef.current) > 0.5
    ) {
      durationRef.current = playerDuration;
      setDuration(playerDuration);
    }
    if (
      isPlayingRef.current &&
      Date.now() - lastSaveRef.current > PERSIST_INTERVAL_MS
    ) {
      persist();
    }
  });
  useEventListener(player, "playingChange", (event) => {
    if (!initializedRef.current) return;
    isPlayingRef.current = event.isPlaying;
    setIsPlaying(event.isPlaying);
    if (event.isPlaying) {
      endedRef.current = false;
      setEnded(false);
      setAutoNextIn(null);
      // Pause shared music/radio once, when video playback actually starts.
      if (audioRef.current.isPlaying) {
        void audioRef.current.pause().catch(() => undefined);
      }
    } else {
      persist();
    }
  });
  useEventListener(player, "playToEnd", () => {
    if (!initializedRef.current) return;
    const action = getCompletionAction({
      sleepAtEnd: sleepTimerRef.current.kind === "end",
      repeat: preferencesRef.current.repeat,
      autoNext: preferencesRef.current.autoNext,
      hasNext: queueRef.current.next !== null,
    });
    if (action === "repeat") {
      // Native looping normally restarts without this event; cover the rest.
      if (!player.loop) {
        player.currentTime = 0;
        player.play();
      }
      return;
    }
    endedRef.current = true;
    setEnded(true);
    persist();
    if (action === "sleep") {
      onSleepTimer({ kind: "off" });
      setNotice(t("mediaTools.videoPlayer.sleepEnded"));
    } else if (action === "next") {
      setAutoNextIn(AUTO_NEXT_SECONDS);
    }
  });

  // 3. Speed: the saved rate, unless a long-press boost is active.
  useEffect(() => {
    if (!boostingRef.current) player.playbackRate = preferences.rate;
  }, [player, preferences.rate]);
  const handleBoost = useCallback(
    (active: boolean) => {
      boostingRef.current = active;
      player.playbackRate = active ? LONG_PRESS_RATE : preferencesRef.current.rate;
    },
    [player],
  );

  // 4. Lifecycle: pause on blur and background (not in PiP); save on leave.
  useFocusEffect(
    useCallback(
      () => () => {
        try {
          player.pause();
        } catch {
          // The player may already be released during unmount.
        }
        persist();
      },
      [persist, player],
    ),
  );
  useEffect(() => {
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active" || pipActiveRef.current) return;
      try {
        player.pause();
      } catch {
        // Released player; nothing to pause.
      }
      persist();
    });
    return () => subscription.remove();
  }, [persist, player]);

  // 5. Sleep timer (timed); the end-of-video variant is handled on playToEnd.
  useEffect(() => {
    if (sleepTimer.kind !== "minutes") return;
    const timer = setTimeout(
      () => {
        try {
          player.pause();
        } catch {
          // Released player; nothing to pause.
        }
        onSleepTimer({ kind: "off" });
        setNotice(t("mediaTools.videoPlayer.sleepEnded"));
      },
      Math.max(0, sleepTimer.deadlineMs - Date.now()),
    );
    return () => clearTimeout(timer);
  }, [onSleepTimer, player, sleepTimer, t]);

  // 6. Overlays, sheets and dialogs.
  const [controlsShown, setControlsShown] = useState(true);
  const [interaction, setInteraction] = useState(0);
  const [sheet, setSheet] = useState<"settings" | "more" | null>(null);
  const [renameOpen, setRenameOpen] = useState(false);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [unlockHint, setUnlockHint] = useState<number | null>(null);

  useEffect(() => {
    if (!isFocused) setSheet(null);
  }, [isFocused]);
  useEffect(() => {
    if (unlockHint === null) return;
    const timer = setTimeout(() => setUnlockHint(null), UNLOCK_HINT_MS);
    return () => clearTimeout(timer);
  }, [unlockHint]);

  const problem: PlaybackProblem | null =
    fileState === "missing"
      ? "missing"
      : unsupported
        ? "unsupported"
        : fileState === "error" || loadFailed || status === "error"
          ? "error"
          : null;
  const isBuffering =
    !problem &&
    (fileState === "checking" ||
      !initialized ||
      status === "loading" ||
      status === "idle");
  const overlayVisible =
    !pipActive &&
    !locked &&
    !ended &&
    !problem &&
    (controlsShown ||
      !isPlaying ||
      screenReader ||
      scrubbing ||
      sheet !== null);
  useEffect(() => {
    if (
      !controlsShown ||
      !isPlaying ||
      scrubbing ||
      screenReader ||
      ended ||
      sheet !== null
    ) {
      return;
    }
    const timer = setTimeout(() => setControlsShown(false), AUTO_HIDE_MS);
    return () => clearTimeout(timer);
  }, [controlsShown, ended, interaction, isPlaying, screenReader, scrubbing, sheet]);
  const touchControls = useCallback(() => {
    setControlsShown(true);
    setInteraction((count) => count + 1);
  }, []);

  useFocusEffect(
    useCallback(() => {
      const subscription = BackHandler.addEventListener(
        "hardwareBackPress",
        () => {
          if (sheet) {
            setSheet(null);
            return true;
          }
          if (locked) {
            setUnlockHint(Date.now());
            return true;
          }
          if (fullscreen) {
            onFullscreen(false);
            return true;
          }
          return false;
        },
      );
      return () => subscription.remove();
    }, [fullscreen, locked, onFullscreen, sheet]),
  );

  // 7. Commands.
  const seekTo = useCallback(
    (seconds: number) => {
      const target = clampSeek(seconds, durationRef.current || null);
      player.currentTime = target;
      positionRef.current = target;
      setSeekHint({ seconds: target, key: Date.now() });
      if (
        endedRef.current &&
        (!durationRef.current || target < durationRef.current - 0.5)
      ) {
        endedRef.current = false;
        setEnded(false);
        setAutoNextIn(null);
      }
    },
    [player],
  );
  const seekBy = useCallback(
    (delta: number) => seekTo(positionRef.current + delta),
    [seekTo],
  );
  const replay = useCallback(() => {
    seekTo(0);
    setAutoNextIn(null);
    player.play();
  }, [player, seekTo]);
  const togglePlay = useCallback(() => {
    if (endedRef.current) {
      replay();
      return;
    }
    if (player.playing) player.pause();
    else player.play();
  }, [player, replay]);
  const startPictureInPicture = useCallback(() => {
    void videoViewRef.current?.startPictureInPicture().catch(() => {
      Alert.alert(t("general.error"), t("mediaTools.videoPlayer.pipFailed"));
    });
  }, [t]);
  const retry = useCallback(() => {
    initializedRef.current = false;
    sourceRequestedRef.current = false;
    setInitialized(false);
    setLoadFailed(false);
    setUnsupported(false);
    setStatus("loading");
    setFileState("checking");
    setAttempt((count) => count + 1);
  }, []);
  const goToVideo = useCallback(
    (next: MediaDownload) => {
      persist();
      router.setParams({ id: next.id });
    },
    [persist],
  );
  const goToLibrary = useCallback(() => {
    router.dismissTo(LIBRARY_HREF);
  }, []);
  const goBack = useCallback(() => {
    if (router.canGoBack()) router.back();
    else router.replace("/media-tools");
  }, []);
  const openWith = useCallback(() => {
    try {
      player.pause();
    } catch {
      // Released player; nothing to pause.
    }
    void openExternal(item);
  }, [item, openExternal, player]);
  const selectSubtitle = useCallback(
    (track: SubtitleTrack | null) => {
      try {
        player.subtitleTrack = track;
        setSubtitleTrack(track);
      } catch (error) {
        console.warn("Could not change subtitles:", error);
      }
    },
    [player],
  );
  const toggleSubtitles = useCallback(() => {
    selectSubtitle(
      subtitleTrack
        ? null
        : (subtitleTracks.find((track) => track.isDefault) ??
            subtitleTracks[0] ??
            null),
    );
  }, [selectSubtitle, subtitleTrack, subtitleTracks]);
  const selectAudio = useCallback(
    (track: AudioTrack) => {
      if (sameTrack(track, audioTrack)) return;
      try {
        player.audioTrack = track;
        setAudioTrack(track);
      } catch (error) {
        console.warn("Could not change audio track:", error);
      }
    },
    [audioTrack, player],
  );
  const chooseSleepTimer = useCallback(
    (option: SleepTimerOption) => {
      onSleepTimer(createSleepTimer(option, Date.now()));
    },
    [onSleepTimer],
  );
  const setAspect = useCallback(
    (aspect: VideoAspectMode) => onChangePreferences({ aspect }),
    [onChangePreferences],
  );
  const lockScreen = useCallback(() => {
    onLocked(true);
    setControlsShown(false);
    setUnlockHint(Date.now());
  }, [onLocked]);
  const unlockScreen = useCallback(() => {
    onLocked(false);
    setUnlockHint(null);
    touchControls();
  }, [onLocked, touchControls]);
  const handleSingleTap = useCallback(() => {
    if (locked) {
      setUnlockHint(Date.now());
      return;
    }
    if (overlayVisible && controlsShown) setControlsShown(false);
    else touchControls();
  }, [controlsShown, locked, overlayVisible, touchControls]);
  const dismissResumeToast = useCallback(() => setResumeToastOpen(false), []);
  const dismissNotice = useCallback(() => setNotice(null), []);
  const getPosition = useCallback(() => positionRef.current, []);
  const getVolume = useCallback(() => player.volume, [player]);
  const setVolume = useCallback(
    (level: number) => {
      player.volume = level;
      if (level > 0 && player.muted) player.muted = false;
    },
    [player],
  );

  const runDelete = async () => {
    setDeleteBusy(true);
    deletingRef.current = true;
    try {
      player.pause();
      await player.replaceAsync(null);
    } catch (error) {
      console.warn("Could not stop video before deleting:", error);
    }
    try {
      await manager.delete(item.id, true);
      setDeleteOpen(false);
      goToLibrary();
    } catch (error) {
      console.error("Could not delete downloaded video:", error);
      deletingRef.current = false;
      setDeleteBusy(false);
      setDeleteOpen(false);
      Alert.alert(
        t("mediaTools.downloadsUi.deletePartialTitle"),
        t("mediaTools.downloadsUi.deleteFailedOne"),
      );
      retry();
    }
  };

  // Auto-next countdown (only while this screen is visible).
  useEffect(() => {
    if (autoNextIn === null || !isFocused) return;
    if (autoNextIn <= 0) {
      const next = queueRef.current.next;
      if (next) goToVideo(next);
      return;
    }
    const timer = setTimeout(
      () => setAutoNextIn((value) => (value === null ? null : value - 1)),
      1000,
    );
    return () => clearTimeout(timer);
  }, [autoNextIn, goToVideo, isFocused]);

  // 8. Layout.
  const aspectRatio = getVideoAspectRatio(videoSize);
  const inlineHeight = getInlineVideoHeight(windowWidth, aspectRatio, windowHeight);
  const resolution = getResolutionLabel(videoSize);
  const displayTitle = getVideoDisplayTitle(item.filename);
  const sideInsets = fullscreen
    ? { left: insets.left, right: insets.right }
    : { left: 0, right: 0 };
  const compact = !fullscreen && inlineHeight < 240;
  const size = getKnownFileSize(item);

  const menuAction = (action: () => void) => () => {
    setSheet(null);
    action();
  };

  return (
    <View style={{ flex: 1, backgroundColor: fullscreen ? C.video : C.background }}>
      {fullscreen ? null : (
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            minHeight: 52,
            paddingHorizontal: 4,
          }}
        >
          <CinemaIconButton
            icon="arrow-left"
            label={t("general.back")}
            onPress={goBack}
          />
          <ThemedText
            type={TextType.L}
            bold
            accessibilityRole="header"
            numberOfLines={1}
            style={{ flex: 1, color: C.text, marginLeft: 4 }}
          >
            {t("mediaTools.player")}
          </ThemedText>
          <CinemaIconButton
            icon="dots-vertical"
            label={t("mediaTools.videoPlayer.moreActions")}
            expanded={sheet === "more"}
            onPress={() => setSheet("more")}
          />
        </View>
      )}

      <View
        style={
          fullscreen
            ? [FILL, { backgroundColor: C.video }]
            : {
                width: windowWidth,
                height: inlineHeight,
                backgroundColor: C.video,
              }
        }
      >
        <VideoView
          ref={videoViewRef}
          player={player}
          nativeControls={false}
          contentFit={
            fullscreen && preferences.aspect === "fill" ? "cover" : "contain"
          }
          allowsPictureInPicture
          onPictureInPictureStart={() => {
            pipActiveRef.current = true;
            setPipActive(true);
          }}
          onPictureInPictureStop={() => {
            pipActiveRef.current = false;
            setPipActive(false);
          }}
          accessibilityLabel={displayTitle}
          style={FILL}
        />
        {problem ? (
          <PlaybackProblemOverlay
            problem={problem}
            detail={statusMessage}
            compact={compact}
            onRetry={problem === "missing" ? undefined : retry}
            onOpenWith={problem === "missing" ? undefined : openWith}
            onBack={goToLibrary}
          />
        ) : (
          <>
            <VideoGestureLayer
              advanced={preferences.gestures && initialized}
              swipes={fullscreen}
              locked={locked}
              canBoost={isPlaying}
              brightnessSupported={brightness.supported}
              duration={duration}
              aspect={preferences.aspect}
              getPosition={getPosition}
              getVolume={getVolume}
              getBrightness={brightness.get}
              onSingleTap={handleSingleTap}
              onSeekTo={seekTo}
              onVolume={setVolume}
              onBrightnessStart={brightness.begin}
              onBrightness={brightness.set}
              onAspect={setAspect}
              onBoost={handleBoost}
              hapticsEnabled={hapticsEnabled}
            />
            <VideoControlsOverlay
              visible={overlayVisible}
              title={displayTitle}
              fullscreen={fullscreen}
              isPlaying={isPlaying}
              isBuffering={isBuffering}
              player={player}
              duration={duration}
              seekHint={seekHint}
              rate={preferences.rate}
              showRemaining={preferences.showRemaining}
              aspect={preferences.aspect}
              subtitlesAvailable={subtitleTracks.length > 0}
              subtitlesOn={subtitleTrack !== null}
              pipSupported={pipSupported}
              sideInsets={sideInsets}
              onTogglePlay={togglePlay}
              onSeekBy={seekBy}
              onScrubStart={() => {
                scrubbingRef.current = true;
                setScrubbing(true);
              }}
              onScrubEnd={(seconds) => {
                seekTo(seconds);
                scrubbingRef.current = false;
                setScrubbing(false);
              }}
              onToggleRemaining={() =>
                onChangePreferences({
                  showRemaining: !preferences.showRemaining,
                })
              }
              onOpenSettings={() => setSheet("settings")}
              onToggleSubtitles={toggleSubtitles}
              onToggleAspect={() =>
                setAspect(preferences.aspect === "fill" ? "fit" : "fill")
              }
              onToggleFullscreen={() => onFullscreen(!fullscreen)}
              onPictureInPicture={startPictureInPicture}
              onLock={lockScreen}
              onInteract={touchControls}
            />
            {resumeToastOpen && !locked && !ended ? (
              <ResumeToast
                label={t("mediaTools.videoPlayer.resumedFrom", {
                  time: formatPlaybackTime(resumedAt),
                })}
                top={fullscreen ? 64 : 10}
                left={sideInsets.left + 12}
                onStartOver={() => {
                  seekTo(0);
                  setResumeToastOpen(false);
                }}
                onDismiss={dismissResumeToast}
              />
            ) : null}
            {ended ? (
              <CompletionOverlay
                nextTitle={
                  queue.next ? getVideoDisplayTitle(queue.next.filename) : null
                }
                autoNextSeconds={autoNextIn}
                compact={compact}
                onReplay={replay}
                onNext={() => {
                  if (queue.next) goToVideo(queue.next);
                }}
                onCancelAutoNext={() => setAutoNextIn(null)}
                onBackToLibrary={goToLibrary}
              />
            ) : null}
            {locked ? (
              <LockOverlay
                // Screen-reader users cannot tap the video to reveal it.
                unlockVisible={unlockHint !== null || screenReader}
                sideInset={sideInsets.left}
                onUnlock={unlockScreen}
              />
            ) : null}
          </>
        )}
        {notice ? (
          <VideoNotice
            message={notice}
            top={fullscreen ? 64 : 10}
            onDone={dismissNotice}
          />
        ) : null}
      </View>

      {fullscreen ? null : (
        <VideoDetailsPanel
          item={item}
          resolution={resolution}
          duration={duration}
          repeat={preferences.repeat}
          pipSupported={pipSupported}
          moreVideos={queue.others}
          onRestart={replay}
          onToggleRepeat={() =>
            onChangePreferences({ repeat: !preferences.repeat })
          }
          onPictureInPicture={startPictureInPicture}
          onShare={() => void shareItem(item)}
          onMore={() => setSheet("more")}
          onSelectVideo={goToVideo}
          onViewAll={goToLibrary}
        />
      )}

      <VideoSettingsSheet
        open={sheet === "settings"}
        onClose={() => setSheet(null)}
        preferences={preferences}
        onChangePreferences={onChangePreferences}
        fullscreen={fullscreen}
        subtitleTracks={subtitleTracks}
        subtitleTrack={subtitleTrack}
        onSelectSubtitle={selectSubtitle}
        audioTracks={audioTracks}
        audioTrack={audioTrack}
        onSelectAudio={selectAudio}
        sleepTimer={sleepTimer}
        onSleepTimer={chooseSleepTimer}
      />
      <CinemaSheet
        open={sheet === "more"}
        title={displayTitle}
        onClose={() => setSheet(null)}
      >
        <View>
          <CinemaActionRow
            icon="open-in-new"
            label={t("mediaTools.openExternal")}
            onPress={menuAction(openWith)}
          />
          <CinemaActionRow
            icon="share-variant-outline"
            label={
              Platform.OS === "ios"
                ? t("mediaTools.saveToFiles")
                : t("mediaTools.downloadsUi.shareFile")
            }
            onPress={menuAction(() => void shareItem(item))}
          />
          <CinemaActionRow
            icon="tune-variant"
            label={t("mediaTools.videoPlayer.playbackSettings")}
            onPress={() => setSheet("settings")}
          />
          <CinemaActionRow
            icon="information-outline"
            label={t("mediaTools.downloadsUi.fileDetails")}
            onPress={menuAction(() => setDetailsOpen(true))}
          />
          <CinemaActionRow
            icon="pencil-outline"
            label={t("mediaTools.rename")}
            onPress={menuAction(() => setRenameOpen(true))}
          />
          <CinemaActionRow
            icon="trash-can-outline"
            label={t("mediaTools.downloadsUi.deleteFromDevice")}
            destructive
            onPress={menuAction(() => setDeleteOpen(true))}
          />
        </View>
      </CinemaSheet>

      <RenameMediaDialog
        item={renameOpen ? item : null}
        onClose={() => setRenameOpen(false)}
      />
      <MediaDetailsDialog
        item={detailsOpen ? item : null}
        onClose={() => setDetailsOpen(false)}
        extraRows={[
          { label: t("mediaTools.videoPlayer.resolution"), value: resolution },
          {
            label: t("mediaTools.videoPlayer.duration"),
            value: duration > 0 ? formatPlaybackTime(duration) : null,
          },
        ]}
      />
      <MediaDialog
        open={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        icon="trash-outline"
        destructive
        busy={deleteBusy}
        title={t("mediaTools.downloadsUi.deleteFileTitle")}
        description={[
          t("mediaTools.downloadsUi.deleteFileConfirm", { name: item.filename }),
          size !== null && size > 0
            ? t("mediaTools.downloadsUi.freesStorage", { size: formatBytes(size) })
            : null,
        ]
          .filter(Boolean)
          .join(" ")}
        confirmLabel={t("mediaTools.downloadsUi.deleteFromDevice")}
        onConfirm={() => void runDelete()}
      />
    </View>
  );
}

/** Owns the single player instance and state that survives video switches. */
function VideoPlayerHost({ item }: { item: MediaDownload }) {
  const isFocused = useIsFocused();
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();
  const { downloads } = useDownloadManager();
  const queue = useMemo(
    () => getVideoQueue(downloads, item.id),
    [downloads, item.id],
  );

  // Preferences: hydrate before any write.
  const [preferences, setPreferences] = useState<VideoPreferences>(
    DEFAULT_VIDEO_PREFERENCES,
  );
  const hydratedRef = useRef(false);
  useEffect(() => {
    let active = true;
    void loadVideoPreferences().then(
      (stored) => {
        hydratedRef.current = true;
        if (active) setPreferences(stored);
      },
      (error: unknown) => {
        hydratedRef.current = true;
        console.error("Could not load video preferences:", error);
      },
    );
    return () => {
      active = false;
    };
  }, []);
  const changePreferences = useCallback((patch: Partial<VideoPreferences>) => {
    setPreferences((current) => {
      const next = { ...current, ...patch };
      if (hydratedRef.current) {
        void saveVideoPreferences(next).catch((error: unknown) => {
          console.error("Could not save video preferences:", error);
        });
      }
      return next;
    });
  }, []);

  // One player for the screen; videos are swapped with replaceAsync.
  const player = useVideoPlayer(null, (instance) => {
    instance.timeUpdateEventInterval = 0.5;
    instance.keepScreenOnWhilePlaying = true;
    instance.staysActiveInBackground = false;
  });
  const brightness = useVideoBrightness();
  const [sleepTimer, setSleepTimer] = useState<SleepTimer>({ kind: "off" });
  useEffect(() => {
    player.loop = preferences.repeat && sleepTimer.kind !== "end";
  }, [player, preferences.repeat, sleepTimer.kind]);

  // Full screen: automatic in landscape, toggleable; a manual choice applies
  // to the orientation it was made in. The lock only exists in full screen.
  const isLandscape = windowWidth > windowHeight;
  const [fullscreenChoice, setFullscreenChoice] = useState<{
    value: boolean;
    landscape: boolean;
  } | null>(null);
  const fullscreen =
    fullscreenChoice && fullscreenChoice.landscape === isLandscape
      ? fullscreenChoice.value
      : isLandscape;
  const [locked, setLocked] = useState(false);
  const setFullscreen = useCallback(
    (value: boolean) => {
      setFullscreenChoice({ value, landscape: isLandscape });
      if (!value) setLocked(false);
    },
    [isLandscape],
  );
  useEffect(() => {
    if (!fullscreen || !isFocused) return;
    setSystemBarsHidden(true);
    return () => setSystemBarsHidden(false);
  }, [fullscreen, isFocused]);

  return (
    <VideoSession
      key={item.id}
      item={item}
      player={player}
      queue={queue}
      preferences={preferences}
      onChangePreferences={changePreferences}
      fullscreen={fullscreen}
      onFullscreen={setFullscreen}
      locked={locked && fullscreen}
      onLocked={setLocked}
      sleepTimer={sleepTimer}
      onSleepTimer={setSleepTimer}
      brightness={brightness}
    />
  );
}

/** `/media-tools/player?id=`: plays one video, or offers a picker. */
export function VideoPlayerScreen() {
  const { t } = useTranslation();
  const params = useLocalSearchParams<{ id?: string | string[] }>();
  const id = Array.isArray(params.id) ? params.id[0] : params.id;
  const manager = useDownloadManager();
  if (!id) return <VideoPicker />;
  const item = manager.downloads.find((download) => download.id === id);
  if (!item || item.status !== "completed" || item.mediaType !== "video") {
    return (
      <ThemedView style={{ flex: 1 }} useTheme>
        <BackBtnWithTitle title={t("mediaTools.player")} />
        <DownloadsEmptyState
          icon="film-outline"
          title={
            item && item.mediaType !== "video"
              ? t("mediaTools.videoOnly")
              : t("mediaTools.videoPlayer.notFound")
          }
          actionLabel={t("mediaTools.videoPlayer.chooseAnother")}
          onAction={() => router.replace("/media-tools/player")}
        />
      </ThemedView>
    );
  }
  return <VideoPlayerHost item={item} />;
}
