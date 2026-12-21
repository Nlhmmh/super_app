import MusicActionSheet from "@/components/music/MusicActionSheet";
import { Ionicons } from "@expo/vector-icons";
import { formatMillisecondsToClockTime } from "@/utils/utils";
import { useInteractionPreferences } from "@/contexts/InteractionPreferencesContext";
import { motion, resolveMusicMotionPreferences } from "@/theme/motion";
import Animated, { FadeIn, FadeOut, LinearTransition } from "react-native-reanimated";
import CustomButton from "@/components/CustomButton";
import IconButton from "@/components/IconButton";
import { TextType,ThemedText } from "@/components/ThemedText";
import { ThemedView } from "@/components/ThemedView";
import MusicTrackArtwork from "@/components/music/MusicTrackArtwork";
import { type AudioTrack } from "@/contexts/AudioPlayerContext";
import { useTheme } from "@/theme/ThemeContext";
import { useEffect,useRef } from "react";
import { useTranslation } from "react-i18next";
import { FlatList, useWindowDimensions } from "react-native";
import TouchableOpacity from "@/components/PressedButton";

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
  const { height: windowHeight } = useWindowDimensions();
  const { motionPreferences, reducedMotion } = useInteractionPreferences();
  const { enabled } = resolveMusicMotionPreferences(
    motionPreferences,
    reducedMotion,
  );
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

  const sectionLabel = (index: number): string | null => {
    if (currentQueueIndex < 0) return null;
    if (index === 0 && currentQueueIndex > 0) return t("music.played-earlier");
    if (index === currentQueueIndex) return t("music.now-playing");
    if (index === currentQueueIndex + 1) return t("music.up-next");
    return null;
  };
  const rowTransition = enabled
    ? LinearTransition.springify().damping(20).stiffness(220)
    : undefined;

  return (
    <MusicActionSheet
      open={open}
      onClose={onClose}
      header={
        <ThemedView
          style={{ flexDirection: "row", alignItems: "center", gap: 10 }}
        >
          <ThemedText type={TextType.L} bold oneLineMode style={{ flexShrink: 1 }}>
            {t("music.playback-queue")}
          </ThemedText>
          {queue.length > 1 && (
            <CustomButton
              title={t("music.clear-upcoming")}
              variant="destructive"
              size="small"
              textType={TextType.XSM}
              accessibilityLabel={t("music.clear-upcoming")}
              onPress={() => void onClearUpcomingQueue()}
              hapticFeedback="medium"
              style={{ minHeight: 44 }}
            />
          )}
        </ThemedView>
      }
    >
      {queue.length === 0 ? (
        <ThemedView
          style={{ alignItems: "center", gap: 8, paddingVertical: 32 }}
        >
          <Ionicons name="list-outline" size={40} color={theme.textTint} />
          <ThemedText type={TextType.SM} style={{ color: theme.textTint }}>
            {t("music.queue-empty")}
          </ThemedText>
        </ThemedView>
      ) : (
          <FlatList
            ref={queueListRef}
            data={queue}
            extraData={currentTrackUri}
            keyExtractor={(item, index) => `${item.uri}:${index}`}
            style={{ maxHeight: windowHeight * 0.6 }}
            initialNumToRender={12}
            maxToRenderPerBatch={12}
            onScrollToIndexFailed={({ index, averageItemLength }) => {
              queueListRef.current?.scrollToOffset({
                offset: averageItemLength * index,
                animated: false,
              });
            }}
            renderItem={({ item, index }) => {
              const isCurrent = item.uri === currentTrackUri;
              const label = sectionLabel(index);
              return (
                <Animated.View
                  layout={rowTransition}
                  entering={enabled ? FadeIn.duration(motion.duration.fast) : undefined}
                  exiting={enabled ? FadeOut.duration(motion.duration.fast) : undefined}
                >
                  {label ? (
                    <ThemedText
                      type={TextType.XSM}
                      bold
                      style={{
                        color: isCurrent ? theme.primary : theme.textTint,
                        textTransform: "uppercase",
                        letterSpacing: 0.6,
                        paddingTop: index === 0 ? 0 : 10,
                        paddingBottom: 4,
                      }}
                    >
                      {label}
                    </ThemedText>
                  ) : null}
                <ThemedView
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    paddingVertical: 4,
                    paddingLeft: 6,
                    borderRadius: 12,
                    gap: 6,
                    backgroundColor: isCurrent
                      ? theme.primaryContainer
                      : "transparent",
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
                    showShadow={false}
                    style={{
                      flex: 1,
                      minHeight: 52,
                      flexDirection: "row",
                      alignItems: "center",
                      gap: 10,
                      backgroundColor: "transparent",
                    }}
                  >
                    <MusicTrackArtwork
                      uri={item.uri}
                      artwork={item.artwork}
                      size={44}
                      borderRadius={8}
                      active={isCurrent}
                    />
                    <ThemedView
                      style={{
                        flex: 1,
                        minWidth: 0,
                        backgroundColor: "transparent",
                      }}
                    >
                      <ThemedText
                        oneLineMode
                        bold={isCurrent}
                        style={{
                          color: isCurrent
                            ? theme.onPrimaryContainer
                            : theme.onBackground,
                        }}
                      >
                        {item.title || item.uri}
                      </ThemedText>
                      <ThemedText
                        type={TextType.SM}
                        oneLineMode
                        style={{
                          color: isCurrent
                            ? theme.onPrimaryContainer
                            : theme.textTint,
                        }}
                      >
                        {[
                          item.artist || t("music.unknown-artist"),
                          typeof item.duration === "number" && item.duration > 0
                            ? formatMillisecondsToClockTime(item.duration * 1000)
                            : null,
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                      </ThemedText>
                    </ThemedView>
                  </TouchableOpacity>
                  {isCurrent ? (
                    <Ionicons
                      name="volume-medium"
                      size={20}
                      color={theme.onPrimaryContainer}
                      style={{ marginRight: 14 }}
                      accessibilityElementsHidden
                    />
                  ) : (
                    <ThemedView
                      style={{
                        flexDirection: "row",
                        alignItems: "center",
                        backgroundColor: "transparent",
                      }}
                    >
                      <IconButton
                        onIcon="chevron-up"
                        offIcon="chevron-up"
                        size={20}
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
                        size={20}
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
                        size={20}
                        color={theme.error}
                        accessibilityLabel={t("music.remove-from-queue")}
                        onPress={() => void onRemoveFromQueue(item.uri)}
                        touchTargetSize={44}
                      />
                    </ThemedView>
                  )}
                </ThemedView>
                </Animated.View>
              );
            }}
          />
      )}
    </MusicActionSheet>
  );
}
