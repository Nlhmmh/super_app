import {
  EXCHANGE_RATE_PROVIDER_ID,
  fetchLatestExchangeRates,
} from "./exchangeRateProvider.ts";
import type {
  ExchangeRateCache,
  ExchangeRateDataset,
  RateHistorySnapshot,
} from "./types";

const MAX_HISTORY_SNAPSHOTS = 366;

export interface RateCacheStorage {
  get(): Promise<string | null>;
  set(value: string): Promise<void>;
  clear(): Promise<void>;
}

export type RateProvider = (
  signal: AbortSignal,
  now?: number,
) => Promise<ExchangeRateDataset>;

type InFlightRequest = {
  controller: AbortController;
  consumers: number;
  settled: boolean;
  promise: Promise<ExchangeRateCache>;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

function isValidRates(value: unknown): value is Record<string, string> {
  if (!isRecord(value) || typeof value.USD !== "string" || Number(value.USD) !== 1) {
    return false;
  }
  return Object.entries(value).every(
    ([code, rate]) =>
      /^[A-Z]{3}$/.test(code) &&
      typeof rate === "string" &&
      Number.isFinite(Number(rate)) &&
      Number(rate) > 0,
  );
}

function isValidDataset(value: unknown): value is ExchangeRateDataset {
  return (
    isRecord(value) &&
    value.providerId === EXCHANGE_RATE_PROVIDER_ID &&
    value.baseCode === "USD" &&
    typeof value.updatedAt === "number" &&
    Number.isFinite(value.updatedAt) &&
    typeof value.nextUpdateAt === "number" &&
    Number.isFinite(value.nextUpdateAt) &&
    typeof value.fetchedAt === "number" &&
    Number.isFinite(value.fetchedAt) &&
    isValidRates(value.rates) &&
    !!value.rates.MMK
  );
}

function isValidSnapshot(value: unknown): value is RateHistorySnapshot {
  return (
    isRecord(value) &&
    typeof value.updatedAt === "number" &&
    Number.isFinite(value.updatedAt) &&
    isValidRates(value.rates)
  );
}

export function validateRateCache(value: unknown): ExchangeRateCache | null {
  if (
    !isRecord(value) ||
    value.version !== 1 ||
    !isValidDataset(value.dataset) ||
    !Array.isArray(value.history)
  ) {
    return null;
  }
  const history = value.history.filter(isValidSnapshot).slice(-MAX_HISTORY_SNAPSHOTS);
  return {
    version: 1,
    dataset: value.dataset,
    history,
  };
}

function createAbortError() {
  const error = new Error("Exchange-rate request cancelled");
  error.name = "AbortError";
  return error;
}

export class ExchangeRateService {
  private inFlight: InFlightRequest | null = null;
  private readonly storage: RateCacheStorage;
  private readonly provider: RateProvider;

  constructor(
    storage: RateCacheStorage,
    provider: RateProvider = fetchLatestExchangeRates,
  ) {
    this.storage = storage;
    this.provider = provider;
  }

  async readCache(): Promise<ExchangeRateCache | null> {
    let raw: string | null;
    try {
      raw = await this.storage.get();
    } catch (error) {
      console.error("Failed to read cached exchange rates:", error);
      return null;
    }
    if (!raw) return null;
    try {
      const cache = validateRateCache(JSON.parse(raw));
      if (!cache) console.error("Cached exchange-rate data failed validation.");
      return cache;
    } catch (error) {
      console.error("Failed to parse cached exchange rates:", error);
      return null;
    }
  }

  isStale(cache: ExchangeRateCache | null, now = Date.now()): boolean {
    return !cache || now >= cache.dataset.nextUpdateAt;
  }

  async refresh(signal?: AbortSignal): Promise<ExchangeRateCache> {
    if (signal?.aborted) throw createAbortError();
    let flight = this.inFlight;
    if (!flight) {
      const controller = new AbortController();
      const created: InFlightRequest = {
        controller,
        consumers: 0,
        settled: false,
        promise: this.fetchAndStore(controller.signal),
      };
      this.inFlight = created;
      created.promise = created.promise.finally(() => {
        created.settled = true;
        if (this.inFlight === created) this.inFlight = null;
      });
      flight = created;
    }
    return this.subscribeToFlight(flight, signal);
  }

  async clearCache(): Promise<void> {
    this.inFlight?.controller.abort();
    await this.storage.clear();
  }

  private subscribeToFlight(
    flight: InFlightRequest,
    signal?: AbortSignal,
  ): Promise<ExchangeRateCache> {
    flight.consumers += 1;
    return new Promise((resolve, reject) => {
      let completed = false;
      const release = () => {
        flight.consumers = Math.max(0, flight.consumers - 1);
        if (flight.consumers === 0 && !flight.settled) flight.controller.abort();
      };
      const cleanup = () => signal?.removeEventListener("abort", onAbort);
      const onAbort = () => {
        if (completed) return;
        completed = true;
        cleanup();
        release();
        reject(createAbortError());
      };
      signal?.addEventListener("abort", onAbort, { once: true });
      flight.promise.then(
        (cache) => {
          if (completed) return;
          completed = true;
          cleanup();
          release();
          resolve(cache);
        },
        (error: unknown) => {
          if (completed) return;
          completed = true;
          cleanup();
          release();
          reject(error);
        },
      );
    });
  }

  private async fetchAndStore(signal: AbortSignal): Promise<ExchangeRateCache> {
    const dataset = await this.provider(signal);
    if (!isValidDataset(dataset)) {
      throw new Error("Exchange-rate provider returned an invalid dataset.");
    }
    const previous = await this.readCache();
    const history = [...(previous?.history ?? [])].filter(
      (snapshot) => snapshot.updatedAt !== dataset.updatedAt,
    );
    history.push({ updatedAt: dataset.updatedAt, rates: dataset.rates });
    const next: ExchangeRateCache = {
      version: 1,
      dataset,
      history: history
        .sort((a, b) => a.updatedAt - b.updatedAt)
        .slice(-MAX_HISTORY_SNAPSHOTS),
    };
    await this.storage.set(JSON.stringify(next));
    return next;
  }
}

