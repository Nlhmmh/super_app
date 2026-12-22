import MusicPlayerOverlay from "@/components/music/MusicPlayerOverlay";
import { useAudioPlayer, type AudioTrack } from "@/contexts";
import { askNotificationPermission } from "@/utils/permission";
import { router, useGlobalSearchParams, usePathname } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";

export default function MusicPlaybackOverlayContainer() {
  const { t } = useTranslation();
  const pathname = usePathname();
  // `/music?player=expanded` (e.g. Play on a downloaded audio file) opens the
  // full player once; the param is then cleared so Back/re-entry stay as-is.
  const { player: playerParam } = useGlobalSearchParams<{ player?: string }>();
  const [expandRequestKey, setExpandRequestKey] = useState(0);
  const expandCounterRef = useRef(0);
  useEffect(() => {
    if (!pathname.startsWith("/music")) {
      // The overlay unmounts off /music; a kept key would re-expand it on
      // every return (its effect runs on mount).
      setExpandRequestKey((key) => (key === 0 ? key : 0));
      return;
    }
    if (playerParam !== "expanded") return;
    expandCounterRef.current += 1;
    setExpandRequestKey(expandCounterRef.current);
    router.setParams({ player: undefined });
  }, [pathname, playerParam]);
  const player = useAudioPlayer();
  const {
    isPlaying,
    queue,
    pause,
    play,
    seek,
    previous,
    next,
    setShuffleEnabled,
    removeFromQueue,
    clearUpcomingQueue,
    moveQueueTrack,
  } = player;
  const track =
    player.currentTrack?.kind === "radio" && player.currentTrack.station
      ? null
      : player.currentTrack;

  // Stable callbacks let the memoized overlay skip unrelated context updates.
  const requestNotificationPermission = useCallback(
    () =>
      askNotificationPermission(
        t("music.notification-permission-title"),
        t("music.notification-permission-message"),
      ),
    [t],
  );
  const handlePlayPause = useCallback(() => {
    void (isPlaying
      ? pause()
      : play(undefined, undefined, requestNotificationPermission));
  }, [isPlaying, pause, play, requestNotificationPermission]);
  const handleSeek = useCallback(
    (value: number) => void seek(value),
    [seek],
  );
  const handlePrevious = useCallback(() => void previous(), [previous]);
  const handleNext = useCallback(() => void next(), [next]);
  const handleShuffleChange = useCallback(
    (enabled: boolean) => void setShuffleEnabled(enabled),
    [setShuffleEnabled],
  );
  const handleSelectQueueTrack = useCallback(
    (selectedTrack: AudioTrack) =>
      void play(selectedTrack, queue, requestNotificationPermission),
    [play, queue, requestNotificationPermission],
  );
  const handleRemoveFromQueue = useCallback(
    (uri: string) => removeFromQueue(uri),
    [removeFromQueue],
  );
  const handleClearUpcomingQueue = useCallback(
    () => clearUpcomingQueue(),
    [clearUpcomingQueue],
  );
  const handleMoveQueueTrack = useCallback(
    (uri: string, toIndex: number) => moveQueueTrack(uri, toIndex),
    [moveQueueTrack],
  );

  if (!pathname.startsWith("/music") || !track) return null;

  return (
    <MusicPlayerOverlay
      track={track}
      queue={queue}
      isPlaying={isPlaying}
      visualizerEnabled={player.visualizerEnabled}
      visualizerPlayer={player.visualizerPlayer}
      visualizerError={player.visualizerError}
      isLoading={player.isLoading}
      duration={player.duration}
      volume={player.volume}
      repeatMode={player.repeatMode}
      shuffleEnabled={player.shuffleEnabled}
      onPlayPause={handlePlayPause}
      onSeek={handleSeek}
      onPrevious={handlePrevious}
      onNext={handleNext}
      onVolumeChange={player.setVolume}
      onRepeatModeChange={player.setRepeatMode}
      onShuffleChange={handleShuffleChange}
      onSelectQueueTrack={handleSelectQueueTrack}
      onRemoveFromQueue={handleRemoveFromQueue}
      onClearUpcomingQueue={handleClearUpcomingQueue}
      onMoveQueueTrack={handleMoveQueueTrack}
      expandRequestKey={expandRequestKey}
      rememberSession={player.rememberSession}
      onRememberSessionChange={player.setRememberSession}
    />
  );
}
