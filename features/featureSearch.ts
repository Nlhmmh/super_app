import type { FeatureDefinition } from "./featureRegistry";

export function normalizeSearchText(value: string): string {
  return value
    .normalize("NFC")
    .toLowerCase()
    .replace(/[`\u2010-\u2015]/g, "-")
    .replace(/\s+/g, " ")
    .trim();
}

function levenshtein(a: string, b: string): number {
  if (a.length > b.length) [a, b] = [b, a];
  let previous = Array.from({ length: a.length + 1 }, (_, index) => index);
  for (let j = 1; j <= b.length; j++) {
    const current = [j];
    for (let i = 1; i <= a.length; i++) {
      current[i] = Math.min(
        previous[i] + 1,
        current[i - 1] + 1,
        previous[i - 1] + (a[i - 1] === b[j - 1] ? 0 : 1),
      );
    }
    previous = current;
  }
  return previous[a.length];
}

export function rankFeature(
  feature: FeatureDefinition,
  query: string,
  localizedText: (key: string) => string,
): number {
  const normalizedQuery = normalizeSearchText(query);
  if (!normalizedQuery) return 0;
  const name = normalizeSearchText(localizedText(feature.nameKey));
  const description = normalizeSearchText(localizedText(feature.descriptionKey));
  const category = normalizeSearchText(feature.category);
  const keywords = [...feature.keywords.en, ...feature.keywords.my]
    .map(normalizeSearchText)
    .join(" ");
  if (name === normalizedQuery) return 100;
  if (name.startsWith(normalizedQuery)) return 90;
  if (name.includes(normalizedQuery)) return 80;
  if (keywords.includes(normalizedQuery)) return 70;
  if (category.includes(normalizedQuery) || description.includes(normalizedQuery)) return 60;
  if (levenshtein(normalizedQuery, name) <= Math.max(1, Math.floor(normalizedQuery.length * 0.25))) return 40;
  const words = `${name} ${description} ${keywords}`.split(" ");
  if (words.some((word) => levenshtein(normalizedQuery, word) <= 2 && normalizedQuery.length >= 4)) return 30;
  return 0;
}

export function searchFeatures(
  features: FeatureDefinition[],
  query: string,
  localizedText: (key: string) => string,
): FeatureDefinition[] {
  if (!normalizeSearchText(query)) return [...features].sort((a, b) => a.defaultOrder - b.defaultOrder);
  return features
    .map((feature) => ({ feature, score: rankFeature(feature, query, localizedText) }))
    .filter(({ score }) => score > 0)
    .sort((a, b) => b.score - a.score || a.feature.defaultOrder - b.feature.defaultOrder)
    .map(({ feature }) => feature);
}
