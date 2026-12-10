import assert from "node:assert/strict";
import test from "node:test";

import {
  calculateBmi,
  calculateBmr,
  calculateCalorieNeeds,
  calculateMacronutrients,
  classifyBmi,
  convertEnergy,
  validateMacroPercentages,
} from "../utils/health-lifestyle/healthCalculations.ts";
import {
  convertMeasurementFields,
  imperialHeightToMetric,
  kilogramsToPounds,
  metricHeightToImperial,
  measurementFieldsToMetric,
  poundsToKilograms,
} from "../utils/health-lifestyle/measurementConversion.ts";
import { validateHealthInputs } from "../utils/health-lifestyle/healthValidation.ts";

test("BMI keeps precision for classification and reports the healthy weight interval", () => {
  const result = calculateBmi(70, 175);
  assert.ok(Math.abs(result.bmi - 22.8571428571) < 0.000001);
  assert.equal(result.classification, "healthy");
  assert.ok(Math.abs(result.healthyWeightMinKg - 56.65625) < 0.000001);
  assert.ok(Math.abs(result.healthyWeightMaxKg - 76.25625) < 0.000001);
  assert.equal(result.weightPosition, "within");
});

test("adult BMI classification changes at exact reference boundaries", () => {
  assert.equal(classifyBmi(18.499999), "underweight");
  assert.equal(classifyBmi(18.5), "healthy");
  assert.equal(classifyBmi(24.999999), "healthy");
  assert.equal(classifyBmi(25), "overweight");
  assert.equal(classifyBmi(30), "obesityClassI");
  assert.equal(classifyBmi(35), "obesityClassII");
  assert.equal(classifyBmi(40), "obesityClassIII");
});

test("Mifflin-St Jeor BMR equations and activity multipliers are applied accurately", () => {
  const common = { age: 30, heightCm: 175, weightKg: 70 };
  assert.equal(calculateBmr({ ...common, formulaSex: "male" }), 1648.75);
  assert.equal(calculateBmr({ ...common, formulaSex: "female" }), 1482.75);
  const result = calculateCalorieNeeds({
    ...common,
    formulaSex: "male",
    activityLevel: "moderate",
    goal: "maintain",
    adjustmentKcal: 0,
    pregnantOrBreastfeeding: false,
  });
  assert.ok(Math.abs(result.tdee - 2555.5625) < 0.000001);
  assert.equal(result.targetKcal, 2556);
});

test("unusually low targets and pregnancy/breastfeeding suppress adjusted targets", () => {
  const base = {
    age: 70,
    formulaSex: "female" as const,
    heightCm: 155,
    weightKg: 45,
    activityLevel: "sedentary" as const,
    goal: "lose" as const,
    adjustmentKcal: -250,
  };
  assert.equal(
    calculateCalorieNeeds({
      ...base,
      pregnantOrBreastfeeding: false,
    }).suppressionReason,
    "belowDisplayFloor",
  );
  assert.equal(
    calculateCalorieNeeds({
      ...base,
      pregnantOrBreastfeeding: true,
    }).suppressionReason,
    "specialCircumstances",
  );
});

test("macronutrient gram totals use the 4/4/9 kcal-per-gram factors", () => {
  const result = calculateMacronutrients(2000, {
    carbohydrates: 50,
    protein: 20,
    fat: 30,
  });
  assert.equal(result.carbohydrates.grams, 250);
  assert.equal(result.protein.grams, 100);
  assert.ok(Math.abs(result.fat.grams - 600 / 9) < 0.000001);
  assert.equal(result.fat.kcal, 600);
});

test("custom macro percentages and energy conversion are validated", () => {
  assert.throws(
    () =>
      validateMacroPercentages({
        carbohydrates: 40,
        protein: 30,
        fat: 20,
      }),
    RangeError,
  );
  assert.ok(Math.abs(convertEnergy(100, "kJ") - 418.4) < 0.000001);
  assert.equal(convertEnergy(100, "kcal"), 100);
});

test("metric and imperial measurements round-trip without losing input precision", () => {
  const imperial = metricHeightToImperial(172.72);
  assert.equal(imperial.feet, 5);
  assert.ok(Math.abs(imperial.inches - 8) < 0.000001);
  assert.ok(Math.abs(imperialHeightToMetric(5, 8) - 172.72) < 0.000001);
  assert.ok(Math.abs(kilogramsToPounds(70) - 154.323584) < 0.00001);
  assert.ok(Math.abs(poundsToKilograms(154.323584) - 70) < 0.00001);
});

test("imperial field conversion rejects malformed and out-of-range inches without throwing", () => {
  const invalidInches = { height: "5", inches: "12", weight: "154" };
  assert.equal(measurementFieldsToMetric(invalidInches, "imperial").heightCm, null);
  assert.equal(
    measurementFieldsToMetric(
      { ...invalidInches, inches: "not a number" },
      "imperial",
    ).heightCm,
    null,
  );
  assert.equal(
    convertMeasurementFields(invalidInches, "imperial", "metric").height,
    "",
  );
  assert.equal(
    measurementFieldsToMetric(
      { height: "5", inches: "", weight: "154" },
      "imperial",
    ).heightCm,
    152.4,
  );
});

test("adult input validation rejects invalid ages and unrealistic measurements", () => {
  assert.equal(
    validateHealthInputs({ age: 17, heightCm: 170, weightKg: 70 }),
    "adultOnly",
  );
  assert.equal(
    validateHealthInputs({ age: 30, heightCm: 60, weightKg: 70 }),
    "heightOutOfRange",
  );
  assert.equal(
    validateHealthInputs({ age: 30, heightCm: 170, weightKg: 0 }),
    "weightOutOfRange",
  );
  assert.equal(
    validateHealthInputs({ age: 30, heightCm: 170, weightKg: 70 }),
    null,
  );
});
