import { SUPPORTED_CURRENCY_CODES } from "./currencyCodes.ts";
import type {
  ConversionHistoryEntry,
  CurrencyPreferences,
  CustomExchangeRate,
  FavoriteCurrencyPair,
  RateMode,
} from "./types";

const MAX_TARGETS = 8;
const MAX_RECENT = 12;
const MAX_CUSTOM_RATES = 50;
const MAX_CONVERSIONS = 100;
const RATE_MODES: RateMode[] = [
  "reference",
  "official",
  "buy",
  "sell",
  "market",
];

export function createDefaultCurrencyPreferences(): CurrencyPreferences {
  return {
    version: 1,
    baseCode: "USD",
    targetCodes: ["MMK", "JPY", "NZD", "SGD", "THB"],
    favoriteCodes: ["USD", "MMK", "NZD"],
    recentCodes: [],
    favoritePairs: [],
    customRates: [],
    conversions: [],
    rateMode: "reference",
    showMultiCurrency: true,
  };
}

export function migrateLegacyDefaultCurrencyPreferences(
  preferences: CurrencyPreferences,
): CurrencyPreferences {
  const isLegacyDefault =
    preferences.baseCode === "USD" &&
    preferences.targetCodes.length === 3 &&
    preferences.targetCodes[0] === "MMK" &&
    preferences.targetCodes[1] === "NZD" &&
    preferences.targetCodes[2] === "EUR";
  const isPreviousDefault =
    preferences.baseCode === "MMK" &&
    preferences.targetCodes.length === 4 &&
    preferences.targetCodes[0] === "USD" &&
    preferences.targetCodes[1] === "JPY" &&
    preferences.targetCodes[2] === "NZD" &&
    preferences.targetCodes[3] === "SGD";
  const isPreviousThbDefault =
    preferences.baseCode === "MMK" &&
    preferences.targetCodes.length === 5 &&
    preferences.targetCodes[0] === "USD" &&
    preferences.targetCodes[1] === "JPY" &&
    preferences.targetCodes[2] === "NZD" &&
    preferences.targetCodes[3] === "SGD" &&
    preferences.targetCodes[4] === "THB";

  return isLegacyDefault || isPreviousDefault || isPreviousThbDefault
    ? {
        ...preferences,
        baseCode: "USD",
        targetCodes: ["MMK", "JPY", "NZD", "SGD", "THB"],
      }
    : preferences;
}

export function isSupportedCurrencyCode(value: unknown): value is string {
  return typeof value === "string" && SUPPORTED_CURRENCY_CODES.has(value);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

function cleanCodes(value: unknown, maximum: number): string[] {
  if (!Array.isArray(value)) return [];
  return [...new Set(value.filter(isSupportedCurrencyCode))].slice(0, maximum);
}

function isRateString(value: unknown, allowZero = false): value is string {
  if (typeof value !== "string" || !/^(?:\d+\.?\d*|\.\d+)$/.test(value)) {
    return false;
  }
  const parsed = Number(value);
  return Number.isFinite(parsed) && (allowZero ? parsed >= 0 : parsed > 0);
}

function cleanCustomRate(value: unknown): CustomExchangeRate | null {
  if (!isRecord(value)) return null;
  const kind = value.kind;
  if (
    typeof value.id !== "string" ||
    !isSupportedCurrencyCode(value.fromCode) ||
    !isSupportedCurrencyCode(value.toCode) ||
    value.fromCode === value.toCode ||
    (kind !== "official" && kind !== "buy" && kind !== "sell" && kind !== "market") ||
    !isRateString(value.value) ||
    typeof value.source !== "string" ||
    value.source.length > 100 ||
    typeof value.updatedAt !== "number" ||
    !Number.isFinite(value.updatedAt)
  ) {
    return null;
  }
  return {
    id: value.id,
    fromCode: value.fromCode,
    toCode: value.toCode,
    kind,
    value: value.value,
    source: value.source.trim(),
    updatedAt: value.updatedAt,
  };
}

function cleanFavoritePairs(value: unknown): FavoriteCurrencyPair[] {
  if (!Array.isArray(value)) return [];
  const result: FavoriteCurrencyPair[] = [];
  const seen = new Set<string>();
  for (const pair of value) {
    if (
      !isRecord(pair) ||
      !isSupportedCurrencyCode(pair.fromCode) ||
      !isSupportedCurrencyCode(pair.toCode) ||
      pair.fromCode === pair.toCode
    ) {
      continue;
    }
    const key = `${pair.fromCode}:${pair.toCode}`;
    if (seen.has(key)) continue;
    seen.add(key);
    result.push({ fromCode: pair.fromCode, toCode: pair.toCode });
    if (result.length >= 50) break;
  }
  return result;
}

function cleanConversions(value: unknown): ConversionHistoryEntry[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((entry): entry is ConversionHistoryEntry => {
      if (!isRecord(entry)) return false;
      return (
        typeof entry.id === "string" &&
        isSupportedCurrencyCode(entry.fromCode) &&
        isSupportedCurrencyCode(entry.toCode) &&
        isRateString(entry.amount, true) &&
        isRateString(entry.result, true) &&
        isRateString(entry.rate) &&
        RATE_MODES.includes(entry.mode as RateMode) &&
        typeof entry.convertedAt === "number" &&
        Number.isFinite(entry.convertedAt)
      );
    })
    .slice(0, MAX_CONVERSIONS);
}

export function cleanCurrencyPreferences(value: unknown): CurrencyPreferences {
  const defaults = createDefaultCurrencyPreferences();
  if (!isRecord(value) || value.version !== 1) return defaults;
  const customRates = Array.isArray(value.customRates)
    ? value.customRates
        .map(cleanCustomRate)
        .filter((rate): rate is CustomExchangeRate => rate !== null)
        .slice(0, MAX_CUSTOM_RATES)
    : [];
  const baseCode = isSupportedCurrencyCode(value.baseCode)
    ? value.baseCode
    : defaults.baseCode;
  const targetCodes = cleanCodes(value.targetCodes, MAX_TARGETS).filter(
    (code) => code !== baseCode,
  );
  return {
    version: 1,
    baseCode,
    targetCodes,
    favoriteCodes: cleanCodes(value.favoriteCodes, SUPPORTED_CURRENCY_CODES.size),
    recentCodes: cleanCodes(value.recentCodes, MAX_RECENT),
    favoritePairs: cleanFavoritePairs(value.favoritePairs),
    customRates,
    conversions: cleanConversions(value.conversions),
    rateMode: RATE_MODES.includes(value.rateMode as RateMode)
      ? (value.rateMode as RateMode)
      : "reference",
    showMultiCurrency:
      typeof value.showMultiCurrency === "boolean"
        ? value.showMultiCurrency
        : defaults.showMultiCurrency,
  };
}

export function addRecentCurrency(codes: string[], code: string): string[] {
  if (!isSupportedCurrencyCode(code)) return codes;
  return [code, ...codes.filter((item) => item !== code)].slice(0, MAX_RECENT);
}

export function addConversion(
  history: ConversionHistoryEntry[],
  entry: ConversionHistoryEntry,
): ConversionHistoryEntry[] {
  return [entry, ...history].slice(0, MAX_CONVERSIONS);
}

