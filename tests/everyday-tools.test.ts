import { searchCitiesInBatches } from "../services/everyday-tools/clock/cityService.ts";
import assert from "node:assert/strict";
import test from "node:test";
import { Decimal } from "decimal.js";
import {
  convertAmount,
  estimateExchangeFees,
  formatDecimalCurrency,
  getReferenceRate,
  parsePositiveAmount,
  resolveExchangeRate,
} from "../utils/everyday-tools/currencyMath.ts";
import { validateExchangeRateResponse } from "../services/everyday-tools/currency/exchangeRateProvider.ts";
import {
  ExchangeRateService,
  validateRateCache,
  type RateCacheStorage,
} from "../services/everyday-tools/currency/exchangeRateService.ts";
import type {
  CustomExchangeRate,
  ExchangeRateDataset,
} from "../services/everyday-tools/currency/types.ts";
import {
  cleanCurrencyPreferences,
  createDefaultCurrencyPreferences,
  migrateLegacyDefaultCurrencyPreferences,
} from "../services/everyday-tools/currency/currencyPreferences.ts";
import { cleanClockPreferences } from "../services/everyday-tools/clock/clockPreferences.ts";
import {
  findNextTimeZoneTransition,
  formatUtcOffset,
  getDayDifference,
  getPossibleInstants,
  getTimeZoneOffsetMinutes,
  isDaylightSaving,
} from "../utils/everyday-tools/timezoneMath.ts";

const referenceRates = {
  USD: "1",
  MMK: "2100",
  EUR: "0.9",
  NZD: "1.7",
};

test("currency conversion uses provider-base cross rates without intermediate rounding", () => {
  const usdToMmk = getReferenceRate("USD", "MMK", referenceRates);
  const eurToMmk = getReferenceRate("EUR", "MMK", referenceRates);
  assert.equal(usdToMmk?.toString(), "2100");
  assert.equal(eurToMmk?.toFixed(6), "2333.333333");
  assert.equal(
    getReferenceRate("MMK", "USD", referenceRates)?.toFixed(8),
    "0.00047619",
  );
  assert.equal(getReferenceRate("USD", "ABC", referenceRates), null);
  assert.equal(
    convertAmount(new Decimal("0.1"), new Decimal("0.2")).toString(),
    "0.02",
  );
});

test("currency amount parsing rejects negative and malformed inputs while supporting large amounts", () => {
  assert.equal(parsePositiveAmount("-5"), null);
  assert.equal(parsePositiveAmount("1,000"), null);
  assert.equal(parsePositiveAmount("1e6"), null);
  assert.equal(parsePositiveAmount("0")?.toString(), "0");
  assert.equal(
    parsePositiveAmount("123456789012345678901234.56")?.toFixed(2),
    "123456789012345678901234.56",
  );
});

test("custom buy and sell rates reverse using the reciprocal opposite side", () => {
  const customRates: CustomExchangeRate[] = [
    {
      id: "buy",
      fromCode: "USD",
      toCode: "MMK",
      kind: "buy",
      value: "4000",
      source: "Local exchange",
      updatedAt: 1,
    },
    {
      id: "sell",
      fromCode: "USD",
      toCode: "MMK",
      kind: "sell",
      value: "4200",
      source: "Local exchange",
      updatedAt: 1,
    },
  ];
  assert.equal(
    resolveExchangeRate(
      "MMK",
      "USD",
      "buy",
      referenceRates,
      customRates,
    )?.toFixed(8),
    "0.00023810",
  );
  assert.equal(
    resolveExchangeRate(
      "MMK",
      "USD",
      "sell",
      referenceRates,
      customRates,
    )?.toFixed(8),
    "0.00025000",
  );
  assert.equal(
    resolveExchangeRate("USD", "MMK", "market", referenceRates, customRates),
    null,
  );
});

test("exchange fee estimate distinguishes deductions before and after conversion", () => {
  const common = {
    amount: new Decimal(100),
    rate: new Decimal(2),
    fixedFee: new Decimal(2),
    percentageFee: new Decimal(1),
    rateMarkupPercent: new Decimal(0),
  };
  const before = estimateExchangeFees({
    ...common,
    deductFeesBeforeConversion: true,
  });
  const after = estimateExchangeFees({
    ...common,
    deductFeesBeforeConversion: false,
  });
  assert.equal(before?.received.toFixed(2), "194.04");
  assert.equal(before?.feeCurrency, "source");
  assert.equal(after?.received.toFixed(2), "196.00");
  assert.equal(after?.feeCurrency, "target");
  assert.equal(
    estimateExchangeFees({
      ...common,
      rateMarkupPercent: new Decimal(100),
      deductFeesBeforeConversion: false,
    }),
    null,
  );
});

test("currency formatting preserves currency fraction rules and groups large values", () => {
  assert.equal(
    formatDecimalCurrency(new Decimal("1234567.895"), "USD", "en-US"),
    "$1,234,567.90",
  );
  assert.equal(formatDecimalCurrency(new Decimal("12"), "JPY", "en-US"), "¥12");
});

test("provider response validation requires a coherent USD-based dataset with MMK", () => {
  const response = {
    result: "success",
    base_code: "USD",
    time_last_update_unix: 1_700_000_000,
    time_next_update_unix: 1_700_086_400,
    rates: { USD: 1, MMK: 2100, EUR: 0.9, BAD: -1 },
  };
  const dataset = validateExchangeRateResponse(response, 1_700_000_001);
  assert.equal(dataset.rates.MMK, "2100");
  assert.equal(dataset.rates.BAD, undefined);
  assert.throws(() =>
    validateExchangeRateResponse({
      ...response,
      rates: { USD: 1, EUR: 0.9 },
    }),
  );
});

test("rate cache validates data and deduplicates concurrent refreshes", async () => {
  let stored: string | null = null;
  let calls = 0;
  const storage: RateCacheStorage = {
    get: async () => stored,
    set: async (value) => {
      stored = value;
    },
    clear: async () => {
      stored = null;
    },
  };
  const dataset: ExchangeRateDataset = {
    providerId: "exchange-rate-api-open",
    baseCode: "USD",
    updatedAt: 1_700_000_000_000,
    nextUpdateAt: 1_700_086_400_000,
    fetchedAt: 1_700_000_001_000,
    rates: referenceRates,
  };
  const service = new ExchangeRateService(storage, async () => {
    calls += 1;
    await new Promise((resolve) => setTimeout(resolve, 5));
    return dataset;
  });
  const [first, second] = await Promise.all([
    service.refresh(),
    service.refresh(),
  ]);
  assert.equal(calls, 1);
  assert.equal(first.dataset.updatedAt, second.dataset.updatedAt);
  assert.equal(first.history.length, 1);
  assert.ok(validateRateCache(JSON.parse(stored ?? "null")));
  assert.equal(service.isStale(first, dataset.nextUpdateAt - 1), false);
  assert.equal(service.isStale(first, dataset.nextUpdateAt), true);
});

test("currency preferences clean invalid values and bound local history", () => {
  const preferences = cleanCurrencyPreferences({
    version: 1,
    baseCode: "ABC",
    targetCodes: ["USD", "MMK", "MMK"],
    favoriteCodes: ["USD", "INVALID"],
    customRates: [
      {
        id: "ok",
        fromCode: "USD",
        toCode: "MMK",
        kind: "market",
        value: "4200",
        source: "Local",
        updatedAt: 10,
      },
      {
        id: "bad",
        fromCode: "USD",
        toCode: "MMK",
        kind: "market",
        value: "-1",
        source: "Local",
        updatedAt: 10,
      },
    ],
  });
  assert.equal(preferences.baseCode, "USD");
  assert.deepEqual(preferences.targetCodes, ["MMK"]);
  assert.deepEqual(preferences.favoriteCodes, ["USD"]);
  assert.equal(preferences.customRates.length, 1);
});

test("currency converter defaults to one USD with five destinations", () => {
  const preferences = createDefaultCurrencyPreferences();
  assert.equal(preferences.baseCode, "USD");
  assert.deepEqual(preferences.targetCodes, [
    "MMK",
    "JPY",
    "NZD",
    "SGD",
    "THB",
  ]);
  assert.deepEqual(cleanCurrencyPreferences(preferences).targetCodes, [
    "MMK",
    "JPY",
    "NZD",
    "SGD",
    "THB",
  ]);
});

test("legacy untouched currency defaults migrate while user-customized choices remain intact", () => {
  const legacy = {
    ...createDefaultCurrencyPreferences(),
    baseCode: "USD",
    targetCodes: ["MMK", "NZD", "EUR"],
  };
  const migrated = migrateLegacyDefaultCurrencyPreferences(legacy);
  assert.equal(migrated.baseCode, "USD");
  assert.deepEqual(migrated.targetCodes, ["MMK", "JPY", "NZD", "SGD", "THB"]);
  const customized = {
    ...legacy,
    targetCodes: ["MMK", "EUR", "NZD"],
    recentCodes: ["JPY"],
  };
  assert.equal(migrateLegacyDefaultCurrencyPreferences(customized), customized);
});

test("previous MMK multi-currency defaults migrate to the USD source", () => {
  const previousFour = {
    ...createDefaultCurrencyPreferences(),
    baseCode: "MMK",
    targetCodes: ["USD", "JPY", "NZD", "SGD"],
  };
  assert.deepEqual(migrateLegacyDefaultCurrencyPreferences(previousFour), {
    ...previousFour,
    baseCode: "USD",
    targetCodes: ["MMK", "JPY", "NZD", "SGD", "THB"],
  });
  const previousFive = {
    ...previousFour,
    targetCodes: ["USD", "JPY", "NZD", "SGD", "THB"],
  };
  assert.deepEqual(migrateLegacyDefaultCurrencyPreferences(previousFive), {
    ...previousFive,
    baseCode: "USD",
    targetCodes: ["MMK", "JPY", "NZD", "SGD", "THB"],
  });
});

test("timezone calculations support half-hour, quarter-hour and seasonal offsets", () => {
  assert.equal(
    getTimeZoneOffsetMinutes(Date.parse("2026-01-01T00:00:00Z"), "Asia/Yangon"),
    390,
  );
  assert.equal(
    getTimeZoneOffsetMinutes(
      Date.parse("2026-01-01T00:00:00Z"),
      "Asia/Kathmandu",
    ),
    345,
  );
  assert.equal(
    getTimeZoneOffsetMinutes(
      Date.parse("2026-01-15T00:00:00Z"),
      "Pacific/Auckland",
    ),
    780,
  );
  assert.equal(
    getTimeZoneOffsetMinutes(
      Date.parse("2026-07-15T00:00:00Z"),
      "Pacific/Auckland",
    ),
    720,
  );
  assert.equal(formatUtcOffset(345), "UTC+05:45");
  assert.equal(
    isDaylightSaving(Date.parse("2026-01-15T00:00:00Z"), "Pacific/Auckland"),
    true,
  );
  assert.equal(
    isDaylightSaving(Date.parse("2026-07-15T00:00:00Z"), "Pacific/Auckland"),
    false,
  );
});

test("timezone conversion reports both repeated DST times and rejects skipped times", () => {
  assert.equal(
    getPossibleInstants(
      { year: 2024, month: 11, day: 3, hour: 1, minute: 30 },
      "America/New_York",
    ).length,
    2,
  );
  assert.equal(
    getPossibleInstants(
      { year: 2024, month: 3, day: 10, hour: 2, minute: 30 },
      "America/New_York",
    ).length,
    0,
  );
  assert.equal(
    getDayDifference(
      Date.parse("2026-01-01T12:00:00Z"),
      "Pacific/Auckland",
      "America/Los_Angeles",
    ),
    -1,
  );
});

test("DST transition search returns the next change without fixed city offsets", () => {
  const transition = findNextTimeZoneTransition(
    "America/New_York",
    Date.parse("2024-01-01T00:00:00Z"),
  );
  assert.ok(transition);
  assert.equal(transition.beforeOffsetMinutes, -300);
  assert.equal(transition.afterOffsetMinutes, -240);
  assert.ok(transition.at >= Date.parse("2024-03-10T00:00:00Z"));
  assert.ok(transition.at <= Date.parse("2024-03-11T00:00:00Z"));
});

test("clock preferences validate saved cities and format settings", () => {
  const preferences = cleanClockPreferences({
    version: 1,
    cityIds: ["1298824", "bad", "2193733"],
    referenceCityId: "bad",
    clockMode: "analog",
    hour12: false,
    showSeconds: true,
  });
  assert.deepEqual(preferences.cityIds, ["1298824", "2193733"]);
  assert.equal(preferences.referenceCityId, "1298824");
  assert.equal(preferences.clockMode, "analog");
  assert.equal(preferences.hour12, false);
});

test("batched city search keeps catalog order and stops when cancelled", async () => {
  const cities = Array.from({ length: 1200 }, (_, index) => ({
    id: String(index),
    name: index === 520 || index === 1199 ? "Café" : "Other",
    asciiName: "",
    countryCode: "NZ",
    timeZone: "Pacific/Auckland",
    latitude: 0,
    longitude: 0,
    population: 0,
    aliases: [],
  }));
  const controller = new AbortController();
  assert.deepEqual(
    (
      await searchCitiesInBatches(
        cities,
        "CAFE\u0301",
        "en-US",
        controller.signal,
      )
    ).map((city) => city.id),
    ["520", "1199"],
  );

  const pending = searchCitiesInBatches(
    cities,
    "missing",
    "en-US",
    controller.signal,
  );
  controller.abort();
  assert.deepEqual(await pending, []);
});
