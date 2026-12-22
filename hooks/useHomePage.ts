import { useCallback, useEffect, useMemo, useState } from "react";
import { router } from "expo-router";
import { Linking } from "react-native";
import { useUser } from "@/contexts/UserContext";
import { useFeaturePreferences } from "@/contexts/FeaturePreferencesContext";
import { useWeatherAstronomy } from "@/contexts/WeatherAstronomyContext";
import { getFeature, type FeatureDefinition } from "@/features/featureRegistry";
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
import {
  getHomeWeatherStatus,
  getTodayTemperatureRange,
  getWeatherTone,
  type WeatherTone,
} from "@/utils/home/homeSummaries";

const USEFUL_APP_URLS = {
  facebook: "fb://page/",
  messenger: "http://m.me/",
  maps: "https://www.google.com/maps",
  google: "https://www.google.com",
} as const;

export type UsefulAppShortcut = keyof typeof USEFUL_APP_URLS;

export type HomeWeatherSummary = {
  conditionKey: string;
  iconName: ReturnType<typeof getWeatherIcon>;
  locationName: string;
  temperature: string;
  tone: WeatherTone;
  /** Today's high/low ("32°" / "24°"), or null when not in the cache. */
  high: string | null;
  low: string | null;
};

export function useHomePage() {
  const { user } = useUser();
  const preferences = useFeaturePreferences();
  const { clearRecent, recordFeatureUsage } = preferences;
  const { location, locationLoaded, units } = useWeatherAstronomy();
  const [homeWeather, setHomeWeather] = useState<WeatherForecast | null>(null);
  // Freshness of the cached forecast; drives the header's loading/outdated/
  // unavailable states. The request policy itself is unchanged.
  const [weatherRefresh, setWeatherRefresh] = useState({
    cacheStale: false,
    refreshing: false,
    refreshFailed: false,
  });

  useEffect(() => {
    if (!locationLoaded) return;
    let cancelled = false;
    const controller = new AbortController();
    let timeout: ReturnType<typeof setTimeout> | undefined;

    void readWeatherCache(location.id).then((cache) => {
      if (cancelled) return;
      if (cache) setHomeWeather(cache.forecast);
      const stale = !cache || isWeatherCacheStale(cache);
      setWeatherRefresh({
        cacheStale: stale,
        refreshing: stale,
        refreshFailed: false,
      });
      if (stale) {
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
            if (cancelled) return;
            setHomeWeather(forecast);
            setWeatherRefresh({
              cacheStale: false,
              refreshing: false,
              refreshFailed: false,
            });
          })
          .catch((error) => {
            const fetchWasCancelled =
              error instanceof Error &&
              error.message.includes("Fetch request has been canceled");
            if (cancelled || (fetchWasCancelled && !timedOut)) return;
            setWeatherRefresh({
              cacheStale: true,
              refreshing: false,
              refreshFailed: true,
            });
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
  const weatherStatus = locationLoaded
    ? getHomeWeatherStatus({
        hasForecast: homeWeather?.current !== undefined,
        ...weatherRefresh,
      })
    : "loading";
  const weather = useMemo((): HomeWeatherSummary | null => {
    const current = homeWeather?.current;
    if (!current) return null;
    const temperature = convertTemperature(
      current.temperature,
      units.temperature,
    );
    const range = getTodayTemperatureRange(
      homeWeather?.daily ?? [],
      current.time,
    );
    const degrees = (value: number) => {
      const converted = convertTemperature(value, units.temperature);
      return converted === null ? null : `${Math.round(converted)}°`;
    };
    return {
      conditionKey: getWeatherConditionKey(current.weatherCode),
      iconName: getWeatherIcon(current.weatherCode, current.isDay),
      locationName: location.name,
      temperature:
        temperature === null
          ? "--"
          : `${Math.round(temperature)}°${units.temperature === "celsius" ? "C" : "F"}`,
      tone: getWeatherTone(current.weatherCode, current.isDay),
      high: range ? degrees(range.max) : null,
      low: range ? degrees(range.min) : null,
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
  const openDashboardEditor = useCallback(() => router.push("/dashboard"), []);
  const openFeatureById = useCallback(
    (featureId: string) => {
      const feature = getFeature(featureId);
      if (feature) openFeature(feature);
    },
    [openFeature],
  );
  const manageFavourites = useCallback(() => router.push("/favourites"), []);
  const openUsefulApp = useCallback((shortcut: UsefulAppShortcut) => {
    void Linking.openURL(USEFUL_APP_URLS[shortcut]);
  }, []);

  return {
    username: user?.username,
    dashboard: preferences.preferences.dashboard,
    preferencesLoaded: preferences.loaded,
    favourites,
    recent,
    weather,
    weatherStatus,
    weatherLocationName: location.name,
    openFeature,
    openFeatureById,
    openWeather,
    openSearch,
    openDashboardEditor,
    manageFavourites,
    clearRecent,
    openUsefulApp,
  };
}
