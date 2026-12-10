import Slider from "@react-native-community/slider";
import { TextType, ThemedText } from "@/components/ThemedText";
import {
  getCalorieHistoryEntry,
  saveCalorieHistory,
} from "@/services/health-lifestyle/healthDatabase";
import { loadHealthProfile } from "@/services/health-lifestyle/healthProfileStore";
import {
  loadHealthSettings,
  type HealthSettings,
} from "@/services/health-lifestyle/healthSettingsStore";
import { useFeatureUsage } from "@/features/useFeatureUsage";
import {
  calculateCalorieNeeds,
  calculateMacronutrients,
  convertEnergy,
  getMacroPercentages,
} from "@/utils/health-lifestyle/healthCalculations";
import {
  convertMeasurementFields,
  measurementFieldsToMetric,
} from "@/utils/health-lifestyle/measurementConversion";
import {
  parseNumericInput,
  validateHealthInputs,
} from "@/utils/health-lifestyle/healthValidation";
import {
  MAX_CALORIE_ADJUSTMENT_KCAL,
  type ActivityLevel,
  type CalorieHistoryEntry,
  type CalorieInput,
  type CalorieResult,
  type FormulaSex,
  type MacroPercentages,
  type MacroPreset,
  type MeasurementSystem,
  type WeightGoal,
} from "@/utils/health-lifestyle/healthTypes";
import { useTheme } from "@/theme/ThemeContext";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useMemo, useState } from "react";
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
const COMPARISON_GOALS: {
  key: string;
  goal: WeightGoal;
  adjustmentKcal: number;
}[] = [
  { key: "moderateLoss", goal: "lose", adjustmentKcal: -500 },
  { key: "gradualLoss", goal: "lose", adjustmentKcal: -250 },
  { key: "maintain", goal: "maintain", adjustmentKcal: 0 },
  { key: "gradualGain", goal: "gain", adjustmentKcal: 250 },
  { key: "moderateGain", goal: "gain", adjustmentKcal: 500 },
];

function createHistoryId(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

function displayEnergy(value: number, unit: "kcal" | "kJ"): string {
  return Math.round(convertEnergy(value, unit)).toLocaleString();
}

function inputForGoal(
  base: Omit<CalorieInput, "goal" | "adjustmentKcal">,
  goal: WeightGoal,
  adjustmentKcal: number,
): CalorieInput {
  return {
    ...base,
    goal,
    adjustmentKcal,
    pregnantOrBreastfeeding: base.pregnantOrBreastfeeding,
  };
}

export default function CaloriesCalculatorScreen() {
  useFeatureUsage("calories-calculator");
  const { t } = useTranslation();
  const { theme } = useTheme();
  const params = useLocalSearchParams<{ reuseId?: string }>();
  const [age, setAge] = useState("");
  const [formulaSex, setFormulaSex] = useState<FormulaSex>("female");
  const [units, setUnits] = useState<MeasurementSystem>("metric");
  const [height, setHeight] = useState("");
  const [inches, setInches] = useState("");
  const [weight, setWeight] = useState("");
  const [activityLevel, setActivityLevel] =
    useState<ActivityLevel>("moderate");
  const [goal, setGoal] = useState<WeightGoal>("maintain");
  const [adjustmentMagnitude, setAdjustmentMagnitude] = useState("250");
  const [specialCircumstances, setSpecialCircumstances] = useState(false);
  const [macroPreset, setMacroPreset] = useState<MacroPreset>("balanced");
  const [carbPercent, setCarbPercent] = useState("50");
  const [proteinPercent, setProteinPercent] = useState("20");
  const [fatPercent, setFatPercent] = useState("30");
  const [result, setResult] = useState<CalorieResult | null>(null);
  const [calculatedInput, setCalculatedInput] = useState<CalorieInput | null>(
    null,
  );
  const [calculatedAt, setCalculatedAt] = useState<number | null>(null);
  const [settings, setSettings] = useState<HealthSettings | null>(null);
  const [inputError, setInputError] = useState<string | null>(null);
  const [macroError, setMacroError] = useState<string | null>(null);
  const [operationError, setOperationError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    let active = true;
    void Promise.all([loadHealthProfile(), loadHealthSettings()])
      .then(([profile, loadedSettings]) => {
        if (!active) return;
        setSettings(loadedSettings);
        const nextUnits = profile?.measurementSystem ?? loadedSettings.measurementSystem;
        setUnits(nextUnits);
        if (profile && !params.reuseId) {
          setAge(String(profile.age));
          setFormulaSex(profile.formulaSex);
          setActivityLevel(profile.activityLevel);
          const fields =
            nextUnits === "metric"
              ? {
                  height: profile.heightCm.toFixed(1),
                  inches: "",
                  weight: profile.weightKg.toFixed(1),
                }
              : convertMeasurementFields(
                  {
                    height: profile.heightCm.toFixed(1),
                    inches: "",
                    weight: profile.weightKg.toFixed(1),
                  },
                  "metric",
                  "imperial",
                );
          setHeight(fields.height);
          setInches(fields.inches);
          setWeight(fields.weight);
        }
      })
      .catch((cause: unknown) => {
        if (!active) return;
        console.error("Could not load calorie calculator data:", cause);
        setOperationError(t("healthLifestyle.loadError"));
      });
    return () => {
      active = false;
    };
  }, [params.reuseId, t]);

  useEffect(() => {
    const reuseId = typeof params.reuseId === "string" ? params.reuseId : null;
    if (!reuseId) return;
    let active = true;
    void getCalorieHistoryEntry(reuseId)
      .then((entry) => {
        if (!active || !entry) return;
        setAge(String(entry.age));
        setFormulaSex(entry.formulaSex);
        setActivityLevel(entry.activityLevel);
        setGoal(entry.goal);
        setAdjustmentMagnitude(String(Math.abs(entry.adjustmentKcal)));
        setSpecialCircumstances(entry.pregnantOrBreastfeeding);
        setMacroPreset(entry.macroPreset);
        setCarbPercent(String(entry.macroPercentages.carbohydrates));
        setProteinPercent(String(entry.macroPercentages.protein));
        setFatPercent(String(entry.macroPercentages.fat));
        setUnits("metric");
        setHeight(entry.heightCm.toFixed(1));
        setInches("");
        setWeight(entry.weightKg.toFixed(1));
        setResult(null);
        setCalculatedInput(null);
        setSaved(false);
      })
      .catch((cause: unknown) => {
        if (!active) return;
        console.error("Could not reuse calorie history:", cause);
        setOperationError(t("healthLifestyle.loadError"));
      });
    return () => {
      active = false;
    };
  }, [params.reuseId, t]);

  const customPercentages = useMemo<MacroPercentages>(
    () => ({
      carbohydrates: parseNumericInput(carbPercent) ?? Number.NaN,
      protein: parseNumericInput(proteinPercent) ?? Number.NaN,
      fat: parseNumericInput(fatPercent) ?? Number.NaN,
    }),
    [carbPercent, proteinPercent, fatPercent],
  );
  const macroBreakdown = useMemo(() => {
    if (!result?.targetKcal) return null;
    try {
      const percentages = getMacroPercentages(
        macroPreset,
        customPercentages,
      );
      return calculateMacronutrients(result.targetKcal!, percentages);
    } catch {
      return null;
    }
  }, [customPercentages, macroPreset, result]);

  function clearResult() {
    setResult(null);
    setCalculatedInput(null);
    setCalculatedAt(null);
    setInputError(null);
    setMacroError(null);
    setOperationError(null);
    setSaved(false);
  }

  function changeUnits(next: MeasurementSystem) {
    const converted = convertMeasurementFields(
      { height, inches, weight },
      units,
      next,
    );
    setHeight(converted.height);
    setInches(converted.inches);
    setWeight(converted.weight);
    setUnits(next);
    clearResult();
  }

  function getInput(): CalorieInput | null {
    const measurements = measurementFieldsToMetric(
      { height, inches, weight },
      units,
    );
    const error = validateHealthInputs({
      age: parseNumericInput(age),
      ...measurements,
    });
    if (error) {
      setInputError(t(`healthLifestyle.validation.${error}`));
      setResult(null);
      setCalculatedInput(null);
      setCalculatedAt(null);
      setSaved(false);
      return null;
    }
    const magnitude = parseNumericInput(adjustmentMagnitude);
    if (
      magnitude === null ||
      magnitude < 0 ||
      magnitude > MAX_CALORIE_ADJUSTMENT_KCAL
    ) {
      setInputError(t("healthLifestyle.validation.adjustment"));
      setResult(null);
      setCalculatedInput(null);
      setCalculatedAt(null);
      setSaved(false);
      return null;
    }
    const adjustmentKcal =
      goal === "maintain" ? 0 : goal === "lose" ? -magnitude : magnitude;
    return {
      age: parseNumericInput(age)!,
      formulaSex,
      heightCm: measurements.heightCm!,
      weightKg: measurements.weightKg!,
      activityLevel,
      goal,
      adjustmentKcal,
      pregnantOrBreastfeeding: specialCircumstances,
    };
  }

  function calculate() {
    const input = getInput();
    if (!input) return;
    try {
      const nextResult = calculateCalorieNeeds(input);
      setResult(nextResult);
      setCalculatedInput(input);
      setCalculatedAt(Date.now());
      setInputError(null);
      setOperationError(null);
      setSaved(false);
      try {
        getMacroPercentages(macroPreset, customPercentages);
        setMacroError(null);
      } catch {
        setMacroError(t("healthLifestyle.invalidMacroPercentages"));
      }
    } catch (cause) {
      console.error("Could not calculate calorie needs:", cause);
      setResult(null);
      setCalculatedInput(null);
      setOperationError(t("healthLifestyle.calculationError"));
    }
  }

  async function saveResult() {
    if (!result || !calculatedInput || calculatedAt === null) return;
    if (!settings?.historyEnabled) return;
    let macroPercentages: MacroPercentages;
    try {
      macroPercentages = getMacroPercentages(macroPreset, customPercentages);
      setMacroError(null);
    } catch {
      setMacroError(t("healthLifestyle.invalidMacroPercentages"));
      return;
    }
    const entry: CalorieHistoryEntry = {
      id: createHistoryId(),
      calculatedAt,
      age: calculatedInput.age,
      formulaSex: calculatedInput.formulaSex,
      heightCm: calculatedInput.heightCm,
      weightKg: calculatedInput.weightKg,
      activityLevel: calculatedInput.activityLevel,
      goal: calculatedInput.goal,
      adjustmentKcal: calculatedInput.adjustmentKcal,
      pregnantOrBreastfeeding:
        calculatedInput.pregnantOrBreastfeeding,
      bmr: result.bmr,
      tdee: result.tdee,
      targetKcal: result.targetKcal,
      suppressionReason: result.suppressionReason,
      macroPreset,
      macroPercentages,
    };
    try {
      await saveCalorieHistory(entry);
      setSaved(true);
      setOperationError(null);
    } catch (cause) {
      console.error("Could not save calorie history:", cause);
      setOperationError(t("healthLifestyle.historySaveError"));
    }
  }

  const comparisons = useMemo(() => {
    if (!calculatedInput) return [];
    return COMPARISON_GOALS.map((option) => {
      const comparison = calculateCalorieNeeds(
        inputForGoal(
          calculatedInput,
          option.goal,
          option.adjustmentKcal,
        ),
      );
      return { ...option, result: comparison };
    });
  }, [calculatedInput]);

  const displayUnit = settings?.energyUnit ?? "kcal";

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
          unit={units === "metric" ? t("healthLifestyle.units.kg") : t("healthLifestyle.units.lb")}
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
            inputError && inputError === t("healthLifestyle.validation.adjustment")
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
                  <ThemedText bold>
                    {formatNumber(macro.grams, 0)} g
                  </ThemedText>
                  <ThemedText type={TextType.SM} style={{ width: 110, textAlign: "right" }}>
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
