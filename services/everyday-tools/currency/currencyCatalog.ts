import currencyData from "../../../data/everyday-tools/currencies.json";
import {
  getLocalizedCurrencyName,
  getLocalizedRegionName,
} from "../../../utils/everyday-tools/currencyMath";
import { SUPPORTED_CURRENCY_CODES } from "./currencyCodes";

export type CurrencyMetadata = {
  code: string;
  name: string;
  country: string;
  regions: string[];
};

type CurrencyDataFile = {
  generatedOn: string;
  currencies: CurrencyMetadata[];
};

const catalog = (currencyData as CurrencyDataFile).currencies;
const catalogByCode = new Map(catalog.map((currency) => [currency.code, currency]));

export const CURRENCY_METADATA_DATE = (currencyData as CurrencyDataFile).generatedOn;
export const SUPPORTED_CURRENCIES = catalog;
export { SUPPORTED_CURRENCY_CODES };

export function getCurrencyMetadata(code: string): CurrencyMetadata | undefined {
  return catalogByCode.get(code);
}

export function getCurrencyName(code: string, locale: string): string {
  const currency = catalogByCode.get(code);
  return currency
    ? getLocalizedCurrencyName(code, locale, currency.name)
    : code;
}

export function getCurrencyCountryNames(code: string, locale: string): string[] {
  const currency = catalogByCode.get(code);
  if (!currency) return [];
  const regionNames = currency.regions.map((region) =>
    getLocalizedRegionName(region, locale, region),
  );
  return [...new Set([currency.country, ...regionNames])];
}

export function searchCurrencies(query: string, locale: string, availableCodes?: Set<string>) {
  const normalized = query.normalize("NFC").toLocaleLowerCase(locale).trim();
  const currencies = availableCodes
    ? catalog.filter((currency) => availableCodes.has(currency.code))
    : catalog;
  if (!normalized) return currencies;
  return currencies.filter((currency) => {
    const searchText = [
      currency.code,
      currency.name,
      currency.country,
      getCurrencyName(currency.code, locale),
      ...getCurrencyCountryNames(currency.code, locale),
    ]
      .join(" ")
      .normalize("NFC")
      .toLocaleLowerCase(locale);
    return searchText.includes(normalized);
  });
}

