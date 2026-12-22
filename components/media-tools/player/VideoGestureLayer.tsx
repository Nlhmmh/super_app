import { TextType, ThemedText } from "@/components/ThemedText";
import { cinemaColors as C } from "@/theme/cinemaTokens";
import { motion } from "@/theme/motion";
import { triggerHapticFeedback } from "@/utils/haptics";
import {
  formatPlaybackTime,
  getAspectModeFromPinch,
  getSeekBurstTarget,
  getSwipeSeekTarget,
  getVerticalAdjustLevel,
  getVerticalGestureKind,
  LONG_PRESS_RATE,
  nextSeekBurst,
  SEEK_BURST_WINDOW_MS,
  SEEK_STEP_SECONDS,
  type SeekBurst,
  type SeekDirection,
  type VerticalGestureKind,
  type VideoAspectMode,
} from "@/utils/media-tools/videoPlayback";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { memo, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { View } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, { FadeIn, FadeOut } from "react-native-reanimated";
import { useDownloadsMotion } from "../downloads/shared";
import type { CinemaIconName } from "./cinemaUi";

/** Swipes starting this close to an edge are left to the system. */
const EDGE_GUARD = 28;
const HUD_HIDE_MS = 700;

type Hud =
  | { kind: "burst"; direction: SeekDirection; seconds: number }
  | { kind: "level"; type: VerticalGestureKind; level: number }
  | { kind: "swipe"; target: number; delta: number }
  | { kind: "boost" }
  | { kind: "aspect"; mode: VideoAspectMode };

type PanMode =
  | { kind: "none" }
  | { kind: "seek"; startSeconds: number; target: number }
  | { kind: "level"; type: VerticalGestureKind; startLevel: number; sent: number };

export type VideoGestureLayerProps = {
  /** Double tap, long press (and swipes/pinch where allowed). */
  advanced: boolean;
  /** Swipe (seek/brightness/volume) and pinch; full screen only. */
  swipes: boolean;
  /** Screen lock: only a single tap (to reveal Unlock) is recognised. */
  locked: boolean;
  canBoost: boolean;
  brightnessSupported: boolean;
  duration: number;
  aspect: VideoAspectMode;
  getPosition: () => number;
  getVolume: () => number;
  getBrightness: () => number | null;
  onSingleTap: () => void;
  onSeekTo: (seconds: number) => void;
  onVolume: (level: number) => void;
  onBrightnessStart: () => void;
  onBrightness: (level: number) => void;
  onAspect: (mode: VideoAspectMode) => void;
  onBoost: (active: boolean) => void;
  hapticsEnabled: boolean;
};

function hudIcon(hud: Hud): CinemaIconName {
  switch (hud.kind) {
    case "burst":
      return hud.direction > 0 ? "fast-forward" : "rewind";
    case "swipe":
      return hud.delta >= 0 ? "fast-forward" : "rewind";
    case "boost":
      return "play-speed";
    case "aspect":
      return hud.mode === "fill" ? "aspect-ratio" : "fit-to-screen-outline";
    case "level":
      if (hud.type === "brightness") return "brightness-6";
      return hud.level <= 0.001 ? "volume-off" : "volume-high";
  }
}

function VideoGestureLayer({
  advanced,
  swipes,
  locked,
  canBoost,
  brightnessSupported,
  duration,
  aspect,
  getPosition,
  getVolume,
  getBrightness,
  onSingleTap,
  onSeekTo,
  onVolume,
  onBrightnessStart,
  onBrightness,
  onAspect,
  onBoost,
  hapticsEnabled,
}: VideoGestureLayerProps) {
  const { t } = useTranslation();
  const { enabled: motionEnabled } = useDownloadsMotion();
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [hud, setHud] = useState<Hud | null>(null);
  const [hudHold, setHudHold] = useState(false);
  const burstRef = useRef<SeekBurst | null>(null);
  const panRef = useRef<PanMode>({ kind: "none" });
  const boostingRef = useRef(false);

  // Hide transient feedback shortly after the last update.
  useEffect(() => {
    if (!hud || hudHold) return;
    const timer = setTimeout(() => setHud(null), HUD_HIDE_MS);
    return () => clearTimeout(timer);
  }, [hud, hudHold]);

  // A lock or a disabled setting must end an active speed boost.
  useEffect(() => {
    if ((locked || !advanced) && boostingRef.current) {
      boostingRef.current = false;
      onBoost(false);
      setHudHold(false);
    }
  }, [advanced, locked, onBoost]);

  const seekBurst = (direction: SeekDirection) => {
    const burst = nextSeekBurst(
      burstRef.current,
      direction,
      getPosition(),
      Date.now(),
    );
    burstRef.current = burst;
    onSeekTo(getSeekBurstTarget(burst, duration));
    setHud({
      kind: "burst",
      direction,
      seconds: burst.steps * SEEK_STEP_SECONDS,
    });
    triggerHapticFeedback("light", hapticsEnabled);
  };
  const sideOf = (x: number): SeekDirection =>
    x > size.width / 2 ? 1 : -1;

  const singleTap = Gesture.Tap()
    .runOnJS(true)
    .onEnd((event, success) => {
      if (!success) return;
      const burst = burstRef.current;
      // A tap right after a double tap on the same side keeps seeking.
      if (
        !locked &&
        advanced &&
        burst &&
        Date.now() - burst.lastTapAt <= SEEK_BURST_WINDOW_MS &&
        sideOf(event.x) === burst.direction
      ) {
        seekBurst(burst.direction);
        return;
      }
      onSingleTap();
    });
  const doubleTap = Gesture.Tap()
    .runOnJS(true)
    .enabled(advanced && !locked)
    .numberOfTaps(2)
    .onEnd((event, success) => {
      if (success) seekBurst(sideOf(event.x));
    });

  const pan = Gesture.Pan()
    .runOnJS(true)
    .enabled(swipes && advanced && !locked)
    .minDistance(14)
    .maxPointers(1)
    .onStart((event) => {
      const startX = event.x - event.translationX;
      const startY = event.y - event.translationY;
      if (
        startX < EDGE_GUARD ||
        startX > size.width - EDGE_GUARD ||
        startY < EDGE_GUARD ||
        startY > size.height - EDGE_GUARD
      ) {
        panRef.current = { kind: "none" };
        return;
      }
      if (Math.abs(event.translationX) > Math.abs(event.translationY)) {
        const startSeconds = getPosition();
        panRef.current = { kind: "seek", startSeconds, target: startSeconds };
        setHudHold(true);
        return;
      }
      const type = getVerticalGestureKind(startX, size.width);
      if (type === "brightness" && !brightnessSupported) {
        panRef.current = { kind: "none" };
        return;
      }
      const startLevel =
        type === "brightness" ? (getBrightness() ?? 0.5) : getVolume();
      if (type === "brightness") onBrightnessStart();
      panRef.current = { kind: "level", type, startLevel, sent: startLevel };
      setHudHold(true);
      setHud({ kind: "level", type, level: startLevel });
    })
    .onUpdate((event) => {
      const mode = panRef.current;
      if (mode.kind === "seek") {
        const target = getSwipeSeekTarget(
          mode.startSeconds,
          event.translationX,
          size.width,
          duration,
        );
        panRef.current = { ...mode, target };
        setHud({ kind: "swipe", target, delta: target - mode.startSeconds });
      } else if (mode.kind === "level") {
        const level = getVerticalAdjustLevel(
          mode.startLevel,
          event.translationY,
          size.height,
        );
        if (Math.abs(level - mode.sent) < 0.01 && level !== 0 && level !== 1) {
          return;
        }
        panRef.current = { ...mode, sent: level };
        if (mode.type === "brightness") onBrightness(level);
        else onVolume(level);
        setHud({ kind: "level", type: mode.type, level });
      }
    })
    .onEnd(() => {
      const mode = panRef.current;
      if (mode.kind === "seek") onSeekTo(mode.target);
    })
    .onFinalize(() => {
      panRef.current = { kind: "none" };
      setHudHold(false);
    });

  const pinch = Gesture.Pinch()
    .runOnJS(true)
    .enabled(swipes && advanced && !locked)
    .onEnd((event) => {
      const next = getAspectModeFromPinch(aspect, event.scale);
      if (next === aspect) return;
      onAspect(next);
      setHud({ kind: "aspect", mode: next });
      triggerHapticFeedback("selection", hapticsEnabled);
    });

  const longPress = Gesture.LongPress()
    .runOnJS(true)
    .enabled(advanced && !locked && canBoost)
    .minDuration(500)
    .maxDistance(40)
    .onStart(() => {
      boostingRef.current = true;
      onBoost(true);
      setHudHold(true);
      setHud({ kind: "boost" });
      triggerHapticFeedback("medium", hapticsEnabled);
    })
    .onFinalize(() => {
      if (!boostingRef.current) return;
      boostingRef.current = false;
      onBoost(false);
      setHudHold(false);
      setHud(null);
    });

  const gesture = Gesture.Race(
    pinch,
    pan,
    longPress,
    Gesture.Exclusive(doubleTap, singleTap),
  );

  let hudLabel = "";
  if (hud) {
    switch (hud.kind) {
      case "burst":
        hudLabel = `${hud.direction > 0 ? "+" : "−"}${t(
          "mediaTools.videoPlayer.seconds",
          { seconds: hud.seconds },
        )}`;
        break;
      case "swipe":
        hudLabel = `${formatPlaybackTime(hud.target)} (${hud.delta >= 0 ? "+" : "−"}${formatPlaybackTime(Math.abs(hud.delta))})`;
        break;
      case "level":
        hudLabel = t(
          hud.type === "brightness"
            ? "mediaTools.videoPlayer.brightnessValue"
            : "mediaTools.videoPlayer.volumeValue",
          { percent: Math.round(hud.level * 100) },
        );
        break;
      case "boost":
        hudLabel = t("mediaTools.videoPlayer.boostActive", {
          rate: LONG_PRESS_RATE,
        });
        break;
      case "aspect":
        hudLabel =
          hud.mode === "fill"
            ? t("mediaTools.videoPlayer.aspectFill")
            : t("mediaTools.videoPlayer.aspectFit");
        break;
    }
  }
  const burstSide =
    hud?.kind === "burst" ? (hud.direction > 0 ? "right" : "left") : null;

  return (
    <>
      <GestureDetector gesture={gesture}>
        <View
          style={{ position: "absolute", top: 0, right: 0, bottom: 0, left: 0 }}
          onLayout={(event) =>
            setSize({
              width: event.nativeEvent.layout.width,
              height: event.nativeEvent.layout.height,
            })
          }
        />
      </GestureDetector>
      {hud ? (
        <Animated.View
          pointerEvents="none"
          accessibilityLiveRegion="polite"
          entering={motionEnabled ? FadeIn.duration(motion.duration.press) : undefined}
          exiting={motionEnabled ? FadeOut.duration(motion.duration.fast) : undefined}
          style={
            burstSide
              ? {
                  position: "absolute",
                  top: 0,
                  bottom: 0,
                  width: "38%",
                  [burstSide]: 0,
                  alignItems: "center",
                  justifyContent: "center",
                  gap: 4,
                  backgroundColor: "rgba(255,255,255,0.10)",
                  borderTopLeftRadius: burstSide === "right" ? 999 : 0,
                  borderBottomLeftRadius: burstSide === "right" ? 999 : 0,
                  borderTopRightRadius: burstSide === "left" ? 999 : 0,
                  borderBottomRightRadius: burstSide === "left" ? 999 : 0,
                }
              : {
                  position: "absolute",
                  top: 0,
                  bottom: 0,
                  left: 0,
                  right: 0,
                  alignItems: "center",
                  justifyContent: "center",
                }
          }
        >
          <View
            style={{
              flexDirection: burstSide ? "column" : "row",
              alignItems: "center",
              gap: 8,
              paddingHorizontal: 16,
              paddingVertical: 10,
              borderRadius: 22,
              backgroundColor: burstSide ? "transparent" : C.scrim,
            }}
          >
            <MaterialCommunityIcons name={hudIcon(hud)} size={24} color={C.text} />
            <ThemedText
              type={TextType.SM}
              bold
              style={{ color: C.text, fontVariant: ["tabular-nums"] }}
            >
              {hudLabel}
            </ThemedText>
          </View>
          {hud.kind === "level" ? (
            <View
              style={{
                marginTop: 8,
                width: 120,
                height: 4,
                borderRadius: 2,
                backgroundColor: C.track,
                overflow: "hidden",
              }}
            >
              <View
                style={{
                  width: `${Math.round(hud.level * 100)}%`,
                  height: 4,
                  backgroundColor: C.accent,
                }}
              />
            </View>
          ) : null}
        </Animated.View>
      ) : null}
    </>
  );
}

export default memo(VideoGestureLayer);
