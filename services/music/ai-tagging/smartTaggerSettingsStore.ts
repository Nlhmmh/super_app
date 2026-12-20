import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  sanitizeSmartTaggerSettings,
  type SmartTaggerSettings,
} from "./smartTaggerSettings.ts";

export const SMART_TAGGER_SETTINGS_KEY = "music-ai-tagger-settings-v1";

export const loadSmartTaggerSettings =
  async (): Promise<SmartTaggerSettings> => {
    try {
      const raw = await AsyncStorage.getItem(SMART_TAGGER_SETTINGS_KEY);
      return sanitizeSmartTaggerSettings(raw ? JSON.parse(raw) : null);
    } catch (error) {
      console.error("Could not load AI Smart Tagger settings:", error);
      return sanitizeSmartTaggerSettings(null);
    }
  };

export const saveSmartTaggerSettings = async (
  settings: SmartTaggerSettings,
): Promise<SmartTaggerSettings> => {
  const sanitized = sanitizeSmartTaggerSettings(settings);
  await AsyncStorage.setItem(
    SMART_TAGGER_SETTINGS_KEY,
    JSON.stringify(sanitized),
  );
  return sanitized;
};
