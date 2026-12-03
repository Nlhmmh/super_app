import MusicPlayerOverlay from "@/components/music/MusicPlayerOverlay";
import { useAudioPlayer } from "@/contexts";
import { askNotificationPermission } from "@/utils/permission";
import { usePathname } from "expo-router";
import { useTranslation } from "react-i18next";

export default function MusicPlaybackOverlayContainer() {
  const { t } = useTranslation();
  const pathname = usePathname();
  const player = useAudioPlayer();
  const track =
    player.currentTrack?.kind === "radio" && player.currentTrack.station
      ? null
      : player.currentTrack;

  if (!pathname.startsWith("/music") || !track) return null;

  const requestNotificationPermission = () =>
    askNotificationPermission(
      t("music.notification-permission-title"),
      t("music.notification-permission-message"),
    );

  return (
    <MusicPlayerOverlay
      track={track}
      queue={player.queue}
      isPlaying={player.isPlaying}
      visualizerEnabled={player.visualizerEnabled}
      visualizerPlayer={player.visualizerPlayer}
      visualizerError={player.visualizerError}
      isLoading={player.isLoading}
      duration={player.duration}
      volume={player.volume}
      repeatMode={player.repeatMode}
      shuffleEnabled={player.shuffleEnabled}
      onPlayPause={() =>
        void (player.isPlaying
          ? player.pause()
          : player.play(undefined, undefined, requestNotificationPermission))
      }
      onSeek={(value) => void player.seek(value)}
      onPrevious={() => void player.previous()}
      onNext={() => void player.next()}
      onVolumeChange={player.setVolume}
      onRepeatModeChange={player.setRepeatMode}
      onShuffleChange={(enabled) => void player.setShuffleEnabled(enabled)}
      onSelectQueueTrack={(selectedTrack) =>
        void player.play(
          selectedTrack,
          player.queue,
          requestNotificationPermission,
        )
      }
      onRemoveFromQueue={(uri) => player.removeFromQueue(uri)}
      onClearUpcomingQueue={() => player.clearUpcomingQueue()}
      onMoveQueueTrack={(uri, toIndex) =>
        player.moveQueueTrack(uri, toIndex)
      }
    />
  );
}
