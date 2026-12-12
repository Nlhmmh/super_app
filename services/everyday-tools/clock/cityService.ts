import { getLocalizedRegionName } from "../../../utils/everyday-tools/currencyMath.ts";

export type City = {
  id: string;
  name: string;
  asciiName: string;
  countryCode: string;
  timeZone: string;
  latitude: number;
  longitude: number;
  population: number;
  aliases: string[];
  nameMy?: string;
};

const DEFAULT_CITIES: { id: string; nameMy: string }[] = [
  { id: "1298824", nameMy: "ရန်ကုန်" },
  { id: "2193733", nameMy: "အော့ကလန်" },
  { id: "1850147", nameMy: "တိုကျို" },
  { id: "1880252", nameMy: "စင်ကာပူ" },
  { id: "1609350", nameMy: "ဘန်ကောက်" },
  { id: "2147714", nameMy: "ဆစ်ဒနီ" },
  { id: "1835848", nameMy: "ဆိုးလ်" },
  { id: "292223", nameMy: "ဒူဘိုင်း" },
  { id: "2643743", nameMy: "လန်ဒန်" },
  { id: "5128581", nameMy: "နယူးယောက်" },
  { id: "5368361", nameMy: "လော့စ်အိန်ဂျလိစ်" },
  { id: "1819729", nameMy: "ဟောင်ကောင်" },
];

const BurmeseCityNames: Record<string, string> = Object.fromEntries(
  DEFAULT_CITIES.map((city) => [city.id, city.nameMy]),
);
const displayRegionNames = new Map<string, string>();
let cityPromise: Promise<City[]> | null = null;
let searchIndex: { cities: City[]; locale: string; text: string[] } | undefined;

async function loadCities(): Promise<City[]> {
  const data = await import("../../../data/everyday-tools/cities.json");
  return data.default
    .flatMap((tuple) => {
      const [
        id,
        name,
        asciiName,
        countryCode,
        timeZone,
        latitude,
        longitude,
        population,
        aliases,
      ] = tuple;
      if (
        typeof id !== "number" ||
        typeof name !== "string" ||
        typeof asciiName !== "string" ||
        typeof countryCode !== "string" ||
        typeof timeZone !== "string" ||
        typeof latitude !== "number" ||
        typeof longitude !== "number" ||
        typeof population !== "number" ||
        !Array.isArray(aliases) ||
        !aliases.every((alias) => typeof alias === "string")
      ) {
        return [];
      }
      const city: City = {
        id: String(id),
        name,
        asciiName,
        countryCode,
        timeZone,
        latitude,
        longitude,
        population,
        aliases,
        nameMy: BurmeseCityNames[String(id)],
      };
      return [city];
    })
    .sort((a, b) => b.population - a.population);
}

export function getCityCatalog(): Promise<City[]> {
  cityPromise ??= loadCities().catch((error: unknown) => {
    cityPromise = null;
    throw error;
  });
  return cityPromise;
}

export function getDefaultCityIds(): string[] {
  return DEFAULT_CITIES.map((city) => city.id);
}

function getCountryName(countryCode: string, locale: string) {
  const key = `${locale}:${countryCode}`;
  let name = displayRegionNames.get(key);
  if (!name) {
    name = getLocalizedRegionName(countryCode, locale, countryCode);
    displayRegionNames.set(key, name);
  }
  return name;
}

export function getCityName(city: City, locale: string) {
  return locale.toLowerCase().startsWith("my") && city.nameMy
    ? city.nameMy
    : city.id === "5128581"
      ? "New York"
      : city.name;
}

function getCitySearchText(city: City, locale: string): string {
  return [
    city.name,
    city.asciiName,
    city.timeZone,
    city.countryCode,
    getCountryName(city.countryCode, locale),
    city.nameMy,
    ...city.aliases,
  ]
    .filter(Boolean)
    .join(" ")
    .normalize("NFC")
    .toLocaleLowerCase(locale);
}

export async function searchCitiesInBatches(
  cities: City[],
  query: string,
  locale: string,
  signal: AbortSignal,
  maximum = 80,
): Promise<City[]> {
  const normalized = query.normalize("NFC").toLocaleLowerCase(locale).trim();
  if (signal.aborted || maximum <= 0) return [];
  if (!normalized) return cities.slice(0, maximum);

  if (searchIndex?.cities !== cities || searchIndex.locale !== locale) {
    searchIndex = { cities, locale, text: [] };
  }
  const { text } = searchIndex;
  const results: City[] = [];
  const batchSize = 512;
  for (let start = 0; start < cities.length; start += batchSize) {
    const end = Math.min(start + batchSize, cities.length);
    for (let index = start; index < end; index++) {
      const city = cities[index];
      text[index] ??= getCitySearchText(city, locale);
      if (text[index].includes(normalized)) {
        results.push(city);
        if (results.length === maximum) return results;
      }
    }
    if (end < cities.length) {
      await new Promise<void>((resolve) => setTimeout(resolve, 0));
      if (signal.aborted) return [];
    }
  }
  return results;
}

export async function getCityById(id: string): Promise<City | undefined> {
  return (await getCityCatalog()).find((city) => city.id === id);
}

export async function getDefaultCities(): Promise<City[]> {
  const cities = await getCityCatalog();
  const byId = new Map(cities.map((city) => [city.id, city]));
  return getDefaultCityIds()
    .map((id) => byId.get(id))
    .filter((city): city is City => city !== undefined);
}
