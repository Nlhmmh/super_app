export type RateMode =
  | "reference"
  | "official"
  | "buy"
  | "sell"
  | "market";

export type ExchangeRateDataset = {
  providerId: "exchange-rate-api-open";
  baseCode: "USD";
  updatedAt: number;
  nextUpdateAt: number;
  fetchedAt: number;
  rates: Record<string, string>;
};

export type RateHistorySnapshot = {
  updatedAt: number;
  rates: Record<string, string>;
};

export type ExchangeRateCache = {
  version: 1;
  dataset: ExchangeRateDataset;
  history: RateHistorySnapshot[];
};

export type CustomExchangeRate = {
  id: string;
  fromCode: string;
  toCode: string;
  kind: Exclude<RateMode, "reference">;
  value: string;
  source: string;
  updatedAt: number;
};

export type FavoriteCurrencyPair = {
  fromCode: string;
  toCode: string;
};

export type ConversionHistoryEntry = {
  id: string;
  fromCode: string;
  toCode: string;
  amount: string;
  result: string;
  rate: string;
  mode: RateMode;
  convertedAt: number;
};

export type CurrencyPreferences = {
  version: 1;
  baseCode: string;
  targetCodes: string[];
  favoriteCodes: string[];
  recentCodes: string[];
  favoritePairs: FavoriteCurrencyPair[];
  customRates: CustomExchangeRate[];
  conversions: ConversionHistoryEntry[];
  rateMode: RateMode;
  showMultiCurrency: boolean;
};

