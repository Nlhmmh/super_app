import {
  ACTIVITY_MULTIPLIERS,
  MAX_CALORIE_ADJUSTMENT_KCAL,
  MACRO_PRESETS,
  MIN_DISPLAYED_CALORIE_TARGET_KCAL,
  type ActivityLevel,
  type BmiClassification,
  type BmiResult,
  type CalorieInput,
  type CalorieResult,
  type MacronutrientResult,
  type MacroPercentages,
  type MacroPreset,
} from "./healthTypes.ts";

function assertPositiveFinite(value: number, label: string): void {
  if (!Number.isFinite(value) || value <= 0) {
    throw new RangeError(`${label} must be a positive finite number.`);
  }
}

export function validateAdultAge(age: number): boolean {
  return Number.isInteger(age) && age >= 18 && age <= 120;
}

export function classifyBmi(bmi: number): BmiClassification {
  if (!Number.isFinite(bmi) || bmi < 0) {
    throw new RangeError("BMI must be a non-negative finite number.");
  }
  if (bmi < 18.5) return "underweight";
  if (bmi < 25) return "healthy";
  if (bmi < 30) return "overweight";
  if (bmi < 35) return "obesityClassI";
  if (bmi < 40) return "obesityClassII";
  return "obesityClassIII";
}

export function calculateBmi(weightKg: number, heightCm: number): BmiResult {
  assertPositiveFinite(weightKg, "Weight");
  assertPositiveFinite(heightCm, "Height");
  const heightM = heightCm / 100;
  const bmi = weightKg / (heightM * heightM);
  const healthyWeightMinKg = 18.5 * heightM * heightM;
  const healthyWeightMaxKg = 24.9 * heightM * heightM;
  const weightPosition =
    weightKg < healthyWeightMinKg
      ? "below"
      : weightKg > healthyWeightMaxKg
        ? "above"
        : "within";
  const weightPositionPercent =
    ((weightKg - healthyWeightMinKg) /
      (healthyWeightMaxKg - healthyWeightMinKg)) *
    100;

  return {
    bmi,
    classification: classifyBmi(bmi),
    healthyWeightMinKg,
    healthyWeightMaxKg,
    weightPosition,
    weightPositionPercent: Math.min(100, Math.max(0, weightPositionPercent)),
  };
}

export function calculateBmr(input: {
  age: number;
  formulaSex: "male" | "female";
  heightCm: number;
  weightKg: number;
}): number {
  if (!validateAdultAge(input.age)) {
    throw new RangeError("Age must be a whole number from 18 to 120.");
  }
  assertPositiveFinite(input.heightCm, "Height");
  assertPositiveFinite(input.weightKg, "Weight");
  const base =
    10 * input.weightKg + 6.25 * input.heightCm - 5 * input.age;
  return base + (input.formulaSex === "male" ? 5 : -161);
}

export function calculateCalorieNeeds(
  input: CalorieInput,
): CalorieResult {
  if (!validateAdultAge(input.age)) {
    throw new RangeError("Age must be a whole number from 18 to 120.");
  }
  if (!Number.isFinite(input.adjustmentKcal) ||
      Math.abs(input.adjustmentKcal) > MAX_CALORIE_ADJUSTMENT_KCAL) {
    throw new RangeError("The daily adjustment must be between -500 and 500 kcal.");
  }
  if (
    (input.goal === "maintain" && input.adjustmentKcal !== 0) ||
    (input.goal === "lose" && input.adjustmentKcal > 0) ||
    (input.goal === "gain" && input.adjustmentKcal < 0)
  ) {
    throw new RangeError("The calorie adjustment does not match the selected goal.");
  }

  const activityMultiplier = ACTIVITY_MULTIPLIERS[input.activityLevel];
  if (!(input.activityLevel in ACTIVITY_MULTIPLIERS)) {
    throw new RangeError("Choose a supported activity level.");
  }
  const bmr = calculateBmr(input);
  if (!Number.isFinite(bmr) || bmr <= 0) {
    throw new RangeError("The estimated basal energy value is not valid for these inputs.");
  }
  const tdee = bmr * activityMultiplier;

  if (input.pregnantOrBreastfeeding) {
    return {
      bmr,
      tdee,
      targetKcal: null,
      suppressionReason: "specialCircumstances",
      activityMultiplier,
    };
  }

  const targetKcal = Math.round(tdee + input.adjustmentKcal);
  if (targetKcal < MIN_DISPLAYED_CALORIE_TARGET_KCAL) {
    return {
      bmr,
      tdee,
      targetKcal: null,
      suppressionReason: "belowDisplayFloor",
      activityMultiplier,
    };
  }
  return {
    bmr,
    tdee,
    targetKcal,
    suppressionReason: null,
    activityMultiplier,
  };
}

export function getActivityMultiplier(level: ActivityLevel): number {
  return ACTIVITY_MULTIPLIERS[level];
}

export function getMacroPercentages(
  preset: MacroPreset,
  custom?: MacroPercentages,
): MacroPercentages {
  return preset === "custom" ? validateMacroPercentages(custom) : MACRO_PRESETS[preset];
}

export function validateMacroPercentages(
  percentages: MacroPercentages | undefined,
): MacroPercentages {
  if (!percentages) {
    throw new RangeError("Enter all three macronutrient percentages.");
  }
  const values = [
    percentages.carbohydrates,
    percentages.protein,
    percentages.fat,
  ];
  if (
    values.some(
      (value) => !Number.isFinite(value) || value < 0 || value > 100,
    ) ||
    Math.abs(values.reduce((sum, value) => sum + value, 0) - 100) > 0.000001
  ) {
    throw new RangeError("Macronutrient percentages must add up to 100.");
  }
  return percentages;
}

export function calculateMacronutrients(
  targetKcal: number,
  percentages: MacroPercentages,
): MacronutrientResult {
  assertPositiveFinite(targetKcal, "Daily calorie target");
  const valid = validateMacroPercentages(percentages);
  const carbohydratesKcal = (targetKcal * valid.carbohydrates) / 100;
  const proteinKcal = (targetKcal * valid.protein) / 100;
  const fatKcal = (targetKcal * valid.fat) / 100;
  return {
    percentages: valid,
    carbohydrates: {
      kcal: carbohydratesKcal,
      grams: carbohydratesKcal / 4,
    },
    protein: {
      kcal: proteinKcal,
      grams: proteinKcal / 4,
    },
    fat: {
      kcal: fatKcal,
      grams: fatKcal / 9,
    },
  };
}

export function convertEnergy(
  kcal: number,
  unit: "kcal" | "kJ",
): number {
  if (!Number.isFinite(kcal)) {
    throw new RangeError("Energy must be a finite number.");
  }
  return unit === "kJ" ? kcal * 4.184 : kcal;
}
