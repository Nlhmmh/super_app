import AsyncStorage from "@react-native-async-storage/async-storage";
import type {
  EnergyUnit,
  MeasurementSystem,
} from "@/utils/health-lifestyle/healthTypes";

const SETTINGS_KEY = "health-lifestyle.settings.v1";

export type HealthSettings = {
  historyEnabled: boolean;
  measurementSystem: MeasurementSystem;
  energyUnit: EnergyUnit;
};

export const DEFAULT_HEALTH_SETTINGS: HealthSettings = {
  historyEnabled: true,
  measurementSystem: "metric",
  energyUnit: "kcal",
};

function isHealthSettings(value: unknown): value is HealthSettings {
  if (!value || typeof value !== "object") return false;
  const settings = value as Partial<HealthSettings>;
  return (
    typeof settings.historyEnabled === "boolean" &&
    (settings.measurementSystem === "metric" ||
      settings.measurementSystem === "imperial") &&
    (settings.energyUnit === "kcal" || settings.energyUnit === "kJ")
  );
}

export async function loadHealthSettings(): Promise<HealthSettings> {
  const stored = await AsyncStorage.getItem(SETTINGS_KEY);
  if (!stored) return DEFAULT_HEALTH_SETTINGS;
  let parsed: unknown;
  try {
    parsed = JSON.parse(stored) as unknown;
  } catch (error) {
    console.error("Saved Health & Lifestyle settings are not valid JSON:", error);
    throw new Error("Saved health settings are not valid JSON.");
  }
  if (!isHealthSettings(parsed)) {
    console.error("Saved Health & Lifestyle settings have an invalid shape.");
    throw new Error("Saved health settings have invalid values.");
  }
  return parsed;
}

export async function saveHealthSettings(
  settings: HealthSettings,
): Promise<void> {
  await AsyncStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
}
