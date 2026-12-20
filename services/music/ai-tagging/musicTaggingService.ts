import type { AiMessage } from "@/utils/ai-assistant/types";
import {
  analyzeTrackMetadata,
  combineArtistTitle,
  deterministicSuggestion,
  getReliableExistingMetadata,
} from "./filenameNormalizer.ts";
import { buildTaggingMessages } from "./musicTaggingPrompt.ts";
import {
  cleanMetadataValue,
  type TaggingSuggestion,
  type TaggingTrackInput,
} from "./musicTaggingTypes.ts";
import {
  applySuggestionPolicy,
  parseTaggingOutput,
  TaggingParseError,
} from "./musicTaggingValidator.ts";
import type { SmartTaggerSettings } from "./smartTaggerSettings.ts";

export type TaggingGenerator = {
  generate(
    messages: readonly AiMessage[],
  ): Promise<{ text: string; status: "complete" | "incomplete" | "cancelled" }>;
  stop(): Promise<void>;
};

export type TaggingOutcome =
  | {
      ok: true;
      suggestion: TaggingSuggestion;
      source: "deterministic" | "ai";
      needsReview: boolean;
    }
  | { ok: false; errorCode: string; message: string };

const MAX_ATTEMPTS = 2;
export const TAGGING_TIMEOUT_MS = 120_000;

export const suggestTrackMetadata = async (input: {
  track: TaggingTrackInput;
  settings: SmartTaggerSettings;
  generator: TaggingGenerator | null;
  verifiedArtist?: string | null;
  knownArtists?: readonly string[];
  forceAi?: boolean;
}): Promise<TaggingOutcome> => {
  const { track, settings } = input;
  const analysis = analyzeTrackMetadata(track, input.knownArtists);
  const existing = {
    title: cleanMetadataValue(track.title),
    artist: cleanMetadataValue(track.artist),
    album: cleanMetadataValue(track.album),
  };
  const reliable = getReliableExistingMetadata(track, analysis.cleanup);

  // Deterministic cleanup is the fallback, not the first answer: when a
  // model is available the AI suggestion is shown first (same quality as
  // Regenerate), and cleanup only fills in if generation fails or no model
  // is installed.
  const deterministicRaw = deterministicSuggestion(track, input.knownArtists);
  let deterministicOutcome: TaggingOutcome | null = null;
  if (deterministicRaw) {
    const policySuggestion = applySuggestionPolicy(deterministicRaw, existing, {
      correctTitles: settings.correctTitles,
      predictArtists: settings.predictArtists,
      predictAlbums: settings.predictAlbums,
      preserveReliableMetadata: settings.preserveReliableMetadata && !input.forceAi,
      reliable,
    });
    const suggestion: TaggingSuggestion = {
      ...policySuggestion,
      title: settings.correctTitles
        ? combineArtistTitle(policySuggestion.artist, policySuggestion.title)
        : policySuggestion.title,
    };
    deterministicOutcome = {
      ok: true,
      suggestion,
      source: "deterministic",
      needsReview:
        suggestion.artist === null ||
        suggestion.confidence.artist === "low" ||
        suggestion.confidence.title === "low",
    };
  }

  if (!settings.enabled) {
    return { ok: false, errorCode: "disabled", message: "AI Smart Tagger is disabled" };
  }
  if (!input.generator) {
    return (
      deterministicOutcome ?? {
        ok: false,
        errorCode: "no-model",
        message: "No installed model is available",
      }
    );
  }

  // Batch runs (not forced) shortcut reliable cleanup instead of invoking
  // the model per track; single-track Fix/Regenerate pass forceAi and always
  // get the AI suggestion first.
  if (!input.forceAi && analysis.cleanup.reliable && deterministicOutcome) {
    return deterministicOutcome;
  }

  const messages = buildTaggingMessages(track, {
    verifiedArtist: settings.externalVerification
      ? (input.verifiedArtist ?? null)
      : null,
    knownArtists: input.knownArtists,
    preserveOriginalLanguage: settings.preserveOriginalLanguage,
    filenameCandidate: {
      title: analysis.cleanup.title,
      artist: analysis.cleanup.artist,
    },
  });

  let lastError: TaggingParseError | null = null;
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt += 1) {
    const startedAt = Date.now();
    let timedOut = false;
    const timeout = setTimeout(() => {
      timedOut = true;
      void input.generator?.stop().catch(() => undefined);
    }, TAGGING_TIMEOUT_MS);
    let result: Awaited<ReturnType<TaggingGenerator["generate"]>>;
    try {
      result = await input.generator.generate(messages);
    } catch (error) {
      clearTimeout(timeout);
      const message = error instanceof Error ? error.message : "Generation failed";
      const busy = /wait for the current|already in progress|being loaded/i.test(message);
      if (busy) {
        return { ok: false, errorCode: "model-busy", message };
      }
      return (
        deterministicOutcome ?? {
          ok: false,
          errorCode: "generation-failed",
          message,
        }
      );
    }
    clearTimeout(timeout);
    if (timedOut || Date.now() - startedAt > TAGGING_TIMEOUT_MS) {
      return (
        deterministicOutcome ?? {
          ok: false,
          errorCode: "timeout",
          message: "Timed out",
        }
      );
    }
    if (result.status === "cancelled") {
      return { ok: false, errorCode: "cancelled", message: "Cancelled" };
    }
    try {
      const parsed = parseTaggingOutput(result.text);
      const policySuggestion = applySuggestionPolicy(parsed, existing, {
        correctTitles: settings.correctTitles,
        predictArtists: settings.predictArtists,
        predictAlbums: settings.predictAlbums,
        preserveReliableMetadata: settings.preserveReliableMetadata,
        reliable,
      });
      // Small models often copy the raw filename-derived title back, or omit
      // an artist the filename clearly contains. Never present the raw
      // filename as a "suggestion": fall back to the cleaned parse per field.
      const artist =
        settings.predictArtists &&
        policySuggestion.artist === null &&
        analysis.cleanup.artist
          ? analysis.cleanup.artist
          : policySuggestion.artist;
      const cleanedTitle =
        settings.correctTitles &&
        policySuggestion.title !== null &&
        existing.title !== null &&
        policySuggestion.title === existing.title &&
        analysis.cleanup.title &&
        analysis.cleanup.title !== existing.title
          ? analysis.cleanup.title
          : policySuggestion.title;
      const suggestion: TaggingSuggestion = {
        ...policySuggestion,
        // Title contains the artist: canonical `Artist - Song Title`.
        title: settings.correctTitles
          ? combineArtistTitle(artist, cleanedTitle)
          : cleanedTitle,
        artist,
      };
      const confidences = [
        suggestion.confidence.title,
        suggestion.confidence.artist,
        suggestion.confidence.album,
      ];
      return {
        ok: true,
        suggestion,
        source: "ai",
        needsReview: confidences.some(
          (level) => level === "low" || level === "unknown",
        ),
      };
    } catch (error) {
      if (error instanceof TaggingParseError) {
        lastError = error;
        continue;
      }
      throw error;
    }
  }
  return (
    deterministicOutcome ?? {
      ok: false,
      errorCode: lastError?.code ?? "invalid-json",
      message: lastError?.message ?? "Invalid model response",
    }
  );
};
