export type HealthInputError =
  | "ageRequired"
  | "ageWholeNumber"
  | "adultOnly"
  | "ageTooHigh"
  | "heightOutOfRange"
  | "weightOutOfRange";

export function parseNumericInput(value: string): number | null {
  const normalized = value.trim();
  if (!normalized || !/^-?(?:\d+\.?\d*|\.\d+)$/.test(normalized)) return null;
  const parsed = Number(normalized);
  return Number.isFinite(parsed) ? parsed : null;
}

export function validateHealthInputs(input: {
  age: number | null;
  heightCm: number | null;
  weightKg: number | null;
}): HealthInputError | null {
  if (input.age === null) return "ageRequired";
  if (!Number.isInteger(input.age)) return "ageWholeNumber";
  if (input.age < 18) return "adultOnly";
  if (input.age > 120) return "ageTooHigh";
  if (
    input.heightCm === null ||
    !Number.isFinite(input.heightCm) ||
    input.heightCm < 80 ||
    input.heightCm > 250
  ) {
    return "heightOutOfRange";
  }
  if (
    input.weightKg === null ||
    !Number.isFinite(input.weightKg) ||
    input.weightKg < 20 ||
    input.weightKg > 400
  ) {
    return "weightOutOfRange";
  }
  return null;
}
