import type { station } from "@/utils/models";
import { isUnknownArtist } from "@/utils/musicMetadata";
import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  requestRecordingPermissionsAsync,
  setAudioModeAsync,
  useAudioPlaylist,
  useAudioPlayer as useExpoAudioPlayer,
  type AudioPlayer as ExpoAudioPlayer,
  type AudioStatus,
  type AudioPlaylistStatus,
  type AudioPlaylistLoopMode,
} from "expo-audio";
import {
  addPlaybackTime,
  createPlaybackEvent,
  finishPlaybackEvent,
} from "@/components/music/playbackHistoryStore";
import { shouldClearPlaylistPlaybackIntent } from "@/components/music/musicPlaybackUtils";
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { Platform } from "react-native";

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

const isMusicTrack = (track: AudioTrack) =>
  track.kind === "music" || !track.station;

const shuffleTracks = (tracks: AudioTrack[]) => {
  const shuffled = [...tracks];
  for (let index = shuffled.length - 1; index > 0; index--) {
    const swapIndex = Math.floor(Math.random() * (index + 1));
    [shuffled[index], shuffled[swapIndex]] = [
      shuffled[swapIndex],
      shuffled[index],
    ];
  }
  return shuffled;
};

const hasSameLockScreenOptions = (
  activeTrack: AudioTrack | null,
  activeQueueLength: number,
  nextTrack: AudioTrack,
  nextQueueLength: number,
) =>
  activeTrack !== null &&
  isMusicTrack(activeTrack) === isMusicTrack(nextTrack) &&
  activeQueueLength > 1 === nextQueueLength > 1;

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
  clearUpcomingQueue: () => Promise<void>;
  moveQueueTrack: (fromUri: string, toIndex: number) => Promise<void>;
  startVisualizer: () => Promise<boolean>;
  stopVisualizer: () => Promise<void>;
  updateTrackArtist: (uri: string, artist: string, artwork?: string) => void;
  clearCurrentStation: () => Promise<void>;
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
  const [historyError, setHistoryError] = useState<string | null>(null);
  const [visualizerEnabled, setVisualizerEnabled] = useState(false);
  const [visualizerError, setVisualizerError] = useState<string | null>(null);

  const playerRef = useAudioPlaylist({ updateInterval: 500 });
  const visualizerPlayer = useExpoAudioPlayer(null, { updateInterval: 500 });
  const currentTrackRef = useRef<AudioTrack | null>(currentTrack);
  currentTrackRef.current = currentTrack;
  const lastPlaylistIndexRef = useRef<number | null>(null);
  const playlistWasPlayingRef = useRef(false);
  const queueRef = useRef<AudioTrack[]>([]);
  const originalQueueRef = useRef<AudioTrack[]>([]);
  const shuffleEnabledRef = useRef(false);
  const activeMetadataTrackRef = useRef<AudioTrack | null>(null);
  const pendingPlayTrackUriRef = useRef<string | null>(null);
  const playbackStartedRef = useRef(false);
  const pendingPlayTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(
    null,
  );
  const playAttemptIdRef = useRef(0);
  const failedTrackUriRef = useRef<string | null>(null);
  const listenSessionRef = useRef<{
    id: string;
    track: AudioTrack;
    lastPosition: number;
    pendingSeconds: number;
  } | null>(null);
  const visualizerModeRef = useRef(false);
  const visualizerAutoStartAttemptedRef = useRef(false);
  const visualizerIndexRef = useRef(0);
  const repeatModeRef = useRef<AudioPlaylistLoopMode>("none");
  const volumeRef = useRef(1);
  const trackingOperationsRef = useRef<Promise<void>>(Promise.resolve());

  const enqueueTrackingOperation = useCallback(
    (operation: () => Promise<void>) => {
      trackingOperationsRef.current = trackingOperationsRef.current
        .then(operation)
        .then(() =>
          setHistoryError((currentError) =>
            currentError ? null : currentError,
          ),
        )
        .catch((trackingError: unknown) => {
          console.error(
            "Failed to record music playback history:",
            trackingError,
          );
          setHistoryError(
            trackingError instanceof Error
              ? trackingError.message
              : "Failed to record playback history",
          );
        });
    },
    [],
  );

  const closeListenSession = useCallback(
    (reason: "completed" | "skipped" | "paused" | "stopped") => {
      const session = listenSessionRef.current;
      if (!session) return;
      listenSessionRef.current = null;
      const pendingSeconds = session.pendingSeconds;
      const endedAt = Date.now();
      enqueueTrackingOperation(async () => {
        if (pendingSeconds > 0) {
          await addPlaybackTime(session.id, pendingSeconds);
        }
        await finishPlaybackEvent(session.id, endedAt, reason);
      });
    },
    [enqueueTrackingOperation],
  );

  const trackListenProgress = useCallback(
    (
      track: AudioTrack | null,
      status: Pick<
        AudioStatus,
        "playing" | "isLoaded" | "isBuffering" | "currentTime" | "didJustFinish"
      >,
    ) => {
      if (status.isBuffering) return;
      const shouldTrack =
        status.playing &&
        status.isLoaded &&
        !status.didJustFinish &&
        track !== null &&
        isMusicTrack(track);
      const activeSession = listenSessionRef.current;
      if (
        activeSession &&
        (!shouldTrack || activeSession.track.uri !== track?.uri)
      ) {
        closeListenSession(
          status.didJustFinish
            ? "completed"
            : status.playing
              ? "skipped"
              : "paused",
        );
      }

      if (shouldTrack && track) {
        const session = listenSessionRef.current;
        if (!session) {
          const id = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
          listenSessionRef.current = {
            id,
            track,
            lastPosition: status.currentTime,
            pendingSeconds: 0,
          };
          enqueueTrackingOperation(() =>
            createPlaybackEvent(id, track, Date.now()),
          );
        } else if (session.track.uri === track.uri) {
          const delta = status.currentTime - session.lastPosition;
          session.lastPosition = status.currentTime;
          if (delta > 0 && delta <= 2.5) {
            session.pendingSeconds += delta;
          }
          if (session.pendingSeconds >= 15) {
            const pendingSeconds = session.pendingSeconds;
            session.pendingSeconds = 0;
            enqueueTrackingOperation(() =>
              addPlaybackTime(session.id, pendingSeconds),
            );
          }
        }
      }

      if (status.didJustFinish && listenSessionRef.current) {
        closeListenSession("completed");
      }
    },
    [closeListenSession, enqueueTrackingOperation],
  );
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
      playerRef.clearLockScreenControls();
      activeMetadataTrackRef.current = null;
      setIsPlaying(false);
      setIsLoading(false);
      setPosition(0);
      setDuration(0);
      setError(message);
    },
    [clearPendingPlayTimeout, playerRef],
  );

  const loadCurrentStation = useCallback(async () => {
    setError(null);
    try {
      const value = await AsyncStorage.getItem(SECURE_CURRENT_STATION_KEY);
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
    }
  }, []);

  const setLockScreenControls = useCallback(
    (track: AudioTrack | null) => {
      if (!track) return;

      const isMusic = isMusicTrack(track);
      const artist =
        typeof track.artist === "string" && track.artist.trim()
          ? track.artist.trim()
          : undefined;
      const metadata = {
        title: track.title || "Audio",
        artist: artist || (track.station ? "Super App" : undefined),
        albumTitle: track.album || (track.station ? "Radio" : undefined),
        artworkUrl: track.artwork || undefined,
      };

      if (activeMetadataTrackRef.current) {
        playerRef.updateLockScreenMetadata(metadata);
      } else {
        playerRef.setActiveForLockScreen(true, metadata, {
          isLiveStream: !isMusic,
          showNextTrack: isMusic && queueRef.current.length > 1,
          showPreviousTrack: isMusic && queueRef.current.length > 1,
        });
      }
      activeMetadataTrackRef.current = track;
    },
    [playerRef, visualizerPlayer],
  );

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
      if (listenSessionRef.current?.track.uri !== track.uri) {
        closeListenSession(endReason);
      }
      visualizerIndexRef.current = index;
      setCurrentTrack(track);
      setPosition(startPosition * 1000);
      setDuration((track.duration ?? 0) * 1000);
      visualizerPlayer.pause();
      visualizerPlayer.replace({ uri: track.uri });
      await waitForVisualizerLoad();
      visualizerPlayer.volume = volumeRef.current;
      visualizerPlayer.loop = repeatModeRef.current === "single";
      await visualizerPlayer.seekTo(startPosition);
      visualizerPlayer.setActiveForLockScreen(
        true,
        {
          title: track.title || "Audio",
          artist: track.artist,
          albumTitle: track.album,
          artworkUrl: track.artwork,
        },
        { showNextTrack: false, showPreviousTrack: false },
      );
      if (shouldPlay) visualizerPlayer.play();
      return track;
    },
    [closeListenSession, visualizerPlayer, waitForVisualizerLoad],
  );

  const startVisualizer = useCallback(async () => {
    let status = playerRef.currentStatus;
    let track =
      queueRef.current[Math.max(0, status.currentIndex)] ?? currentTrack;
    if (!track || !isMusicTrack(track)) {
      setVisualizerError("track-unavailable");
      return false;
    }

    try {
      setVisualizerError(null);
      if (Platform.OS === "android") {
        const permission = await requestRecordingPermissionsAsync();
        if (!permission.granted) {
          setVisualizerError("permission-denied");
          return false;
        }
      }
      status = playerRef.currentStatus;
      track =
        queueRef.current[Math.max(0, status.currentIndex)] ?? currentTrack;
      if (!track || !isMusicTrack(track)) {
        setVisualizerError("track-unavailable");
        return false;
      }
      const wasPlaying = status.playing;
      playerRef.pause();
      playerRef.clearLockScreenControls();
      activeMetadataTrackRef.current = null;
      visualizerModeRef.current = true;
      setVisualizerEnabled(true);
      const selectedIndex = Math.max(
        0,
        queueRef.current.findIndex(
          (queuedTrack) => queuedTrack.uri === track.uri,
        ),
      );
      await selectVisualizerTrack(
        selectedIndex,
        wasPlaying,
        status.currentTime,
      );
      setIsPlaying(wasPlaying);
      return true;
    } catch (error) {
      console.error("Could not start the audio visualizer:", error);
      visualizerModeRef.current = false;
      setVisualizerEnabled(false);
      setVisualizerError("sampling-start-failed");
      visualizerPlayer.pause();
      visualizerPlayer.clearLockScreenControls();
      if (status.playing) {
        playerRef.play();
        setLockScreenControls(track);
      }
      return false;
    }
  }, [
    currentTrack,
    playerRef,
    selectVisualizerTrack,
    setLockScreenControls,
    visualizerPlayer,
  ]);

  const stopVisualizer = useCallback(async () => {
    if (!visualizerModeRef.current) return;
    const status = visualizerPlayer.currentStatus;
    const track =
      queueRef.current[visualizerIndexRef.current] ?? currentTrackRef.current;
    const index = track
      ? queueRef.current.findIndex(
          (queuedTrack) => queuedTrack.uri === track.uri,
        )
      : -1;
    visualizerModeRef.current = false;
    setVisualizerEnabled(false);
    setVisualizerError(null);
    visualizerPlayer.pause();
    visualizerPlayer.clearLockScreenControls();
    if (!track || index < 0) return;
    try {
      playerRef.pause();
      playerRef.skipTo(index);
      await playerRef.seekTo(status.currentTime);
      setCurrentTrack(track);
      setPosition(status.currentTime * 1000);
      setDuration(status.duration * 1000);
      if (status.playing) playerRef.play();
      setLockScreenControls(track);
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
    }
  }, [playerRef, setLockScreenControls, visualizerPlayer]);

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
      if (activeMetadataTrackRef.current?.uri === uri) {
        setLockScreenControls(updatedTrack);
      }
      void saveCurrentStation(updatedTrack);
    },
    [currentTrack, saveCurrentStation, setLockScreenControls],
  );

  const loadTrack = useCallback(
    async (track: AudioTrack) => {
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
        if (listenSessionRef.current?.track.uri !== track.uri) {
          closeListenSession("skipped");
        }
        failedTrackUriRef.current = null;
        playerRef.pause();
        if (
          !hasSameLockScreenOptions(
            activeMetadataTrackRef.current,
            queueRef.current.length,
            track,
            1,
          )
        ) {
          playerRef.clearLockScreenControls();
          activeMetadataTrackRef.current = null;
        }
        playerRef.clear();
        queueRef.current = [track];
        originalQueueRef.current = [track];
        setQueue([track]);
        playerRef.add({ uri: track.uri, name: track.title });
        playerRef.skipTo(0);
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
    [closeListenSession, playerRef, selectVisualizerTrack],
  );

  const replaceQueue = useCallback(
    async (tracks: AudioTrack[]) => {
      if (tracks.length === 0) return;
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
        if (listenSessionRef.current?.track.uri !== selectedTrack.uri) {
          closeListenSession("skipped");
        }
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
            activeMetadataTrackRef.current,
            queueRef.current.length,
            selectedTrack,
            playbackQueue.length,
          )
        ) {
          playerRef.clearLockScreenControls();
          activeMetadataTrackRef.current = null;
        }
        playerRef.clear();
        queueRef.current = playbackQueue;
        originalQueueRef.current = tracks;
        setQueue(playbackQueue);
        playbackQueue.forEach((track) => {
          playerRef.add({ uri: track.uri, name: track.title });
        });
        playerRef.skipTo(selectedIndex);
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
      clearPendingPlayTimeout,
      closeListenSession,
      currentTrack,
      playerRef,
      selectVisualizerTrack,
      visualizerPlayer,
    ],
  );

  const addToQueue = useCallback(
    async (track: AudioTrack, playNext = false) => {
      if (!track.uri) throw new Error("Audio track has no playable URI");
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
            activeMetadataTrackRef.current,
            currentQueue.length,
            current,
            nextQueue.length,
          )
        ) {
          playerRef.clearLockScreenControls();
          activeMetadataTrackRef.current = null;
        }
        playerRef.clear();
        nextQueue.forEach((queuedTrack) => {
          playerRef.add({ uri: queuedTrack.uri, name: queuedTrack.title });
        });
        playerRef.skipTo(nextCurrentIndex);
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
    [currentTrack, playerRef, replaceQueue],
  );

  const play = useCallback(
    async (
      track?: AudioTrack,
      queue?: AudioTrack[],
      beforePlayback?: () => Promise<void>,
    ) => {
      let attemptId: number | null = null;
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
          await setAudioModeAsync({
            playsInSilentMode: true,
            shouldPlayInBackground: true,
            interruptionMode: "doNotMix",
            interruptionModeAndroid: "doNotMix",
          });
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
        if (listenSessionRef.current?.track.uri !== selectedTrack.uri) {
          closeListenSession("skipped");
        }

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
              activeMetadataTrackRef.current,
              queueRef.current.length,
              selectedTrack,
              playbackQueue.length,
            )
          ) {
            playerRef.clearLockScreenControls();
            activeMetadataTrackRef.current = null;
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
        await setAudioModeAsync({
          playsInSilentMode: true,
          shouldPlayInBackground: true,
          interruptionMode,
          interruptionModeAndroid: interruptionMode,
        });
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
      clearPendingPlayTimeout,
      closeListenSession,
      failPlayback,
      loadTrack,
      playerRef,
      saveCurrentStation,
      selectVisualizerTrack,
      setLockScreenControls,
      visualizerPlayer,
    ],
  );

  const pause = useCallback(async () => {
    try {
      closeListenSession("paused");
      playlistWasPlayingRef.current = false;
      if (visualizerModeRef.current) visualizerPlayer.pause();
      else playerRef.pause();
    } catch (err) {
      console.error("Error pausing audio:", err);
      setError(err instanceof Error ? err.message : "Failed to pause audio");
    }
  }, [closeListenSession, playerRef, visualizerPlayer]);

  const resume = useCallback(async () => {
    if (currentTrack) await play(currentTrack);
  }, [currentTrack, play]);

  const next = useCallback(async () => {
    if (visualizerModeRef.current) {
      const currentIndex = visualizerIndexRef.current;
      const nextIndex =
        currentIndex + 1 < queueRef.current.length
          ? currentIndex + 1
          : repeatModeRef.current === "all"
            ? 0
            : -1;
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
  }, [closeListenSession, playerRef, selectVisualizerTrack, visualizerPlayer]);

  const previous = useCallback(async () => {
    if (visualizerModeRef.current) {
      const status = visualizerPlayer.currentStatus;
      if (status.currentTime > 3) {
        await visualizerPlayer.seekTo(0);
        return;
      }
      const previousIndex =
        visualizerIndexRef.current > 0
          ? visualizerIndexRef.current - 1
          : repeatModeRef.current === "all"
            ? queueRef.current.length - 1
            : -1;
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
  }, [closeListenSession, playerRef, selectVisualizerTrack, visualizerPlayer]);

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

  const setRepeatMode = useCallback(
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

  const setShuffleEnabled = useCallback(
    async (enabled: boolean) => {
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
          visualizerIndexRef.current = 0;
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
        await playerRef.seekTo(currentTime);
        if (shouldResume) playerRef.play();
      } catch (err) {
        console.error("Error updating shuffle order:", err);
        setError(
          err instanceof Error ? err.message : "Failed to update shuffle",
        );
      }
    },
    [currentTrack, playerRef, visualizerPlayer],
  );

  const stop = useCallback(async () => {
    try {
      closeListenSession("stopped");
      playAttemptIdRef.current += 1;
      clearPendingPlayTimeout();
      playlistWasPlayingRef.current = false;
      if (visualizerModeRef.current) {
        visualizerPlayer.pause();
        await visualizerPlayer.seekTo(0);
        setIsPlaying(false);
        setIsLoading(false);
        setPosition(0);
        return;
      }
      playerRef.pause();
      playerRef.clearLockScreenControls();
      activeMetadataTrackRef.current = null;
      pendingPlayTrackUriRef.current = null;
      playbackStartedRef.current = false;
      failedTrackUriRef.current = null;
      await playerRef.seekTo(0);
      setIsPlaying(false);
      setIsLoading(false);
      setPosition(0);
    } catch (err) {
      console.error("Error stopping audio:", err);
      setError(err instanceof Error ? err.message : "Failed to stop audio");
    }
  }, [
    clearPendingPlayTimeout,
    closeListenSession,
    playerRef,
    visualizerPlayer,
  ]);

  const rebuildQueue = useCallback(
    async (nextQueue: AudioTrack[], preferredCurrentUri?: string) => {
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
      if (currentTime > 0) await playerRef.seekTo(currentTime);
      queueRef.current = nextQueue;
      originalQueueRef.current = [...nextQueue];
      setQueue(nextQueue);
      setCurrentTrack(nextQueue[safeIndex]);
      if (shouldResume) playerRef.play();
    },
    [playerRef, selectVisualizerTrack, visualizerPlayer],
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

  const clearUpcomingQueue = useCallback(async () => {
    const preferred = visualizerModeRef.current
      ? queueRef.current[visualizerIndexRef.current]?.uri
      : currentTrackRef.current?.uri;
    const current = queueRef.current.find((track) => track.uri === preferred);
    await rebuildQueue(current ? [current] : [], preferred);
  }, [rebuildQueue]);

  const moveQueueTrack = useCallback(
    async (fromUri: string, toIndex: number) => {
      const fromIndex = queueRef.current.findIndex(
        (track) => track.uri === fromUri,
      );
      if (fromIndex < 0) return;
      const nextQueue = [...queueRef.current];
      const [track] = nextQueue.splice(fromIndex, 1);
      const safeIndex = Math.max(0, Math.min(toIndex, nextQueue.length));
      nextQueue.splice(safeIndex, 0, track);
      const preferred = visualizerModeRef.current
        ? queueRef.current[visualizerIndexRef.current]?.uri
        : currentTrackRef.current?.uri;
      await rebuildQueue(nextQueue, preferred);
    },
    [rebuildQueue],
  );

  const seek = useCallback(
    async (positionMs: number) => {
      try {
        if (visualizerModeRef.current) {
          await visualizerPlayer.seekTo(Math.max(0, positionMs) / 1000);
        } else {
          await playerRef.seekTo(Math.max(0, positionMs) / 1000);
        }
        setPosition(Math.max(0, positionMs));
      } catch (err) {
        console.error("Error seeking audio:", err);
        setError(err instanceof Error ? err.message : "Failed to seek audio");
      }
    },
    [playerRef, visualizerPlayer],
  );

  const handlePlaylistStatus = useCallback(
    (status: AudioPlaylistStatus) => {
      if (visualizerModeRef.current) return;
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
      setIsLoading(
        pendingPlayTrackUriRef.current !== null ||
          (status.isBuffering &&
            Boolean(track) &&
            track?.uri !== failedTrackUriRef.current),
      );
      setPosition(status.currentTime * 1000);
      setDuration(status.duration * 1000);
      setVolumeState(visualizerPlayer.volume);
      setRepeatModeState(status.loop);

      if (track) {
        setCurrentTrack(track);
        if (
          track.uri !== failedTrackUriRef.current &&
          activeMetadataTrackRef.current?.uri !== track.uri
        ) {
          setLockScreenControls(track);
          void saveCurrentStation(track);
        }
      }
    },
    [
      clearPendingPlayTimeout,
      failPlayback,
      trackListenProgress,
      saveCurrentStation,
      playerRef,
      setLockScreenControls,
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
      setVolumeState(visualizerPlayer.volume);
      trackListenProgress(track, status);
      if (status.didJustFinish && repeatModeRef.current !== "single" && track) {
        const nextIndex = visualizerIndexRef.current + 1;
        const resolvedNextIndex =
          nextIndex < queueRef.current.length
            ? nextIndex
            : repeatModeRef.current === "all"
              ? 0
              : -1;
        if (resolvedNextIndex >= 0) {
          void selectVisualizerTrack(resolvedNextIndex, true, 0, "completed");
        } else {
          setIsPlaying(false);
        }
      }
    },
    [currentTrack, selectVisualizerTrack, trackListenProgress],
  );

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
      playerRef.clearLockScreenControls();
      visualizerPlayer.pause();
      visualizerPlayer.clearLockScreenControls();
    };
  }, [
    clearPendingPlayTimeout,
    closeListenSession,
    handlePlaylistStatus,
    playerRef,
    visualizerPlayer,
  ]);

  useEffect(() => {
    if (
      !isPlaying ||
      !currentTrack ||
      !isMusicTrack(currentTrack) ||
      visualizerModeRef.current ||
      visualizerAutoStartAttemptedRef.current
    ) {
      return;
    }
    visualizerAutoStartAttemptedRef.current = true;
    void startVisualizer();
  }, [currentTrack, isPlaying, startVisualizer]);

  const clearCurrentStationAndPlayer = useCallback(async () => {
    closeListenSession("stopped");
    playlistWasPlayingRef.current = false;
    visualizerModeRef.current = false;
    setVisualizerEnabled(false);
    visualizerPlayer.pause();
    visualizerPlayer.clearLockScreenControls();
    playAttemptIdRef.current += 1;
    clearPendingPlayTimeout();
    await clearCurrentStation();
    playerRef.pause();
    playerRef.clearLockScreenControls();
    playerRef.clear();
    queueRef.current = [];
    originalQueueRef.current = [];
    setQueue([]);
    shuffleEnabledRef.current = false;
    setShuffleEnabledState(false);
    activeMetadataTrackRef.current = null;
    pendingPlayTrackUriRef.current = null;
    playbackStartedRef.current = false;
    failedTrackUriRef.current = null;
    setIsPlaying(false);
    setIsLoading(false);
    setPosition(0);
    setDuration(0);
  }, [
    clearCurrentStation,
    clearPendingPlayTimeout,
    closeListenSession,
    playerRef,
    visualizerPlayer,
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
      clearUpcomingQueue,
      moveQueueTrack,
      startVisualizer,
      stopVisualizer,
      updateTrackArtist,
      clearCurrentStation: clearCurrentStationAndPlayer,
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
      clearUpcomingQueue,
      moveQueueTrack,
      startVisualizer,
      stopVisualizer,
      updateTrackArtist,
      clearCurrentStationAndPlayer,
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
