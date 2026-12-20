import SmartTaggerSheet, {
  type SmartTaggerMode,
} from "@/components/music/ai-tagging/SmartTaggerSheet";
import { toReviewItem, useMusicTagging } from "@/hooks/music/useMusicTagging";
import { useMetadataOverrides } from "@/hooks/music/useMetadataOverrides";
import type { AudioTrack } from "@/contexts/AudioPlayerContext";
import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type PropsWithChildren,
} from "react";

type MusicTaggingContextValue = {
  fixTrackWithAi: (track: AudioTrack) => void;
  editTrackMetadata: (track: AudioTrack) => void;
  openOrganize: () => void;
  registerLibraryTracks: (
    tracks: AudioTrack[],
    favoriteUris?: readonly string[],
  ) => void;
  hasMetadataOverride: (uri: string) => boolean;
  restoreTrackMetadata: (track: AudioTrack) => void;
  closeSheet: () => void;
};

const MusicTaggingContext = createContext<MusicTaggingContextValue | null>(null);

export function MusicTaggingProvider({ children }: PropsWithChildren) {
  const controller = useMusicTagging();
  const { hasOverride } = useMetadataOverrides();
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<SmartTaggerMode>("ai");

  const closeSheet = useCallback(() => {
    setOpen(false);
    // With background processing off, closing the sheet cancels the run.
    // With it on, the foreground queue continues and suggestions persist;
    // expensive inference is still never resumed after an app restart.
    if (controller.running && controller.settings && !controller.settings.processInBackground) {
      controller.cancelRun();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [controller.running, controller.settings, controller.cancelRun]);

  const fixTrackWithAi = useCallback(
    (track: AudioTrack) => {
      setMode("ai");
      setOpen(true);
      // First suggestion is AI-generated (with online artist verification
      // when enabled), same quality as Regenerate — never the shortcut.
      void controller.runForTracks([track], { forceAi: true });
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [controller.runForTracks],
  );

  const editTrackMetadata = useCallback(
    (track: AudioTrack) => {
      setMode("edit");
      controller.setReviewItems([
        toReviewItem(track, { status: "suggested", source: "manual" }),
      ]);
      setOpen(true);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [controller.setReviewItems],
  );

  const openOrganize = useCallback(() => {
    setMode("organize");
    controller.setReviewItems([]);
    setOpen(true);
  }, [controller]);

  const registerLibraryTracks = useCallback(
    (tracks: AudioTrack[], favoriteUris?: readonly string[]) => {
      controller.setLibraryTracks(tracks);
      if (favoriteUris) controller.setFavoriteUris(favoriteUris);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [controller.setLibraryTracks],
  );

  const restoreTrackMetadata = useCallback(
    (track: AudioTrack) => {
      void controller.restoreTrack(track);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [controller.restoreTrack],
  );

  const value = useMemo<MusicTaggingContextValue>(
    () => ({
      fixTrackWithAi,
      editTrackMetadata,
      openOrganize,
      registerLibraryTracks,
      hasMetadataOverride: hasOverride,
      restoreTrackMetadata,
      closeSheet,
    }),
    [
      closeSheet,
      editTrackMetadata,
      fixTrackWithAi,
      hasOverride,
      openOrganize,
      registerLibraryTracks,
      restoreTrackMetadata,
    ],
  );

  return (
    <MusicTaggingContext.Provider value={value}>
      {children}
      <SmartTaggerSheet
        open={open}
        mode={mode}
        controller={controller}
        hasOverride={hasOverride}
        onClose={closeSheet}
      />
    </MusicTaggingContext.Provider>
  );
}

export function useMusicTaggingContext() {
  const context = useContext(MusicTaggingContext);
  if (!context) {
    throw new Error(
      "useMusicTaggingContext must be used within MusicTaggingProvider",
    );
  }
  return context;
}

export function useMusicTaggingContextOptional() {
  return useContext(MusicTaggingContext);
}
