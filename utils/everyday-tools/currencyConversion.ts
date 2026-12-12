import type {
  CurrencyPreferences,
  RateHistorySnapshot,
  RateMode,
} from "../../services/everyday-tools/currency/types.ts";
import {
  convertAmount,
  estimateExchangeFees,
  getCustomRate,
  getReferenceRate,
  parsePositiveAmount,
} from "./currencyMath.ts";

function getRate(
  from: string,
  to: string,
  mode: RateMode,
  rates: Record<string, string>,
  preferences: CurrencyPreferences,
) {
  return mode === "reference"
    ? getReferenceRate(from, to, rates)
    : getCustomRate(from, to, mode, preferences.customRates);
}

export function getCurrencyConversion(
  preferences: CurrencyPreferences | null,
  rates: Record<string, string>,
  amount: string,
) {
  const baseCode = preferences?.baseCode ?? "USD";
  const targetCode =
    preferences?.targetCodes[0] ?? (baseCode === "MMK" ? "USD" : "MMK");
  const mode = preferences?.rateMode ?? "reference";
  const hasSelectedTarget = !!preferences?.targetCodes.includes(targetCode);
  const rate =
    preferences && hasSelectedTarget
      ? getRate(baseCode, targetCode, mode, rates, preferences)
      : null;
  const parsedAmount = parsePositiveAmount(amount);
  const converted =
    rate && parsedAmount ? convertAmount(parsedAmount, rate) : null;
  const targetCodes = preferences
    ? preferences.showMultiCurrency
      ? preferences.targetCodes
      : preferences.targetCodes.slice(0, 1)
    : [];
  const targetResults = preferences
    ? targetCodes.map((code) => {
        const targetRate = getRate(baseCode, code, mode, rates, preferences);
        return {
          code,
          rate: targetRate,
          result:
            targetRate && parsedAmount
              ? convertAmount(parsedAmount, targetRate)
              : null,
        };
      })
    : [];
  return {
    baseCode,
    targetCode,
    mode,
    hasSelectedTarget,
    rate,
    parsedAmount,
    converted,
    targetResults,
  };
}

export function getCurrencyFeeEstimate(
  rate: ReturnType<typeof getRate>,
  parsedAmount: ReturnType<typeof parsePositiveAmount>,
  feeFixed: string,
  feePercent: string,
  markup: string,
  deductBefore: boolean,
) {
  const fixedFeeAmount = parsePositiveAmount(feeFixed);
  const percentageFee = parsePositiveAmount(feePercent);
  const rateMarkup = parsePositiveAmount(markup);
  return rate && parsedAmount && fixedFeeAmount && percentageFee && rateMarkup
    ? estimateExchangeFees({
        amount: parsedAmount,
        rate,
        fixedFee: fixedFeeAmount,
        percentageFee,
        rateMarkupPercent: rateMarkup,
        deductFeesBeforeConversion: deductBefore,
      })
    : null;
}

export function buildCurrencyHistoryChart(
  snapshots: readonly RateHistorySnapshot[],
  baseCode: string,
  targetCode: string,
  since: number,
) {
  const values = snapshots
    .filter((snapshot) => snapshot.updatedAt >= since)
    .sort((a, b) => a.updatedAt - b.updatedAt)
    .flatMap((snapshot) => {
      const rate = getReferenceRate(
        baseCode,
        targetCode,
        snapshot.rates,
      )?.toNumber();
      return rate !== undefined && Number.isFinite(rate) ? [rate] : [];
    });
  const pointCount = values.length;
  const firstRate = values[0];
  const lastRate = values.at(-1);
  const lowRate = pointCount ? Math.min(...values) : null;
  const highRate = pointCount ? Math.max(...values) : null;
  const percentChange =
    firstRate && lastRate ? ((lastRate - firstRate) / firstRate) * 100 : null;
  const spread =
    highRate !== null && lowRate !== null
      ? highRate - lowRate || highRate * 0.01 || 1
      : 1;
  const coordinates =
    pointCount > 1 && lowRate !== null
      ? values.map((value, index) => ({
          x: (index / (pointCount - 1)) * 300,
          y: 110 - ((value - lowRate) / spread) * 100,
        }))
      : [];
  return {
    pointCount,
    firstRate,
    lastRate,
    lowRate,
    highRate,
    percentChange,
    chartCoordinates: coordinates.map(({ x, y }) => `${x},${y}`).join(" "),
    lastY: coordinates.at(-1)?.y ?? 10,
  };
}
