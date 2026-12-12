import {
  ActionButton,
  DisclosurePanel,
  Field,
  commonStyles,
} from "@/components/everyday-tools/ui";
import { TextType, ThemedText } from "@/components/ThemedText";
import type {
  CurrencyPreferences,
  RateMode,
} from "@/services/everyday-tools/currency/types";
import { parsePositiveRate } from "@/utils/everyday-tools/currencyMath";
import { useTheme } from "@/theme/ThemeContext";
import { useState } from "react";
import { Alert, View } from "react-native";
import { useTranslation } from "react-i18next";

export default function CurrencyRateEditor({
  expanded,
  onToggle,
  preferences,
  baseCode,
  targetCode,
  hasSelectedTarget,
  mode,
  updatePreferences,
  setError,
}: {
  expanded: boolean;
  onToggle: () => void;
  preferences: CurrencyPreferences | null;
  baseCode: string;
  targetCode: string;
  hasSelectedTarget: boolean;
  mode: RateMode;
  updatePreferences: (
    update: (current: CurrencyPreferences) => CurrencyPreferences,
  ) => void;
  setError: (error: string) => void;
}) {
  const { t } = useTranslation();
  const { theme } = useTheme();
  const [rateValue, setRateValue] = useState("");
  const [rateSource, setRateSource] = useState("");
  function saveCustomRate() {
    if (!preferences || !hasSelectedTarget) return;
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

  return (
    <DisclosurePanel
      title={t("everydayTools.currency.customRates")}
      expanded={expanded}
      onToggle={onToggle}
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
        disabled={!hasSelectedTarget}
        onPress={saveCustomRate}
      />
      {preferences?.customRates
        .filter(
          (item) => item.fromCode === baseCode && item.toCode === targetCode,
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
  );
}
