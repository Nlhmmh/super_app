import {
  getCalorieHistoryEntry,
  saveCalorieHistory,
} from "@/services/health-lifestyle/healthDatabase";
import { loadHealthProfile } from "@/services/health-lifestyle/healthProfileStore";
import {
  loadHealthSettings,
  type HealthSettings,
} from "@/services/health-lifestyle/healthSettingsStore";
import {
  calculateCalorieNeeds,
  calculateMacronutrients,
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
import { useLocalSearchParams } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";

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

export function useCaloriesCalculator() {
  const { t } = useTranslation();
  const params = useLocalSearchParams<{ reuseId?: string }>();
  const [age, setAge] = useState("");
  const [formulaSex, setFormulaSex] = useState<FormulaSex>("female");
  const [units, setUnits] = useState<MeasurementSystem>("metric");
  const [height, setHeight] = useState("");
  const [inches, setInches] = useState("");
  const [weight, setWeight] = useState("");
  const [activityLevel, setActivityLevel] = useState<ActivityLevel>("moderate");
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
        const nextUnits =
          profile?.measurementSystem ?? loadedSettings.measurementSystem;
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
      const percentages = getMacroPercentages(macroPreset, customPercentages);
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
      pregnantOrBreastfeeding: calculatedInput.pregnantOrBreastfeeding,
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
        inputForGoal(calculatedInput, option.goal, option.adjustmentKcal),
      );
      return { ...option, result: comparison };
    });
  }, [calculatedInput]);

  const displayUnit = settings?.energyUnit ?? "kcal";

  return {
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
  };
}
