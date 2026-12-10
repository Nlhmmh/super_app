import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  cleanCurrencyPreferences,
  createDefaultCurrencyPreferences,
  migrateLegacyDefaultCurrencyPreferences,
} from "./currencyPreferences";
import type { CurrencyPreferences } from "./types";

const PREFERENCES_KEY = "everyday_tools_currency_preferences_v1";

export {
  addConversion,
  addRecentCurrency,
  cleanCurrencyPreferences,
  createDefaultCurrencyPreferences,
  isSupportedCurrencyCode,
} from "./currencyPreferences";

export async function loadCurrencyPreferences(): Promise<CurrencyPreferences> {
  try {
    const stored = await AsyncStorage.getItem(PREFERENCES_KEY);
    if (!stored) return createDefaultCurrencyPreferences();
    return migrateLegacyDefaultCurrencyPreferences(
      cleanCurrencyPreferences(JSON.parse(stored)),
    );
  } catch (error) {
    console.error("Failed to load currency preferences:", error);
    return createDefaultCurrencyPreferences();
  }
}

export async function saveCurrencyPreferences(
  preferences: CurrencyPreferences,
): Promise<void> {
  await AsyncStorage.setItem(
    PREFERENCES_KEY,
    JSON.stringify(cleanCurrencyPreferences(preferences)),
  );
}

export async function clearCurrencyPreferences(): Promise<void> {
  await AsyncStorage.removeItem(PREFERENCES_KEY);
}

