import { TextType, ThemedText } from "@/components/ThemedText";
import { cinemaColors as C } from "@/theme/cinemaTokens";
import {
  formatPlaybackTime,
  formatRemainingTime,
  getPlaybackRatio,
  SEEK_STEP_SECONDS,
} from "@/utils/media-tools/videoPlayback";
import { useEventListener } from "expo";
import type { VideoPlayer } from "expo-video";
import { memo, useEffect, useRef, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Pressable, View } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { useDownloadsMotion } from "../downloads/shared";

const THUMB_SIZE = 14;
/** How long a released seek wins over stale `timeUpdate` events. */
const SEEK_HOLD_MS = 1500;
/** Progress jumps larger than this are applied without interpolation. */
const SMOOTH_MAX_JUMP_SECONDS = 2;

export type SeekHint = { seconds: number; key: number };

/**
 * Seek bar + time label. Owns the high-frequency playback-time state so the
 * rest of the player does not re-render on every `timeUpdate`. While
 * hidden (`active` false) it records time without rendering.
 */
function VideoProgressBar({
  player,
  duration,
  active,
  showRemaining,
  seekHint,
  trailing,
  onToggleRemaining,
  onScrubStart,
  onScrubEnd,
  onSeekBy,
}: {
  player: VideoPlayer;
  duration: number;
  active: boolean;
  showRemaining: boolean;
  /** A seek made elsewhere (buttons, gestures) to reflect immediately. */
  seekHint: SeekHint | null;
  /** Toolbar rendered on the time row (kept referentially stable). */
  trailing?: ReactNode;
  onToggleRemaining: () => void;
  onScrubStart: () => void;
  onScrubEnd: (seconds: number) => void;
  onSeekBy: (deltaSeconds: number) => void;
}) {
  const { t } = useTranslation();
  const { enabled: motionEnabled } = useDownloadsMotion();
  const [position, setPosition] = useState(0);
  const [buffered, setBuffered] = useState(0);
  const [dragSeconds, setDragSeconds] = useState<number | null>(null);
  const [width, setWidth] = useState(0);
  const latestRef = useRef({ position: 0, buffered: 0 });
  const holdRef = useRef<{ seconds: number; until: number } | null>(null);
  const draggingRef = useRef(false);
  const durationRef = useRef(duration);
  durationRef.current = duration;

  const progress = useSharedValue(0);
  const trackWidth = useSharedValue(0);
  const thumbScale = useSharedValue(1);

  const show = (seconds: number, smooth: boolean) => {
    setPosition(seconds);
    const ratio = getPlaybackRatio(seconds, durationRef.current);
    progress.value =
      smooth && motionEnabled
        ? withTiming(ratio, { duration: 500, easing: Easing.linear })
        : ratio;
  };

  useEventListener(player, "timeUpdate", (event) => {
    latestRef.current = {
      position: event.currentTime,
      buffered: event.bufferedPosition,
    };
    if (!active || draggingRef.current) return;
    const hold = holdRef.current;
    if (hold) {
      const settled = Math.abs(event.currentTime - hold.seconds) < 1;
      if (!settled && Date.now() < hold.until) return;
      holdRef.current = null;
    }
    setBuffered(event.bufferedPosition);
    show(
      event.currentTime,
      player.playing &&
        Math.abs(event.currentTime - position) < SMOOTH_MAX_JUMP_SECONDS,
    );
  });

  // Catch up when the controls become visible again or duration arrives.
  useEffect(() => {
    if (!active || draggingRef.current) return;
    const latest = holdRef.current?.seconds ?? latestRef.current.position;
    setPosition(latest);
    setBuffered(latestRef.current.buffered);
    progress.value = getPlaybackRatio(latest, duration);
  }, [active, duration, progress]);

  useEffect(() => {
    if (!seekHint) return;
    holdRef.current = {
      seconds: seekHint.seconds,
      until: Date.now() + SEEK_HOLD_MS,
    };
    setPosition(seekHint.seconds);
    progress.value = getPlaybackRatio(seekHint.seconds, durationRef.current);
  }, [progress, seekHint]);

  useEffect(() => {
    thumbScale.value = motionEnabled
      ? withTiming(dragSeconds !== null ? 1.45 : 1, { duration: 120 })
      : dragSeconds !== null
        ? 1.45
        : 1;
  }, [dragSeconds, motionEnabled, thumbScale]);

  const enabled = duration > 0 && width > 0;
  const toSeconds = (x: number) =>
    Math.min(duration, Math.max(0, (x / width) * duration));
  const updateDrag = (seconds: number) => {
    setDragSeconds(seconds);
    progress.value = getPlaybackRatio(seconds, duration);
  };

  const pan = Gesture.Pan()
    .runOnJS(true)
    .enabled(enabled)
    .minDistance(0)
    .onBegin((event) => {
      draggingRef.current = true;
      onScrubStart();
      updateDrag(toSeconds(event.x));
    })
    .onUpdate((event) => updateDrag(toSeconds(event.x)))
    .onFinalize((event) => {
      if (!draggingRef.current) return;
      draggingRef.current = false;
      const seconds = toSeconds(event.x);
      holdRef.current = { seconds, until: Date.now() + SEEK_HOLD_MS };
      setDragSeconds(null);
      setPosition(seconds);
      onScrubEnd(seconds);
    });

  const fillStyle = useAnimatedStyle(() => ({
    width: progress.value * trackWidth.value,
  }));
  const thumbStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: progress.value * trackWidth.value - THUMB_SIZE / 2 },
      { scale: thumbScale.value },
    ],
  }));

  const shown = dragSeconds ?? position;
  const bufferedRatio = getPlaybackRatio(buffered, duration);
  const dragging = dragSeconds !== null;
  const timeLabel =
    duration > 0
      ? `${showRemaining ? formatRemainingTime(shown, duration) : formatPlaybackTime(shown)} / ${formatPlaybackTime(duration)}`
      : formatPlaybackTime(shown);
  const bubbleWidth = 64;

  return (
    <View>
      <GestureDetector gesture={pan}>
        <View
          accessible
          accessibilityRole="adjustable"
          accessibilityLabel={t("mediaTools.seek")}
          accessibilityValue={{
            min: 0,
            max: Math.round(duration),
            now: Math.round(shown),
            text: t("mediaTools.videoPlayer.timeOf", {
              current: formatPlaybackTime(shown),
              total: formatPlaybackTime(duration),
            }),
          }}
          accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
          onAccessibilityAction={(event) => {
            if (event.nativeEvent.actionName === "increment") {
              onSeekBy(SEEK_STEP_SECONDS);
            } else if (event.nativeEvent.actionName === "decrement") {
              onSeekBy(-SEEK_STEP_SECONDS);
            }
          }}
          onLayout={(event) => {
            const next = event.nativeEvent.layout.width;
            setWidth(next);
            trackWidth.value = next;
          }}
          hitSlop={{ top: 8, bottom: 8 }}
          style={{ height: 28, justifyContent: "center" }}
        >
          <View
            style={{
              height: dragging ? 6 : 3,
              borderRadius: 3,
              backgroundColor: C.track,
              overflow: "hidden",
            }}
          >
            <View
              style={{
                position: "absolute",
                top: 0,
                bottom: 0,
                left: 0,
                width: `${bufferedRatio * 100}%`,
                backgroundColor: C.buffered,
              }}
            />
            <Animated.View
              style={[
                {
                  position: "absolute",
                  top: 0,
                  bottom: 0,
                  left: 0,
                  backgroundColor: C.accent,
                },
                fillStyle,
              ]}
            />
          </View>
          {enabled ? (
            <Animated.View
              pointerEvents="none"
              style={[
                {
                  position: "absolute",
                  left: 0,
                  width: THUMB_SIZE,
                  height: THUMB_SIZE,
                  borderRadius: THUMB_SIZE / 2,
                  backgroundColor: C.accent,
                },
                thumbStyle,
              ]}
            />
          ) : null}
          {dragging && width > 0 ? (
            <View
              pointerEvents="none"
              style={{
                position: "absolute",
                bottom: 30,
                width: bubbleWidth,
                left: Math.min(
                  Math.max(
                    0,
                    getPlaybackRatio(shown, duration) * width - bubbleWidth / 2,
                  ),
                  Math.max(0, width - bubbleWidth),
                ),
                paddingVertical: 4,
                borderRadius: 10,
                alignItems: "center",
                backgroundColor: C.elevated,
              }}
            >
              <ThemedText
                type={TextType.SM}
                bold
                style={{ color: C.text, fontVariant: ["tabular-nums"] }}
              >
                {formatPlaybackTime(shown)}
              </ThemedText>
            </View>
          ) : null}
        </View>
      </GestureDetector>
      <View style={{ flexDirection: "row", alignItems: "center" }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={
            showRemaining
              ? t("mediaTools.videoPlayer.showElapsed")
              : t("mediaTools.videoPlayer.showRemaining")
          }
          onPress={onToggleRemaining}
          hitSlop={4}
          style={{ minHeight: 44, justifyContent: "center", paddingRight: 8 }}
        >
          <ThemedText
            type={TextType.XSM}
            style={{ color: C.text, fontVariant: ["tabular-nums"] }}
          >
            {timeLabel}
          </ThemedText>
        </Pressable>
        <View
          style={{
            flex: 1,
            flexDirection: "row",
            justifyContent: "flex-end",
            alignItems: "center",
          }}
        >
          {trailing}
        </View>
      </View>
    </View>
  );
}

export default memo(VideoProgressBar);
