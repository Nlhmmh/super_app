import type { ExchangeRateDataset } from "./types";

export const EXCHANGE_RATE_PROVIDER_ID = "exchange-rate-api-open" as const;
export const EXCHANGE_RATE_PROVIDER_URL = "https://open.er-api.com/v6/latest/USD";
export const EXCHANGE_RATE_ATTRIBUTION_URL = "https://www.exchangerate-api.com";
const REQUEST_TIMEOUT_MS = 12_000;
const MAX_ATTEMPTS = 3;

export class ExchangeRateProviderError extends Error {
  readonly code: "http" | "rate-limit" | "invalid-response" | "network";
  readonly status?: number;

  constructor(
    message: string,
    code: "http" | "rate-limit" | "invalid-response" | "network",
    status?: number,
  ) {
    super(message);
    this.name = "ExchangeRateProviderError";
    this.code = code;
    this.status = status;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

function abortError() {
  const error = new Error("Exchange-rate request cancelled");
  error.name = "AbortError";
  return error;
}

function wait(milliseconds: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) {
      reject(abortError());
      return;
    }
    const timer = setTimeout(() => {
      signal.removeEventListener("abort", onAbort);
      resolve();
    }, milliseconds);
    const onAbort = () => {
      clearTimeout(timer);
      signal.removeEventListener("abort", onAbort);
      reject(abortError());
    };
    signal.addEventListener("abort", onAbort, { once: true });
  });
}

function validateResponse(value: unknown, fetchedAt: number): ExchangeRateDataset {
  if (!isRecord(value) || value.result !== "success") {
    const errorType =
      isRecord(value) && typeof value["error-type"] === "string"
        ? value["error-type"]
        : "invalid_response";
    throw new ExchangeRateProviderError(
      `Exchange-rate provider returned ${errorType}`,
      "invalid-response",
    );
  }
  const updatedAtSeconds = value.time_last_update_unix;
  const nextAtSeconds = value.time_next_update_unix;
  if (
    value.base_code !== "USD" ||
    typeof updatedAtSeconds !== "number" ||
    !Number.isFinite(updatedAtSeconds) ||
    typeof nextAtSeconds !== "number" ||
    !Number.isFinite(nextAtSeconds) ||
    nextAtSeconds <= updatedAtSeconds ||
    !isRecord(value.rates)
  ) {
    throw new ExchangeRateProviderError(
      "Exchange-rate response is missing valid metadata",
      "invalid-response",
    );
  }
  const rates: Record<string, string> = {};
  for (const [code, rate] of Object.entries(value.rates)) {
    if (
      /^[A-Z]{3}$/.test(code) &&
      typeof rate === "number" &&
      Number.isFinite(rate) &&
      rate > 0
    ) {
      rates[code] = String(rate);
    }
  }
  if (!rates.USD || Math.abs(Number(rates.USD) - 1) > 1e-12 || !rates.MMK) {
    throw new ExchangeRateProviderError(
      "Exchange-rate response is missing the expected base or MMK rate",
      "invalid-response",
    );
  }
  return {
    providerId: EXCHANGE_RATE_PROVIDER_ID,
    baseCode: "USD",
    updatedAt: updatedAtSeconds * 1000,
    nextUpdateAt: nextAtSeconds * 1000,
    fetchedAt,
    rates,
  };
}

async function fetchOnce(signal: AbortSignal): Promise<unknown> {
  const controller = new AbortController();
  let timedOut = false;
  const onAbort = () => controller.abort();
  signal.addEventListener("abort", onAbort, { once: true });
  const timeout = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, REQUEST_TIMEOUT_MS);
  try {
    const response = await fetch(EXCHANGE_RATE_PROVIDER_URL, {
      method: "GET",
      headers: { Accept: "application/json" },
      signal: controller.signal,
    });
    if (response.status === 429) {
      throw new ExchangeRateProviderError(
        "Exchange-rate provider rate limit reached",
        "rate-limit",
        429,
      );
    }
    if (!response.ok) {
      throw new ExchangeRateProviderError(
        `Exchange-rate request failed with HTTP ${response.status}`,
        "http",
        response.status,
      );
    }
    return await response.json();
  } catch (error) {
    if (signal.aborted) throw abortError();
    if (timedOut) {
      throw new ExchangeRateProviderError(
        "Exchange-rate request timed out",
        "network",
      );
    }
    throw error;
  } finally {
    clearTimeout(timeout);
    signal.removeEventListener("abort", onAbort);
  }
}

export async function fetchLatestExchangeRates(
  signal: AbortSignal,
  now = Date.now(),
): Promise<ExchangeRateDataset> {
  let lastError: unknown;
  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt += 1) {
    if (signal.aborted) throw abortError();
    try {
      const response = await fetchOnce(signal);
      return validateResponse(response, now);
    } catch (error) {
      if (
        signal.aborted ||
        (error instanceof ExchangeRateProviderError &&
          error.code === "rate-limit")
      ) {
        throw error;
      }
      lastError = error;
      if (attempt < MAX_ATTEMPTS - 1) {
        await wait(300 * 2 ** attempt, signal);
      }
    }
  }
  if (lastError instanceof Error) {
    throw new ExchangeRateProviderError(lastError.message, "network");
  }
  throw new ExchangeRateProviderError(
    "Exchange-rate request failed",
    "network",
  );
}

export function validateExchangeRateResponse(
  value: unknown,
  fetchedAt = Date.now(),
): ExchangeRateDataset {
  return validateResponse(value, fetchedAt);
}

