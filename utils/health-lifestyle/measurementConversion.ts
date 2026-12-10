import type { MeasurementSystem } from "./healthTypes";
import { parseNumericInput } from "./healthValidation.ts";

export const INCHES_PER_FOOT = 12;
export const CM_PER_INCH = 2.54;
export const LB_PER_KG = 2.2046226218;

export function metricHeightToImperial(heightCm: number): {
  feet: number;
  inches: number;
} {
  if (!Number.isFinite(heightCm) || heightCm <= 0) {
    throw new RangeError("Height must be a positive finite number.");
  }
  const totalInches = heightCm / CM_PER_INCH;
  const feet = Math.floor(totalInches / INCHES_PER_FOOT);
  return {
    feet,
    inches: totalInches - feet * INCHES_PER_FOOT,
  };
}

export function imperialHeightToMetric(feet: number, inches: number): number {
  if (
    !Number.isFinite(feet) ||
    !Number.isFinite(inches) ||
    feet < 0 ||
    inches < 0 ||
    inches >= INCHES_PER_FOOT
  ) {
    throw new RangeError("Enter valid feet and inches.");
  }
  const heightCm = (feet * INCHES_PER_FOOT + inches) * CM_PER_INCH;
  if (heightCm <= 0) throw new RangeError("Height must be positive.");
  return heightCm;
}

export function kilogramsToPounds(weightKg: number): number {
  if (!Number.isFinite(weightKg) || weightKg <= 0) {
    throw new RangeError("Weight must be a positive finite number.");
  }
  return weightKg * LB_PER_KG;
}

export function poundsToKilograms(weightLb: number): number {
  if (!Number.isFinite(weightLb) || weightLb <= 0) {
    throw new RangeError("Weight must be a positive finite number.");
  }
  return weightLb / LB_PER_KG;
}

export function formatMeasurement(
  value: number,
  system: MeasurementSystem,
): string {
  return Number.isFinite(value) ? value.toFixed(1) : "";
}

export function convertMeasurementFields(
  fields: { height: string; inches: string; weight: string },
  from: MeasurementSystem,
  to: MeasurementSystem,
): { height: string; inches: string; weight: string } {
  if (from === to) return fields;
  const weight = parseNumericInput(fields.weight);
  if (from === "metric") {
    const heightCm = parseNumericInput(fields.height);
    const imperial = heightCm !== null && heightCm > 0
      ? metricHeightToImperial(heightCm)
      : null;
    return {
      height: imperial ? String(imperial.feet) : "",
      inches: imperial ? imperial.inches.toFixed(1) : "",
      weight:
        weight !== null && weight > 0
          ? kilogramsToPounds(weight).toFixed(1)
          : "",
    };
  }
  const feet = parseNumericInput(fields.height);
  const inches = parseNumericInput(fields.inches);
  const hasHeightInput = fields.height.trim() !== "" || fields.inches.trim() !== "";
  const validHeightInput =
    (!fields.height.trim() || feet !== null) &&
    (!fields.inches.trim() || inches !== null) &&
    (feet ?? 0) >= 0 &&
    (inches ?? 0) >= 0 &&
    (inches ?? 0) < INCHES_PER_FOOT;
  const heightCm =
    hasHeightInput && validHeightInput && (feet ?? 0) + (inches ?? 0) > 0
      ? ((feet ?? 0) * INCHES_PER_FOOT + (inches ?? 0)) * CM_PER_INCH
      : null;
  return {
    height: heightCm?.toFixed(1) ?? "",
    inches: "",
    weight:
      weight !== null && weight > 0
        ? poundsToKilograms(weight).toFixed(1)
        : "",
  };
}

export function measurementFieldsToMetric(
  fields: { height: string; inches: string; weight: string },
  system: MeasurementSystem,
): { heightCm: number | null; weightKg: number | null } {
  const weight = parseNumericInput(fields.weight);
  if (system === "metric") {
    return {
      heightCm: parseNumericInput(fields.height),
      weightKg: weight,
    };
  }

  const hasHeightInput = fields.height.trim() !== "" || fields.inches.trim() !== "";
  const feet = fields.height.trim() ? parseNumericInput(fields.height) : 0;
  const inches = parseNumericInput(fields.inches);
  const validHeightInput =
    (!fields.height.trim() || feet !== null) &&
    (!fields.inches.trim() || inches !== null) &&
    (feet ?? 0) >= 0 &&
    (inches ?? 0) >= 0 &&
    (inches ?? 0) < INCHES_PER_FOOT;
  const totalInches = (feet ?? 0) * INCHES_PER_FOOT + (inches ?? 0);
  const heightCm =
    hasHeightInput && validHeightInput && totalInches > 0
      ? totalInches * CM_PER_INCH
      : null;
  return {
    heightCm,
    weightKg: weight === null ? null : weight / LB_PER_KG,
  };
}
