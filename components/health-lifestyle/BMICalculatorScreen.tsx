import { useBmiCalculator } from "@/hooks/health-lifestyle/useBmiCalculator";
import { TextType, ThemedText } from "@/components/ThemedText";
import { useFeatureUsage } from "@/features/useFeatureUsage";
import { formatMeasurement } from "@/utils/health-lifestyle/measurementConversion";
import type {
  BmiResult,
  OptionalSex,
} from "@/utils/health-lifestyle/healthTypes";
import { useTheme } from "@/theme/ThemeContext";
import { router } from "expo-router";
import { useEffect, useRef } from "react";
import { Animated, View } from "react-native";
import { useTranslation } from "react-i18next";
import {
  HealthButton,
  HealthCard,
  HealthChoice,
  HealthField,
  HealthHeading,
  HealthNotice,
  HealthPage,
  HealthStat,
  formatNumber,
} from "./HealthUI";

const OPTIONAL_SEXES: OptionalSex[] = ["unspecified", "female", "male"];
const BMI_SCALE_SEGMENTS = [
  { key: "underweight", width: "37%", color: "#4F87B8" },
  { key: "healthy", width: "13%", color: "#368C63" },
  { key: "overweight", width: "10%", color: "#D6A631" },
  { key: "obesityClassI", width: "10%", color: "#D77A33" },
  { key: "obesityClassII", width: "10%", color: "#BE594B" },
  { key: "obesityClassIII", width: "20%", color: "#923D50" },
] as const;

function BmiScale({ result, label }: { result: BmiResult; label: string }) {
  const { theme } = useTheme();
  const { t } = useTranslation();
  const progress = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(progress, {
      toValue: Math.min(1, Math.max(0, result.bmi / 50)),
      duration: 450,
      useNativeDriver: false,
    }).start();
  }, [progress, result.bmi]);

  return (
    <View
      accessibilityRole="image"
      accessibilityLabel={`${label}: ${result.bmi.toFixed(1)}. ${result.classification}`}
      style={{ gap: 12 }}
    >
      <View style={{ paddingTop: 16 }}>
        <View
          style={{
            height: 14,
            flexDirection: "row",
            overflow: "hidden",
            borderRadius: 8,
          }}
        >
          {BMI_SCALE_SEGMENTS.map((segment) => (
            <View
              key={segment.key}
              style={{ width: segment.width, backgroundColor: segment.color }}
            />
          ))}
        </View>
        <Animated.View
          accessibilityElementsHidden
          style={{
            position: "absolute",
            top: 7,
            left: progress.interpolate({
              inputRange: [0, 1],
              outputRange: ["0%", "100%"],
            }),
            width: 18,
            height: 30,
            borderRadius: 9,
            borderWidth: 3,
            borderColor: theme.surface,
            backgroundColor: theme.text,
            marginLeft: -9,
          }}
        />
      </View>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        {BMI_SCALE_SEGMENTS.map((segment) => (
          <View
            key={segment.key}
            style={{
              flexDirection: "row",
              alignItems: "center",
              gap: 5,
              minWidth: "30%",
            }}
          >
            <View
              style={{
                width: 10,
                height: 10,
                borderRadius: 5,
                backgroundColor: segment.color,
              }}
            />
            <ThemedText type={TextType.XSM}>
              {t(labelForClassification(segment.key))}
            </ThemedText>
          </View>
        ))}
      </View>
    </View>
  );
}

function labelForClassification(
  classification: (typeof BMI_SCALE_SEGMENTS)[number]["key"],
): string {
  const labels: Record<string, string> = {
    underweight: "healthLifestyle.bmi.classifications.underweight",
    healthy: "healthLifestyle.bmi.classifications.healthy",
    overweight: "healthLifestyle.bmi.classifications.overweight",
    obesityClassI: "healthLifestyle.bmi.classifications.obesityClassI",
    obesityClassII: "healthLifestyle.bmi.classifications.obesityClassII",
    obesityClassIII: "healthLifestyle.bmi.classifications.obesityClassIII",
  };
  return labels[classification];
}

export default function BMICalculatorScreen() {
  useFeatureUsage("bmi-calculator");
  const { t } = useTranslation();
  const { theme } = useTheme();
  const {
    units,
    age,
    setAge,
    clearResult,
    sex,
    setSex,
    changeUnits,
    height,
    setHeight,
    inches,
    setInches,
    weight,
    setWeight,
    inputError,
    operationError,
    calculate,
    result,
    calculatedAt,
    settings,
    saved,
    saveResult,
  } = useBmiCalculator();
  const displayWeight = (kg: number) =>
    units === "metric"
      ? formatMeasurement(kg, units)
      : formatMeasurement(kg * 2.2046226218, units);

  return (
    <HealthPage title={t("healthLifestyle.bmi.title")} showHelp>
      <ThemedText type={TextType.SM}>
        {t("healthLifestyle.bmi.description")}
      </ThemedText>
      <HealthCard>
        <HealthHeading>{t("healthLifestyle.calculatorInputs")}</HealthHeading>
        <HealthField
          label={t("healthLifestyle.age")}
          value={age}
          onChangeText={(value) => {
            setAge(value);
            clearResult();
          }}
          unit={t("healthLifestyle.units.years")}
          keyboardType="number-pad"
        />
        <ThemedText bold>{t("healthLifestyle.bmi.optionalSex")}</ThemedText>
        <View style={{ flexDirection: "row", gap: 8 }}>
          {OPTIONAL_SEXES.map((value) => (
            <HealthChoice
              key={value}
              label={t(`healthLifestyle.sex.${value}`)}
              selected={sex === value}
              onPress={() => {
                setSex(value);
                clearResult();
              }}
            />
          ))}
        </View>
        <ThemedText type={TextType.SM}>
          {t("healthLifestyle.bmi.sexNotUsed")}
        </ThemedText>
        <ThemedText bold>{t("healthLifestyle.measurementSystem")}</ThemedText>
        <View style={{ flexDirection: "row", gap: 8 }}>
          {(["metric", "imperial"] as const).map((value) => (
            <HealthChoice
              key={value}
              label={t(`healthLifestyle.units.${value}`)}
              selected={units === value}
              onPress={() => changeUnits(value)}
            />
          ))}
        </View>
        {units === "metric" ? (
          <HealthField
            label={t("healthLifestyle.height")}
            value={height}
            onChangeText={(value) => {
              setHeight(value);
              clearResult();
            }}
            unit={t("healthLifestyle.units.cm")}
          />
        ) : (
          <View style={{ flexDirection: "row", gap: 8 }}>
            <View style={{ flex: 1 }}>
              <HealthField
                label={t("healthLifestyle.height")}
                value={height}
                onChangeText={(value) => {
                  setHeight(value);
                  clearResult();
                }}
                unit={t("healthLifestyle.units.ft")}
                keyboardType="number-pad"
              />
            </View>
            <View style={{ flex: 1 }}>
              <HealthField
                label={t("healthLifestyle.inches")}
                value={inches}
                onChangeText={(value) => {
                  setInches(value);
                  clearResult();
                }}
                unit={t("healthLifestyle.units.in")}
              />
            </View>
          </View>
        )}
        <HealthField
          label={t("healthLifestyle.weight")}
          value={weight}
          onChangeText={(value) => {
            setWeight(value);
            clearResult();
          }}
          unit={
            units === "metric"
              ? t("healthLifestyle.units.kg")
              : t("healthLifestyle.units.lb")
          }
        />
        {inputError ? (
          <HealthNotice tone="error">{inputError}</HealthNotice>
        ) : null}
        {operationError ? (
          <HealthNotice tone="error">{operationError}</HealthNotice>
        ) : null}
        <HealthButton
          label={t("healthLifestyle.bmi.calculate")}
          onPress={calculate}
        />
        <HealthButton
          label={t("healthLifestyle.profileTitle")}
          variant="secondary"
          onPress={() => router.push("/health-lifestyle/profile" as never)}
        />
      </HealthCard>

      {result ? (
        <HealthCard>
          <ThemedText type={TextType.SM} style={{ color: theme.textTint }}>
            {t("healthLifestyle.bmi.result")}
          </ThemedText>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
            <HealthStat label="BMI" value={result.bmi.toFixed(1)} />
            <HealthStat
              label={t("healthLifestyle.bmi.classification")}
              value={t(
                `healthLifestyle.bmi.classifications.${result.classification}`,
              )}
            />
          </View>
          <BmiScale result={result} label={t("healthLifestyle.bmi.scale")} />
          <ThemedText>
            {t(`healthLifestyle.bmi.explanations.${result.classification}`)}
          </ThemedText>
          <ThemedText>
            {t("healthLifestyle.bmi.referenceWeight", {
              min: displayWeight(result.healthyWeightMinKg),
              max: displayWeight(result.healthyWeightMaxKg),
              unit:
                units === "metric"
                  ? t("healthLifestyle.units.kg")
                  : t("healthLifestyle.units.lb"),
            })}
          </ThemedText>
          <ThemedText>
            {t(`healthLifestyle.bmi.weightPosition.${result.weightPosition}`, {
              percent: formatNumber(result.weightPositionPercent, 0),
            })}
          </ThemedText>
          {Number(age) >= 18 && Number(age) < 20 ? (
            <HealthNotice tone="warning">
              {t("healthLifestyle.bmi.youngAdultNote")}
            </HealthNotice>
          ) : null}
          <ThemedText type={TextType.SM}>
            {t("healthLifestyle.bmi.formula")}
          </ThemedText>
          {calculatedAt !== null ? (
            <ThemedText type={TextType.SM}>
              {t("healthLifestyle.calculatedAt", {
                date: new Date(calculatedAt).toLocaleString(),
              })}
            </ThemedText>
          ) : null}
          <HealthNotice>{t("healthLifestyle.disclaimer")}</HealthNotice>
          {settings?.historyEnabled ? (
            <HealthButton
              label={
                saved
                  ? t("healthLifestyle.saved")
                  : t("healthLifestyle.saveCalculation")
              }
              onPress={() => void saveResult()}
              disabled={saved}
            />
          ) : (
            <HealthNotice>{t("healthLifestyle.historyDisabled")}</HealthNotice>
          )}
          <HealthButton
            label={t("healthLifestyle.historyTitle")}
            variant="secondary"
            onPress={() => router.push("/health-lifestyle/history" as never)}
          />
        </HealthCard>
      ) : null}
    </HealthPage>
  );
}
