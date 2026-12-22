import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  parseLibraryPreferences,
  type LibraryPreferences,
} from "@/utils/media-tools/downloadsView";

const LIBRARY_PREFERENCES_KEY = "media-tools.library-preferences";

/** Media filter, sort and layout for the Downloads Library tab. */
export async function loadLibraryPreferences(): Promise<LibraryPreferences> {
  return parseLibraryPreferences(
    await AsyncStorage.getItem(LIBRARY_PREFERENCES_KEY),
  );
}

export async function saveLibraryPreferences(
  preferences: LibraryPreferences,
): Promise<void> {
  await AsyncStorage.setItem(
    LIBRARY_PREFERENCES_KEY,
    JSON.stringify(preferences),
  );
}
