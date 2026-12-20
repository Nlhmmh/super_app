import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useAIAssistant } from "@/contexts/AIAssistantContext";
import { useAudioPlayer, type AudioTrack } from "@/contexts/AudioPlayerContext";
import { isInstalledModel } from "@/services/ai-assistant/models/autoLoad";
import {
  deleteMetadataOverride,
  listMetadataOverrides,
  saveMetadataOverride,
} from "@/services/music/ai-tagging/metadataOverrideStore";
import { createTaggingQueue, type TaggingProgress } from "@/services/music/ai-tagging/musicTaggingQueue";
import {
  recoverInterruptedTaggingRecords,
  updateTaggingRecord,
} from "@/services/music/ai-tagging/musicTaggingStore";
import {
  loadSmartTaggerSettings,
  saveSmartTaggerSettings,
} from "@/services/music/ai-tagging/smartTaggerSettingsStore";
import {
  cleanMetadataValue,
  createInputFingerprint,
  type MetadataSource,
  type TaggingSuggestion,
} from "@/services/music/ai-tagging/musicTaggingTypes";
import type { SmartTaggerSettings } from "@/services/music/ai-tagging/smartTaggerSettings";
import type { AiModelRecord } from "@/utils/ai-assistant/types";
import { combineArtistTitle } from "@/services/music/ai-tagging/filenameNormalizer";
import { lookupMusicArtist } from "@/services/music/artist/artistLookup";
import { isUnknownArtist } from "@/utils/musicMetadata";

export type TaggingReviewItem = {
  key: string;
  track: AudioTrack;
  status: "pending" | "processing" | "suggested" | "failed" | "skipped" | "cancelled" | "rejected" | "applied";
  suggestion: TaggingSuggestion | null;
  source: "deterministic" | "ai" | "cache" | "manual" | null;
  errorCode: string | null;
  needsReview: boolean;
  recordId: string | null;
  draftTitle: string;
  draftArtist: string;
  draftAlbum: string;
  selected: boolean;
};

export type TaggingRunError = "no-model" | "model-busy" | "disabled" | null;

/** Yield to the UI so loading/progress states paint before heavy native work. */
const yieldToUi = () =>
  new Promise<void>((resolve) => {
    setTimeout(resolve, 30);
  });

const fieldsFromTrack = (track: AudioTrack) => ({
  // Title draft carries the artist: canonical `Artist - Song Title`.
  title:
    combineArtistTitle(track.artist, track.title) ??
    cleanMetadataValue(track.title) ??
    "",
  artist: cleanMetadataValue(track.artist) ?? "",
  album: cleanMetadataValue(track.album) ?? "",
});

export const toReviewItem = (
  track: AudioTrack,
  partial: Partial<TaggingReviewItem> = {},
): TaggingReviewItem => {
  const suggestion = partial.suggestion ?? null;
  const draft = fieldsFromTrack(track);
  return {
    key: track.uri,
    track,
    status: partial.status ?? "pending",
    suggestion,
    source: partial.source ?? null,
    errorCode: partial.errorCode ?? null,
    needsReview: partial.needsReview ?? false,
    recordId: partial.recordId ?? null,
    draftTitle:
      combineArtistTitle(
        suggestion?.artist ?? draft.artist,
        suggestion?.title ?? draft.title,
      ) ??
      suggestion?.title ??
      draft.title,
    draftArtist: suggestion?.artist ?? draft.artist,
    draftAlbum: suggestion?.album ?? draft.album,
    selected: partial.selected ?? true,
  };
};

export function useMusicTagging() {
  const assistant = useAIAssistant();
  const { updateTrackMetadata } = useAudioPlayer();
  const [settings, setSettings] = useState<SmartTaggerSettings | null>(null);
  const [items, setItems] = useState<TaggingReviewItem[]>([]);
  const [progress, setProgress] = useState<TaggingProgress | null>(null);
  const [running, setRunning] = useState(false);
  const [verifying, setVerifying] = useState<{ done: number; total: number } | null>(
    null,
  );
  const [runError, setRunError] = useState<TaggingRunError>(null);
  const [libraryTracks, setLibraryTracksState] = useState<AudioTrack[]>([]);
  const [favoriteUris, setFavoriteUrisState] = useState<readonly string[]>([]);
  const [modelsLoaded, setModelsLoaded] = useState(false);
  const [loadingModel, setLoadingModel] = useState(false);
  const [freshModels, setFreshModels] = useState<AiModelRecord[]>([]);
  const queueRef = useRef<ReturnType<typeof createTaggingQueue> | null>(null);
  const settingsRef = useRef<SmartTaggerSettings | null>(null);
  const runIdRef = useRef(0);
  const cancelRequestedRef = useRef(false);
  const runningRef = useRef(false);

  const refreshAssistantModels = assistant.refreshModels;
  const refreshTaggerModels = useCallback(async () => {
    try {
      // Read fresh from the manager and keep our own copy: the assistant
      // context list can lag behind on first open.
      const list = await assistant.modelManager.list();
      setFreshModels(list);
      void refreshAssistantModels().catch(() => undefined);
    } catch {
      // Model list refresh is best-effort; state below reflects the result.
      void refreshAssistantModels().catch(() => undefined);
    } finally {
      setModelsLoaded(true);
    }
  }, [assistant.modelManager, refreshAssistantModels]);

  useEffect(() => {
    // The assistant model list normally loads on first entering AI
    // Assistant; load it here so Smart Tagger can see installed models.
    void refreshTaggerModels();
  }, [refreshTaggerModels]);

  useEffect(() => {
    let active = true;
    void loadSmartTaggerSettings().then((loaded) => {
      settingsRef.current = loaded;
      if (active) setSettings(loaded);
    });
    void recoverInterruptedTaggingRecords().catch((error: unknown) => {
      console.error("Could not recover tagging records:", error);
    });
    return () => {
      active = false;
    };
  }, []);

  const updateSettings = useCallback(
    async (patch: Partial<SmartTaggerSettings>) => {
      const current = settingsRef.current ?? (await loadSmartTaggerSettings());
      const next = await saveSmartTaggerSettings({ ...current, ...patch });
      settingsRef.current = next;
      setSettings(next);
      return next;
    },
    [],
  );

  const setFavoriteUris = useCallback((uris: readonly string[]) => {
    setFavoriteUrisState((previous) =>
      previous.length === uris.length &&
      previous.every((uri, index) => uri === uris[index])
        ? previous
        : uris,
    );
  }, []);

  const setLibraryTracks = useCallback((tracks: AudioTrack[]) => {
    setLibraryTracksState((previous) => {
      if (
        previous.length === tracks.length &&
        previous.every((track, index) => track.uri === tracks[index]?.uri)
      ) {
        return tracks;
      }
      return tracks;
    });
  }, []);

  const knownArtists = useMemo(() => {
    const seen = new Set<string>();
    const artists: string[] = [];
    for (const track of libraryTracks) {
      const artist = cleanMetadataValue(track.artist);
      if (!artist || isUnknownArtist(artist)) continue;
      const key = artist.toLocaleLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      artists.push(artist);
      if (artists.length >= 24) break;
    }
    return artists;
  }, [libraryTracks]);

  const resolveModel = useCallback(async () => {
    // Read the model list fresh from the manager: `assistant.models` in this
    // closure can be the pre-refresh (empty) snapshot on first open.
    const refreshed = await assistant.modelManager
      .list()
      .catch(() => assistant.models);
    setModelsLoaded(true);
    setFreshModels(refreshed);
    void refreshAssistantModels().catch(() => undefined);
    const models = refreshed.filter(isInstalledModel);
    const preferredId = settingsRef.current?.modelId;
    const model =
      models.find((item) => item.id === preferredId) ??
      (assistant.activeModel && isInstalledModel(assistant.activeModel)
        ? assistant.activeModel
        : undefined) ??
      models[0];
    return model ?? null;
  }, [assistant, refreshAssistantModels]);

  const ensureModelLoaded = useCallback(async (): Promise<string | null> => {
    // Let the loading state paint before native model initialization, which
    // can briefly block the JS thread on lower-end devices.
    setLoadingModel(true);
    await yieldToUi();
    try {
      const model = await resolveModel();
      if (!model) {
        setRunError("no-model");
        return null;
      }
      if (assistant.activeModel?.id !== model.id) {
        try {
          await assistant.loadModel(model);
        } catch (error) {
          setRunError("model-busy");
          throw error;
        }
      }
      setRunError(null);
      return model.id;
    } finally {
      setLoadingModel(false);
    }
  }, [assistant, resolveModel]);

  const applyItem = useCallback(
    async (item: TaggingReviewItem): Promise<boolean> => {
      const modelId = settingsRef.current?.modelId ?? assistant.activeModel?.id ?? null;
      const fields = {
        title: cleanMetadataValue(item.draftTitle),
        artist: cleanMetadataValue(item.draftArtist),
        album: cleanMetadataValue(item.draftAlbum),
      };
      const source: MetadataSource =
        item.source === "ai" || item.source === "cache"
          ? "ai-suggestion"
          : item.source === "deterministic"
            ? "filename"
            : "manual";
      try {
        await saveMetadataOverride({
          track: item.track,
          fields,
          source,
          modelId,
          inputFingerprint: createInputFingerprint(item.track, modelId),
        });
        updateTrackMetadata(item.track.uri, fields);
        if (item.recordId) {
          await updateTaggingRecord(item.recordId, { status: "applied" }).catch(
            () => undefined,
          );
        }
        setItems((current) =>
          current.map((entry) =>
            entry.key === item.key ? { ...entry, status: "applied" } : entry,
          ),
        );
        return true;
      } catch (error) {
        console.error("Could not save metadata override:", error);
        return false;
      }
    },
    [assistant.activeModel?.id, updateTrackMetadata],
  );

  const runForTracks = useCallback(
    async (
      tracks: AudioTrack[],
      options: { forceAi?: boolean } = {},
    ): Promise<TaggingReviewItem[]> => {
      const currentSettings =
        settingsRef.current ?? (await loadSmartTaggerSettings());
      settingsRef.current = currentSettings;
      setSettings(currentSettings);
      if (!currentSettings.enabled) {
        setRunError("disabled");
        return [];
      }
      if (runningRef.current) return [];
      runningRef.current = true;
      const runId = ++runIdRef.current;
      cancelRequestedRef.current = false;
      setRunError(null);
      setItems(tracks.map((track) => toReviewItem(track)));
      setProgress({
        total: tracks.length,
        processed: 0,
        succeeded: 0,
        failed: 0,
        currentUri: null,
      });
      // Mark running and let the sheet paint its loading feedback before any
      // model-list or native model work starts, so opening feels instant.
      setRunning(true);
      await yieldToUi();
      if (cancelRequestedRef.current || runIdRef.current !== runId) {
        runningRef.current = false;
        setRunning(false);
        setProgress(null);
        return [];
      }

      let modelId: string | null =
        assistant.activeModel?.id ?? currentSettings.modelId;
      if (tracks.length > 0) {
        try {
          // AI-first: load the model for every run so the first suggestion
          // is model-generated. A null result (no installed model) does not
          // abort — the service falls back to deterministic cleanup.
          modelId = await ensureModelLoaded();
        } catch {
          // Busy (e.g. chat generating): surface it and stop this run.
          runningRef.current = false;
          setProgress(null);
          setRunning(false);
          return [];
        }
        if (cancelRequestedRef.current) {
          runningRef.current = false;
          setProgress(null);
          setRunning(false);
          return [];
        }
      }

      // Optional external verification (existing lookup service, cached and
      // rate-limited there); offline tagging works without it. Progress is
      // reported per lookup and cancellation is honored between lookups so
      // large batches never look frozen.
      const verifiedArtists = new Map<string, string>();
      if (currentSettings.externalVerification) {
        const toVerify = tracks.filter(
          (track) => isUnknownArtist(track.artist),
        );
        setVerifying({ done: 0, total: toVerify.length });
        let verifyIndex = 0;
        for (const track of toVerify) {
          if (cancelRequestedRef.current) break;
          try {
            const result = await lookupMusicArtist(track);
            if (result.artist) verifiedArtists.set(track.uri, result.artist);
          } catch {
            // Verification is best-effort; AI tagging continues offline.
          }
          verifyIndex += 1;
          setVerifying({ done: verifyIndex, total: toVerify.length });
          await yieldToUi();
        }
        setVerifying(null);
        if (cancelRequestedRef.current) {
          runningRef.current = false;
          setProgress(null);
          setRunning(false);
          return [];
        }
      }

      const queue = createTaggingQueue({
        generator: {
          generate: (messages) => assistant.generateTaggingText(messages),
          stop: () => assistant.stopTaggingGeneration(),
        },
      });
      queueRef.current = queue;
      setRunning(true);
      try {
        const results = await queue.run(tracks, {
          settings: currentSettings,
          modelId,
          forceAi: options.forceAi,
          knownArtists,
          verifiedArtists,
          onItem: (item) => {
            if (runIdRef.current !== runId) return;
            setItems((current) => {
              const next = current.map((entry) =>
                entry.key === item.track.uri
                  ? {
                      ...toReviewItem(item.track as AudioTrack, {
                        status: item.status,
                        suggestion: item.suggestion,
                        source: item.source,
                        errorCode: item.errorCode,
                        needsReview: item.needsReview,
                        recordId: item.recordId,
                      }),
                      draftTitle: entry.draftTitle === fieldsFromTrack(entry.track).title && item.suggestion?.title ? combineArtistTitle(item.suggestion.artist ?? entry.draftArtist, item.suggestion.title) ?? item.suggestion.title : entry.draftTitle,
                      draftArtist: entry.draftArtist === fieldsFromTrack(entry.track).artist && item.suggestion?.artist ? item.suggestion.artist : entry.draftArtist,
                      draftAlbum: entry.draftAlbum === fieldsFromTrack(entry.track).album && item.suggestion?.album ? item.suggestion.album : entry.draftAlbum,
                      selected: entry.selected,
                    }
                  : entry,
              );
              return next;
            });
          },
          onProgress: (next) => {
            if (runIdRef.current === runId) setProgress(next);
          },
        });
        const reviewItems = tracks.map((track) => {
          const result = results.find((item) => item.track.uri === track.uri);
          return toReviewItem(track, {
            status: result?.status ?? "skipped",
            suggestion: result?.suggestion ?? null,
            source: result?.source ?? null,
            errorCode: result?.errorCode ?? null,
            needsReview: result?.needsReview ?? false,
            recordId: result?.recordId ?? null,
          });
        });
        if (runIdRef.current === runId) {
          const freshByKey = new Map(
            reviewItems.map((item) => [item.key, item]),
          );
          setItems((current) =>
            current.map((entry) => {
              const fresh = freshByKey.get(entry.key);
              if (!fresh) return entry;
              // Preserve any edits made while later tracks were processing.
              // A field counts as untouched when it still equals either the
              // original baseline or the fresh suggestion (the combined
              // `Artist - Song Title` draft set during processing must not
              // be mistaken for a user edit and rolled back).
              const baseline = fieldsFromTrack(entry.track);
              const untouched =
                (entry.draftTitle === baseline.title ||
                  entry.draftTitle === fresh.draftTitle) &&
                (entry.draftArtist === baseline.artist ||
                  entry.draftArtist === fresh.draftArtist) &&
                (entry.draftAlbum === baseline.album ||
                  entry.draftAlbum === fresh.draftAlbum);
              return untouched ? fresh : { ...fresh, draftTitle: entry.draftTitle, draftArtist: entry.draftArtist, draftAlbum: entry.draftAlbum };
            }),
          );
        }
        // Auto-apply only when the user explicitly disabled approval, and
        // only confident suggestions.
        if (
          currentSettings.automaticallyApply &&
          !currentSettings.requireApproval &&
          runIdRef.current === runId
        ) {
          for (const item of reviewItems) {
            if (item.status === "suggested" && !item.needsReview) {
              await applyItem(item);
            }
          }
        }
        return reviewItems;
      } finally {
        if (runIdRef.current === runId) {
          runningRef.current = false;
          setVerifying(null);
          setRunning(false);
          queueRef.current = null;
        }
      }
    },
    [applyItem, assistant, ensureModelLoaded, knownArtists],
  );

  const cancelRun = useCallback(() => {
    // Covers both phases: before the queue exists (model still loading) the
    // flag stops the run after the load; during generation it stops the queue.
    cancelRequestedRef.current = true;
    queueRef.current?.cancel();
  }, []);

  const regenerateItem = useCallback(
    async (item: TaggingReviewItem) => {
      const previousItems = items;
      const results = await runForTracks([item.track], { forceAi: true });
      const regenerated = results[0] ?? null;
      if (regenerated && previousItems.length > 1) {
        setItems(
          previousItems.map((entry) =>
            entry.key === regenerated.key ? regenerated : entry,
          ),
        );
      }
      return regenerated;
    },
    [items, runForTracks],
  );

  const rejectItem = useCallback(async (item: TaggingReviewItem) => {
    if (item.recordId) {
      await updateTaggingRecord(item.recordId, { status: "rejected" }).catch(
        () => undefined,
      );
    }
    setItems((current) =>
      current.map((entry) =>
        entry.key === item.key ? { ...entry, status: "rejected" } : entry,
      ),
    );
  }, []);

  const restoreTrack = useCallback(
    async (track: AudioTrack) => {
      const overrides = await listMetadataOverrides();
      const override = overrides.get(track.uri);
      await deleteMetadataOverride(track.uri);
      updateTrackMetadata(track.uri, {
        title: override ? override.originalTitle : track.title ?? null,
        artist: override ? override.originalArtist : null,
        album: override ? override.originalAlbum : null,
        metadataOverridden: false,
      });
      setItems((current) =>
        current.filter((entry) => entry.key !== track.uri),
      );
    },
    [updateTrackMetadata],
  );

  const updateDraft = useCallback(
    (key: string, patch: Partial<Pick<TaggingReviewItem, "draftTitle" | "draftArtist" | "draftAlbum" | "selected">>) => {
      setItems((current) =>
        current.map((entry) =>
          entry.key === key ? { ...entry, ...patch } : entry,
        ),
      );
    },
    [],
  );

  const setReviewItems = useCallback((next: TaggingReviewItem[]) => {
    setItems(next);
  }, []);

  const installedModels = (
    freshModels.length > 0 ? freshModels : assistant.models
  ).filter(isInstalledModel);
  const taggerModel =
    installedModels.find((model) => model.id === settings?.modelId) ??
    (assistant.activeModel && isInstalledModel(assistant.activeModel)
      ? assistant.activeModel
      : undefined) ??
    installedModels[0];
  const modelState: "checking" | "none" | "loading" | "ready" = loadingModel
    ? "loading"
    : !modelsLoaded
      ? "checking"
      : taggerModel
        ? "ready"
        : "none";

  return {
    modelsLoaded,
    loadingModel,
    modelState,
    taggerModelName: taggerModel?.name ?? null,
    settings,
    items,
    progress,
    running,
    verifying,
    runError,
    libraryTracks,
    setLibraryTracks,
    favoriteUris,
    setFavoriteUris,
    knownArtists,
    updateSettings,
    runForTracks,
    cancelRun,
    applyItem,
    rejectItem,
    regenerateItem,
    restoreTrack,
    updateDraft,
    setReviewItems,
    ensureModelLoaded,
    status: assistant.status,
    models: assistant.models,
    activeModel: assistant.activeModel,
    refreshModels: refreshTaggerModels,
  };
}

export type MusicTaggingController = ReturnType<typeof useMusicTagging>;
