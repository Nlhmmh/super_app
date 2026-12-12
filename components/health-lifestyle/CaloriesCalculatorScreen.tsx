import { useCaloriesCalculator } from "@/hooks/health-lifestyle/useCaloriesCalculator";
import Slider from "@react-native-community/slider";
import { TextType, ThemedText } from "@/components/ThemedText";
import { useFeatureUsage } from "@/features/useFeatureUsage";
import { convertEnergy } from "@/utils/health-lifestyle/healthCalculations";
import {
  MAX_CALORIE_ADJUSTMENT_KCAL,
  type ActivityLevel,
  type MacroPreset,
} from "@/utils/health-lifestyle/healthTypes";
import { useTheme } from "@/theme/ThemeContext";
import { router } from "expo-router";
import { View } from "react-native";
import { useTranslation } from "react-i18next";
import {
  HealthButton,
  HealthCard,
  HealthChoice,
  HealthField,
  HealthHeading,
  HealthNotice,
  HealthPage,
  HealthSettingRow,
  HealthStat,
  formatNumber,
} from "./HealthUI";
import { MacronutrientDonut } from "./HealthCharts";

const ACTIVITY_LEVELS: ActivityLevel[] = [
  "sedentary",
  "light",
  "moderate",
  "very",
  "extra",
];
const MACRO_PRESETS: MacroPreset[] = [
  "balanced",
  "highProtein",
  "lowerCarb",
  "custom",
];

function displayEnergy(value: number, unit: "kcal" | "kJ"): string {
  return Math.round(convertEnergy(value, unit)).toLocaleString();
}

export default function CaloriesCalculatorScreen() {
  useFeatureUsage("calories-calculator");
  const { t } = useTranslation();
  const { theme } = useTheme();
  const {
    operationError,
    age,
    setAge,
    clearResult,
    formulaSex,
    setFormulaSex,
    units,
    changeUnits,
    height,
    setHeight,
    inches,
    setInches,
    weight,
    setWeight,
    activityLevel,
    setActivityLevel,
    goal,
    setGoal,
    adjustmentMagnitude,
    setAdjustmentMagnitude,
    inputError,
    specialCircumstances,
    setSpecialCircumstances,
    calculate,
    macroPreset,
    setMacroPreset,
    setMacroError,
    setSaved,
    carbPercent,
    setCarbPercent,
    proteinPercent,
    setProteinPercent,
    fatPercent,
    setFatPercent,
    macroError,
    result,
    displayUnit,
    comparisons,
    macroBreakdown,
    calculatedAt,
    settings,
    saved,
    saveResult,
  } = useCaloriesCalculator();

  return (
    <HealthPage title={t("healthLifestyle.calories.title")} showHelp>
      <ThemedText type={TextType.SM}>
        {t("healthLifestyle.calories.description")}
      </ThemedText>
      {operationError ? (
        <HealthNotice tone="error">{operationError}</HealthNotice>
      ) : null}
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
        <ThemedText bold>{t("healthLifestyle.formulaSex")}</ThemedText>
        <View style={{ flexDirection: "row", gap: 8 }}>
          {(["female", "male"] as const).map((value) => (
            <HealthChoice
              key={value}
              label={t(`healthLifestyle.sex.${value}`)}
              selected={formulaSex === value}
              onPress={() => {
                setFormulaSex(value);
                clearResult();
              }}
            />
          ))}
        </View>
        <ThemedText type={TextType.SM}>
          {t("healthLifestyle.formulaSexExplanation")}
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
        <ThemedText bold>{t("healthLifestyle.activityLevel")}</ThemedText>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
          {ACTIVITY_LEVELS.map((value) => (
            <HealthChoice
              key={value}
              label={t(`healthLifestyle.activity.${value}.title`)}
              accessibilityLabel={t(`healthLifestyle.activity.${value}.title`)}
              selected={activityLevel === value}
              style={{ flexBasis: "48%" }}
              onPress={() => {
                setActivityLevel(value);
                clearResult();
              }}
            />
          ))}
        </View>
        {ACTIVITY_LEVELS.map((value) =>
          activityLevel === value ? (
            <ThemedText key={value} type={TextType.SM}>
              {t(`healthLifestyle.activity.${value}.description`)}
            </ThemedText>
          ) : null,
        )}
        <ThemedText bold>{t("healthLifestyle.weightGoal")}</ThemedText>
        <View style={{ flexDirection: "row", gap: 8 }}>
          {(["maintain", "lose", "gain"] as const).map((value) => (
            <HealthChoice
              key={value}
              label={t(`healthLifestyle.goals.${value}`)}
              selected={goal === value}
              onPress={() => {
                setGoal(value);
                if (value !== "maintain" && Number(adjustmentMagnitude) === 0) {
                  setAdjustmentMagnitude("250");
                }
                clearResult();
              }}
            />
          ))}
        </View>
        <ThemedText>
          {t("healthLifestyle.adjustment", {
            value: goal === "maintain" ? 0 : adjustmentMagnitude || 0,
            sign: goal === "lose" ? "−" : goal === "gain" ? "+" : "",
          })}
        </ThemedText>
        <Slider
          accessibilityLabel={t("healthLifestyle.adjustment")}
          minimumValue={0}
          maximumValue={MAX_CALORIE_ADJUSTMENT_KCAL}
          step={50}
          value={Number(adjustmentMagnitude) || 0}
          disabled={goal === "maintain"}
          minimumTrackTintColor={theme.primary}
          maximumTrackTintColor={theme.outlineVariant}
          thumbTintColor={theme.primary}
          onValueChange={(value) => {
            setAdjustmentMagnitude(String(value));
            clearResult();
          }}
        />
        <HealthField
          label={t("healthLifestyle.adjustmentInput")}
          value={adjustmentMagnitude}
          onChangeText={(value) => {
            setAdjustmentMagnitude(value);
            clearResult();
          }}
          unit={t("healthLifestyle.units.kcal")}
          keyboardType="number-pad"
          error={
            inputError &&
            inputError === t("healthLifestyle.validation.adjustment")
              ? inputError
              : undefined
          }
        />
        <HealthSettingRow
          title={t("healthLifestyle.specialCircumstances")}
          description={t("healthLifestyle.specialCircumstancesDescription")}
          value={specialCircumstances}
          onValueChange={(value) => {
            setSpecialCircumstances(value);
            clearResult();
          }}
        />
        {inputError ? (
          <HealthNotice tone="error">{inputError}</HealthNotice>
        ) : null}
        <HealthButton
          label={t("healthLifestyle.calories.calculate")}
          onPress={calculate}
        />
        <HealthButton
          label={t("healthLifestyle.profileTitle")}
          variant="secondary"
          onPress={() => router.push("/health-lifestyle/profile" as never)}
        />
      </HealthCard>

      <HealthCard>
        <HealthHeading>{t("healthLifestyle.macros.title")}</HealthHeading>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
          {MACRO_PRESETS.map((value) => (
            <HealthChoice
              key={value}
              compact
              label={t(`healthLifestyle.macros.presets.${value}`)}
              selected={macroPreset === value}
              onPress={() => {
                setMacroPreset(value);
                setMacroError(null);
                setSaved(false);
              }}
            />
          ))}
        </View>
        {macroPreset === "custom" ? (
          <View style={{ gap: 10 }}>
            <HealthField
              label={t("healthLifestyle.macros.carbohydrates")}
              value={carbPercent}
              onChangeText={(value) => {
                setCarbPercent(value);
                setMacroError(null);
                setSaved(false);
              }}
              unit="%"
            />
            <HealthField
              label={t("healthLifestyle.macros.protein")}
              value={proteinPercent}
              onChangeText={(value) => {
                setProteinPercent(value);
                setMacroError(null);
                setSaved(false);
              }}
              unit="%"
            />
            <HealthField
              label={t("healthLifestyle.macros.fat")}
              value={fatPercent}
              onChangeText={(value) => {
                setFatPercent(value);
                setMacroError(null);
                setSaved(false);
              }}
              unit="%"
            />
          </View>
        ) : null}
        <ThemedText type={TextType.SM}>
          {t("healthLifestyle.macros.illustrative")}
        </ThemedText>
        {macroError ? (
          <HealthNotice tone="error">{macroError}</HealthNotice>
        ) : null}
      </HealthCard>

      {result ? (
        <HealthCard>
          <HealthHeading>{t("healthLifestyle.calories.result")}</HealthHeading>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
            <HealthStat
              label={t("healthLifestyle.bmr")}
              value={displayEnergy(result.bmr, displayUnit)}
              unit={t(`healthLifestyle.units.${displayUnit}`)}
            />
            <HealthStat
              label={t("healthLifestyle.tdee")}
              value={displayEnergy(result.tdee, displayUnit)}
              unit={t(`healthLifestyle.units.${displayUnit}`)}
            />
          </View>
          {result.targetKcal === null ? (
            <HealthNotice tone="warning">
              {t(`healthLifestyle.suppression.${result.suppressionReason}`)}
            </HealthNotice>
          ) : (
            <View style={{ alignItems: "center", gap: 4 }}>
              <ThemedText type={TextType.SM}>
                {t("healthLifestyle.calorieTarget")}
              </ThemedText>
              <ThemedText
                type={TextType.XXL}
                bold
                accessibilityLabel={`${displayEnergy(result.targetKcal, displayUnit)} ${t(`healthLifestyle.units.${displayUnit}`)}`}
              >
                {displayEnergy(result.targetKcal, displayUnit)}{" "}
                {t(`healthLifestyle.units.${displayUnit}`)}
              </ThemedText>
            </View>
          )}
          {comparisons.length > 0 ? (
            <View style={{ gap: 8 }}>
              <ThemedText bold>
                {t("healthLifestyle.goalComparison")}
              </ThemedText>
              {comparisons.map((option) => (
                <View
                  key={option.key}
                  style={{
                    minHeight: 44,
                    flexDirection: "row",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: 8,
                  }}
                >
                  <ThemedText style={{ flex: 1 }}>
                    {t(`healthLifestyle.goals.${option.key}`)}
                  </ThemedText>
                  <ThemedText bold>
                    {option.result.targetKcal === null
                      ? t("healthLifestyle.suppressed")
                      : `${displayEnergy(option.result.targetKcal, displayUnit)} ${t(`healthLifestyle.units.${displayUnit}`)}`}
                  </ThemedText>
                </View>
              ))}
            </View>
          ) : null}
          {macroBreakdown ? (
            <>
              <ThemedText type={TextType.SM}>
                {t("healthLifestyle.macros.distribution")}
              </ThemedText>
              <MacronutrientDonut percentages={macroBreakdown.percentages} />
              {(
                [
                  ["carbohydrates", macroBreakdown.carbohydrates],
                  ["protein", macroBreakdown.protein],
                  ["fat", macroBreakdown.fat],
                ] as const
              ).map(([key, macro]) => (
                <View
                  key={key}
                  style={{
                    minHeight: 52,
                    flexDirection: "row",
                    alignItems: "center",
                    justifyContent: "space-between",
                    borderBottomWidth: 1,
                    borderBottomColor: theme.outlineVariant,
                  }}
                >
                  <ThemedText style={{ flex: 1 }}>
                    {t(`healthLifestyle.macros.${key}`)} ·{" "}
                    {formatNumber(macroBreakdown.percentages[key])}%
                  </ThemedText>
                  <ThemedText bold>{formatNumber(macro.grams, 0)} g</ThemedText>
                  <ThemedText
                    type={TextType.SM}
                    style={{ width: 110, textAlign: "right" }}
                  >
                    {displayEnergy(macro.kcal, displayUnit)}{" "}
                    {t(`healthLifestyle.units.${displayUnit}`)}
                  </ThemedText>
                </View>
              ))}
            </>
          ) : result.targetKcal !== null ? (
            <HealthNotice tone="warning">
              {t("healthLifestyle.invalidMacroPercentages")}
            </HealthNotice>
          ) : null}
          <ThemedText type={TextType.SM}>
            {t(`healthLifestyle.calories.formula.${formulaSex}`)}
          </ThemedText>
          <ThemedText type={TextType.SM}>
            {t("healthLifestyle.calories.bmrExplanation")}
          </ThemedText>
          <ThemedText type={TextType.SM}>
            {t("healthLifestyle.calories.tdeeExplanation", {
              multiplier: result.activityMultiplier,
            })}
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
