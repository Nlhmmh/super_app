import { useCallback, useEffect, useMemo, useState } from "react";
import { router } from "expo-router";
import { Linking } from "react-native";
import { useAudioPlayer } from "@/contexts";
import { useUser } from "@/contexts/UserContext";
import { useFeaturePreferences } from "@/contexts/FeaturePreferencesContext";
import { useWeatherAstronomy } from "@/contexts/WeatherAstronomyContext";
import {
  FEATURE_REGISTRY,
  getFeature,
  type FeatureDefinition,
} from "@/features/featureRegistry";
import { openFeatureRoute } from "@/features/navigation";
import {
  fetchWeather,
  isWeatherCacheStale,
  readWeatherCache,
} from "@/services/weather-astronomy/weatherService";
import type { WeatherForecast } from "@/services/weather-astronomy/types";
import { convertTemperature } from "@/utils/weather-astronomy/unitConversion";
import {
  getWeatherConditionKey,
  getWeatherIcon,
} from "@/utils/weather-astronomy/weatherCodes";

const USEFUL_APP_URLS = {
  facebook: "fb://page/",
  messenger: "http://m.me/",
  maps: "https://www.google.com/maps",
  google: "https://www.google.com",
} as const;

type UsefulAppShortcut = keyof typeof USEFUL_APP_URLS;

export function useHomePage() {
  const { user } = useUser();
  const { currentTrack } = useAudioPlayer();
  const preferences = useFeaturePreferences();
  const { clearRecent, recordFeatureUsage } = preferences;
  const { location, locationLoaded, units } = useWeatherAstronomy();
  const [homeWeather, setHomeWeather] = useState<WeatherForecast | null>(null);

  useEffect(() => {
    if (!locationLoaded) return;
    let cancelled = false;
    const controller = new AbortController();
    let timeout: ReturnType<typeof setTimeout> | undefined;

    void readWeatherCache(location.id).then((cache) => {
      if (cancelled) return;
      if (cache) setHomeWeather(cache.forecast);
      if (!cache || isWeatherCacheStale(cache)) {
        let timedOut = false;
        timeout = setTimeout(() => {
          timedOut = true;
          controller.abort();
        }, 12000);

        void fetchWeather(
          location.id,
          location.latitude,
          location.longitude,
          location.timezone,
          undefined,
          controller.signal,
        )
          .then((forecast) => {
            if (!cancelled) setHomeWeather(forecast);
          })
          .catch((error) => {
            const fetchWasCancelled =
              error instanceof Error &&
              error.message.includes("Fetch request has been canceled");
            if (cancelled || (fetchWasCancelled && !timedOut)) return;
            if (timedOut) {
              console.warn("Home weather refresh timed out.");
              return;
            }
            console.error("Could not refresh Home weather:", error);
          })
          .finally(() => {
            if (timeout) clearTimeout(timeout);
          });
      }
    });

    return () => {
      cancelled = true;
      if (timeout) clearTimeout(timeout);
      controller.abort();
    };
  }, [
    location.id,
    location.latitude,
    location.longitude,
    location.timezone,
    locationLoaded,
  ]);

  const visibleSections = useMemo(
    () =>
      new Map(
        preferences.preferences.dashboard.map((section) => [
          section.id,
          section.visible,
        ]),
      ),
    [preferences.preferences.dashboard],
  );
  const favourites = useMemo(
    () =>
      preferences.favouriteIds
        .map(getFeature)
        .filter(
          (feature): feature is FeatureDefinition => feature !== undefined,
        ),
    [preferences.favouriteIds],
  );
  const recent = useMemo(
    () =>
      preferences.recent
        .map((entry) => getFeature(entry.featureId))
        .filter(
          (feature): feature is FeatureDefinition => feature !== undefined,
        )
        .slice(0, 6),
    [preferences.recent],
  );
  const modules = useMemo(
    () =>
      FEATURE_REGISTRY.filter(
        (feature) =>
          [
            "radio",
            "music",
            "calendar",
            "sensors",
            "utilities",
            "weather",
            "everyday-tools",
            "media-tools",
          ].includes(feature.category) && !feature.parentId,
      ),
    [],
  );
  const weather = useMemo(() => {
    const current = homeWeather?.current;
    if (!current) return null;
    const temperature = convertTemperature(
      current.temperature,
      units.temperature,
    );
    return {
      conditionKey: getWeatherConditionKey(current.weatherCode),
      iconName: getWeatherIcon(current.weatherCode, current.isDay),
      locationName: location.name,
      temperature:
        temperature === null
          ? "--"
          : `${Math.round(temperature)}°${units.temperature === "celsius" ? "C" : "F"}`,
    };
  }, [homeWeather, location.name, units.temperature]);

  const openFeature = useCallback(
    (feature: FeatureDefinition) => {
      recordFeatureUsage(feature.id);
      openFeatureRoute(feature.route);
    },
    [recordFeatureUsage],
  );
  const openWeather = useCallback(
    () => router.push("/weather-astronomy/weather"),
    [],
  );
  const openSearch = useCallback(() => router.push("/search"), []);
  const manageFavourites = useCallback(
    () => router.push("/favourites"),
    [],
  );
  const openUsefulApp = useCallback((shortcut: UsefulAppShortcut) => {
    void Linking.openURL(USEFUL_APP_URLS[shortcut]);
  }, []);

  return {
    username: user?.username,
    currentTrack,
    visibleSections,
    favourites,
    recent,
    modules,
    weather,
    openFeature,
    openWeather,
    openSearch,
    manageFavourites,
    clearRecent,
    openUsefulApp,
  };
}
