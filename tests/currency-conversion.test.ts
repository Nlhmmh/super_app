import assert from "node:assert/strict";
import test from "node:test";

import { createDefaultCurrencyPreferences } from "../services/everyday-tools/currency/currencyPreferences.ts";
import {
  buildCurrencyHistoryChart,
  getCurrencyConversion,
  getCurrencyFeeEstimate,
} from "../utils/everyday-tools/currencyConversion.ts";
import { formatDecimalCurrency } from "../utils/everyday-tools/currencyMath.ts";

test("custom conversion does not borrow a reference rate for missing targets", () => {
  const preferences = {
    ...createDefaultCurrencyPreferences(),
    rateMode: "market" as const,
    targetCodes: ["MMK", "NZD"],
    showMultiCurrency: true,
    customRates: [
      {
        id: "market-usd-mmk",
        fromCode: "USD",
        toCode: "MMK",
        kind: "market" as const,
        value: "2100.25",
        source: "Manual",
        updatedAt: 1,
      },
    ],
  };
  const quote = getCurrencyConversion(
    preferences,
    { MMK: "1000", NZD: "2" },
    "2.10",
  );
  assert.equal(quote.converted?.toString(), "4410.525");
  assert.equal(quote.targetResults[1].result, null);
  assert.equal(
    formatDecimalCurrency(quote.converted!, "MMK", "en-US"),
    "MMK\u00a04,411",
  );
  assert.equal(
    getCurrencyFeeEstimate(
      quote.rate,
      quote.parsedAmount,
      "0",
      "0",
      "0",
      false,
    )?.received.toString(),
    "4410.525",
  );
});

test("reference history filters by date, sorts chronologically, and handles a flat series", () => {
  const chart = buildCurrencyHistoryChart(
    [
      { updatedAt: 6, rates: { USD: "1", MMK: "2" } },
      { updatedAt: 4, rates: {} },
      { updatedAt: 3, rates: { USD: "1", MMK: "2" } },
      { updatedAt: 1, rates: { MMK: "100" } },
    ],
    "USD",
    "MMK",
    2,
  );
  assert.equal(chart.pointCount, 2);
  assert.equal(chart.chartCoordinates, "0,110 300,110");
  assert.equal(chart.highRate, 2);
  assert.equal(chart.percentChange, 0);
});
