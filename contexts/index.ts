// Export all context providers and hooks for convenient importing
export { UserProvider, useUser } from "./UserContext";
export type { StoredUser } from "./UserContext";

export { CountryCodeProvider, useCountryCode } from "./CountryCodeContext";

export { LanguageCodeProvider, useLanguageCode } from "./LanguageCodeContext";

export {
  FavouriteStationsProvider,
  useFavouriteStations,
} from "./FavouriteStationsContext";

export {
  AudioPlayerProvider,
  useAudioPlayer,
  useAudioPosition,
} from "./AudioPlayerContext";
export type { AudioTrack } from "./AudioPlayerContext";

export { FavouriteStationsProvider as FavouritesProvider } from "./FavouriteStationsContext";
export {
  FeaturePreferencesProvider,
  useFeaturePreferences,
} from "./FeaturePreferencesContext";
