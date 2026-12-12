import { Decimal } from "decimal.js";
import type {
  CustomExchangeRate,
  RateMode,
} from "../../services/everyday-tools/currency/types";

Decimal.set({ precision: 50, rounding: Decimal.ROUND_HALF_UP });

export type DecimalValue = Decimal;

export function parsePositiveAmount(value: string): Decimal | null {
  const normalized = value.trim();
  if (
    !normalized ||
    normalized.length > 48 ||
    !/^(?:\d+\.?\d*|\.\d+)$/.test(normalized)
  ) {
    return null;
  }
  try {
    const amount = new Decimal(normalized);
    return amount.isFinite() && !amount.isNegative() ? amount : null;
  } catch {
    return null;
  }
}

export function parsePositiveRate(value: string): Decimal | null {
  const rate = parsePositiveAmount(value);
  return rate && rate.greaterThan(0) ? rate : null;
}

export function getReferenceRate(
  fromCode: string,
  toCode: string,
  rates: Record<string, string | number>,
): Decimal | null {
  if (fromCode === toCode) return new Decimal(1);
  const fromRate = parsePositiveRate(String(rates[fromCode] ?? ""));
  const toRate = parsePositiveRate(String(rates[toCode] ?? ""));
  if (!fromRate || !toRate) return null;
  return toRate.dividedBy(fromRate);
}

function reverseRateMode(mode: Exclude<RateMode, "reference">) {
  if (mode === "buy") return "sell";
  if (mode === "sell") return "buy";
  return mode;
}

export function getCustomRate(
  fromCode: string,
  toCode: string,
  mode: Exclude<RateMode, "reference">,
  customRates: CustomExchangeRate[],
): Decimal | null {
  if (fromCode === toCode) return new Decimal(1);
  const exact = customRates.find(
    (rate) =>
      rate.fromCode === fromCode &&
      rate.toCode === toCode &&
      rate.kind === mode,
  );
  if (exact) return parsePositiveRate(exact.value);
  const reverse = customRates.find(
    (rate) =>
      rate.fromCode === toCode &&
      rate.toCode === fromCode &&
      rate.kind === reverseRateMode(mode),
  );
  const reverseValue = reverse && parsePositiveRate(reverse.value);
  return reverseValue ? new Decimal(1).dividedBy(reverseValue) : null;
}

export function resolveExchangeRate(
  fromCode: string,
  toCode: string,
  mode: RateMode,
  rates: Record<string, string | number>,
  customRates: CustomExchangeRate[],
): Decimal | null {
  return mode === "reference"
    ? getReferenceRate(fromCode, toCode, rates)
    : getCustomRate(fromCode, toCode, mode, customRates);
}

export function convertAmount(amount: Decimal, rate: Decimal): Decimal {
  return amount.times(rate);
}

export type FeeEstimateInput = {
  amount: Decimal;
  rate: Decimal;
  fixedFee: Decimal;
  percentageFee: Decimal;
  rateMarkupPercent: Decimal;
  deductFeesBeforeConversion: boolean;
};

export type FeeEstimate = {
  appliedRate: Decimal;
  grossConverted: Decimal;
  received: Decimal;
  fixedFee: Decimal;
  percentageFee: Decimal;
  feeCurrency: "source" | "target";
  effectiveRate: Decimal;
};

export function estimateExchangeFees(
  input: FeeEstimateInput,
): FeeEstimate | null {
  const {
    amount,
    rate,
    fixedFee,
    percentageFee,
    rateMarkupPercent,
    deductFeesBeforeConversion,
  } = input;
  if (
    !amount.isFinite() ||
    amount.isNegative() ||
    !rate.isFinite() ||
    !rate.greaterThan(0) ||
    !fixedFee.isFinite() ||
    fixedFee.isNegative() ||
    !percentageFee.isFinite() ||
    percentageFee.isNegative() ||
    percentageFee.greaterThan(100) ||
    !rateMarkupPercent.isFinite() ||
    rateMarkupPercent.isNegative() ||
    rateMarkupPercent.greaterThanOrEqualTo(100)
  ) {
    return null;
  }

  const appliedRate = rate.times(
    new Decimal(1).minus(rateMarkupPercent.dividedBy(100)),
  );
  let netAmount = amount;
  let grossConverted: Decimal;
  let received: Decimal;
  let feeTotal: Decimal;
  let feeCurrency: "source" | "target";

  if (deductFeesBeforeConversion) {
    const afterFixed = Decimal.max(new Decimal(0), amount.minus(fixedFee));
    const percentageAmount = afterFixed.times(percentageFee.dividedBy(100));
    netAmount = Decimal.max(new Decimal(0), afterFixed.minus(percentageAmount));
    grossConverted = amount.times(appliedRate);
    received = netAmount.times(appliedRate);
    feeTotal = amount.minus(netAmount);
    feeCurrency = "source";
  } else {
    grossConverted = amount.times(appliedRate);
    const percentageAmount = grossConverted.times(percentageFee.dividedBy(100));
    feeTotal = fixedFee.plus(percentageAmount);
    received = Decimal.max(new Decimal(0), grossConverted.minus(feeTotal));
    feeCurrency = "target";
  }

  return {
    appliedRate,
    grossConverted,
    received,
    fixedFee: feeTotal,
    percentageFee: amount.times(percentageFee.dividedBy(100)),
    feeCurrency,
    effectiveRate: amount.greaterThan(0)
      ? received.dividedBy(amount)
      : new Decimal(0),
  };
}

function localizedDigits(locale: string) {
  const formatter = new Intl.NumberFormat(locale, { useGrouping: false });
  return Array.from({ length: 10 }, (_, digit) => formatter.format(digit));
}

function getGrouping(locale: string) {
  const parts = new Intl.NumberFormat(locale, {
    useGrouping: true,
    maximumFractionDigits: 0,
  }).formatToParts(123456789012345);
  const groups = parts
    .filter((part) => part.type === "integer")
    .map((part) => Array.from(part.value).length);
  const groupSizes = groups.slice(1).reverse();
  return {
    separator: parts.find((part) => part.type === "group")?.value ?? ",",
    primary: groupSizes[0] ?? 3,
    secondary: groupSizes[1] ?? groupSizes[0] ?? 3,
  };
}

function localizeDigits(value: string, digits: string[]) {
  return value.replace(/\d/g, (digit) => digits[Number(digit)] ?? digit);
}

export function formatDecimalCurrency(
  amount: Decimal | null,
  currencyCode: string,
  locale: string,
): string {
  if (!amount) return "—";
  try {
    const formatter = new Intl.NumberFormat(locale, {
      style: "currency",
      currency: currencyCode,
    });
    const digitsCount = formatter.resolvedOptions().maximumFractionDigits ?? 2;
    const rounded = amount.toDecimalPlaces(digitsCount, Decimal.ROUND_HALF_UP);
    const fixed = rounded.abs().toFixed(digitsCount);
    const [integer = "0", fraction] = fixed.split(".");
    const { separator, primary, secondary } = getGrouping(locale);
    const groups: string[] = [];
    let remaining = integer;
    groups.unshift(remaining.slice(-primary));
    remaining = remaining.slice(0, -primary);
    while (remaining.length > 0) {
      groups.unshift(remaining.slice(-secondary));
      remaining = remaining.slice(0, -secondary);
    }
    const digits = localizedDigits(locale);
    const number =
      groups
        .map((group) => localizeDigits(group, digits))
        .join(localizeDigits(separator, digits)) +
      (fraction === undefined
        ? ""
        : localizeDigits(
            new Intl.NumberFormat(locale)
              .formatToParts(1.1)
              .find((part) => part.type === "decimal")?.value ?? ".",
            digits,
          ) + localizeDigits(fraction, digits));
    const template = formatter.formatToParts(rounded.isNegative() ? -1 : 0);
    const firstNumeric = template.findIndex((part) =>
      ["integer", "group", "decimal", "fraction"].includes(part.type),
    );
    const lastNumeric = template.findLastIndex((part) =>
      ["integer", "group", "decimal", "fraction"].includes(part.type),
    );
    const prefix = template
      .slice(0, firstNumeric)
      .map((part) => part.value)
      .join("");
    const suffix = template
      .slice(lastNumeric + 1)
      .map((part) => part.value)
      .join("");
    return `${prefix}${number}${suffix}`;
  } catch {
    return `${currencyCode} ${amount.toFixed(2)}`;
  }
}

export function getLocalizedCurrencyName(
  code: string,
  locale: string,
  fallback: string,
) {
  try {
    return (
      new Intl.DisplayNames([locale], { type: "currency" }).of(code) ?? fallback
    );
  } catch {
    return fallback;
  }
}

export function getLocalizedRegionName(
  code: string,
  locale: string,
  fallback: string,
) {
  try {
    return (
      new Intl.DisplayNames([locale], { type: "region" }).of(code) ?? fallback
    );
  } catch {
    return fallback;
  }
}
