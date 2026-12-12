import {
  loadHealthSettings,
  type HealthSettings,
} from "@/services/health-lifestyle/healthSettingsStore";
import { saveBmiHistory } from "@/services/health-lifestyle/healthDatabase";
import { loadHealthProfile } from "@/services/health-lifestyle/healthProfileStore";
import { calculateBmi } from "@/utils/health-lifestyle/healthCalculations";
import {
  convertMeasurementFields,
  measurementFieldsToMetric,
} from "@/utils/health-lifestyle/measurementConversion";
import {
  parseNumericInput,
  validateHealthInputs,
} from "@/utils/health-lifestyle/healthValidation";
import type {
  BmiHistoryEntry,
  BmiResult,
  MeasurementSystem,
  OptionalSex,
} from "@/utils/health-lifestyle/healthTypes";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";

function createHistoryId(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export function useBmiCalculator() {
  const { t } = useTranslation();
  const [age, setAge] = useState("");
  const [sex, setSex] = useState<OptionalSex>("unspecified");
  const [units, setUnits] = useState<MeasurementSystem>("metric");
  const [height, setHeight] = useState("");
  const [inches, setInches] = useState("");
  const [weight, setWeight] = useState("");
  const [result, setResult] = useState<BmiResult | null>(null);
  const [calculatedAt, setCalculatedAt] = useState<number | null>(null);
  const [settings, setSettings] = useState<HealthSettings | null>(null);
  const [inputError, setInputError] = useState<string | null>(null);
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
        if (profile) {
          setAge(String(profile.age));
          setSex(profile.optionalSex);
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
        console.error("Could not load BMI calculator data:", cause);
        setOperationError(t("healthLifestyle.loadError"));
      });
    return () => {
      active = false;
    };
  }, [t]);

  function clearResult() {
    setResult(null);
    setCalculatedAt(null);
    setInputError(null);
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

  function calculate() {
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
      setCalculatedAt(null);
      setSaved(false);
      return;
    }
    try {
      const nextResult = calculateBmi(
        measurements.weightKg!,
        measurements.heightCm!,
      );
      setResult(nextResult);
      setCalculatedAt(Date.now());
      setInputError(null);
      setOperationError(null);
      setSaved(false);
    } catch (cause) {
      console.error("Could not calculate BMI:", cause);
      setOperationError(t("healthLifestyle.calculationError"));
    }
  }

  async function saveResult() {
    if (!result || calculatedAt === null || !settings?.historyEnabled) return;
    const measurements = measurementFieldsToMetric(
      { height, inches, weight },
      units,
    );
    const entry: BmiHistoryEntry = {
      id: createHistoryId(),
      calculatedAt,
      age: Number(age),
      optionalSex: sex,
      heightCm: measurements.heightCm!,
      weightKg: measurements.weightKg!,
      bmi: result.bmi,
      classification: result.classification,
    };
    try {
      await saveBmiHistory(entry);
      setSaved(true);
      setOperationError(null);
    } catch (cause) {
      console.error("Could not save BMI history:", cause);
      setOperationError(t("healthLifestyle.historySaveError"));
    }
  }

  return {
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
  };
}
