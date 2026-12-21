import CustomButton from "@/components/CustomButton";
import { TextType, ThemedText } from "@/components/ThemedText";
import { ThemedView } from "@/components/ThemedView";
import { useTheme } from "@/theme/ThemeContext";
import {
  calculateWaveform,
  calculateSpectrum,
  createVisualizerBuffers,
  VISUALIZER_PROFILES,
  type VisualizerQualityMode,
} from "@/components/music/visualizerProcessing";
import { Ionicons } from "@expo/vector-icons";
import type { AudioPlayer, AudioSample } from "expo-audio";
import { memo, useCallback, useEffect, useRef, useState } from "react";
import { AppState, View } from "react-native";
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
  type SharedValue,
} from "react-native-reanimated";
import { useTranslation } from "react-i18next";

const WAVEFORM_POINT_COUNT = 36;

type MusicVisualizerPanelProps = {
  active: boolean;
  isPlaying: boolean;
  visualizerEnabled: boolean;
  visualizerPlayer: AudioPlayer;
  visualizerError: string | null;
  qualityMode: VisualizerQualityMode;
  displaySize: number;
  styleMode?: "spectrum" | "symmetric" | "circular" | "minimal";
  onRetry?: () => void;
};

// Fast attack keeps beats punchy; slower decay stops bars from flickering.
const VISUALIZER_ATTACK = 0.7;
const VISUALIZER_DECAY = 0.22;
const VISUALIZER_IDLE_LEVEL = 0.04;
const VISUALIZER_IDLE_SETTLE_MS = 420;

function applyAttackDecay(previous: number, next: number): number {
  const weight = next > previous ? VISUALIZER_ATTACK : VISUALIZER_DECAY;
  return previous + (next - previous) * weight;
}

const MusicVisualizerPanel = memo(function MusicVisualizerPanel({
  active,
  isPlaying,
  visualizerEnabled,
  visualizerPlayer,
  visualizerError,
  qualityMode,
  displaySize,
  styleMode = "spectrum",
  onRetry,
}: MusicVisualizerPanelProps) {
  const { t } = useTranslation();
  const { theme } = useTheme();
  const [appIsActive, setAppIsActive] = useState(
    AppState.currentState === "active",
  );
  const [sampleError, setSampleError] = useState(false);
  const sampleReceivedRef = useRef(false);
  const lastSampleAtRef = useRef(0);
  const buffersRef = useRef<ReturnType<typeof createVisualizerBuffers> | null>(
    null,
  );
  const activeProfile = VISUALIZER_PROFILES[qualityMode];
  const barLevels = useSharedValue(
    Array.from({ length: activeProfile.bands }, () => 0.04),
  );
  const waveformLevels = useSharedValue(
    Array.from({ length: WAVEFORM_POINT_COUNT }, () => 0.04),
  );
  const isVisible = active && appIsActive;

  useEffect(() => {
    const subscription = AppState.addEventListener("change", (state) => {
      setAppIsActive(state === "active");
    });
    return () => subscription.remove();
  }, []);

  useEffect(() => {
    if (!isVisible || !visualizerEnabled || !isPlaying) {
      cancelAnimation(barLevels);
      cancelAnimation(waveformLevels);
      if (isVisible && visualizerEnabled) {
        // Playback paused while the visualizer is on screen: ease the bars
        // down to their idle level instead of freezing mid-beat.
        const settle = {
          duration: VISUALIZER_IDLE_SETTLE_MS,
          easing: Easing.out(Easing.cubic),
        };
        barLevels.value = withTiming(
          Array.from({ length: activeProfile.bands }, () => VISUALIZER_IDLE_LEVEL),
          settle,
        );
        waveformLevels.value = withTiming(
          Array.from({ length: WAVEFORM_POINT_COUNT }, () => VISUALIZER_IDLE_LEVEL),
          settle,
        );
      }
    }
  }, [
    activeProfile.bands,
    barLevels,
    isPlaying,
    isVisible,
    visualizerEnabled,
    waveformLevels,
  ]);

  useEffect(() => {
    if (!isVisible || !visualizerEnabled || !isPlaying) {
      buffersRef.current = null;
      return;
    }
    const buffers = createVisualizerBuffers(activeProfile);
    buffersRef.current = buffers;
    return () => {
      buffersRef.current = null;
    };
  }, [activeProfile, isPlaying, isVisible, visualizerEnabled]);

  useEffect(() => {
    cancelAnimation(barLevels);
    barLevels.value = Array.from({ length: activeProfile.bands }, () => 0.04);
    cancelAnimation(waveformLevels);
    waveformLevels.value = Array.from(
      { length: WAVEFORM_POINT_COUNT },
      () => 0.04,
    );
  }, [activeProfile, barLevels, waveformLevels]);

  const handleSample = useCallback(
    (sample: AudioSample) => {
      const now = Date.now();
      if (now - lastSampleAtRef.current < activeProfile.analysisIntervalMs) {
        return;
      }
      const frames = sample.channels[0]?.frames;
      if (!frames?.length) return;
      // Native captures arrive far slower than the display refresh rate
      // (~10-20 Hz vs 60 Hz). Stretch each tween across the actual gap
      // between samples so bars glide continuously instead of jumping
      // and holding for the rest of the interval.
      const intervalMs = lastSampleAtRef.current
        ? now - lastSampleAtRef.current
        : activeProfile.animationDurationMs;
      lastSampleAtRef.current = now;
      sampleReceivedRef.current = true;
      const animationDurationMs = Math.min(
        140,
        Math.max(activeProfile.animationDurationMs, intervalMs),
      );

      const currentBuffers = buffersRef.current;
      if (!currentBuffers) return;
      if (styleMode === "minimal") {
        const samples = calculateWaveform(frames, currentBuffers.waveform);
        const nextWaveform = new Array<number>(WAVEFORM_POINT_COUNT);
        for (let index = 0; index < WAVEFORM_POINT_COUNT; index += 1) {
          const previousLevel = currentBuffers.waveformSmoothed[index];
          const smoothed = applyAttackDecay(previousLevel, samples[index]);
          currentBuffers.waveformSmoothed[index] = smoothed;
          nextWaveform[index] = smoothed;
        }
        waveformLevels.value = withTiming(nextWaveform, {
          duration: animationDurationMs,
          easing: Easing.out(Easing.cubic),
        });
        return;
      }

      const magnitudes = calculateSpectrum(
        frames,
        activeProfile,
        currentBuffers,
      );
      const nextLevels = new Array<number>(activeProfile.bands);
      for (let index = 0; index < activeProfile.bands; index++) {
        const smoothed = applyAttackDecay(
          currentBuffers.smoothed[index],
          magnitudes[index],
        );
        currentBuffers.smoothed[index] = smoothed;
        nextLevels[index] = smoothed;
      }
      barLevels.value = withTiming(nextLevels, {
        duration: animationDurationMs,
        easing: Easing.out(Easing.cubic),
      });
    },
    [activeProfile, barLevels, styleMode, waveformLevels],
  );

  useEffect(() => {
    if (!isVisible || !visualizerEnabled || !isPlaying) return;
    sampleReceivedRef.current = false;
    lastSampleAtRef.current = 0;
    setSampleError(false);
    let removeListener = () => {};
    let samplingEnabled = false;
    try {
      visualizerPlayer.setAudioSamplingEnabled(true);
      samplingEnabled = true;
      const subscription = visualizerPlayer.addListener(
        "audioSampleUpdate",
        handleSample,
      );
      removeListener = () => subscription.remove();
    } catch (error) {
      console.error("Could not subscribe to music playback samples:", error);
      setSampleError(true);
    }
    const timeout = setTimeout(() => {
      if (visualizerPlayer.playing && !sampleReceivedRef.current) {
        setSampleError(true);
      }
    }, 3500);
    return () => {
      clearTimeout(timeout);
      removeListener();
      if (samplingEnabled) visualizerPlayer.setAudioSamplingEnabled(false);
    };
  }, [handleSample, isPlaying, isVisible, visualizerEnabled, visualizerPlayer]);

  const sampleErrorMessage =
    visualizerError === "permission-denied"
      ? t("music.visualizer-permission-denied")
      : visualizerError === "track-unavailable"
        ? t("music.visualizer-track-required")
        : visualizerError === "sampling-start-failed" || sampleError
          ? t("music.visualizer-unavailable")
          : "";

  if (!visualizerEnabled && !sampleErrorMessage) return null;
  if (!visualizerEnabled) {
    return (
      <ThemedView
        style={{
          width: displaySize,
          alignSelf: "center",
          alignItems: "center",
          gap: 10,
          paddingVertical: 12,
        }}
      >
        <ThemedText
          type={TextType.XSM}
          style={{ width: "100%", textAlign: "center" }}
        >
          {sampleErrorMessage}
        </ThemedText>
        {onRetry ? (
          <CustomButton
            title={t("music.retry")}
            size="small"
            onPress={() => onRetry()}
          />
        ) : null}
      </ThemedView>
    );
  }

  return (
    <ThemedView style={{ width: "100%", gap: 8 }}>
      <ThemedView
        accessibilityLabel={t("music.visualizer")}
        style={{
          width: displaySize,
          height: displaySize,
          alignSelf: "center",
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "center",
          gap: 4,
          paddingHorizontal: styleMode === "circular" ? 0 : 14,
          paddingVertical: styleMode === "circular" ? 4 : 18,
          borderRadius: 20,
          overflow: "hidden",
          backgroundColor: "transparent",
        }}
      >
        {styleMode === "spectrum" &&
          Array.from({ length: activeProfile.bands }, (_, index) => (
            <SpectrumBar
              key={index}
              index={index}
              levels={barLevels}
              color={theme.primary}
            />
          ))}
        {styleMode === "symmetric" && (
          <ThemedView
            style={{
              position: "absolute",
              left: 14,
              right: 14,
              top: 18,
              bottom: 18,
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "center",
              gap: 4,
              backgroundColor: "transparent",
            }}
          >
            {Array.from({ length: activeProfile.bands }, (_, index) => (
              <SymmetricSpectrumBar
                key={index}
                index={index}
                levels={barLevels}
                color={theme.primary}
              />
            ))}
          </ThemedView>
        )}
        {styleMode === "circular" && (
          <View
            style={{
              position: "absolute",
              left: 0,
              right: 0,
              top: 0,
              bottom: 0,
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <CircularSpectrum
              count={activeProfile.bands}
              size={Math.max(132, displaySize * 0.9)}
              levels={barLevels}
              color={theme.primary}
              backgroundColor={theme.secondaryContainer}
              foregroundColor={theme.onSecondaryContainer}
              accessibilityLabel={t("music.visualizer-style-circular")}
            />
          </View>
        )}
        {styleMode === "minimal" &&
          Array.from({ length: WAVEFORM_POINT_COUNT }, (_, index) => (
            <MinimalWaveBar
              key={index}
              index={index}
              levels={waveformLevels}
              color={theme.primary}
            />
          ))}
        {sampleErrorMessage ? (
          <ThemedText
            type={TextType.XSM}
            style={{
              position: "absolute",
              bottom: 1,
              right: 4,
              color: theme.error,
            }}
          >
            {sampleErrorMessage}
          </ThemedText>
        ) : null}
      </ThemedView>
    </ThemedView>
  );
});

export default MusicVisualizerPanel;

function SpectrumBar({
  index,
  levels,
  color,
}: {
  index: number;
  levels: SharedValue<number[]>;
  color: string;
}) {
  const animatedStyle = useAnimatedStyle(() => {
    const level = Math.min(1, Math.max(0.04, levels.value[index] ?? 0.04));
    return {
      transform: [{ scaleY: 0.1 + level * 0.75 }],
    };
  });

  return (
    <Animated.View
      style={[
        {
          flex: 1,
          height: "100%",
          borderRadius: 999,
          backgroundColor: color,
          opacity: 0.92,
          transformOrigin: "bottom",
        },
        animatedStyle,
      ]}
    />
  );
}

function SymmetricSpectrumBar({
  index,
  levels,
  color,
}: {
  index: number;
  levels: SharedValue<number[]>;
  color: string;
}) {
  const animatedStyle = useAnimatedStyle(() => {
    const level = Math.min(1, Math.max(0.04, levels.value[index] ?? 0.04));
    return { transform: [{ scaleY: 0.08 + level * 0.82 }] };
  });

  return (
    <View
      style={{
        flex: 1,
        height: "100%",
        alignItems: "center",
        justifyContent: "center",
        gap: 3,
      }}
    >
      <Animated.View
        style={[
          {
            width: "100%",
            height: "43%",
            borderRadius: 999,
            backgroundColor: color,
            transformOrigin: "bottom",
          },
          animatedStyle,
        ]}
      />
      <Animated.View
        style={[
          {
            width: "100%",
            height: "43%",
            borderRadius: 999,
            backgroundColor: color,
            transformOrigin: "top",
          },
          animatedStyle,
        ]}
      />
    </View>
  );
}

function CircularSpectrum({
  count,
  size,
  levels,
  color,
  backgroundColor,
  foregroundColor,
  accessibilityLabel,
}: {
  count: number;
  size: number;
  levels: SharedValue<number[]>;
  color: string;
  backgroundColor: string;
  foregroundColor: string;
  accessibilityLabel: string;
}) {
  const center = size / 2;
  const radius = size * 0.356;
  const barWidth = size * 0.03;
  const barHeight = size * 0.129;

  return (
    <View
      accessibilityLabel={accessibilityLabel}
      style={{
        width: size,
        height: size,
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      {Array.from({ length: count }, (_, index) => {
        const angle = (index / count) * Math.PI * 2;
        const left = center + Math.cos(angle) * radius - barWidth / 2;
        const top = center + Math.sin(angle) * radius - barHeight / 2;
        return (
          <CircularSpectrumBar
            key={index}
            index={index}
            left={left}
            top={top}
            angle={angle}
            barWidth={barWidth}
            barHeight={barHeight}
            levels={levels}
            color={color}
          />
        );
      })}
      <ThemedView
        style={{
          width: size * 0.47,
          height: size * 0.47,
          alignItems: "center",
          justifyContent: "center",
          borderRadius: size * 0.235,
          borderWidth: size * 0.03,
          borderColor: backgroundColor,
          backgroundColor: color,
        }}
      >
        <ThemedView
          style={{
            width: size * 0.18,
            height: size * 0.18,
            alignItems: "center",
            justifyContent: "center",
            borderRadius: size * 0.09,
            backgroundColor,
          }}
        >
          <Ionicons
            name="musical-note"
            size={size * 0.105}
            color={foregroundColor}
          />
        </ThemedView>
      </ThemedView>
    </View>
  );
}

function CircularSpectrumBar({
  index,
  left,
  top,
  angle,
  barWidth,
  barHeight,
  levels,
  color,
}: {
  index: number;
  left: number;
  top: number;
  angle: number;
  barWidth: number;
  barHeight: number;
  levels: SharedValue<number[]>;
  color: string;
}) {
  const animatedStyle = useAnimatedStyle(() => {
    const level = Math.min(1, Math.max(0.04, levels.value[index] ?? 0.04));
    return {
      transform: [
        { rotate: `${angle + Math.PI / 2}rad` },
        { scaleY: 0.2 + level * 0.8 },
      ],
    };
  });

  return (
    <Animated.View
      style={[
        {
          position: "absolute",
          left,
          top,
          width: barWidth,
          height: barHeight,
          borderRadius: 3,
          backgroundColor: color,
          transformOrigin: "center",
        },
        animatedStyle,
      ]}
    />
  );
}

function MinimalWaveBar({
  index,
  levels,
  color,
}: {
  index: number;
  levels: SharedValue<number[]>;
  color: string;
}) {
  const animatedStyle = useAnimatedStyle(() => {
    const amplitude = Math.min(1, Math.max(0.04, levels.value[index] ?? 0.04));
    return { transform: [{ scaleY: 0.08 + amplitude * 0.92 }] };
  });

  return (
    <Animated.View
      style={[
        {
          flex: 1,
          maxWidth: 3,
          height: 40,
          borderRadius: 2,
          backgroundColor: color,
          transformOrigin: "center",
        },
        animatedStyle,
      ]}
    />
  );
}
