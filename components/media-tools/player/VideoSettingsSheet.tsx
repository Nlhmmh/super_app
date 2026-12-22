import {
  getSleepMinutesLeft,
  getSleepTimerOption,
  PLAYBACK_RATES,
  SLEEP_TIMER_OPTIONS,
  type PlaybackRate,
  type SleepTimer,
  type SleepTimerOption,
  type VideoAspectMode,
  type VideoPreferences,
} from "@/utils/media-tools/videoPlayback";
import type { AudioTrack, SubtitleTrack } from "expo-video";
import { useTranslation } from "react-i18next";
import { View } from "react-native";
import {
  CinemaChip,
  CinemaSection,
  CinemaSheet,
  CinemaSwitchRow,
  useNow,
} from "./cinemaUi";

type Track = SubtitleTrack | AudioTrack;

export function sameTrack(a: Track | null, b: Track | null): boolean {
  if (!a || !b) return a === b;
  if (a.id !== undefined && b.id !== undefined) return a.id === b.id;
  return a.label === b.label && a.language === b.language;
}

function trackLabel(track: Track, index: number, fallback: string): string {
  return track.label || track.name || track.language || `${fallback} ${index + 1}`;
}

/**
 * Playback settings. Track sections appear only when the file exposes
 * selectable tracks; orientation is not offered (no orientation API is
 * installed).
 */
export function VideoSettingsSheet({
  open,
  onClose,
  preferences,
  onChangePreferences,
  fullscreen,
  subtitleTracks,
  subtitleTrack,
  onSelectSubtitle,
  audioTracks,
  audioTrack,
  onSelectAudio,
  sleepTimer,
  onSleepTimer,
}: {
  open: boolean;
  onClose: () => void;
  preferences: VideoPreferences;
  onChangePreferences: (patch: Partial<VideoPreferences>) => void;
  fullscreen: boolean;
  subtitleTracks: readonly SubtitleTrack[];
  subtitleTrack: SubtitleTrack | null;
  onSelectSubtitle: (track: SubtitleTrack | null) => void;
  audioTracks: readonly AudioTrack[];
  audioTrack: AudioTrack | null;
  onSelectAudio: (track: AudioTrack) => void;
  sleepTimer: SleepTimer;
  onSleepTimer: (option: SleepTimerOption) => void;
}) {
  const { t } = useTranslation();
  const now = useNow(15_000, open && sleepTimer.kind === "minutes");
  const minutesLeft = getSleepMinutesLeft(sleepTimer, now);
  const sleepOption = getSleepTimerOption(sleepTimer);
  const speedLabel = (rate: PlaybackRate) =>
    rate === 1 ? t("mediaTools.videoPlayer.normalSpeedShort") : `${rate}×`;
  const aspectLabels: Record<VideoAspectMode, string> = {
    fit: t("mediaTools.videoPlayer.aspectFit"),
    fill: t("mediaTools.videoPlayer.aspectFill"),
  };

  return (
    <CinemaSheet
      open={open}
      title={t("mediaTools.videoPlayer.playbackSettings")}
      onClose={onClose}
    >
      <CinemaSection title={t("mediaTools.speed")}>
        {PLAYBACK_RATES.map((rate) => (
          <CinemaChip
            key={rate}
            label={speedLabel(rate)}
            accessibilityLabel={t("mediaTools.videoPlayer.speedValue", { rate })}
            selected={preferences.rate === rate}
            onPress={() => onChangePreferences({ rate })}
          />
        ))}
      </CinemaSection>

      <CinemaSection
        title={t("mediaTools.videoPlayer.aspect")}
        detail={fullscreen ? null : t("mediaTools.videoPlayer.aspectFullscreenOnly")}
      >
        {(["fit", "fill"] as const).map((mode) => (
          <CinemaChip
            key={mode}
            label={aspectLabels[mode]}
            selected={preferences.aspect === mode}
            onPress={() => onChangePreferences({ aspect: mode })}
          />
        ))}
      </CinemaSection>

      {subtitleTracks.length > 0 ? (
        <CinemaSection title={t("mediaTools.videoPlayer.subtitles")}>
          <CinemaChip
            label={t("mediaTools.videoPlayer.off")}
            selected={subtitleTrack === null}
            onPress={() => onSelectSubtitle(null)}
          />
          {subtitleTracks.map((track, index) => (
            <CinemaChip
              key={track.id ?? `${track.language}-${index}`}
              label={trackLabel(track, index, t("mediaTools.videoPlayer.track"))}
              selected={sameTrack(track, subtitleTrack)}
              onPress={() => onSelectSubtitle(track)}
            />
          ))}
        </CinemaSection>
      ) : null}

      {audioTracks.length > 1 ? (
        <CinemaSection title={t("mediaTools.videoPlayer.audioTrack")}>
          {audioTracks.map((track, index) => (
            <CinemaChip
              key={track.id ?? `${track.language}-${index}`}
              label={trackLabel(track, index, t("mediaTools.videoPlayer.track"))}
              selected={sameTrack(track, audioTrack)}
              onPress={() => onSelectAudio(track)}
            />
          ))}
        </CinemaSection>
      ) : null}

      <CinemaSection title={t("mediaTools.videoPlayer.repeat")}>
        <CinemaChip
          label={t("mediaTools.videoPlayer.off")}
          selected={!preferences.repeat}
          onPress={() => onChangePreferences({ repeat: false })}
        />
        <CinemaChip
          label={t("mediaTools.videoPlayer.repeatOne")}
          selected={preferences.repeat}
          onPress={() => onChangePreferences({ repeat: true })}
        />
      </CinemaSection>

      <CinemaSection
        title={t("mediaTools.videoPlayer.sleepTimer")}
        detail={
          minutesLeft !== null
            ? t("mediaTools.videoPlayer.sleepMinutesLeft", {
                count: minutesLeft,
              })
            : sleepTimer.kind === "end"
              ? t("mediaTools.videoPlayer.sleepAtEndActive")
              : null
        }
      >
        {SLEEP_TIMER_OPTIONS.map((option) => (
          <CinemaChip
            key={String(option)}
            label={
              option === "off"
                ? t("mediaTools.videoPlayer.off")
                : option === "end"
                  ? t("mediaTools.videoPlayer.sleepEndOfVideo")
                  : t("mediaTools.videoPlayer.minutesShort", { count: option })
            }
            selected={sleepOption === option}
            onPress={() => onSleepTimer(option)}
          />
        ))}
      </CinemaSection>

      <View>
        <CinemaSwitchRow
          label={t("mediaTools.videoPlayer.gestureControls")}
          description={t("mediaTools.videoPlayer.gestureControlsHint")}
          value={preferences.gestures}
          onValueChange={(gestures) => onChangePreferences({ gestures })}
        />
        <CinemaSwitchRow
          label={t("mediaTools.videoPlayer.autoPlayNext")}
          description={t("mediaTools.videoPlayer.autoPlayNextHint")}
          value={preferences.autoNext}
          onValueChange={(autoNext) => onChangePreferences({ autoNext })}
        />
      </View>
    </CinemaSheet>
  );
}
