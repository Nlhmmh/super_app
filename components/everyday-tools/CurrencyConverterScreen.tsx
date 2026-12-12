import {
  getCurrencyConversion,
  getCurrencyFeeEstimate,
} from "@/utils/everyday-tools/currencyConversion";
import CurrencyRateEditor from "./CurrencyRateEditor";
import CurrencyHistoryChart from "./CurrencyHistoryChart";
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
import { exchangeRateService } from "@/services/everyday-tools/currency/exchangeRateClient";
import type { CurrencyPreferences } from "@/services/everyday-tools/currency/types";
import { formatDecimalCurrency } from "@/utils/everyday-tools/currencyMath";
import { useTheme } from "@/theme/ThemeContext";
import * as Clipboard from "expo-clipboard";
import { Ionicons } from "@expo/vector-icons";
import { useState } from "react";
import { Alert, ScrollView, Share, Switch, View } from "react-native";
import { useTranslation } from "react-i18next";
import { useCurrencyRates } from "@/hooks/everyday-tools/useCurrencyRates";

type PickerTarget = "from" | "to" | null;

export default function CurrencyConverterScreen() {
  const { t, i18n } = useTranslation();
  const { theme } = useTheme();
  const locale = i18n.language || "en-US";
  const [amount, setAmount] = useState("1");
  const [picker, setPicker] = useState<PickerTarget>(null);
  const [feeFixed, setFeeFixed] = useState("0");
  const [feePercent, setFeePercent] = useState("0");
  const [markup, setMarkup] = useState("0");
  const [deductBefore, setDeductBefore] = useState(false);
  const [expandedSections, setExpandedSections] = useState<
    Record<string, boolean>
  >({});

  const { preferences, cache, busy, error, setError, refreshRates, persist } =
    useCurrencyRates();
  const {
    baseCode,
    targetCode,
    mode,
    hasSelectedTarget,
    rate,
    parsedAmount,
    converted,
    targetResults,
  } = getCurrencyConversion(preferences, cache?.dataset.rates ?? {}, amount);
  const allResultsText = targetResults
    .flatMap(({ code, result }) =>
      result
        ? [
            `${amount} ${baseCode} = ${formatDecimalCurrency(result, code, locale)}`,
          ]
        : [],
    )
    .join("\n");
  const usedReference = mode === "reference";
  const cacheStale = !cache || exchangeRateService.isStale(cache);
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
    updatePreferences((current) => {
      const targetCodes =
        which === "from"
          ? current.targetCodes.includes(code)
            ? [
                current.baseCode,
                ...current.targetCodes.filter(
                  (item) => item !== code && item !== current.baseCode,
                ),
              ]
            : current.targetCodes.filter((item) => item !== code)
          : code === current.baseCode
            ? current.targetCodes
            : [
                code,
                ...current.targetCodes.filter(
                  (item) => item !== code && item !== current.baseCode,
                ),
              ].slice(0, 8);
      return {
        ...current,
        baseCode: which === "from" ? code : current.baseCode,
        targetCodes,
        recentCodes: [
          code,
          ...current.recentCodes.filter((item) => item !== code),
        ].slice(0, 12),
      };
    });
  }

  function removeTarget(code: string) {
    updatePreferences((current) => ({
      ...current,
      targetCodes: current.targetCodes.filter((item) => item !== code),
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

  const feeEstimate = getCurrencyFeeEstimate(
    rate,
    parsedAmount,
    feeFixed,
    feePercent,
    markup,
    deductBefore,
  );
  const resultColors = [
    {
      background: theme.primaryContainer,
      foreground: theme.onPrimaryContainer,
      accent: theme.primary,
    },
    {
      background: theme.secondaryContainer,
      foreground: theme.onSecondaryContainer,
      accent: theme.secondary,
    },
    {
      background: theme.tertiaryContainer,
      foreground: theme.onTertiaryContainer,
      accent: theme.tertiary,
    },
  ];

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
          <View style={commonStyles.row}>
            <ChoiceButton
              label={t("everydayTools.currency.from")}
              value={baseCode}
              onPress={() => setPicker("from")}
            />
          </View>
          <View style={{ gap: 10 }}>
            <ThemedText type={TextType.L} bold>
              {t("everydayTools.currency.multiCurrency")}
            </ThemedText>
            <View style={commonStyles.wrap}>
              {preferences?.targetCodes.map((code) => (
                <ActionButton
                  key={code}
                  label={code}
                  variant={code === targetCode ? "primary" : "secondary"}
                  selected={code === targetCode}
                  compact
                  style={{ minHeight: 44 }}
                  onPress={() => setCurrency("to", code)}
                />
              ))}
            </View>
          </View>
          <View style={[commonStyles.row, { gap: 10 }]}>
            <View
              style={{
                width: 40,
                height: 40,
                alignItems: "center",
                justifyContent: "center",
                borderRadius: 14,
                backgroundColor: theme.primaryContainer,
              }}
            >
              <Ionicons
                name="sparkles-outline"
                size={21}
                color={theme.onPrimaryContainer}
              />
            </View>
            <ThemedText type={TextType.L} bold>
              {t("everydayTools.currency.convertedAmounts")}
            </ThemedText>
          </View>
          {targetResults.map(({ code, rate: targetRate, result }, index) => {
            const colors = resultColors[index % resultColors.length];
            return (
              <View
                key={code}
                style={[
                  commonStyles.row,
                  {
                    justifyContent: "space-between",
                    paddingHorizontal: 12,
                    paddingVertical: 10,
                    gap: 8,
                    borderRadius: 14,
                    borderWidth: 1,
                    borderColor: theme.outlineVariant,
                    borderLeftWidth: 4,
                    borderLeftColor: colors.accent,
                    backgroundColor: colors.background,
                  },
                ]}
              >
                <View style={{ flex: 1, gap: 2 }}>
                  <ThemedText bold style={{ color: colors.foreground }}>
                    {code}
                  </ThemedText>
                  <ThemedText
                    type={TextType.XSM}
                    style={{ color: theme.textTint }}
                  >
                    {targetRate
                      ? `1 ${baseCode} = ${targetRate.toSignificantDigits(8).toString()} ${code}`
                      : t("everydayTools.currency.rateUnavailable")}
                  </ThemedText>
                </View>
                <ThemedText
                  type={TextType.L}
                  bold
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  minimumFontScale={0.7}
                  style={{
                    flexShrink: 1,
                    textAlign: "right",
                    color: colors.foreground,
                  }}
                >
                  {result ? formatDecimalCurrency(result, code, locale) : "—"}
                </ThemedText>
                <ActionButton
                  label=""
                  accessibilityLabel={`${t("everydayTools.currency.removeTarget")} ${code}`}
                  icon="close"
                  variant="secondary"
                  compact
                  style={{ width: 44, minHeight: 44, paddingHorizontal: 4 }}
                  onPress={() => removeTarget(code)}
                />
              </View>
            );
          })}
          {preferences && targetResults.length === 0 ? (
            <ThemedText type={TextType.SM}>
              {t("everydayTools.currency.noTargets")}
            </ThemedText>
          ) : null}
          {preferences ? (
            <ActionButton
              label={t("everydayTools.currency.addTarget")}
              icon="add"
              variant="secondary"
              style={{ minHeight: 44 }}
              onPress={() => setPicker("to")}
            />
          ) : null}
          <ActionButton
            label={t("everydayTools.currency.copyAll")}
            icon="copy-outline"
            variant="secondary"
            compact
            style={{ alignSelf: "flex-end", minHeight: 44 }}
            disabled={!allResultsText}
            onPress={() => void Clipboard.setStringAsync(allResultsText)}
          />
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
              disabled={!allResultsText}
              onPress={() =>
                void Share.share({
                  message: `${allResultsText}\n${t("everydayTools.currency.notTransactionQuote")}`,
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
              disabled={!hasSelectedTarget}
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

        <CurrencyRateEditor
          expanded={!!expandedSections.customRates}
          onToggle={() => toggleSection("customRates")}
          preferences={preferences}
          baseCode={baseCode}
          targetCode={targetCode}
          hasSelectedTarget={hasSelectedTarget}
          mode={mode}
          updatePreferences={updatePreferences}
          setError={setError}
        />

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

        <CurrencyHistoryChart
          expanded={!!expandedSections.chart}
          onToggle={() => toggleSection("chart")}
          snapshots={cache?.history}
          baseCode={baseCode}
          targetCode={targetCode}
          hasSelectedTarget={hasSelectedTarget}
        />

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
