import AsyncStorage from "@react-native-async-storage/async-storage";

export const HAPTICS_ENABLED_KEY = "super_app_haptics_enabled_v1";

export function parseHapticsEnabled(value: string | null): boolean {
  if (value === "false") return false;
  return true;
}

export async function loadHapticsEnabled(): Promise<boolean> {
  const value = await AsyncStorage.getItem(HAPTICS_ENABLED_KEY);
  if (value !== null && value !== "true" && value !== "false") {
    console.warn("Invalid saved haptic feedback preference; using enabled.");
  }
  return parseHapticsEnabled(value);
}

export async function saveHapticsEnabled(enabled: boolean): Promise<void> {
  await AsyncStorage.setItem(HAPTICS_ENABLED_KEY, String(enabled));
}
