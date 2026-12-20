import {
  analyzeTrackMetadata,
  combineArtistTitle,
  trackNeedsCorrection,
} from "./filenameNormalizer.ts";
import {
  createTaggingRecord,
  findReusableSuggestion,
  updateTaggingRecord,
} from "./musicTaggingStore.ts";
import {
  createInputFingerprint,
  type TaggingSuggestion,
  type TaggingTrackInput,
} from "./musicTaggingTypes.ts";
import { suggestTrackMetadata, type TaggingGenerator } from "./musicTaggingService.ts";
import type { SmartTaggerSettings } from "./smartTaggerSettings.ts";

export type TaggingQueueItem = {
  track: TaggingTrackInput;
  suggestion: TaggingSuggestion | null;
  source: "deterministic" | "ai" | "cache" | null;
  status: "pending" | "processing" | "suggested" | "failed" | "skipped" | "cancelled";
  errorCode: string | null;
  needsReview: boolean;
  recordId: string | null;
};

export type TaggingProgress = {
  total: number;
  processed: number;
  succeeded: number;
  failed: number;
  currentUri: string | null;
};

export type TaggingQueue = {
  run: (
    tracks: TaggingTrackInput[],
    options: {
      settings: SmartTaggerSettings;
      modelId: string | null;
      forceAi?: boolean;
      forceAlongsideCorrected?: boolean;
      knownArtists?: readonly string[];
      verifiedArtists?: ReadonlyMap<string, string>;
      onItem: (item: TaggingQueueItem) => void;
      onProgress: (progress: TaggingProgress) => void;
    },
  ) => Promise<TaggingQueueItem[]>;
  cancel: () => void;
  isRunning: () => boolean;
};

export const createTaggingQueue = (dependencies: {
  generator: TaggingGenerator | null;
}): TaggingQueue => {
  let running = false;
  let cancelled = false;

  const run: TaggingQueue["run"] = async (tracks, options) => {
    if (running) throw new Error("A tagging run is already in progress.");
    running = true;
    cancelled = false;
    const items: TaggingQueueItem[] = [];
    const progress: TaggingProgress = {
      total: tracks.length,
      processed: 0,
      succeeded: 0,
      failed: 0,
      currentUri: null,
    };
    try {
      for (const track of tracks) {
        if (cancelled) {
          items.push({
            track,
            suggestion: null,
            source: null,
            status: "cancelled",
            errorCode: "cancelled",
            needsReview: false,
            recordId: null,
          });
          continue;
        }
        const fingerprint = createInputFingerprint(track, options.modelId);
        const needsCorrection =
          options.forceAi || trackNeedsCorrection(track);

        // Reuse an earlier suggestion for unchanged metadata + same model.
        if (options.settings.skipPreviouslyCorrected && !options.forceAi) {
          const cached = await findReusableSuggestion({
            trackUri: track.uri,
            inputFingerprint: fingerprint,
            modelId: options.modelId,
          }).catch(() => null);
          if (cached?.suggestion) {
            // Normalize legacy cached suggestions defensively: title in
            // canonical `Artist - Song Title` form, artist filled from the
            // filename parse when the cached record omitted it.
            const cleanup = analyzeTrackMetadata(
              track,
              options.knownArtists,
            ).cleanup;
            const cachedArtist = cached.suggestion.artist ?? cleanup.artist;
            const item: TaggingQueueItem = {
              track,
              suggestion: {
                ...cached.suggestion,
                artist: cachedArtist,
                title: combineArtistTitle(
                  cachedArtist,
                  cached.suggestion.title,
                ),
              },
              source: "cache",
              status: "suggested",
              errorCode: null,
              needsReview: false,
              recordId: cached.id,
            };
            items.push(item);
            options.onItem(item);
            progress.processed += 1;
            progress.succeeded += 1;
            options.onProgress({ ...progress });
            continue;
          }
        }

        if (!needsCorrection && !options.forceAlongsideCorrected) {
          const item: TaggingQueueItem = {
            track,
            suggestion: null,
            source: null,
            status: "skipped",
            errorCode: null,
            needsReview: false,
            recordId: null,
          };
          items.push(item);
          options.onItem(item);
          progress.processed += 1;
          options.onProgress({ ...progress });
          continue;
        }

        const record = await createTaggingRecord({
          trackUri: track.uri,
          modelId: options.modelId,
          inputFingerprint: fingerprint,
        }).catch(() => null);
        if (record) {
          await updateTaggingRecord(record.id, {
            status: "processing",
          }).catch(() => undefined);
        }
        progress.currentUri = track.uri;
        options.onProgress({ ...progress });

        const outcome = await suggestTrackMetadata({
          track,
          settings: options.settings,
          generator: dependencies.generator,
          forceAi: options.forceAi,
          knownArtists: options.knownArtists,
          verifiedArtist: options.verifiedArtists?.get(track.uri) ?? null,
        });

        if (outcome.ok) {
          if (record) {
            await updateTaggingRecord(record.id, {
              status: "suggested",
              suggestion: outcome.suggestion,
            }).catch(() => undefined);
          }
          const item: TaggingQueueItem = {
            track,
            suggestion: outcome.suggestion,
            source: outcome.source,
            status: "suggested",
            errorCode: null,
            needsReview: outcome.needsReview,
            recordId: record?.id ?? null,
          };
          items.push(item);
          options.onItem(item);
          progress.succeeded += 1;
        } else {
          const status =
            outcome.errorCode === "cancelled" ? "cancelled" : "failed";
          if (record) {
            await updateTaggingRecord(record.id, {
              status,
              errorCode: outcome.errorCode,
            }).catch(() => undefined);
          }
          const item: TaggingQueueItem = {
            track,
            suggestion: null,
            source: null,
            status,
            errorCode: outcome.errorCode,
            needsReview: false,
            recordId: record?.id ?? null,
          };
          items.push(item);
          options.onItem(item);
          if (status === "failed") progress.failed += 1;
        }
        progress.processed += 1;
        progress.currentUri = null;
        options.onProgress({ ...progress });
      }
    } finally {
      running = false;
      progress.currentUri = null;
      options.onProgress({ ...progress });
    }
    return items;
  };

  return {
    run,
    cancel: () => {
      cancelled = true;
      void dependencies.generator?.stop().catch(() => undefined);
    },
    isRunning: () => running,
  };
};
