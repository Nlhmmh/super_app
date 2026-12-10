export type MeasurementSystem = "metric" | "imperial";
export type EnergyUnit = "kcal" | "kJ";
export type FormulaSex = "male" | "female";
export type OptionalSex = FormulaSex | "unspecified";
export type ActivityLevel =
  | "sedentary"
  | "light"
  | "moderate"
  | "very"
  | "extra";
export type WeightGoal = "maintain" | "lose" | "gain";
export type MacroPreset = "balanced" | "highProtein" | "lowerCarb" | "custom";
export type BmiClassification =
  | "underweight"
  | "healthy"
  | "overweight"
  | "obesityClassI"
  | "obesityClassII"
  | "obesityClassIII";

export type BmiResult = {
  bmi: number;
  classification: BmiClassification;
  healthyWeightMinKg: number;
  healthyWeightMaxKg: number;
  weightPosition: "below" | "within" | "above";
  weightPositionPercent: number;
};

export type CalorieInput = {
  age: number;
  formulaSex: FormulaSex;
  heightCm: number;
  weightKg: number;
  activityLevel: ActivityLevel;
  goal: WeightGoal;
  adjustmentKcal: number;
  pregnantOrBreastfeeding: boolean;
};

export type CalorieResult = {
  bmr: number;
  tdee: number;
  targetKcal: number | null;
  suppressionReason: "specialCircumstances" | "belowDisplayFloor" | null;
  activityMultiplier: number;
};

export type MacroPercentages = {
  carbohydrates: number;
  protein: number;
  fat: number;
};

export type MacronutrientResult = {
  percentages: MacroPercentages;
  carbohydrates: { grams: number; kcal: number };
  protein: { grams: number; kcal: number };
  fat: { grams: number; kcal: number };
};

export type HealthProfile = {
  age: number;
  formulaSex: FormulaSex;
  optionalSex: OptionalSex;
  heightCm: number;
  weightKg: number;
  activityLevel: ActivityLevel;
  measurementSystem: MeasurementSystem;
};

export type BmiHistoryEntry = {
  id: string;
  calculatedAt: number;
  age: number;
  optionalSex: OptionalSex;
  heightCm: number;
  weightKg: number;
  bmi: number;
  classification: BmiClassification;
};

export type CalorieHistoryEntry = {
  id: string;
  calculatedAt: number;
  age: number;
  formulaSex: FormulaSex;
  heightCm: number;
  weightKg: number;
  activityLevel: ActivityLevel;
  goal: WeightGoal;
  adjustmentKcal: number;
  pregnantOrBreastfeeding: boolean;
  bmr: number;
  tdee: number;
  targetKcal: number | null;
  suppressionReason: CalorieResult["suppressionReason"];
  macroPreset: MacroPreset;
  macroPercentages: MacroPercentages;
};

export const ACTIVITY_MULTIPLIERS: Record<ActivityLevel, number> = {
  sedentary: 1.2,
  light: 1.375,
  moderate: 1.55,
  very: 1.725,
  extra: 1.9,
};

export const MACRO_PRESETS: Record<Exclude<MacroPreset, "custom">, MacroPercentages> = {
  balanced: { carbohydrates: 50, protein: 20, fat: 30 },
  highProtein: { carbohydrates: 40, protein: 30, fat: 30 },
  lowerCarb: { carbohydrates: 35, protein: 30, fat: 35 },
};

export const MIN_DISPLAYED_CALORIE_TARGET_KCAL = 1500;
export const MAX_CALORIE_ADJUSTMENT_KCAL = 500;
