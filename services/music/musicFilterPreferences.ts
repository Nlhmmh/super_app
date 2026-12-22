import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  DEFAULT_MUSIC_LIBRARY_FILTERS,
  parseMusicLibraryFilters,
  type MusicLibraryFilters,
} from "@/utils/musicFilters";

export const MUSIC_LIBRARY_FILTERS_KEY = "music-library-filters-v1";

export const loadMusicLibraryFilters =
  async (): Promise<MusicLibraryFilters> => {
    try {
      const raw = await AsyncStorage.getItem(MUSIC_LIBRARY_FILTERS_KEY);
      if (!raw) return DEFAULT_MUSIC_LIBRARY_FILTERS;
      return parseMusicLibraryFilters(JSON.parse(raw) as unknown);
    } catch (error) {
      console.error("Failed to load music filter preferences:", error);
      return DEFAULT_MUSIC_LIBRARY_FILTERS;
    }
  };

export const saveMusicLibraryFilters = (
  filters: MusicLibraryFilters,
): Promise<void> =>
  AsyncStorage.setItem(MUSIC_LIBRARY_FILTERS_KEY, JSON.stringify(filters));
