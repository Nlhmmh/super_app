import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  cleanClockPreferences,
  createDefaultClockPreferences,
} from "./clockPreferences";
import type { ClockPreferences } from "./clockPreferences";

const CLOCK_PREFERENCES_KEY = "everyday_tools_world_clock_preferences_v1";

export {
  cleanClockPreferences,
  createDefaultClockPreferences,
} from "./clockPreferences";
export type { ClockPreferences, SavedTimezonePair } from "./clockPreferences";

export async function loadClockPreferences(): Promise<ClockPreferences> {
  try {
    const stored = await AsyncStorage.getItem(CLOCK_PREFERENCES_KEY);
    if (!stored) return createDefaultClockPreferences();
    return cleanClockPreferences(JSON.parse(stored));
  } catch (error) {
    console.error("Failed to load world clock preferences:", error);
    return createDefaultClockPreferences();
  }
}

export async function saveClockPreferences(
  preferences: ClockPreferences,
): Promise<void> {
  await AsyncStorage.setItem(
    CLOCK_PREFERENCES_KEY,
    JSON.stringify(cleanClockPreferences(preferences)),
  );
}

export async function clearClockPreferences(): Promise<void> {
  await AsyncStorage.removeItem(CLOCK_PREFERENCES_KEY);
}

