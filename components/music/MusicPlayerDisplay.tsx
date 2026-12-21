import MusicVisualizerPanel from "@/components/music/MusicVisualizerPanel";
import MusicTrackArtwork from "@/components/music/MusicTrackArtwork";
import { type VisualizerQualityMode } from "@/components/music/visualizerProcessing";
import type { AudioPlayer } from "expo-audio";
import { useAudioPlayer } from "@/contexts/AudioPlayerContext";
import { memo, useEffect } from "react";

import type { ComponentProps } from "react";

export default memo(function MusicPlayerDisplay({
  displayMode,
  uri,
  artwork,
  artworkPresentation,
  visualizerDisplaySize,
  expanded,
  appActive,
  isPlaying,
  visualizerInViewport,
  visualizerEnabled,
  visualizerPlayer,
  visualizerError,
  visualizerQuality,
  visualizerStyle,
}: {
  displayMode: "artwork" | "visualizer";
  uri: string;
  artwork?: string;
  artworkPresentation: ComponentProps<
    typeof MusicTrackArtwork
  >["presentationStyle"];
  visualizerDisplaySize: number;
  expanded: boolean;
  appActive: boolean;
  isPlaying: boolean;
  visualizerInViewport: boolean;
  visualizerEnabled: boolean;
  visualizerPlayer: AudioPlayer;
  visualizerError: string | null;
  visualizerQuality: VisualizerQualityMode;
  visualizerStyle: ComponentProps<typeof MusicVisualizerPanel>["styleMode"];
}) {
  const { setVisualizerVisible, retryVisualizer } = useAudioPlayer();
  useEffect(() => {
    if (!expanded || displayMode !== "visualizer") return;
    setVisualizerVisible(true);
    return () => setVisualizerVisible(false);
  }, [displayMode, expanded, setVisualizerVisible]);

  // Keep the display space occupied while visualizer sampling starts or is idle.
  const showArtwork = displayMode === "artwork" ||
    (!visualizerEnabled && !visualizerError);
  return showArtwork ? (
    <MusicTrackArtwork
      uri={uri}
      artwork={artwork}
      size={visualizerDisplaySize}
      borderRadius={20}
      active={isPlaying}
      motionActive={
        expanded && appActive && isPlaying && displayMode === "artwork"
      }
      presentationStyle={artworkPresentation}
    />
  ) : (
    <MusicVisualizerPanel
      active={expanded && visualizerInViewport}
      isPlaying={isPlaying}
      visualizerEnabled={visualizerEnabled}
      visualizerPlayer={visualizerPlayer}
      visualizerError={visualizerError}
      qualityMode={visualizerQuality}
      displaySize={visualizerDisplaySize}
      styleMode={visualizerStyle}
      onRetry={() => void retryVisualizer()}
    />
  );
});
