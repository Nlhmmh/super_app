import CurrencyPicker from "@/components/everyday-tools/CurrencyPicker";
import {
  ActionButton,
  ChoiceButton,
  DisclosurePanel,
  Field,
  Label,
  Panel,
  ScreenShell,
  commonStyles,
} from "@/components/everyday-tools/ui";
import { TextType, ThemedText } from "@/components/ThemedText";
import {
  loadCurrencyPreferences,
  saveCurrencyPreferences,
} from "@/services/everyday-tools/currency/currencyStore";
import { exchangeRateService } from "@/services/everyday-tools/currency/exchangeRateClient";
import type {
  CurrencyPreferences,
  RateMode,
} from "@/services/everyday-tools/currency/types";
import {
  convertAmount,
  estimateExchangeFees,
  formatDecimalCurrency,
  getCustomRate,
  getReferenceRate,
  parsePositiveAmount,
  parsePositiveRate,
} from "@/utils/everyday-tools/currencyMath";
import { useTheme } from "@/theme/ThemeContext";
import * as Clipboard from "expo-clipboard";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Alert, ScrollView, Share, Switch, View } from "react-native";
import Svg, { Circle, Line, Polyline } from "react-native-svg";
import { useTranslation } from "react-i18next";
import { useFocusEffect } from "expo-router";

type PickerTarget = "from" | "to" | null;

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

export default function CurrencyConverterScreen() {
  const { t, i18n } = useTranslation();
  const { theme } = useTheme();
  const locale = i18n.language || "en-US";
  const [preferences, setPreferences] = useState<CurrencyPreferences | null>(
    null,
  );
  const [cache, setCache] =
    useState<Awaited<ReturnType<typeof exchangeRateService.readCache>>>(null);
  const [amount, setAmount] = useState("1");
  const [picker, setPicker] = useState<PickerTarget>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [rateValue, setRateValue] = useState("");
  const [rateSource, setRateSource] = useState("");
  const [feeFixed, setFeeFixed] = useState("0");
  const [feePercent, setFeePercent] = useState("0");
  const [markup, setMarkup] = useState("0");
  const [deductBefore, setDeductBefore] = useState(false);
  const [chartDays, setChartDays] = useState(30);
  const [expandedSections, setExpandedSections] = useState<
    Record<string, boolean>
  >({});

  const refreshRates = useCallback(async () => {
    setBusy(true);
    setError("");
    try {
      const next = await exchangeRateService.refresh();
      setCache(next);
    } catch (cause) {
      console.error("Could not refresh exchange rates:", cause);
      setError(t("everydayTools.currency.refreshFailed"));
    } finally {
      setBusy(false);
    }
  }, [t]);

  useEffect(() => {
    let active = true;
    void exchangeRateService
      .readCache()
      .then((nextCache) => {
        if (!active) return;
        setCache(nextCache);
        if (exchangeRateService.isStale(nextCache)) void refreshRates();
      })
      .catch((cause) => {
        console.error("Could not load currency converter:", cause);
        if (active) setError(t("everydayTools.currency.refreshFailed"));
      });
    return () => {
      active = false;
    };
  }, [refreshRates, t]);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      void loadCurrencyPreferences()
        .then((nextPreferences) => {
          if (active) setPreferences(nextPreferences);
        })
        .catch((cause) => {
          console.error("Could not reload currency preferences:", cause);
          if (active) setError(t("everydayTools.currency.refreshFailed"));
        });
      return () => {
        active = false;
      };
    }, [t]),
  );

  const persist = (next: CurrencyPreferences) => {
    setPreferences(next);
    void saveCurrencyPreferences(next).catch((cause) => {
      console.error("Could not save currency preferences:", cause);
      setError(t("everydayTools.currency.refreshFailed"));
    });
  };
  const baseCode = preferences?.baseCode ?? "USD";
  const targetCode = preferences?.targetCodes[0] ?? "MMK";
  const mode = preferences?.rateMode ?? "reference";
  const rates = cache?.dataset.rates ?? {};
  const rate = preferences
    ? getRate(baseCode, targetCode, mode, rates, preferences)
    : null;
  const reverseRate = preferences
    ? getRate(targetCode, baseCode, mode, rates, preferences)
    : null;
  const parsedAmount = parsePositiveAmount(amount);
  const converted =
    rate && parsedAmount ? convertAmount(parsedAmount, rate) : null;
  const localizedAmount = converted
    ? formatDecimalCurrency(converted, targetCode, locale)
    : "—";
  const usedReference = mode === "reference";
  const cacheStale = !cache || exchangeRateService.isStale(cache);
  const historyPoints = useMemo(() => {
    if (!cache) return [];
    const minTime = Date.now() - chartDays * 86_400_000;
    return cache.history
      .filter((snapshot) => snapshot.updatedAt >= minTime)
      .map((snapshot) => {
        const point = getReferenceRate(baseCode, targetCode, snapshot.rates);
        return point
          ? { at: snapshot.updatedAt, value: point.toNumber() }
          : null;
      })
      .filter((point): point is { at: number; value: number } => !!point)
      .sort((a, b) => a.at - b.at);
  }, [baseCode, chartDays, cache, targetCode]);

  function updatePreferences(
    updater: (current: CurrencyPreferences) => CurrencyPreferences,
  ) {
    if (preferences) persist(updater(preferences));
  }

  function toggleSection(section: string) {
    setExpandedSections((current) => ({
      ...current,
      [section]: !current[section],
    }));
  }

  function setCurrency(which: "from" | "to", code: string) {
    updatePreferences((current) => ({
      ...current,
      baseCode: which === "from" ? code : current.baseCode,
      targetCodes:
        which === "to"
          ? code === current.baseCode
            ? current.targetCodes
            : [
                code,
                ...current.targetCodes.filter(
                  (item) => item !== code && item !== current.baseCode,
                ),
              ].slice(0, 8)
          : current.targetCodes,
      recentCodes: [
        code,
        ...current.recentCodes.filter((item) => item !== code),
      ].slice(0, 12),
    }));
  }

  function saveConversion() {
    if (!preferences || !rate || !parsedAmount || !converted) return;
    const entry = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      fromCode: baseCode,
      toCode: targetCode,
      amount: parsedAmount.toString(),
      result: converted.toString(),
      rate: rate.toString(),
      mode,
      convertedAt: Date.now(),
    };
    updatePreferences((current) => ({
      ...current,
      conversions: [entry, ...current.conversions].slice(0, 100),
    }));
  }

  function saveCustomRate() {
    if (!preferences) return;
    const value = parsePositiveRate(rateValue);
    if (!value) {
      setError(t("everydayTools.currency.invalidRate"));
      return;
    }
    const kind = mode === "reference" ? "market" : mode;
    if (!rateSource.trim()) {
      setError(t("everydayTools.currency.sourceRequired"));
      return;
    }
    const record = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      fromCode: baseCode,
      toCode: targetCode,
      kind,
      value: value.toString(),
      source: rateSource.trim(),
      updatedAt: Date.now(),
    };
    updatePreferences((current) => ({
      ...current,
      customRates: [
        record,
        ...current.customRates.filter(
          (item) =>
            !(
              item.fromCode === baseCode &&
              item.toCode === targetCode &&
              item.kind === kind
            ),
        ),
      ].slice(0, 50),
      rateMode: kind,
    }));
    setError("");
    setRateValue("");
    setRateSource("");
  }

  const fixedFeeAmount = parsePositiveAmount(feeFixed);
  const percentageFee = parsePositiveAmount(feePercent);
  const rateMarkup = parsePositiveAmount(markup);
  const feeEstimate =
    rate && parsedAmount && fixedFeeAmount && percentageFee && rateMarkup
      ? estimateExchangeFees({
          amount: parsedAmount,
          rate,
          fixedFee: fixedFeeAmount,
          percentageFee,
          rateMarkupPercent: rateMarkup,
          deductFeesBeforeConversion: deductBefore,
        })
      : null;

  const chartCoordinates = useMemo(() => {
    if (historyPoints.length < 2) return "";
    const values = historyPoints.map((point) => point.value);
    const min = Math.min(...values);
    const max = Math.max(...values);
    const spread = max - min || max * 0.01 || 1;
    return values
      .map((value, index) => {
        const x = (index / (values.length - 1)) * 300;
        const y = 110 - ((value - min) / spread) * 100;
        return `${x},${y}`;
      })
      .join(" ");
  }, [historyPoints]);
  const firstRate = historyPoints[0]?.value;
  const lastRate = historyPoints.at(-1)?.value;
  const highRate = historyPoints.length
    ? Math.max(...historyPoints.map((point) => point.value))
    : null;
  const lowRate = historyPoints.length
    ? Math.min(...historyPoints.map((point) => point.value))
    : null;
  const percentChange =
    firstRate && lastRate ? ((lastRate - firstRate) / firstRate) * 100 : null;

  return (
    <ScreenShell title={t("everydayTools.currency.title")} settings>
      <ScrollView
        contentContainerStyle={commonStyles.content}
        keyboardShouldPersistTaps="handled"
      >
        <Panel>
          <View style={commonStyles.row}>
            <Field
              label={t("everydayTools.currency.amount")}
              value={amount}
              onChangeText={setAmount}
              keyboardType="decimal-pad"
            />
          </View>
          <View style={[commonStyles.row, { alignItems: "flex-end" }]}>
            <ChoiceButton
              label={t("everydayTools.currency.from")}
              value={baseCode}
              onPress={() => setPicker("from")}
            />
            <ActionButton
              label=""
              accessibilityLabel={t("everydayTools.currency.swap")}
              icon="swap-horizontal"
              variant="secondary"
              style={{
                width: 48,
                height: 48,
                padding: 0,
                alignSelf: "flex-end",
              }}
              onPress={() => {
                if (!preferences) return;
                const nextBase = targetCode;
                const nextTarget = baseCode;
                setAmount(converted?.toString() ?? amount);
                updatePreferences((current) => ({
                  ...current,
                  baseCode: nextBase,
                  targetCodes: [
                    nextTarget,
                    ...current.targetCodes.filter(
                      (code) => code !== nextTarget && code !== nextBase,
                    ),
                  ],
                }));
              }}
            />
            <ChoiceButton
              label={t("everydayTools.currency.to")}
              value={targetCode}
              onPress={() => setPicker("to")}
            />
          </View>
          <View style={{ gap: 4 }}>
            <ThemedText
              type={TextType.XXL}
              bold
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.65}
            >
              {localizedAmount}
            </ThemedText>
            <ThemedText type={TextType.XSM} style={{ color: theme.textTint }}>
              {rate
                ? `1 ${baseCode} = ${rate.toSignificantDigits(8).toString()} ${targetCode}`
                : t("everydayTools.currency.rateUnavailable")}
            </ThemedText>
            {reverseRate && (
              <ThemedText type={TextType.XSM} style={{ color: theme.textTint }}>
                {t("everydayTools.currency.reverseRate")}: 1 {targetCode} ={" "}
                {reverseRate.toSignificantDigits(8).toString()} {baseCode}
              </ThemedText>
            )}
            <ActionButton
              label={t("everydayTools.currency.copyResult")}
              icon="copy-outline"
              variant="secondary"
              compact
              style={{ alignSelf: "flex-end" }}
              disabled={!converted}
              onPress={() => void Clipboard.setStringAsync(localizedAmount)}
            />
          </View>
        </Panel>

        <DisclosurePanel
          title={t("everydayTools.currency.conversionActions")}
          expanded={!!expandedSections.actions}
          onToggle={() => toggleSection("actions")}
        >
          <View style={commonStyles.wrap}>
            <ActionButton
              label={t("everydayTools.currency.saveConversion")}
              icon="bookmark-outline"
              variant="secondary"
              compact
              disabled={!converted}
              onPress={saveConversion}
            />
            <ActionButton
              label={t("everydayTools.currency.shareResult")}
              icon="share-outline"
              variant="secondary"
              compact
              disabled={!converted}
              onPress={() =>
                void Share.share({
                  message: `${amount} ${baseCode} = ${localizedAmount}\n${t("everydayTools.currency.notTransactionQuote")}`,
                })
              }
            />
            <ActionButton
              label={t("everydayTools.currency.favoritePair")}
              icon={
                preferences?.favoritePairs.some(
                  (pair) =>
                    pair.fromCode === baseCode && pair.toCode === targetCode,
                )
                  ? "star"
                  : "star-outline"
              }
              variant="secondary"
              compact
              onPress={() => {
                const exists = preferences?.favoritePairs.some(
                  (pair) =>
                    pair.fromCode === baseCode && pair.toCode === targetCode,
                );
                updatePreferences((current) => ({
                  ...current,
                  favoritePairs: exists
                    ? current.favoritePairs.filter(
                        (pair) =>
                          !(
                            pair.fromCode === baseCode &&
                            pair.toCode === targetCode
                          ),
                      )
                    : [
                        { fromCode: baseCode, toCode: targetCode },
                        ...current.favoritePairs,
                      ],
                }));
              }}
            />
          </View>
          {preferences?.favoritePairs.length ? (
            <View style={{ gap: 5 }}>
              <Label>{t("everydayTools.currency.favorites")}</Label>
              <View style={commonStyles.wrap}>
                {preferences.favoritePairs.map((pair) => (
                  <ActionButton
                    key={`${pair.fromCode}:${pair.toCode}`}
                    label={`${pair.fromCode} → ${pair.toCode}`}
                    variant="secondary"
                    compact
                    onPress={() =>
                      updatePreferences((current) => ({
                        ...current,
                        baseCode: pair.fromCode,
                        targetCodes: [
                          pair.toCode,
                          ...current.targetCodes.filter(
                            (code) =>
                              code !== pair.fromCode && code !== pair.toCode,
                          ),
                        ].slice(0, 8),
                      }))
                    }
                  />
                ))}
              </View>
            </View>
          ) : null}
        </DisclosurePanel>

        <DisclosurePanel
          title={t("everydayTools.currency.rateSource")}
          expanded={!!expandedSections.source}
          onToggle={() => toggleSection("source")}
        >
          <View style={[commonStyles.row, { justifyContent: "space-between" }]}>
            <ThemedText type={TextType.SM} style={{ flex: 1 }}>
              {usedReference
                ? t("everydayTools.currency.referenceRateSource")
                : (preferences?.customRates.find(
                    (item) =>
                      item.fromCode === baseCode &&
                      item.toCode === targetCode &&
                      item.kind === mode,
                  )?.source ?? t("everydayTools.currency.customOnly"))}
            </ThemedText>
            <ActionButton
              label={
                busy
                  ? t("everydayTools.currency.refreshing")
                  : t("everydayTools.currency.refresh")
              }
              icon="refresh"
              variant="secondary"
              disabled={busy}
              onPress={() => void refreshRates()}
            />
          </View>
          <ThemedText type={TextType.XSM} style={{ color: theme.textTint }}>
            {cache?.dataset.updatedAt
              ? `${t("everydayTools.currency.lastUpdated")}: ${new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short" }).format(cache.dataset.updatedAt)}`
              : t("everydayTools.currency.referenceUnavailable")}
            {cacheStale ? ` · ${t("everydayTools.currency.stale")}` : ""}
          </ThemedText>
          <ThemedText type={TextType.XSM} style={{ color: theme.textTint }}>
            {t("everydayTools.currency.providerAttribution")}
          </ThemedText>
          {error ? (
            <ThemedText type={TextType.SM} style={{ color: theme.error }}>
              {error}
            </ThemedText>
          ) : null}
          <ThemedText type={TextType.XSM} style={{ color: theme.error }}>
            {t("everydayTools.currency.rateWarning")}
          </ThemedText>
          <ThemedText type={TextType.XSM} style={{ color: theme.textTint }}>
            {t("everydayTools.currency.notTransactionQuote")}
          </ThemedText>
        </DisclosurePanel>

        <DisclosurePanel
          title={t("everydayTools.currency.customRates")}
          expanded={!!expandedSections.customRates}
          onToggle={() => toggleSection("customRates")}
        >
          <ThemedText type={TextType.SM} style={{ color: theme.textTint }}>
            {t("everydayTools.currency.customRateHelp")}
          </ThemedText>
          <View style={commonStyles.row}>
            <Field
              label={t("everydayTools.currency.rateValue")}
              value={rateValue}
              onChangeText={setRateValue}
              keyboardType="decimal-pad"
            />
            <Field
              label={t("everydayTools.currency.source")}
              value={rateSource}
              onChangeText={setRateSource}
              placeholder={t("everydayTools.currency.sourcePlaceholder")}
            />
          </View>
          <ActionButton
            label={t("everydayTools.currency.saveRate")}
            icon="save-outline"
            onPress={saveCustomRate}
          />
          {preferences?.customRates
            .filter(
              (item) =>
                item.fromCode === baseCode && item.toCode === targetCode,
            )
            .map((item) => (
              <View
                key={item.id}
                style={[commonStyles.row, { justifyContent: "space-between" }]}
              >
                <ThemedText type={TextType.SM}>
                  {item.kind}: {item.value} · {item.source}
                </ThemedText>
                <ActionButton
                  label={t("everydayTools.currency.deleteRate")}
                  icon="trash-outline"
                  variant="secondary"
                  onPress={() =>
                    Alert.alert(
                      t("everydayTools.currency.deleteRate"),
                      t("everydayTools.currency.deleteRateConfirm"),
                      [
                        {
                          text: t("everydayTools.confirmCancel"),
                          style: "cancel",
                        },
                        {
                          text: t("everydayTools.confirmDelete"),
                          style: "destructive",
                          onPress: () =>
                            updatePreferences((current) => ({
                              ...current,
                              customRates: current.customRates.filter(
                                (rateItem) => rateItem.id !== item.id,
                              ),
                            })),
                        },
                      ],
                    )
                  }
                />
              </View>
            ))}
          <ThemedText type={TextType.XSM} style={{ color: theme.textTint }}>
            {t("everydayTools.currency.officialNotVerified")}
          </ThemedText>
        </DisclosurePanel>

        <DisclosurePanel
          title={t("everydayTools.currency.multiCurrency")}
          expanded={!!expandedSections.multiCurrency}
          onToggle={() => toggleSection("multiCurrency")}
        >
          <View style={commonStyles.wrap}>
            {preferences?.targetCodes.map((code) => (
              <ActionButton
                key={code}
                label={code}
                variant={code === targetCode ? "primary" : "secondary"}
                onPress={() => setCurrency("to", code)}
              />
            ))}
            <ActionButton
              label={t("everydayTools.currency.addTarget")}
              icon="add"
              variant="secondary"
              onPress={() => setPicker("to")}
            />
          </View>
          {preferences?.targetCodes.length === 0 && (
            <ThemedText type={TextType.SM}>
              {t("everydayTools.currency.noTargets")}
            </ThemedText>
          )}
          {preferences?.showMultiCurrency &&
            preferences.targetCodes
              .filter((code) => code !== targetCode)
              .map((code) => {
                const otherRate = getRate(
                  baseCode,
                  code,
                  mode,
                  rates,
                  preferences,
                );
                const result =
                  otherRate && parsedAmount
                    ? convertAmount(parsedAmount, otherRate)
                    : null;
                return (
                  <View
                    key={code}
                    style={[
                      commonStyles.row,
                      { justifyContent: "space-between" },
                    ]}
                  >
                    <ThemedText bold>{code}</ThemedText>
                    <ThemedText>
                      {result
                        ? formatDecimalCurrency(result, code, locale)
                        : "—"}
                    </ThemedText>
                    <ActionButton
                      label={t("everydayTools.currency.removeTarget")}
                      icon="close"
                      variant="secondary"
                      onPress={() =>
                        updatePreferences((current) => ({
                          ...current,
                          targetCodes: current.targetCodes.filter(
                            (item) => item !== code,
                          ),
                        }))
                      }
                    />
                  </View>
                );
              })}
          <ActionButton
            label={t("everydayTools.currency.copyAll")}
            icon="copy-outline"
            variant="secondary"
            onPress={() => {
              if (!parsedAmount || !preferences) return;
              const text = preferences.targetCodes
                .flatMap((code) => {
                  const targetRate = getRate(
                    baseCode,
                    code,
                    mode,
                    rates,
                    preferences,
                  );
                  return targetRate
                    ? [
                        `${amount} ${baseCode} = ${formatDecimalCurrency(convertAmount(parsedAmount, targetRate), code, locale)}`,
                      ]
                    : [];
                })
                .join("\n");
              void Clipboard.setStringAsync(text);
            }}
          />
        </DisclosurePanel>

        <DisclosurePanel
          title={t("everydayTools.currency.feeCalculator")}
          expanded={!!expandedSections.fees}
          onToggle={() => toggleSection("fees")}
        >
          <View style={commonStyles.row}>
            <Field
              label={t("everydayTools.currency.fixedFee")}
              value={feeFixed}
              onChangeText={setFeeFixed}
              keyboardType="decimal-pad"
            />
            <Field
              label={t("everydayTools.currency.percentageFee")}
              value={feePercent}
              onChangeText={setFeePercent}
              keyboardType="decimal-pad"
            />
          </View>
          <Field
            label={t("everydayTools.currency.rateMarkup")}
            value={markup}
            onChangeText={setMarkup}
            keyboardType="decimal-pad"
          />
          <View style={[commonStyles.row, { justifyContent: "space-between" }]}>
            <Label>{t("everydayTools.currency.feesBefore")}</Label>
            <Switch value={deductBefore} onValueChange={setDeductBefore} />
          </View>
          {feeEstimate && (
            <View style={{ gap: 4 }}>
              <ThemedText type={TextType.SM}>
                {t("everydayTools.currency.gross")}:{" "}
                {formatDecimalCurrency(
                  feeEstimate.grossConverted,
                  targetCode,
                  locale,
                )}
              </ThemedText>
              <ThemedText type={TextType.SM}>
                {t("everydayTools.currency.totalFees")}:{" "}
                {formatDecimalCurrency(
                  feeEstimate.fixedFee,
                  deductBefore ? baseCode : targetCode,
                  locale,
                )}
              </ThemedText>
              <ThemedText bold>
                {t("everydayTools.currency.received")}:{" "}
                {formatDecimalCurrency(
                  feeEstimate.received,
                  targetCode,
                  locale,
                )}
              </ThemedText>
              <ThemedText type={TextType.XSM}>
                {t("everydayTools.currency.effectiveRate")}:{" "}
                {feeEstimate.effectiveRate.toSignificantDigits(8).toString()}
              </ThemedText>
            </View>
          )}
          <ThemedText type={TextType.XSM} style={{ color: theme.textTint }}>
            {t("everydayTools.currency.feeDisclaimer")}
          </ThemedText>
        </DisclosurePanel>

        <DisclosurePanel
          title={t("everydayTools.currency.chart")}
          expanded={!!expandedSections.chart}
          onToggle={() => toggleSection("chart")}
        >
          <View style={[commonStyles.row, { justifyContent: "space-between" }]}>
            <View style={commonStyles.row}>
              {[7, 30, 90, 180, 365].map((days) => (
                <ActionButton
                  key={days}
                  label={days === 180 ? "6M" : days === 365 ? "1Y" : `${days}D`}
                  variant={chartDays === days ? "primary" : "secondary"}
                  onPress={() => setChartDays(days)}
                />
              ))}
            </View>
          </View>
          {historyPoints.length > 1 ? (
            <>
              <Svg width="100%" height={126} viewBox="0 0 300 120">
                <Line
                  x1="0"
                  y1="110"
                  x2="300"
                  y2="110"
                  stroke={theme.outlineVariant}
                  strokeWidth="1"
                />
                <Polyline
                  points={chartCoordinates}
                  fill="none"
                  stroke={theme.primary}
                  strokeWidth="3"
                />
                <Circle
                  cx="300"
                  cy={Number(
                    chartCoordinates.split(" ").at(-1)?.split(",")[1] ?? 10,
                  )}
                  r="4"
                  fill={theme.primary}
                />
              </Svg>
              <ThemedText type={TextType.XSM} style={{ color: theme.textTint }}>
                {t("everydayTools.currency.localHistory")}:{" "}
                {historyPoints.length} ·{" "}
                {t("everydayTools.currency.startingRate")}{" "}
                {firstRate?.toPrecision(5)} →{" "}
                {t("everydayTools.currency.endingRate")}{" "}
                {lastRate?.toPrecision(5)}
              </ThemedText>
              <ThemedText type={TextType.XSM} style={{ color: theme.textTint }}>
                {t("everydayTools.currency.high")} {highRate?.toPrecision(5)} ·{" "}
                {t("everydayTools.currency.low")} {lowRate?.toPrecision(5)} ·{" "}
                {t("everydayTools.currency.change")}{" "}
                {percentChange === null
                  ? "—"
                  : `${percentChange > 0 ? "+" : ""}${percentChange.toFixed(2)}%`}
              </ThemedText>
            </>
          ) : (
            <ThemedText type={TextType.SM} style={{ color: theme.textTint }}>
              {t("everydayTools.currency.chartEmpty")}
            </ThemedText>
          )}
        </DisclosurePanel>

        <DisclosurePanel
          title={t("everydayTools.currency.history")}
          expanded={!!expandedSections.history}
          onToggle={() => toggleSection("history")}
        >
          <View style={[commonStyles.row, { justifyContent: "space-between" }]}>
            <ActionButton
              label={t("everydayTools.currency.clearHistory")}
              icon="trash-outline"
              variant="secondary"
              onPress={() =>
                Alert.alert(
                  t("everydayTools.currency.clearHistory"),
                  t("everydayTools.currency.clearHistoryConfirm"),
                  [
                    { text: t("everydayTools.confirmCancel"), style: "cancel" },
                    {
                      text: t("everydayTools.confirmDelete"),
                      style: "destructive",
                      onPress: () =>
                        updatePreferences((current) => ({
                          ...current,
                          conversions: [],
                        })),
                    },
                  ],
                )
              }
            />
          </View>
          {!preferences?.conversions.length ? (
            <ThemedText type={TextType.SM} style={{ color: theme.textTint }}>
              {t("everydayTools.currency.historyEmpty")}
            </ThemedText>
          ) : (
            preferences.conversions.slice(0, 12).map((entry) => (
              <View
                key={entry.id}
                style={[commonStyles.row, { justifyContent: "space-between" }]}
              >
                <View style={{ flex: 1 }}>
                  <ThemedText bold>
                    {entry.amount} {entry.fromCode} → {entry.result}{" "}
                    {entry.toCode}
                  </ThemedText>
                  <ThemedText
                    type={TextType.XSM}
                    style={{ color: theme.textTint }}
                  >
                    {new Intl.DateTimeFormat(locale, {
                      dateStyle: "medium",
                      timeStyle: "short",
                    }).format(entry.convertedAt)}
                  </ThemedText>
                </View>
                <ActionButton
                  label={t("everydayTools.currency.copyResult")}
                  icon="copy-outline"
                  variant="quiet"
                  onPress={() =>
                    void Clipboard.setStringAsync(
                      `${entry.amount} ${entry.fromCode} = ${entry.result} ${entry.toCode}`,
                    )
                  }
                />
              </View>
            ))
          )}
        </DisclosurePanel>
      </ScrollView>
      <CurrencyPicker
        visible={picker !== null}
        locale={locale}
        selected={picker === "from" ? baseCode : targetCode}
        favorites={preferences?.favoriteCodes ?? []}
        recentCodes={preferences?.recentCodes ?? []}
        searchPlaceholder={t("everydayTools.currency.searchCurrency")}
        emptyMessage={t("everydayTools.currency.noCurrencyResults")}
        closeLabel={t("everydayTools.closePicker")}
        favoriteLabel={t("everydayTools.currency.favorite")}
        unfavoriteLabel={t("everydayTools.currency.unfavorite")}
        sectionLabels={{
          favorites: t("everydayTools.currency.favorites"),
          recent: t("everydayTools.currency.recent"),
          popular: t("everydayTools.currency.popular"),
          all: t("everydayTools.currency.all"),
        }}
        onSelect={(code) => picker && setCurrency(picker, code)}
        onToggleFavorite={(code) =>
          updatePreferences((current) => ({
            ...current,
            favoriteCodes: current.favoriteCodes.includes(code)
              ? current.favoriteCodes.filter((item) => item !== code)
              : [...current.favoriteCodes, code],
          }))
        }
        onClose={() => setPicker(null)}
      />
    </ScreenShell>
  );
}
