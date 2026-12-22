import { usePlaybackHistory } from "@/hooks/music/usePlaybackHistory";
import { usePlaybackLockScreen } from "@/hooks/music/usePlaybackLockScreen";
import {
  isMusicTrack,
  hasSameLockScreenOptions,
} from "@/services/music/playbackLockScreen";
import {
  ensureVisualizerPermission,
  prepareNativePlayback,
  useNativePlayback,
} from "@/hooks/music/useNativePlayback";
import {
  getAdjacentQueueIndex,
  moveTrackInQueue,
  shuffleTracks,
} from "@/services/music/playbackQueue";
import {
  buildPlaybackSession,
  createRestorePlan,
  fromSessionTrack,
  getRestorePosition,
  isSessionMusicTrack,
  SESSION_SAVE_INTERVAL_MS,
  type PlaybackSession,
} from "@/services/music/playbackSession";
import {
  createPlaybackSessionStorageWriter,
  hasAudioLibraryAccess,
  isSessionRestoreSupported,
  loadPlaybackSession,
  loadRememberSessionPreference,
  resolveSessionTracks,
  saveRememberSessionPreference,
} from "@/services/music/playbackSessionStore";
import type { station } from "@/utils/models";
import { isUnknownArtist } from "@/utils/musicMetadata";
import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  type AudioPlayer as ExpoAudioPlayer,
  type AudioStatus,
  type AudioPlaylistStatus,
  type AudioPlaylistLoopMode,
} from "expo-audio";
import {
  expectPlaylistIndex,
  isStaleRebuildStatus,
  shouldClearPlaylistPlaybackIntent,
  type ExpectedPlaylistIndex,
} from "@/components/music/musicPlaybackUtils";
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  createVisualizerSelection,
  restorePlaylist,
} from "@/services/music/visualizerHandoff";
import { AppState, Platform } from "react-native";

const SECURE_CURRENT_STATION_KEY = "secure_current_station";
const PLAYBACK_START_TIMEOUT_MS = 15_000;

type AudioPlaylistStatusWithError = AudioPlaylistStatus & {
  error?: { message?: string | null } | null;
};

export type AudioTrack = {
  station?: station;
  uri: string;
  id?: string;
  filename?: string;
  fileSize?: number;
  title?: string;
  artist?: string;
  genre?: string;
  album?: string;
  artwork?: string;
  creationTime?: number;
  duration?: number;
  kind?: "radio" | "music";
  [key: string]: unknown;
};

type AudioPlayerContextValue = {
  currentTrack: AudioTrack | null;
  queue: AudioTrack[];
  isPlaying: boolean;
  isLoading: boolean;
  duration: number;
  volume: number;
  repeatMode: AudioPlaylistLoopMode;
  shuffleEnabled: boolean;
  error: string | null;
  historyError: string | null;
  visualizerEnabled: boolean;
  visualizerPlayer: ExpoAudioPlayer;
  visualizerError: string | null;
  play: (
    track?: AudioTrack,
    queue?: AudioTrack[],
    beforePlayback?: () => Promise<void>,
  ) => Promise<void>;
  pause: () => Promise<void>;
  resume: () => Promise<void>;
  next: () => Promise<void>;
  previous: () => Promise<void>;
  setVolume: (volume: number) => void;
  setRepeatMode: (mode: AudioPlaylistLoopMode) => void;
  setShuffleEnabled: (enabled: boolean) => Promise<void>;
  stop: () => Promise<void>;
  seek: (position: number) => Promise<void>;
  loadTrack: (track: AudioTrack) => Promise<void>;
  replaceQueue: (tracks: AudioTrack[]) => Promise<void>;
  addToQueue: (track: AudioTrack, playNext?: boolean) => Promise<void>;
  removeFromQueue: (uri: string) => Promise<void>;
  /**
   * Playback synchronization after a track's file was permanently deleted
   * from the device: removes every queue occurrence and, when the deleted
   * track is loaded, releases its source and continues with the following
   * track (resetting the player when nothing remains).
   */
  removeTrackForDeletion: (uri: string) => Promise<void>;
  clearUpcomingQueue: () => Promise<void>;
  moveQueueTrack: (fromUri: string, toIndex: number) => Promise<void>;
  setVisualizerVisible: (visible: boolean) => void;
  retryVisualizer: () => Promise<void>;
  updateTrackArtist: (uri: string, artist: string, artwork?: string) => void;
  /**
   * Apply display metadata (title/artist/album) to queued/current tracks
   * without reloading or seeking playback. Used by AI Smart Tagger overrides.
   */
  updateTrackMetadata: (
    uri: string,
    fields: {
      title?: string | null;
      artist?: string | null;
      album?: string | null;
      metadataOverridden?: boolean;
    },
  ) => void;
  clearCurrentStation: () => Promise<void>;
  /** "Remember playback session" Player Setting (enabled by default). */
  rememberSession: boolean;
  /** Disabling clears the saved session without interrupting playback. */
  setRememberSession: (enabled: boolean) => Promise<void>;
};

type RestoreState = "idle" | "running" | "waiting-permission" | "done";
type PendingSessionRestore = {
  uri: string;
  positionSeconds: number;
  durationSeconds: number;
  seeked: boolean;
};

const AudioPlayerContext = createContext<AudioPlayerContextValue | null>(null);
const AudioPlayerPositionContext = createContext<number | null>(null);

export function AudioPlayerProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const [currentTrack, setCurrentTrack] = useState<AudioTrack | null>(null);
  const [queue, setQueue] = useState<AudioTrack[]>([]);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [duration, setDuration] = useState(0);
  const [position, setPosition] = useState(0);
  const [volume, setVolumeState] = useState(1);
  const [repeatMode, setRepeatModeState] =
    useState<AudioPlaylistLoopMode>("none");
  const [shuffleEnabled, setShuffleEnabledState] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [visualizerEnabled, setVisualizerEnabled] = useState(false);
  const [visualizerError, setVisualizerError] = useState<string | null>(null);

  const { playlist: playerRef, visualizer: visualizerPlayer } =
    useNativePlayback();
  const currentTrackRef = useRef<AudioTrack | null>(currentTrack);
  currentTrackRef.current = currentTrack;
  const lastPlaylistIndexRef = useRef<number | null>(null);
  const playlistWasPlayingRef = useRef(false);
  const queueRef = useRef<AudioTrack[]>([]);
  const originalQueueRef = useRef<AudioTrack[]>([]);
  const shuffleEnabledRef = useRef(false);
  const {
    getActiveMetadataTrack,
    clearPlaylistLockScreen,
    clearVisualizerLockScreen,
    setLockScreenControls,
    setVisualizerLockScreen,
  } = usePlaybackLockScreen(playerRef, visualizerPlayer, queueRef);
  const pendingPlayTrackUriRef = useRef<string | null>(null);
  const playbackStartedRef = useRef(false);
  const pendingPlayTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(
    null,
  );
  const playAttemptIdRef = useRef(0);
  const failedTrackUriRef = useRef<string | null>(null);
  const visualizerModeRef = useRef(false);
  const visualizerStartingRef = useRef(false);
  const [visualizerVisible, setVisualizerVisible] = useState(false);
  const [appActive, setAppActive] = useState(
    AppState.currentState === "active",
  );
  const visualizerAttempt = useRef(0);
  const selection = useRef(createVisualizerSelection());
  const restoring = useRef(false);
  const visualizerIndexRef = useRef(0);
  const repeatModeRef = useRef<AudioPlaylistLoopMode>("none");
  const volumeRef = useRef(1);
  const {
    historyError,
    closeForTrackChange,
    closeListenSession,
    trackListenProgress,
  } = usePlaybackHistory();

  // ---- Persistent playback session (last music queue + position) ----
  const sessionWriter = useMemo(() => createPlaybackSessionStorageWriter(), []);
  const [rememberSession, setRememberSessionState] = useState(true);
  const rememberSessionRef = useRef(true);
  const rememberPreferenceLoadedRef = useRef(false);
  /** Checkpoints are written only after the startup restore has settled. */
  const sessionReadyRef = useRef(false);
  const restoreStateRef = useRef<RestoreState>("idle");
  /** Bumped by explicit playback actions; they win over a running restore. */
  const userActionRef = useRef(0);
  /** Shows the saved position until the restored seek has landed. */
  const pendingSessionRestoreRef = useRef<PendingSessionRestore | null>(null);
  /** A restored, never-played session: no lock-screen controls until Play. */
  const restoredIdleRef = useRef(false);
  const lastSessionSaveRef = useRef(0);
  /** Target of the latest playlist rebuild; earlier native statuses are stale. */
  const expectedPlaylistIndexRef = useRef<ExpectedPlaylistIndex | null>(null);
  const sessionWasPlayingRef = useRef(false);

  const markUserAction = useCallback(() => {
    userActionRef.current += 1;
    expectedPlaylistIndexRef.current = null;
    pendingSessionRestoreRef.current = null;
    restoredIdleRef.current = false;
    if (restoreStateRef.current !== "running") {
      restoreStateRef.current = "done";
      sessionReadyRef.current = true;
    }
  }, []);

  /** Snapshot from refs and the native player (never from React state). */
  const captureSession = useCallback((): PlaybackSession | "empty" | null => {
    const currentQueue = queueRef.current;
    if (currentQueue.length === 0) return "empty";
    try {
      const visual = visualizerModeRef.current;
      const playlistStatus = visual ? null : playerRef.currentStatus;
      const visualizerStatus = visual ? visualizerPlayer.currentStatus : null;
      const live = visualizerStatus ?? playlistStatus;
      const pending = pendingSessionRestoreRef.current;
      return buildPlaybackSession({
        queue: currentQueue,
        originalQueue: originalQueueRef.current,
        currentIndex: visual
          ? visualizerIndexRef.current
          : (playlistStatus?.currentIndex ?? 0),
        positionSeconds: pending
          ? pending.positionSeconds
          : (live?.currentTime ?? 0),
        durationSeconds: live?.duration || pending?.durationSeconds || 0,
        shuffle: shuffleEnabledRef.current,
        repeat: repeatModeRef.current,
        now: Date.now(),
      });
    } catch {
      // The native player may already be released.
      return null;
    }
  }, [playerRef, visualizerPlayer]);

  const saveSession = useCallback(() => {
    if (!sessionReadyRef.current || !rememberSessionRef.current) return;
    lastSessionSaveRef.current = Date.now();
    const session = captureSession();
    if (session === "empty") void sessionWriter.clear();
    else if (session) void sessionWriter.save(session);
  }, [captureSession, sessionWriter]);

  const clearPendingPlayTimeout = useCallback(() => {
    if (pendingPlayTimeoutRef.current) {
      clearTimeout(pendingPlayTimeoutRef.current);
      pendingPlayTimeoutRef.current = null;
    }
  }, []);

  const failPlayback = useCallback(
    (uri: string, message: string) => {
      clearPendingPlayTimeout();
      playAttemptIdRef.current += 1;
      pendingPlayTrackUriRef.current = null;
      playbackStartedRef.current = false;
      failedTrackUriRef.current = uri;
      playlistWasPlayingRef.current = false;
      playerRef.pause();
      clearPlaylistLockScreen();
      setIsPlaying(false);
      setIsLoading(false);
      setPosition(0);
      setDuration(0);
      setError(message);
    },
    [clearPendingPlayTimeout, playerRef, clearPlaylistLockScreen],
  );

  const loadCurrentStation = useCallback(async () => {
    setError(null);
    try {
      const value = await AsyncStorage.getItem(SECURE_CURRENT_STATION_KEY);
      // A restored session or an explicit play may already own the player.
      if (queueRef.current.length > 0) return currentTrackRef.current;
      if (value) {
        const parsed = JSON.parse(value) as AudioTrack;
        setCurrentTrack(parsed);
        return parsed;
      } else {
        setCurrentTrack(null);
        return null;
      }
    } catch (err) {
      console.error("Failed to load current station", err);
      setError("Failed to load current station");
      setCurrentTrack(null);
      return null;
    }
  }, []);

  const saveCurrentStation = useCallback(async (track: AudioTrack | null) => {
    setError(null);
    try {
      if (track) {
        await AsyncStorage.setItem(
          SECURE_CURRENT_STATION_KEY,
          JSON.stringify(track),
        );
      } else {
        await AsyncStorage.removeItem(SECURE_CURRENT_STATION_KEY);
      }
    } catch (err) {
      console.error("Failed to save current station", err);
      setError("Failed to save current station");
    }
  }, []);

  const clearCurrentStation = useCallback(async () => {
    setError(null);
    try {
      await AsyncStorage.removeItem(SECURE_CURRENT_STATION_KEY);
      setCurrentTrack(null);
    } catch (err) {
      console.error("Failed to clear current station", err);
      setError("Failed to clear current station");
      throw err;
    }
  }, []);

  const waitForVisualizerLoad = useCallback(async () => {
    if (visualizerPlayer.isLoaded) return;
    await new Promise<void>((resolve, reject) => {
      let settled = false;
      let timeout: ReturnType<typeof setTimeout> | null = null;
      let removeSubscription = () => {};
      const finish = (error?: Error) => {
        if (settled) return;
        settled = true;
        if (timeout) clearTimeout(timeout);
        removeSubscription();
        if (error) reject(error);
        else resolve();
      };
      const subscription = visualizerPlayer.addListener(
        "playbackStatusUpdate",
        (status) => {
          if (status.error) {
            finish(new Error(status.error));
          } else if (status.isLoaded) {
            finish();
          }
        },
      );
      removeSubscription = () => subscription.remove();
      timeout = setTimeout(
        () => finish(new Error("Timed out while loading the visualizer track")),
        PLAYBACK_START_TIMEOUT_MS,
      );
      if (visualizerPlayer.isLoaded) finish();
    });
  }, [visualizerPlayer]);

  const selectVisualizerTrack = useCallback(
    async (
      index: number,
      shouldPlay: boolean,
      startPosition = 0,
      endReason: "skipped" | "completed" = "skipped",
    ) => {
      const track = queueRef.current[index];
      if (!track || !isMusicTrack(track)) {
        throw new Error("The selected queue item is not a local music track");
      }
      closeForTrackChange(track.uri, endReason);
      visualizerIndexRef.current = index;
      setCurrentTrack(track);
      setPosition(startPosition * 1000);
      setDuration((track.duration ?? 0) * 1000);
      visualizerPlayer.pause();
      const request = selection.current.begin(shouldPlay, startPosition);
      try {
        visualizerPlayer.replace({ uri: track.uri });
        await waitForVisualizerLoad();
        if (!selection.current.isCurrent(request)) return;
        visualizerPlayer.volume = volumeRef.current;
        visualizerPlayer.loop = repeatModeRef.current === "single";
        await visualizerPlayer.seekTo(startPosition);
        if (!selection.current.isCurrent(request)) return;
        setVisualizerLockScreen(track);
        if (request.playing) visualizerPlayer.play();
      } catch (error) {
        if (selection.current.isCurrent(request)) throw error;
      } finally {
        if (selection.current.isCurrent(request)) selection.current.take();
      }
    },
    [
      closeForTrackChange,
      setVisualizerLockScreen,
      visualizerPlayer,
      waitForVisualizerLoad,
    ],
  );

  const startVisualizer = useCallback(async () => {
    visualizerStartingRef.current = true;
    const attempt = ++visualizerAttempt.current;
    let status = playerRef.currentStatus;
    const wasPlaying = status.playing;
    let track =
      queueRef.current[Math.max(0, status.currentIndex)] ?? currentTrack;
    if (!track || !isMusicTrack(track)) {
      setVisualizerError("track-unavailable");
      return false;
    }

    try {
      setVisualizerError(null);
      if (Platform.OS === "android") {
        const permission = await ensureVisualizerPermission();
        if (attempt !== visualizerAttempt.current) return false;
        if (!permission.granted) {
          setVisualizerError("permission-denied");
          return false;
        }
      }
      if (AppState.currentState !== "active") return false;
      status = playerRef.currentStatus;
      if (!status.playing && wasPlaying) {
        // The permission dialog (or an audio-focus change while it was shown)
        // can pause the playlist player. Resume it and wait briefly for the
        // playing state to be reported instead of aborting the start.
        playerRef.play();
        for (let i = 0; i < 10 && !playerRef.currentStatus.playing; i += 1) {
          if (attempt !== visualizerAttempt.current) return false;
          await new Promise((resolve) => setTimeout(resolve, 100));
        }
        status = playerRef.currentStatus;
      }
      if (!status.playing) return false;
      track =
        queueRef.current[Math.max(0, status.currentIndex)] ?? currentTrack;
      if (!track || !isMusicTrack(track)) {
        setVisualizerError("track-unavailable");
        return false;
      }
      playerRef.pause();
      clearPlaylistLockScreen();
      visualizerModeRef.current = true;
      setVisualizerEnabled(true);
      await selectVisualizerTrack(
        Math.max(0, status.currentIndex),
        status.playing,
        status.currentTime,
      );
      if (attempt !== visualizerAttempt.current) return false;
      return true;
    } catch (error) {
      if (attempt !== visualizerAttempt.current) return false;
      console.error("Could not start the audio visualizer:", error);
      visualizerModeRef.current = false;
      setVisualizerEnabled(false);
      setVisualizerError("sampling-start-failed");
      visualizerPlayer.pause();
      clearVisualizerLockScreen();
      if (status.playing) {
        playerRef.play();
        setLockScreenControls(track);
      }
      return false;
    }
  }, [
    playerRef,
    currentTrack,
    clearPlaylistLockScreen,
    selectVisualizerTrack,
    visualizerPlayer,
    clearVisualizerLockScreen,
    setLockScreenControls,
  ]);

  const stopVisualizer = useCallback(async () => {
    // Only invalidate an in-flight/active start. No-op stops (e.g. from the
    // visibility effect or AppState changes) must not cancel a later start.
    if (!visualizerModeRef.current && !visualizerStartingRef.current) return;
    visualizerAttempt.current++;
    if (!visualizerModeRef.current) return;
    const status = visualizerPlayer.currentStatus;
    const { playing, currentTime } = selection.current.take() ?? status;
    const index = visualizerIndexRef.current;
    const track = queueRef.current[index];
    visualizerModeRef.current = false;
    setVisualizerEnabled(false);
    setVisualizerError(null);
    visualizerPlayer.pause();
    clearVisualizerLockScreen();
    if (!track) return;
    const attempt = ++playAttemptIdRef.current;
    restoring.current = true;
    try {
      playlistWasPlayingRef.current = false;
      restorePlaylist(playerRef, queueRef.current, index);
      setLockScreenControls(track);
      if (currentTime > 0) await playerRef.seekTo(currentTime);
      if (playing && attempt === playAttemptIdRef.current) playerRef.play();
    } catch (error) {
      console.error(
        "Could not restore the music queue after visualization:",
        error,
      );
      setError(
        error instanceof Error
          ? error.message
          : "Could not restore playback after visualization",
      );
    } finally {
      restoring.current = false;
    }
  }, [
    clearVisualizerLockScreen,
    playerRef,
    setLockScreenControls,
    visualizerPlayer,
  ]);

  const updateTrackArtist = useCallback(
    (uri: string, artist: string, artwork?: string) => {
      const nextArtist = artist.trim();
      if (!uri || isUnknownArtist(nextArtist)) return;
      const nextArtwork =
        typeof artwork === "string" && artwork.startsWith("https://")
          ? artwork
          : undefined;

      const updateQueueArtist = (tracks: AudioTrack[]) =>
        tracks.map((track) => {
          if (track.uri !== uri) return track;
          const shouldUpdateArtist = isUnknownArtist(track.artist);
          const shouldUpdateArtwork = !track.artwork && Boolean(nextArtwork);
          if (!shouldUpdateArtist && !shouldUpdateArtwork) return track;
          return {
            ...track,
            ...(shouldUpdateArtist ? { artist: nextArtist } : {}),
            ...(shouldUpdateArtwork ? { artwork: nextArtwork } : {}),
          };
        });

      const updatedQueue = updateQueueArtist(queueRef.current);
      if (
        updatedQueue.some((track, index) => track !== queueRef.current[index])
      ) {
        queueRef.current = updatedQueue;
        setQueue(updatedQueue);
      }

      const updatedOriginalQueue = updateQueueArtist(originalQueueRef.current);
      if (
        updatedOriginalQueue.some(
          (track, index) => track !== originalQueueRef.current[index],
        )
      ) {
        originalQueueRef.current = updatedOriginalQueue;
      }

      if (currentTrack?.uri !== uri) {
        return;
      }

      const shouldUpdateArtist = isUnknownArtist(currentTrack.artist);
      const shouldUpdateArtwork = !currentTrack.artwork && Boolean(nextArtwork);
      if (!shouldUpdateArtist && !shouldUpdateArtwork) return;

      const updatedTrack = {
        ...currentTrack,
        ...(shouldUpdateArtist ? { artist: nextArtist } : {}),
        ...(shouldUpdateArtwork ? { artwork: nextArtwork } : {}),
      };
      setCurrentTrack(updatedTrack);
      if (getActiveMetadataTrack()?.uri === uri) {
        setLockScreenControls(updatedTrack);
      }
      void saveCurrentStation(updatedTrack);
    },
    [
      getActiveMetadataTrack,
      currentTrack,
      saveCurrentStation,
      setLockScreenControls,
    ],
  );

  const updateTrackMetadata = useCallback(
    (
      uri: string,
      fields: {
        title?: string | null;
        artist?: string | null;
        album?: string | null;
        metadataOverridden?: boolean;
      },
    ) => {
      if (!uri) return;
      // A defined value patches the field (null/blank clears it, restoring
      // the underlying filename/unknown fallback); undefined leaves it.
      const patchField = (value: string | null | undefined) =>
        value === undefined
          ? undefined
          : typeof value === "string" && value.trim()
            ? value.trim()
            : null;
      const patch: Partial<AudioTrack> = {};
      const title = patchField(fields.title);
      if (title !== undefined) {
        patch.title = title ?? undefined;
        // Approved titles are shown verbatim (`Artist - Song Title`).
        patch.metadataOverridden =
          fields.metadataOverridden !== undefined
            ? fields.metadataOverridden
            : title !== null;
      }
      const artist = patchField(fields.artist);
      if (artist !== undefined) patch.artist = artist ?? undefined;
      const album = patchField(fields.album);
      if (album !== undefined) patch.album = album ?? undefined;
      if (Object.keys(patch).length === 0) return;
      const applyPatch = (tracks: AudioTrack[]) =>
        tracks.map((track) =>
          track.uri === uri ? { ...track, ...patch } : track,
        );
      const updatedQueue = applyPatch(queueRef.current);
      if (
        updatedQueue.some((track, index) => track !== queueRef.current[index])
      ) {
        queueRef.current = updatedQueue;
        setQueue(updatedQueue);
      }
      const updatedOriginalQueue = applyPatch(originalQueueRef.current);
      if (
        updatedOriginalQueue.some(
          (track, index) => track !== originalQueueRef.current[index],
        )
      ) {
        originalQueueRef.current = updatedOriginalQueue;
      }
      const current = currentTrackRef.current;
      if (current?.uri !== uri) return;
      const updatedTrack = { ...current, ...patch };
      setCurrentTrack(updatedTrack);
      if (getActiveMetadataTrack()?.uri === uri) {
        setLockScreenControls(updatedTrack);
      }
      void saveCurrentStation(updatedTrack);
    },
    [getActiveMetadataTrack, saveCurrentStation, setLockScreenControls],
  );

  const loadTrack = useCallback(
    async (track: AudioTrack) => {
      markUserAction();
      try {
        setError(null);
        if (!track.uri) throw new Error("Audio track has no playable URI");
        if (visualizerModeRef.current) {
          queueRef.current = [track];
          originalQueueRef.current = [track];
          visualizerIndexRef.current = 0;
          setQueue([track]);
          await selectVisualizerTrack(0, true);
          return;
        }
        closeForTrackChange(track.uri, "skipped");
        failedTrackUriRef.current = null;
        playerRef.pause();
        if (
          !hasSameLockScreenOptions(
            getActiveMetadataTrack(),
            queueRef.current.length,
            track,
            1,
          )
        ) {
          clearPlaylistLockScreen();
        }
        playerRef.clear();
        queueRef.current = [track];
        originalQueueRef.current = [track];
        setQueue([track]);
        playerRef.add({ uri: track.uri, name: track.title });
        playerRef.skipTo(0);
        expectedPlaylistIndexRef.current = expectPlaylistIndex(0);
        setCurrentTrack(track);
        setPosition(0);
        setDuration(0);
      } catch (err) {
        console.error("Error loading track:", err);
        setError(err instanceof Error ? err.message : "Failed to load track");
        setIsLoading(false);
        throw err;
      }
    },
    [
      closeForTrackChange,
      playerRef,
      getActiveMetadataTrack,
      selectVisualizerTrack,
      clearPlaylistLockScreen,
      markUserAction,
    ],
  );

  const replaceQueue = useCallback(
    async (tracks: AudioTrack[]) => {
      if (tracks.length === 0) return;
      markUserAction();
      try {
        setError(null);
        if (visualizerModeRef.current) {
          const status = visualizerPlayer.currentStatus;
          const previousTrack =
            queueRef.current[visualizerIndexRef.current] ?? currentTrack;
          const selectedTrack =
            tracks.find((track) => track.uri === previousTrack?.uri) ??
            tracks[0];
          const playbackQueue = shuffleEnabledRef.current
            ? [
                selectedTrack,
                ...shuffleTracks(
                  tracks.filter((track) => track.uri !== selectedTrack.uri),
                ),
              ]
            : tracks;
          const selectedIndex = playbackQueue.findIndex(
            (track) => track.uri === selectedTrack.uri,
          );
          const keepPosition =
            previousTrack?.uri === selectedTrack.uri && status.currentTime > 0;
          queueRef.current = playbackQueue;
          originalQueueRef.current = tracks;
          setQueue(playbackQueue);
          await selectVisualizerTrack(
            selectedIndex,
            status.playing,
            keepPosition ? status.currentTime : 0,
          );
          return;
        }
        const status = playerRef.currentStatus;
        const previousTrack =
          queueRef.current[status.currentIndex] ?? currentTrack;
        const selectedTrack =
          tracks.find((track) => track.uri === previousTrack?.uri) ?? tracks[0];
        closeForTrackChange(selectedTrack.uri, "skipped");
        const playbackQueue = shuffleEnabledRef.current
          ? [
              selectedTrack,
              ...shuffleTracks(
                tracks.filter((track) => track.uri !== selectedTrack.uri),
              ),
            ]
          : tracks;
        const selectedIndex = playbackQueue.findIndex(
          (track) => track.uri === selectedTrack.uri,
        );
        const shouldResume = status.playing;
        const shouldKeepPosition =
          previousTrack?.uri === selectedTrack.uri && status.currentTime > 0;
        const currentTime = shouldKeepPosition ? status.currentTime : 0;

        playAttemptIdRef.current += 1;
        clearPendingPlayTimeout();
        pendingPlayTrackUriRef.current = null;
        playbackStartedRef.current = false;
        failedTrackUriRef.current = null;
        playerRef.pause();
        if (
          !hasSameLockScreenOptions(
            getActiveMetadataTrack(),
            queueRef.current.length,
            selectedTrack,
            playbackQueue.length,
          )
        ) {
          clearPlaylistLockScreen();
        }
        playerRef.clear();
        queueRef.current = playbackQueue;
        originalQueueRef.current = tracks;
        setQueue(playbackQueue);
        playbackQueue.forEach((track) => {
          playerRef.add({ uri: track.uri, name: track.title });
        });
        playerRef.skipTo(selectedIndex);
        expectedPlaylistIndexRef.current = expectPlaylistIndex(selectedIndex);
        setCurrentTrack(selectedTrack);
        setPosition(currentTime * 1000);
        setDuration(shouldKeepPosition ? status.duration * 1000 : 0);
        if (shouldKeepPosition) await playerRef.seekTo(currentTime);
        if (shouldResume) playerRef.play();
      } catch (err) {
        console.error("Error replacing playback queue:", err);
        setError(
          err instanceof Error
            ? err.message
            : "Failed to replace playback queue",
        );
        setIsLoading(false);
      }
    },
    [
      playerRef,
      currentTrack,
      closeForTrackChange,
      clearPendingPlayTimeout,
      getActiveMetadataTrack,
      visualizerPlayer.currentStatus,
      selectVisualizerTrack,
      clearPlaylistLockScreen,
      markUserAction,
    ],
  );

  const addToQueue = useCallback(
    async (track: AudioTrack, playNext = false) => {
      if (!track.uri) throw new Error("Audio track has no playable URI");
      markUserAction();
      const currentQueue = queueRef.current;
      if (visualizerModeRef.current) {
        const currentIndex = visualizerIndexRef.current;
        const current =
          currentQueue[currentIndex] ?? currentTrack ?? currentQueue[0];
        if (!current) {
          await replaceQueue([track]);
          return;
        }
        if (playNext && track.uri === current.uri) return;
        const alreadyQueued = currentQueue.some(
          (queuedTrack) => queuedTrack.uri === track.uri,
        );

        if (alreadyQueued && !playNext) return;
        const nextQueue = currentQueue.filter(
          (queuedTrack) => queuedTrack.uri !== track.uri,
        );
        const nextCurrentIndex = nextQueue.findIndex(
          (queuedTrack) => queuedTrack.uri === current.uri,
        );
        if (playNext) {
          nextQueue.splice(
            nextCurrentIndex >= 0 ? nextCurrentIndex + 1 : nextQueue.length,
            0,
            track,
          );
        } else if (!alreadyQueued) {
          nextQueue.push(track);
        }
        queueRef.current = nextQueue;
        originalQueueRef.current = [
          ...originalQueueRef.current.filter(
            (queuedTrack) => queuedTrack.uri !== track.uri,
          ),
          track,
        ];
        visualizerIndexRef.current = nextQueue.findIndex(
          (queuedTrack) => queuedTrack.uri === current.uri,
        );
        setQueue(nextQueue);
        return;
      }
      if (currentQueue.length === 0) {
        await replaceQueue([track]);
        return;
      }

      const status = playerRef.currentStatus;
      const current =
        currentQueue[status.currentIndex] ?? currentTrack ?? currentQueue[0];
      if (playNext && track.uri === current.uri) return;
      const alreadyQueued = currentQueue.some(
        (queuedTrack) => queuedTrack.uri === track.uri,
      );
      if (alreadyQueued && !playNext) return;

      const nextQueue = currentQueue.filter(
        (queuedTrack) => queuedTrack.uri !== track.uri,
      );
      const currentIndex = nextQueue.findIndex(
        (queuedTrack) => queuedTrack.uri === current.uri,
      );
      if (playNext) {
        nextQueue.splice(
          currentIndex >= 0 ? currentIndex + 1 : nextQueue.length,
          0,
          track,
        );
      } else if (!alreadyQueued) {
        nextQueue.push(track);
      }

      const nextOriginalQueue = originalQueueRef.current.filter(
        (queuedTrack) => queuedTrack.uri !== track.uri,
      );
      nextOriginalQueue.push(track);
      const shouldResume = status.playing;
      const currentTime = status.currentTime;
      const nextCurrentIndex = nextQueue.findIndex(
        (queuedTrack) => queuedTrack.uri === current.uri,
      );

      try {
        playerRef.pause();
        if (
          !hasSameLockScreenOptions(
            getActiveMetadataTrack(),
            currentQueue.length,
            current,
            nextQueue.length,
          )
        ) {
          clearPlaylistLockScreen();
        }
        playerRef.clear();
        nextQueue.forEach((queuedTrack) => {
          playerRef.add({ uri: queuedTrack.uri, name: queuedTrack.title });
        });
        playerRef.skipTo(nextCurrentIndex);
        expectedPlaylistIndexRef.current = expectPlaylistIndex(nextCurrentIndex);
        if (currentTime > 0) await playerRef.seekTo(currentTime);
        queueRef.current = nextQueue;
        originalQueueRef.current = nextOriginalQueue;
        setQueue(nextQueue);
        setCurrentTrack(current);
        setPosition(currentTime * 1000);
        setDuration(status.duration * 1000);
        if (shouldResume) playerRef.play();
      } catch (err) {
        console.error("Error updating playback queue:", err);
        setError(err instanceof Error ? err.message : "Failed to update queue");
        throw err;
      }
    },
    [
      playerRef,
      currentTrack,
      replaceQueue,
      getActiveMetadataTrack,
      clearPlaylistLockScreen,
      markUserAction,
    ],
  );

  const play = useCallback(
    async (
      track?: AudioTrack,
      queue?: AudioTrack[],
      beforePlayback?: () => Promise<void>,
    ) => {
      let attemptId: number | null = null;
      markUserAction();
      try {
        setError(null);

        const selectedTrack = track || currentTrack;
        if (!selectedTrack) return;
        if (!selectedTrack.uri) {
          throw new Error("Audio track has no playable URI");
        }
        if (visualizerModeRef.current) {
          setIsLoading(true);
          await beforePlayback?.();
          await prepareNativePlayback("doNotMix");
          beforePlayback = undefined;
        }
        // A permission dialog can background the app and restore the playlist.
        if (visualizerModeRef.current) {
          let playbackQueue = queueRef.current;
          if (queue) {
            const selectedIndex = queue.findIndex(
              (queuedTrack) => queuedTrack.uri === selectedTrack.uri,
            );
            const sourceQueue =
              selectedIndex >= 0 ? queue : [selectedTrack, ...queue];
            originalQueueRef.current = sourceQueue;
            playbackQueue = shuffleEnabledRef.current
              ? [
                  selectedTrack,
                  ...shuffleTracks(
                    sourceQueue.filter(
                      (queuedTrack) => queuedTrack.uri !== selectedTrack.uri,
                    ),
                  ),
                ]
              : sourceQueue;
          } else if (
            !playbackQueue.some(
              (queuedTrack) => queuedTrack.uri === selectedTrack.uri,
            )
          ) {
            playbackQueue = [
              selectedTrack,
              ...playbackQueue.filter(
                (queuedTrack) => queuedTrack.uri !== selectedTrack.uri,
              ),
            ];
            originalQueueRef.current = playbackQueue;
          }
          queueRef.current = playbackQueue;
          setQueue(playbackQueue);
          const nextIndex = playbackQueue.findIndex(
            (queuedTrack) => queuedTrack.uri === selectedTrack.uri,
          );
          if (
            playbackQueue[visualizerIndexRef.current]?.uri === selectedTrack.uri
          ) {
            visualizerPlayer.play();
            setIsPlaying(true);
            setIsLoading(false);
          } else {
            await selectVisualizerTrack(nextIndex, true);
          }
          await saveCurrentStation(selectedTrack);
          return;
        }
        closeForTrackChange(selectedTrack.uri, "skipped");

        clearPendingPlayTimeout();
        attemptId = ++playAttemptIdRef.current;
        pendingPlayTrackUriRef.current = selectedTrack.uri;
        playbackStartedRef.current = false;
        setIsPlaying(false);
        setIsLoading(true);
        playerRef.pause();

        if (queue) {
          failedTrackUriRef.current = null;
          const selectedIndex = queue.findIndex(
            (queuedTrack) => queuedTrack.uri === selectedTrack.uri,
          );
          const nextQueue =
            selectedIndex >= 0 ? queue : [selectedTrack, ...queue];
          originalQueueRef.current = nextQueue;
          const playbackQueue = shuffleEnabledRef.current
            ? [
                selectedTrack,
                ...shuffleTracks(
                  nextQueue.filter(
                    (queuedTrack) => queuedTrack.uri !== selectedTrack.uri,
                  ),
                ),
              ]
            : nextQueue;
          const nextIndex = playbackQueue.findIndex(
            (queuedTrack) => queuedTrack.uri === selectedTrack.uri,
          );
          if (
            !hasSameLockScreenOptions(
              getActiveMetadataTrack(),
              queueRef.current.length,
              selectedTrack,
              playbackQueue.length,
            )
          ) {
            clearPlaylistLockScreen();
          }
          playerRef.clear();
          queueRef.current = playbackQueue;
          setQueue(playbackQueue);
          playbackQueue.forEach((queuedTrack) => {
            playerRef.add({
              uri: queuedTrack.uri,
              name: queuedTrack.title,
            });
          });
          playerRef.skipTo(nextIndex);
          expectedPlaylistIndexRef.current = expectPlaylistIndex(nextIndex);
          setCurrentTrack(selectedTrack);
          setPosition(0);
          setDuration(0);
        } else if (
          failedTrackUriRef.current === selectedTrack.uri ||
          !queueRef.current.some(
            (queuedTrack) => queuedTrack.uri === selectedTrack.uri,
          )
        ) {
          await loadTrack(selectedTrack);
        }

        await beforePlayback?.();
        if (attemptId !== playAttemptIdRef.current) return;

        const interruptionMode = isMusicTrack(selectedTrack)
          ? "doNotMix"
          : "duckOthers";
        await prepareNativePlayback(interruptionMode);
        if (attemptId !== playAttemptIdRef.current) return;

        setLockScreenControls(selectedTrack);
        playbackStartedRef.current = true;
        pendingPlayTimeoutRef.current = setTimeout(() => {
          if (
            attemptId !== playAttemptIdRef.current ||
            pendingPlayTrackUriRef.current !== selectedTrack.uri
          ) {
            return;
          }
          failPlayback(
            selectedTrack.uri,
            "Playback timed out while waiting for the audio stream",
          );
        }, PLAYBACK_START_TIMEOUT_MS);
        playerRef.play();
        const status = playerRef.currentStatus;
        if (status.isLoaded && !status.isBuffering) {
          clearPendingPlayTimeout();
          pendingPlayTrackUriRef.current = null;
          playbackStartedRef.current = false;
          setIsLoading(false);
        }
        await saveCurrentStation(selectedTrack);
      } catch (err) {
        if (attemptId !== null && attemptId !== playAttemptIdRef.current)
          return;
        console.error("Error playing audio:", err);
        setError(err instanceof Error ? err.message : "Failed to play audio");
        setIsPlaying(false);
        setIsLoading(false);
        clearPendingPlayTimeout();
        pendingPlayTrackUriRef.current = null;
        playbackStartedRef.current = false;
      }
    },
    [
      currentTrack,
      closeForTrackChange,
      clearPendingPlayTimeout,
      playerRef,
      setLockScreenControls,
      saveCurrentStation,
      visualizerPlayer,
      selectVisualizerTrack,
      getActiveMetadataTrack,
      clearPlaylistLockScreen,
      loadTrack,
      failPlayback,
      markUserAction,
    ],
  );

  const pause = useCallback(async () => {
    try {
      closeListenSession("paused");
      selection.current.pause();
      if (restoring.current) playAttemptIdRef.current++;
      playlistWasPlayingRef.current = false;
      if (visualizerModeRef.current) visualizerPlayer.pause();
      else playerRef.pause();
      saveSession();
    } catch (err) {
      console.error("Error pausing audio:", err);
      setError(err instanceof Error ? err.message : "Failed to pause audio");
    }
  }, [closeListenSession, playerRef, saveSession, visualizerPlayer]);

  const resume = useCallback(async () => {
    if (currentTrack) await play(currentTrack);
  }, [currentTrack, play]);

  const next = useCallback(async () => {
    markUserAction();
    if (visualizerModeRef.current) {
      const nextIndex = getAdjacentQueueIndex(
        visualizerIndexRef.current,
        queueRef.current.length,
        1,
        repeatModeRef.current === "all",
      );
      if (nextIndex < 0) return;
      try {
        await selectVisualizerTrack(
          nextIndex,
          visualizerPlayer.currentStatus.playing,
        );
      } catch (error) {
        setError(
          error instanceof Error ? error.message : "Could not play next track",
        );
      }
      return;
    }
    if (queueRef.current.length > 1) {
      closeListenSession("skipped");
      playerRef.next();
    }
  }, [
    closeListenSession,
    markUserAction,
    playerRef,
    selectVisualizerTrack,
    visualizerPlayer,
  ]);

  const previous = useCallback(async () => {
    markUserAction();
    if (visualizerModeRef.current) {
      const status = visualizerPlayer.currentStatus;
      if (status.currentTime > 3) {
        await visualizerPlayer.seekTo(0);
        return;
      }
      const previousIndex = getAdjacentQueueIndex(
        visualizerIndexRef.current,
        queueRef.current.length,
        -1,
        repeatModeRef.current === "all",
      );
      if (previousIndex < 0) return;
      try {
        await selectVisualizerTrack(previousIndex, status.playing);
      } catch (error) {
        setError(
          error instanceof Error
            ? error.message
            : "Could not play previous track",
        );
      }
      return;
    }
    if (queueRef.current.length > 1) {
      closeListenSession("skipped");
      playerRef.previous();
    }
  }, [
    closeListenSession,
    markUserAction,
    playerRef,
    selectVisualizerTrack,
    visualizerPlayer,
  ]);

  const setVolume = useCallback(
    (nextVolume: number) => {
      try {
        const clampedVolume = Math.max(0, Math.min(1, nextVolume));
        volumeRef.current = clampedVolume;
        playerRef.volume = clampedVolume;
        visualizerPlayer.volume = clampedVolume;
        setVolumeState(clampedVolume);
      } catch (err) {
        console.error("Error setting audio volume:", err);
        setError(
          err instanceof Error ? err.message : "Failed to set audio volume",
        );
      }
    },
    [playerRef, visualizerPlayer],
  );

  const applyRepeatMode = useCallback(
    (mode: AudioPlaylistLoopMode) => {
      try {
        playerRef.loop = mode;
        repeatModeRef.current = mode;
        visualizerPlayer.loop = mode === "single";
        setRepeatModeState(mode);
      } catch (err) {
        console.error("Error setting repeat mode:", err);
        setError(
          err instanceof Error ? err.message : "Failed to set repeat mode",
        );
      }
    },
    [playerRef, visualizerPlayer],
  );
  const setRepeatMode = useCallback(
    (mode: AudioPlaylistLoopMode) => {
      markUserAction();
      applyRepeatMode(mode);
    },
    [applyRepeatMode, markUserAction],
  );

  const setShuffleEnabled = useCallback(
    async (enabled: boolean) => {
      markUserAction();
      shuffleEnabledRef.current = enabled;
      setShuffleEnabledState(enabled);
      const sourceQueue =
        originalQueueRef.current.length > 0
          ? originalQueueRef.current
          : queueRef.current;
      if (sourceQueue.length < 2) return;

      const activeVisualizer = visualizerModeRef.current;
      const visualizerStatus = activeVisualizer
        ? visualizerPlayer.currentStatus
        : null;
      const playlistStatus = activeVisualizer ? null : playerRef.currentStatus;
      const current =
        queueRef.current[
          activeVisualizer
            ? visualizerIndexRef.current
            : (playlistStatus?.currentIndex ?? 0)
        ] ??
        currentTrack ??
        null;
      if (!current) return;

      const nextQueue = enabled
        ? [
            current,
            ...shuffleTracks(
              sourceQueue.filter((track) => track.uri !== current.uri),
            ),
          ]
        : sourceQueue;
      const nextIndex = nextQueue.findIndex(
        (track) => track.uri === current.uri,
      );
      const currentTime =
        visualizerStatus?.currentTime ?? playlistStatus?.currentTime ?? 0;
      const shouldResume =
        visualizerStatus?.playing ?? playlistStatus?.playing ?? false;

      try {
        if (activeVisualizer) {
          queueRef.current = nextQueue;
          setQueue(nextQueue);
          visualizerIndexRef.current = nextIndex;
          return;
        }
        playerRef.pause();
        playerRef.clear();
        nextQueue.forEach((track) =>
          playerRef.add({ uri: track.uri, name: track.title }),
        );
        queueRef.current = nextQueue;
        setQueue(nextQueue);
        playerRef.skipTo(nextIndex);
        expectedPlaylistIndexRef.current = expectPlaylistIndex(nextIndex);
        await playerRef.seekTo(currentTime);
        if (shouldResume) playerRef.play();
      } catch (err) {
        console.error("Error updating shuffle order:", err);
        setError(
          err instanceof Error ? err.message : "Failed to update shuffle",
        );
      }
    },
    [currentTrack, markUserAction, playerRef, visualizerPlayer],
  );

  const stop = useCallback(async () => {
    markUserAction();
    try {
      closeListenSession("stopped");
      playAttemptIdRef.current += 1;
      clearPendingPlayTimeout();
      playlistWasPlayingRef.current = false;
      if (visualizerModeRef.current) {
        selection.current.take();
        visualizerPlayer.pause();
        await visualizerPlayer.seekTo(0);
        setIsPlaying(false);
        setIsLoading(false);
        setPosition(0);
        saveSession();
        return;
      }
      playerRef.pause();
      clearPlaylistLockScreen();
      pendingPlayTrackUriRef.current = null;
      playbackStartedRef.current = false;
      failedTrackUriRef.current = null;
      await playerRef.seekTo(0);
      setIsPlaying(false);
      setIsLoading(false);
      setPosition(0);
      saveSession();
    } catch (err) {
      console.error("Error stopping audio:", err);
      setError(err instanceof Error ? err.message : "Failed to stop audio");
    }
  }, [
    closeListenSession,
    clearPendingPlayTimeout,
    markUserAction,
    playerRef,
    clearPlaylistLockScreen,
    saveSession,
    visualizerPlayer,
  ]);

  const rebuildQueue = useCallback(
    async (nextQueue: AudioTrack[], preferredCurrentUri?: string) => {
      markUserAction();
      if (visualizerModeRef.current) {
        const currentIndex = nextQueue.findIndex(
          (track) => track.uri === preferredCurrentUri,
        );
        const safeIndex = currentIndex >= 0 ? currentIndex : 0;
        const status = visualizerPlayer.currentStatus;
        queueRef.current = nextQueue;
        originalQueueRef.current = [...nextQueue];
        setQueue(nextQueue);
        visualizerIndexRef.current = safeIndex;
        setCurrentTrack(nextQueue[safeIndex] ?? null);
        if (nextQueue[safeIndex]) {
          await selectVisualizerTrack(
            safeIndex,
            status.playing,
            status.currentTime,
          );
        }
        return;
      }
      if (nextQueue.length === 0) {
        playerRef.pause();
        playerRef.clear();
        queueRef.current = [];
        originalQueueRef.current = [];
        setQueue([]);
        setCurrentTrack(null);
        return;
      }

      const status = playerRef.currentStatus;
      const currentIndex = nextQueue.findIndex(
        (track) => track.uri === preferredCurrentUri,
      );
      const safeIndex = currentIndex >= 0 ? currentIndex : 0;
      const currentTime = status.currentTime;
      const shouldResume = status.playing;
      playerRef.pause();
      playerRef.clear();
      nextQueue.forEach((track) => {
        playerRef.add({ uri: track.uri, name: track.title });
      });
      playerRef.skipTo(safeIndex);
      expectedPlaylistIndexRef.current = expectPlaylistIndex(safeIndex);
      if (currentTime > 0) await playerRef.seekTo(currentTime);
      queueRef.current = nextQueue;
      originalQueueRef.current = [...nextQueue];
      setQueue(nextQueue);
      setCurrentTrack(nextQueue[safeIndex]);
      if (shouldResume) playerRef.play();
    },
    [markUserAction, playerRef, selectVisualizerTrack, visualizerPlayer],
  );

  const removeFromQueue = useCallback(
    async (uri: string) => {
      const preferred = visualizerModeRef.current
        ? queueRef.current[visualizerIndexRef.current]?.uri
        : currentTrackRef.current?.uri;
      await rebuildQueue(
        queueRef.current.filter((track) => track.uri !== uri),
        preferred,
      );
    },
    [rebuildQueue],
  );

  const removeTrackForDeletion = useCallback(
    async (uri: string) => {
      const currentQueue = queueRef.current;
      if (!currentQueue.some((track) => track.uri === uri)) return;
      markUserAction();

      if (visualizerModeRef.current) {
        const currentIndex = visualizerIndexRef.current;
        const currentUri = currentQueue[currentIndex]?.uri;
        const nextQueue = currentQueue.filter((track) => track.uri !== uri);
        if (uri !== currentUri) {
          await rebuildQueue(nextQueue, currentUri);
          return;
        }
        const wasPlaying = visualizerPlayer.currentStatus.playing;
        if (repeatModeRef.current === "single") setRepeatMode("none");
        queueRef.current = nextQueue;
        originalQueueRef.current = [...nextQueue];
        setQueue(nextQueue);
        if (nextQueue.length === 0) {
          visualizerIndexRef.current = 0;
          closeListenSession("stopped");
          try {
            visualizerPlayer.pause();
            await visualizerPlayer.seekTo(0);
          } catch {
            // The player may already be released; the state below wins.
          }
          setCurrentTrack(null);
          setIsPlaying(false);
          setIsLoading(false);
          setPosition(0);
          setDuration(0);
          return;
        }
        const nextIndex = Math.min(currentIndex, nextQueue.length - 1);
        await selectVisualizerTrack(nextIndex, wasPlaying, 0);
        return;
      }

      const status = playerRef.currentStatus;
      const indexedUri = currentQueue[status.currentIndex]?.uri;
      const currentUri = indexedUri ?? currentTrackRef.current?.uri;
      const nextQueue = currentQueue.filter((track) => track.uri !== uri);
      if (uri !== currentUri) {
        await rebuildQueue(nextQueue, currentUri);
        return;
      }

      closeListenSession("stopped");
      playlistWasPlayingRef.current = false;
      pendingPlayTrackUriRef.current = null;
      playbackStartedRef.current = false;
      failedTrackUriRef.current = null;
      if (repeatModeRef.current === "single") setRepeatMode("none");
      playerRef.pause();
      playerRef.clear();
      queueRef.current = nextQueue;
      originalQueueRef.current = [...nextQueue];
      setQueue(nextQueue);
      if (nextQueue.length === 0) {
        clearPlaylistLockScreen();
        setCurrentTrack(null);
        setIsPlaying(false);
        setIsLoading(false);
        setPosition(0);
        setDuration(0);
        lastPlaylistIndexRef.current = null;
        return;
      }
      const wasPlaying = status.playing;
      const safeIndex = Math.min(
        Math.max(status.currentIndex, 0),
        nextQueue.length - 1,
      );
      nextQueue.forEach((track) => {
        playerRef.add({ uri: track.uri, name: track.title });
      });
      playerRef.skipTo(safeIndex);
      expectedPlaylistIndexRef.current = expectPlaylistIndex(safeIndex);
      lastPlaylistIndexRef.current = safeIndex;
      setCurrentTrack(nextQueue[safeIndex]);
      setPosition(0);
      setDuration((nextQueue[safeIndex].duration ?? 0) * 1000);
      if (wasPlaying) playerRef.play();
    },
    [
      clearPlaylistLockScreen,
      closeListenSession,
      markUserAction,
      playerRef,
      rebuildQueue,
      selectVisualizerTrack,
      setRepeatMode,
      visualizerPlayer,
    ],
  );

  const clearUpcomingQueue = useCallback(async () => {
    const preferred = visualizerModeRef.current
      ? queueRef.current[visualizerIndexRef.current]?.uri
      : currentTrackRef.current?.uri;
    const current = queueRef.current.find((track) => track.uri === preferred);
    await rebuildQueue(current ? [current] : [], preferred);
  }, [rebuildQueue]);

  const moveQueueTrack = useCallback(
    async (fromUri: string, toIndex: number) => {
      const nextQueue = moveTrackInQueue(queueRef.current, fromUri, toIndex);
      if (!nextQueue) return;
      const preferred = visualizerModeRef.current
        ? queueRef.current[visualizerIndexRef.current]?.uri
        : currentTrackRef.current?.uri;
      await rebuildQueue(nextQueue, preferred);
    },
    [rebuildQueue],
  );

  const seek = useCallback(
    async (positionMs: number) => {
      markUserAction();
      try {
        if (visualizerModeRef.current) {
          await visualizerPlayer.seekTo(Math.max(0, positionMs) / 1000);
        } else {
          await playerRef.seekTo(Math.max(0, positionMs) / 1000);
        }
        setPosition(Math.max(0, positionMs));
        saveSession();
      } catch (err) {
        console.error("Error seeking audio:", err);
        setError(err instanceof Error ? err.message : "Failed to seek audio");
      }
    },
    [markUserAction, playerRef, saveSession, visualizerPlayer],
  );

  const readVisualizerVolume = useCallback(
    () => visualizerPlayer.volume,
    [visualizerPlayer],
  );

  const handlePlaylistStatus = useCallback(
    (status: AudioPlaylistStatus) => {
      if (visualizerModeRef.current) return;
      const expectedIndex = expectedPlaylistIndexRef.current;
      if (expectedIndex) {
        // Ignore clear()/add() statuses that precede the rebuild's skipTo.
        if (isStaleRebuildStatus(expectedIndex, status.currentIndex)) return;
        expectedPlaylistIndexRef.current = null;
      }
      const track = queueRef.current[status.currentIndex];
      const previousIndex = lastPlaylistIndexRef.current;
      const trackChanged =
        previousIndex !== null && previousIndex !== status.currentIndex;
      lastPlaylistIndexRef.current = status.currentIndex;

      if (status.playing) {
        playlistWasPlayingRef.current = true;
      } else if (trackChanged && playlistWasPlayingRef.current) {
        if (track && track.uri !== failedTrackUriRef.current) {
          playerRef.play();
          setIsPlaying(true);
        } else {
          playlistWasPlayingRef.current = false;
        }
      } else if (
        status.didJustFinish &&
        status.loop !== "single" &&
        status.loop !== "all" &&
        status.currentIndex >= queueRef.current.length - 1
      ) {
        playlistWasPlayingRef.current = false;
      } else if (
        shouldClearPlaylistPlaybackIntent(
          status,
          status.loop !== "single" &&
            (status.currentIndex < queueRef.current.length - 1 ||
              (status.loop === "all" && queueRef.current.length > 1)),
        )
      ) {
        playlistWasPlayingRef.current = false;
      }

      setIsPlaying(status.playing || playlistWasPlayingRef.current);
      repeatModeRef.current = status.loop;
      volumeRef.current = status.volume;
      const musicTrack = track && isMusicTrack(track) ? track : null;
      trackListenProgress(musicTrack, status);
      // Session checkpoints: throttled while playing, and on every stop.
      if (status.playing) {
        restoredIdleRef.current = false;
        if (Date.now() - lastSessionSaveRef.current >= SESSION_SAVE_INTERVAL_MS) {
          saveSession();
        }
      } else if (sessionWasPlayingRef.current) {
        saveSession();
      }
      sessionWasPlayingRef.current = status.playing;
      // Keep showing a restored position until its seek has landed.
      let restoreView = pendingSessionRestoreRef.current;
      if (
        restoreView &&
        (track?.uri !== restoreView.uri ||
          status.playing ||
          (restoreView.seeked &&
            status.isLoaded &&
            Math.abs(status.currentTime - restoreView.positionSeconds) < 1.5))
      ) {
        pendingSessionRestoreRef.current = null;
        restoreView = null;
      }
      const statusError = (status as AudioPlaylistStatusWithError).error;
      if (statusError && track) {
        failPlayback(
          track.uri,
          statusError.message || "The audio stream could not be played",
        );
        return;
      }
      if (
        track?.uri === pendingPlayTrackUriRef.current &&
        playbackStartedRef.current &&
        status.isLoaded &&
        !status.isBuffering
      ) {
        clearPendingPlayTimeout();
        pendingPlayTrackUriRef.current = null;
        playbackStartedRef.current = false;
      }
      // Buffering shows a spinner only when playback is intended (native
      // `playing` carries the play intent while buffering). A paused load,
      // seek or skip — e.g. a restored session — must not flash the spinner
      // in the mini-player and library card.
      setIsLoading(
        restoreView === null &&
          (pendingPlayTrackUriRef.current !== null ||
            (status.isBuffering &&
              status.playing &&
              Boolean(track) &&
              track?.uri !== failedTrackUriRef.current)),
      );
      setPosition(
        restoreView ? restoreView.positionSeconds * 1000 : status.currentTime * 1000,
      );
      setDuration(
        restoreView && !(status.duration > 0)
          ? restoreView.durationSeconds * 1000
          : status.duration * 1000,
      );
      setVolumeState(readVisualizerVolume());
      setRepeatModeState(status.loop);

      if (track) {
        setCurrentTrack(track);
        if (
          track.uri !== failedTrackUriRef.current &&
          getActiveMetadataTrack()?.uri !== track.uri &&
          // A restored session stays paused and quiet until the user plays.
          !(restoredIdleRef.current && !status.playing)
        ) {
          setLockScreenControls(track);
          void saveCurrentStation(track);
        }
      }
    },
    [
      trackListenProgress,
      readVisualizerVolume,
      playerRef,
      failPlayback,
      clearPendingPlayTimeout,
      getActiveMetadataTrack,
      setLockScreenControls,
      saveCurrentStation,
      saveSession,
    ],
  );

  const handleVisualizerStatus = useCallback(
    (status: AudioStatus) => {
      if (!visualizerModeRef.current) return;
      const track =
        queueRef.current[visualizerIndexRef.current] ?? currentTrack;
      if (status.error) {
        setVisualizerError("sampling-start-failed");
        setError(status.error);
      }
      setIsPlaying(status.playing);
      setIsLoading(status.isBuffering && status.playing);
      setPosition(status.currentTime * 1000);
      setDuration(status.duration * 1000);
      setVolumeState(readVisualizerVolume());
      trackListenProgress(track, status);
      if (status.playing) {
        if (Date.now() - lastSessionSaveRef.current >= SESSION_SAVE_INTERVAL_MS) {
          saveSession();
        }
      } else if (sessionWasPlayingRef.current) {
        saveSession();
      }
      sessionWasPlayingRef.current = status.playing;
      if (status.didJustFinish && repeatModeRef.current !== "single" && track) {
        const resolvedNextIndex = getAdjacentQueueIndex(
          visualizerIndexRef.current,
          queueRef.current.length,
          1,
          repeatModeRef.current === "all",
        );
        if (resolvedNextIndex >= 0) {
          void selectVisualizerTrack(resolvedNextIndex, true, 0, "completed");
        } else {
          setIsPlaying(false);
        }
      }
    },
    [
      currentTrack,
      readVisualizerVolume,
      saveSession,
      selectVisualizerTrack,
      trackListenProgress,
    ],
  );

  /**
   * Startup restore: validate the saved session, load its queue into the
   * existing playlist player paused, then seek to the saved position. Any
   * explicit playback action meanwhile wins and ends the restore.
   */
  const restoreSession = useCallback(async () => {
    const state = restoreStateRef.current;
    if (state === "running" || state === "done") return;
    restoreStateRef.current = "running";
    const actionAtStart = userActionRef.current;
    const actionChanged = () => userActionRef.current !== actionAtStart;
    const interrupted = () =>
      actionChanged() ||
      queueRef.current.length > 0 ||
      visualizerModeRef.current;
    const settle = (next: "done" | "waiting-permission") => {
      restoreStateRef.current = next;
      if (next === "done") sessionReadyRef.current = true;
    };
    try {
      if (!rememberPreferenceLoadedRef.current) {
        const enabled = await loadRememberSessionPreference().catch(() => true);
        rememberPreferenceLoadedRef.current = true;
        rememberSessionRef.current = enabled;
        setRememberSessionState(enabled);
      }
      if (!rememberSessionRef.current || !isSessionRestoreSupported) {
        settle("done");
        return;
      }
      const [session, lastStationRaw] = await Promise.all([
        loadPlaybackSession(),
        AsyncStorage.getItem(SECURE_CURRENT_STATION_KEY),
      ]);
      let lastWasRadio = false;
      try {
        const last: unknown = lastStationRaw ? JSON.parse(lastStationRaw) : null;
        lastWasRadio =
          typeof last === "object" &&
          last !== null &&
          !isSessionMusicTrack(last as AudioTrack);
      } catch {
        lastWasRadio = false;
      }
      // Radio was the most recent playback: keep showing it as before.
      if (!session || lastWasRadio || interrupted()) {
        settle("done");
        return;
      }

      // Show the saved track and position right away (no 0:00 flash).
      const saved = session.tracks[session.queue[session.currentIndex]];
      setCurrentTrack(fromSessionTrack(saved));
      setPosition(
        getRestorePosition(session.positionSeconds, session.durationSeconds) *
          1000,
      );
      setDuration(session.durationSeconds * 1000);

      if (!(await hasAudioLibraryAccess())) {
        // Keep the session; retried when the app becomes active again.
        settle(interrupted() ? "done" : "waiting-permission");
        return;
      }
      const resolved = await resolveSessionTracks(session.tracks);
      if (interrupted()) {
        settle("done");
        return;
      }
      const plan = createRestorePlan(session, resolved);
      if (!plan) {
        // Nothing in the session exists any more.
        await sessionWriter.clear();
        await AsyncStorage.removeItem(SECURE_CURRENT_STATION_KEY).catch(
          () => undefined,
        );
        if (!interrupted()) {
          setCurrentTrack(null);
          setPosition(0);
          setDuration(0);
        }
        settle("done");
        return;
      }

      const queueTracks = plan.queue.map(fromSessionTrack);
      const originalTracks = plan.originalQueue.map(fromSessionTrack);
      const current = queueTracks[plan.currentIndex];
      restoredIdleRef.current = true;
      pendingSessionRestoreRef.current =
        plan.positionSeconds > 0
          ? {
              uri: current.uri,
              positionSeconds: plan.positionSeconds,
              durationSeconds: plan.durationSeconds,
              seeked: false,
            }
          : null;
      playlistWasPlayingRef.current = false;
      failedTrackUriRef.current = null;
      playerRef.pause();
      playerRef.clear();
      queueTracks.forEach((track) => {
        playerRef.add({ uri: track.uri, name: track.title });
      });
      playerRef.skipTo(plan.currentIndex);
      expectedPlaylistIndexRef.current = expectPlaylistIndex(plan.currentIndex);
      lastPlaylistIndexRef.current = plan.currentIndex;
      queueRef.current = queueTracks;
      originalQueueRef.current = originalTracks;
      shuffleEnabledRef.current = plan.shuffle;
      setShuffleEnabledState(plan.shuffle);
      applyRepeatMode(plan.repeat);
      setQueue(queueTracks);
      setCurrentTrack(current);
      setPosition(plan.positionSeconds * 1000);
      setDuration(plan.durationSeconds * 1000);
      setIsPlaying(false);
      setIsLoading(false);
      void saveCurrentStation(current);

      if (plan.positionSeconds > 0) {
        // Wait (bounded) for the media to be ready, then seek once.
        for (let i = 0; i < 50 && !actionChanged(); i += 1) {
          if (playerRef.currentStatus.isLoaded) break;
          await new Promise((resolve) => setTimeout(resolve, 100));
        }
        if (!actionChanged()) {
          await playerRef.seekTo(plan.positionSeconds);
          const pending = pendingSessionRestoreRef.current;
          if (pending) {
            pendingSessionRestoreRef.current = { ...pending, seeked: true };
          }
        }
      }
      settle("done");
      // Persist the repaired session (unavailable tracks removed).
      saveSession();
    } catch (error) {
      console.warn("Could not restore the music playback session:", error);
      pendingSessionRestoreRef.current = null;
      settle("done");
    }
  }, [applyRepeatMode, playerRef, saveCurrentStation, saveSession, sessionWriter]);

  const setRememberSession = useCallback(
    async (enabled: boolean) => {
      rememberSessionRef.current = enabled;
      rememberPreferenceLoadedRef.current = true;
      setRememberSessionState(enabled);
      if (enabled) {
        if (restoreStateRef.current !== "running") {
          restoreStateRef.current = "done";
          sessionReadyRef.current = true;
        }
        saveSession();
      } else {
        // Current playback continues; only the saved checkpoint goes.
        await sessionWriter.clear();
      }
      await saveRememberSessionPreference(enabled);
    },
    [saveSession, sessionWriter],
  );

  useEffect(() => {
    void restoreSession();
  }, [restoreSession]);

  // Queue, order, shuffle, repeat or track changes are checkpointed.
  const currentTrackUri = currentTrack?.uri;
  useEffect(() => {
    saveSession();
  }, [currentTrackUri, queue, repeatMode, saveSession, shuffleEnabled]);

  // Android may kill a backgrounded process without warning: checkpoint on
  // every background transition; retry a restore that waited for access.
  useEffect(() => {
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") {
        if (restoreStateRef.current === "waiting-permission") {
          void restoreSession();
        }
      } else {
        saveSession();
      }
    });
    return () => subscription.remove();
  }, [restoreSession, saveSession]);

  // Final checkpoint when the provider (and its player) is released.
  useEffect(() => () => saveSession(), [saveSession]);

  useEffect(() => {
    loadCurrentStation();
  }, [loadCurrentStation]);

  useEffect(() => {
    const subscription = visualizerPlayer.addListener(
      "playbackStatusUpdate",
      handleVisualizerStatus,
    );
    return () => subscription.remove();
  }, [handleVisualizerStatus, visualizerPlayer]);

  useEffect(() => {
    const subscription = playerRef.addListener(
      "playlistStatusUpdate",
      handlePlaylistStatus,
    );
    return () => {
      subscription.remove();
      clearPendingPlayTimeout();
      closeListenSession("stopped");
      playerRef.pause();
      clearPlaylistLockScreen();
      visualizerPlayer.pause();
      clearVisualizerLockScreen();
    };
  }, [
    clearPendingPlayTimeout,
    clearPlaylistLockScreen,
    clearVisualizerLockScreen,
    closeListenSession,
    handlePlaylistStatus,
    playerRef,
    visualizerPlayer,
  ]);

  useEffect(() => {
    const subscription = AppState.addEventListener("change", (state) => {
      // Hand off immediately, before backgrounding can suspend React effects.
      if (state !== "active") void stopVisualizer();
      setAppActive(state === "active");
    });
    return () => subscription.remove();
  }, [stopVisualizer]);

  const attempted = useRef(false);
  const retryVisualizer = useCallback(async () => {
    const wasVisualizerActive = visualizerModeRef.current;
    await stopVisualizer();
    attempted.current = false;
    if (wasVisualizerActive) {
      // stopVisualizer restores the playlist player and resumes playback
      // asynchronously; wait briefly for it to report playing.
      for (let i = 0; i < 10 && !playerRef.currentStatus.playing; i += 1) {
        await new Promise((resolve) => setTimeout(resolve, 100));
      }
    }
    const started = await startVisualizer();
    visualizerStartingRef.current = false;
    if (!started) attempted.current = false;
  }, [playerRef, startVisualizer, stopVisualizer]);
  useEffect(() => {
    if (!visualizerVisible || !appActive) {
      attempted.current = false;
      void stopVisualizer();
      return;
    }
    if (
      !isPlaying ||
      !currentTrack ||
      !isMusicTrack(currentTrack) ||
      attempted.current ||
      restoring.current ||
      visualizerModeRef.current
    )
      return;
    attempted.current = true;
    void startVisualizer().then(
      (started) => {
        visualizerStartingRef.current = false;
        // Transient aborts (permission dialog, AppState, paused-by-dialog)
        // must not latch: allow the effect to retry once state settles.
        if (!started) attempted.current = false;
      },
      () => {
        visualizerStartingRef.current = false;
        attempted.current = false;
      },
    );
  }, [
    appActive,
    currentTrack,
    isPlaying,
    startVisualizer,
    stopVisualizer,
    visualizerVisible,
  ]);

  const clearCurrentStationAndPlayer = useCallback(async () => {
    markUserAction();
    void sessionWriter.clear();
    closeListenSession("stopped");
    playlistWasPlayingRef.current = false;
    visualizerAttempt.current++;
    selection.current.take();
    visualizerModeRef.current = false;
    setVisualizerEnabled(false);
    visualizerPlayer.pause();
    clearVisualizerLockScreen();
    playAttemptIdRef.current += 1;
    clearPendingPlayTimeout();
    try {
      await clearCurrentStation();
    } finally {
      playerRef.pause();
      clearPlaylistLockScreen();
      playerRef.clear();
      setCurrentTrack(null);
      queueRef.current = [];
      originalQueueRef.current = [];
      setQueue([]);
      shuffleEnabledRef.current = false;
      setShuffleEnabledState(false);

      pendingPlayTrackUriRef.current = null;
      playbackStartedRef.current = false;
      failedTrackUriRef.current = null;
      setIsPlaying(false);
      setIsLoading(false);
      setPosition(0);
      setDuration(0);
    }
  }, [
    closeListenSession,
    visualizerPlayer,
    clearVisualizerLockScreen,
    clearPendingPlayTimeout,
    clearCurrentStation,
    markUserAction,
    playerRef,
    clearPlaylistLockScreen,
    sessionWriter,
  ]);

  const value = useMemo<AudioPlayerContextValue>(
    () => ({
      currentTrack,
      queue,
      isPlaying,
      isLoading,
      duration,
      volume,
      repeatMode,
      shuffleEnabled,
      error,
      historyError,
      visualizerEnabled,
      visualizerPlayer,
      visualizerError,
      play,
      pause,
      resume,
      next,
      previous,
      setVolume,
      setRepeatMode,
      setShuffleEnabled,
      stop,
      seek,
      loadTrack,
      replaceQueue,
      addToQueue,
      removeFromQueue,
      removeTrackForDeletion,
      clearUpcomingQueue,
      moveQueueTrack,
      setVisualizerVisible,
      retryVisualizer,
      updateTrackArtist,
      updateTrackMetadata,
      clearCurrentStation: clearCurrentStationAndPlayer,
      rememberSession,
      setRememberSession,
    }),
    [
      currentTrack,
      queue,
      isPlaying,
      isLoading,
      duration,
      volume,
      repeatMode,
      shuffleEnabled,
      error,
      historyError,
      visualizerEnabled,
      visualizerPlayer,
      visualizerError,
      play,
      pause,
      resume,
      next,
      previous,
      setVolume,
      setRepeatMode,
      setShuffleEnabled,
      stop,
      seek,
      loadTrack,
      replaceQueue,
      addToQueue,
      removeFromQueue,
      removeTrackForDeletion,
      clearUpcomingQueue,
      moveQueueTrack,
      setVisualizerVisible,
      retryVisualizer,
      updateTrackArtist,
      updateTrackMetadata,
      clearCurrentStationAndPlayer,
      rememberSession,
      setRememberSession,
    ],
  );

  return (
    <AudioPlayerContext.Provider value={value}>
      <AudioPlayerPositionContext.Provider value={position}>
        {children}
      </AudioPlayerPositionContext.Provider>
    </AudioPlayerContext.Provider>
  );
}

export function useAudioPlayer() {
  const context = useContext(AudioPlayerContext);
  if (!context) {
    throw new Error("useAudioPlayer must be used within AudioPlayerProvider");
  }
  return context;
}

export function useAudioPosition() {
  const position = useContext(AudioPlayerPositionContext);
  if (position === null) {
    throw new Error("useAudioPosition must be used within AudioPlayerProvider");
  }
  return position;
}
