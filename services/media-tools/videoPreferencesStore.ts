import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  parseVideoPreferences,
  type VideoPreferences,
} from "@/utils/media-tools/videoPlayback";

const PREFERENCES_KEY = "media-tools.video-preferences";
/** Earlier speed-only key; still read so an existing choice is kept. */
const LEGACY_PLAYBACK_RATE_KEY = "media-tools.video-playback-rate";

/** Persisted Video Player preferences (speed, aspect, repeat, gestures…). */
export async function loadVideoPreferences(): Promise<VideoPreferences> {
  const [raw, legacyRate] = await Promise.all([
    AsyncStorage.getItem(PREFERENCES_KEY),
    AsyncStorage.getItem(LEGACY_PLAYBACK_RATE_KEY),
  ]);
  return parseVideoPreferences(raw, legacyRate);
}

export async function saveVideoPreferences(
  preferences: VideoPreferences,
): Promise<void> {
  await AsyncStorage.setItem(PREFERENCES_KEY, JSON.stringify(preferences));
}
