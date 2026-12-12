import { useCallback, useRef, type RefObject } from "react";
import type { AudioTrack } from "@/contexts/AudioPlayerContext";
import type { useNativePlayback } from "./useNativePlayback";
import {
  getPlaylistLockScreenMetadata,
  isMusicTrack,
} from "@/services/music/playbackLockScreen";

type NativePlayback = ReturnType<typeof useNativePlayback>;

export function usePlaybackLockScreen(
  playerRef: NativePlayback["playlist"],
  visualizerPlayer: NativePlayback["visualizer"],
  queueRef: RefObject<AudioTrack[]>,
) {
  const activeMetadataTrackRef = useRef<AudioTrack | null>(null);
  const setLockScreenControls = useCallback(
    (track: AudioTrack | null) => {
      if (!track) return;

      const isMusic = isMusicTrack(track);
      const metadata = getPlaylistLockScreenMetadata(track);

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
    [playerRef, queueRef],
  );

  const setVisualizerLockScreen = useCallback(
    (track: AudioTrack) => {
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
    },
    [visualizerPlayer],
  );

  const getActiveMetadataTrack = useCallback(
    () => activeMetadataTrackRef.current,
    [],
  );
  const clearPlaylistLockScreen = useCallback(() => {
    playerRef.clearLockScreenControls();
    activeMetadataTrackRef.current = null;
  }, [playerRef]);
  const clearVisualizerLockScreen = useCallback(
    () => visualizerPlayer.clearLockScreenControls(),
    [visualizerPlayer],
  );
  return {
    getActiveMetadataTrack,
    clearPlaylistLockScreen,
    clearVisualizerLockScreen,
    setLockScreenControls,
    setVisualizerLockScreen,
  };
}
