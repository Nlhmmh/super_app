import BackBtnWithTitle from "@/components/BackBtnWithTitle";
import { TextType, ThemedText } from "@/components/ThemedText";
import { ThemedView } from "@/components/ThemedView";
import { useDownloadManager } from "@/contexts/DownloadManagerContext";
import { useAudioPlayer } from "@/contexts/AudioPlayerContext";
import { getMediaFileInfo } from "@/services/media-tools/mediaStorage";
import { useTheme } from "@/theme/ThemeContext";
import Slider from "@react-native-community/slider";
import { useVideoPlayer, VideoView } from "expo-video";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { View } from "react-native";
import { formatTime, ActionButton } from "./mediaShared";

export function OfflinePlayer() {
  const { t } = useTranslation();
  const { theme } = useTheme();
  const params = useLocalSearchParams<{ id?: string | string[] }>();
  const id = Array.isArray(params.id) ? params.id[0] : params.id;
  const manager = useDownloadManager();
  const { currentTrack, isPlaying, pause } = useAudioPlayer();
  const item = manager.downloads.find((download) => download.id === id);
  const [position, setPosition] = useState(0);
  const [duration, setDuration] = useState(0);
  const [playerError, setPlayerError] = useState<string | null>(null);
  const [playbackRate, setPlaybackRate] = useState(1);
  const savedPositionRef = useRef(item?.lastPosition ?? 0);
  const source = item?.fileUri ?? null;
  const player = useVideoPlayer(source, (instance) => {
    instance.timeUpdateEventInterval = 1;
    instance.staysActiveInBackground = false;
  });

  useEffect(() => {
    if (currentTrack && isPlaying) void pause();
  }, [currentTrack, isPlaying, pause]);

  useEffect(() => {
    savedPositionRef.current = item?.lastPosition ?? 0;
  }, [item?.id, item?.lastPosition]);

  const downloadId = item?.id;
  const mediaType = item?.mediaType;
  const saveLastPosition = manager.setLastPosition;
  useEffect(() => {
    if (!source || !downloadId) return;
    if (mediaType !== "video") {
      setPlayerError(t("mediaTools.videoOnly"));
      return;
    }
    let active = true;
    let subscription: { remove: () => void } | null = null;
    let timeSubscription: { remove: () => void } | null = null;
    void getMediaFileInfo(source)
      .then((info) => {
        if (!active) return;
        if (!info.exists) {
          setPlayerError(t("mediaTools.fileMissing"));
          return;
        }
        subscription = player.addListener("statusChange", (event) => {
          if (event.status === "readyToPlay") {
            setDuration(player.duration);
            if (
              savedPositionRef.current > 0 &&
              savedPositionRef.current < player.duration
            ) {
              player.currentTime = savedPositionRef.current;
            }
          } else if (event.status === "error") {
            setPlayerError(event.error?.message || t("mediaTools.playerError"));
          }
        });
        timeSubscription = player.addListener("timeUpdate", (event) => {
          setPosition(event.currentTime);
          if (Number.isFinite(player.duration)) setDuration(player.duration);
          if (Math.floor(event.currentTime) % 5 === 0) {
            void saveLastPosition(downloadId, event.currentTime).catch(
              (error: unknown) => {
                console.error(
                  "Could not persist video playback position:",
                  error,
                );
              },
            );
          }
        });
        player.play();
      })
      .catch((error: unknown) => {
        console.error("Could not access downloaded video:", error);
        if (active) setPlayerError(t("mediaTools.playerError"));
      });
    return () => {
      active = false;
      subscription?.remove();
      timeSubscription?.remove();
      void saveLastPosition(downloadId, player.currentTime).catch(
        (error: unknown) => {
          console.error("Could not save final video playback position:", error);
        },
      );
    };
  }, [source, downloadId, mediaType, saveLastPosition, player, t]);

  const togglePlayback = () => {
    if (player.playing) player.pause();
    else player.play();
  };

  if (!item || !source) {
    return (
      <ThemedView style={{ flex: 1 }} useTheme>
        <BackBtnWithTitle title={t("mediaTools.player")} />
        <ThemedView
          style={{
            flex: 1,
            justifyContent: "center",
            alignItems: "center",
            padding: 24,
            gap: 12,
          }}
        >
          <ThemedText>{t("mediaTools.chooseVideo")}</ThemedText>
          <ActionButton
            label={t("mediaTools.library")}
            icon="albums"
            onPress={() => router.replace("/media-tools/library")}
          />
        </ThemedView>
      </ThemedView>
    );
  }

  return (
    <ThemedView style={{ flex: 1 }} useTheme>
      <BackBtnWithTitle title={t("mediaTools.player")} />
      <View style={{ padding: 16, gap: 14 }}>
        <ThemedText type={TextType.L} bold numberOfLines={2}>
          {item.filename}
        </ThemedText>
        <VideoView
          player={player}
          style={{
            width: "100%",
            aspectRatio: 16 / 9,
            backgroundColor: "#000",
            borderRadius: 16,
          }}
          nativeControls
          contentFit="contain"
          allowsPictureInPicture
          fullscreenOptions={{ enable: true }}
        />
        {playerError && (
          <ThemedText type={TextType.ERROR}>{playerError}</ThemedText>
        )}
        <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
          <ThemedText type={TextType.SM}>{formatTime(position)}</ThemedText>
          <ThemedText
            type={TextType.SM}
          >{`-${formatTime(Math.max(0, duration - position))}`}</ThemedText>
        </View>
        <Slider
          accessibilityLabel={t("mediaTools.seek")}
          minimumValue={0}
          maximumValue={duration || 1}
          value={Math.min(position, duration || position)}
          disabled={!duration}
          onSlidingComplete={(value) => {
            player.currentTime = value;
          }}
          minimumTrackTintColor={theme.primary}
          maximumTrackTintColor={theme.outline}
          thumbTintColor={theme.primary}
        />
        <View
          style={{ flexDirection: "row", justifyContent: "center", gap: 12 }}
        >
          <ActionButton
            label="-10s"
            icon="play-back"
            tone="secondary"
            onPress={() => {
              player.currentTime = Math.max(0, position - 10);
            }}
          />
          <ActionButton
            label={
              player.playing ? t("mediaTools.pause") : t("mediaTools.play")
            }
            icon={player.playing ? "pause" : "play"}
            selected={player.playing}
            onPress={togglePlayback}
          />
          <ActionButton
            label="+10s"
            icon="play-forward"
            tone="secondary"
            onPress={() => {
              player.currentTime = Math.min(duration, position + 10);
            }}
          />
        </View>
        <ThemedText type={TextType.SM}>
          {t("mediaTools.speed")}: {playbackRate}×
        </ThemedText>
        <Slider
          accessibilityLabel={t("mediaTools.speed")}
          minimumValue={0.5}
          maximumValue={2}
          step={0.25}
          value={playbackRate}
          onValueChange={(value) => {
            setPlaybackRate(value);
            player.playbackRate = value;
          }}
          minimumTrackTintColor={theme.primary}
          maximumTrackTintColor={theme.outline}
          thumbTintColor={theme.primary}
        />
        <ThemedText type={TextType.SM}>{t("mediaTools.volume")}</ThemedText>
        <Slider
          accessibilityLabel={t("mediaTools.volume")}
          minimumValue={0}
          maximumValue={1}
          value={player.volume}
          onValueChange={(value) => {
            player.volume = value;
          }}
          minimumTrackTintColor={theme.primary}
          maximumTrackTintColor={theme.outline}
          thumbTintColor={theme.primary}
        />
      </View>
    </ThemedView>
  );
}
