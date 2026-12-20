export type SmartTaggerSettings = {
  enabled: boolean;
  modelId: string | null;
  automaticSuggestions: boolean;
  automaticallyApply: boolean;
  correctTitles: boolean;
  predictArtists: boolean;
  predictAlbums: boolean;
  preserveOriginalLanguage: boolean;
  preserveReliableMetadata: boolean;
  skipPreviouslyCorrected: boolean;
  externalVerification: boolean;
  requireApproval: boolean;
  processInBackground: boolean;
};

export const DEFAULT_SMART_TAGGER_SETTINGS: SmartTaggerSettings = {
  enabled: true,
  modelId: null,
  automaticSuggestions: false,
  automaticallyApply: false,
  correctTitles: true,
  predictArtists: true,
  predictAlbums: false,
  preserveOriginalLanguage: true,
  preserveReliableMetadata: true,
  skipPreviouslyCorrected: true,
  // Online-first: verify unknown artists through the existing lookup service
  // before AI generation (best-effort; tagging still works fully offline).
  externalVerification: true,
  requireApproval: true,
  processInBackground: false,
};

const BOOLEAN_KEYS = [
  "enabled",
  "automaticSuggestions",
  "automaticallyApply",
  "correctTitles",
  "predictArtists",
  "predictAlbums",
  "preserveOriginalLanguage",
  "preserveReliableMetadata",
  "skipPreviouslyCorrected",
  "externalVerification",
  "requireApproval",
  "processInBackground",
] as const;

export const sanitizeSmartTaggerSettings = (
  value: unknown,
): SmartTaggerSettings => {
  const result = { ...DEFAULT_SMART_TAGGER_SETTINGS };
  if (typeof value !== "object" || value === null) return result;
  const record = value as Record<string, unknown>;
  for (const key of BOOLEAN_KEYS) {
    if (typeof record[key] === "boolean") result[key] = record[key];
  }
  if (typeof record.modelId === "string" && record.modelId.trim()) {
    result.modelId = record.modelId.trim();
  } else if (record.modelId === null) {
    result.modelId = null;
  }
  // Approval is the safety default: auto-apply only takes effect when the
  // user explicitly also turned approval off (enforced at apply time too).
  return result;
};
