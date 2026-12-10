import * as SecureStore from "expo-secure-store";
import { validateAdultAge } from "@/utils/health-lifestyle/healthCalculations";
import type { HealthProfile } from "@/utils/health-lifestyle/healthTypes";

const PROFILE_KEY = "health-lifestyle.profile.v1";

function isHealthProfile(value: unknown): value is HealthProfile {
  if (!value || typeof value !== "object") return false;
  const profile = value as Partial<HealthProfile>;
  return (
    validateAdultAge(profile.age ?? NaN) &&
    (profile.formulaSex === "male" || profile.formulaSex === "female") &&
    ["male", "female", "unspecified"].includes(profile.optionalSex ?? "") &&
    Number.isFinite(profile.heightCm) &&
    (profile.heightCm ?? 0) >= 80 &&
    (profile.heightCm ?? 0) <= 250 &&
    Number.isFinite(profile.weightKg) &&
    (profile.weightKg ?? 0) >= 20 &&
    (profile.weightKg ?? 0) <= 400 &&
    ["sedentary", "light", "moderate", "very", "extra"].includes(
      profile.activityLevel ?? "",
    ) &&
    (profile.measurementSystem === "metric" ||
      profile.measurementSystem === "imperial")
  );
}

export async function loadHealthProfile(): Promise<HealthProfile | null> {
  const stored = await SecureStore.getItemAsync(PROFILE_KEY);
  if (!stored) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(stored) as unknown;
  } catch (error) {
    console.error("Saved Health & Lifestyle profile is not valid JSON:", error);
    throw new Error("The saved health profile is not valid JSON.");
  }
  if (!isHealthProfile(parsed)) {
    console.error("Saved Health & Lifestyle profile has an invalid shape.");
    throw new Error("The saved health profile has invalid values.");
  }
  return parsed;
}

export async function saveHealthProfile(
  profile: HealthProfile,
): Promise<void> {
  if (!isHealthProfile(profile)) {
    throw new RangeError("The health profile contains invalid values.");
  }
  await SecureStore.setItemAsync(PROFILE_KEY, JSON.stringify(profile));
}

export async function deleteHealthProfile(): Promise<void> {
  await SecureStore.deleteItemAsync(PROFILE_KEY);
}
