import CustomModal from "@/components/CustomModal";
import CustomButton from "@/components/CustomButton";
import IconButton from "@/components/IconButton";
import { TextType,ThemedText } from "@/components/ThemedText";
import { ThemedView } from "@/components/ThemedView";
import MusicTrackArtwork from "@/components/music/MusicTrackArtwork";
import { type AudioTrack } from "@/contexts/AudioPlayerContext";
import { useTheme } from "@/theme/ThemeContext";
import { useEffect,useRef } from "react";
import { useTranslation } from "react-i18next";
import { FlatList } from "react-native";
import TouchableOpacity from "@/components/PressedButton";

const QUEUE_ROW_HEIGHT = 64;

export default function MusicQueuePanel({
  open,
  onClose,
  queue,
  currentTrackUri,
  onSelectQueueTrack,
  onMoveQueueTrack,
  onRemoveFromQueue,
  onClearUpcomingQueue,
}: {
  open: boolean;
  onClose: () => void;
  queue: AudioTrack[];
  currentTrackUri: string;
  onSelectQueueTrack: (track: AudioTrack) => void;
  onMoveQueueTrack: (fromUri: string, toIndex: number) => Promise<void>;
  onRemoveFromQueue: (uri: string) => Promise<void>;
  onClearUpcomingQueue: () => Promise<void>;
}) {
  const { t } = useTranslation();
  const { theme } = useTheme();
  const queueListRef = useRef<FlatList<AudioTrack>>(null);
  const currentQueueIndex = queue.findIndex(
    (queuedTrack) => queuedTrack.uri === currentTrackUri,
  );
  useEffect(() => {
    if (!open || currentQueueIndex < 0) return;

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
  }, [currentQueueIndex, open]);

  return (
    <CustomModal
      open={open}
      onClose={onClose}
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
            extraData={currentTrackUri}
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
              const isCurrent = item.uri === currentTrackUri;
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
                      onClose();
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
                    <MusicTrackArtwork
                      uri={item.uri}
                      artwork={item.artwork}
                      size={44}
                      borderRadius={8}
                      active={isCurrent}
                    />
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
                    <ThemedView
                      style={{ flexDirection: "row", alignItems: "center" }}
                    >
                      <IconButton
                        onIcon="chevron-up"
                        offIcon="chevron-up"
                        size={22}
                        color={index === 0 ? theme.outline : theme.onBackground}
                        accessibilityLabel={t("music.move-up")}
                        disabled={index === 0}
                        onPress={() =>
                          void onMoveQueueTrack(item.uri, index - 1)
                        }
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
                        onPress={() =>
                          void onMoveQueueTrack(item.uri, index + 1)
                        }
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
  );
}
