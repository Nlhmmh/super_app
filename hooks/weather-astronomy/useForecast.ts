import { useFocusEffect } from "expo-router";
import { useCallback, useRef, useState } from "react";

import type {
  SavedLocation,
  WeatherForecast,
} from "@/services/weather-astronomy/types";
import {
  fetchWeather,
  isWeatherCacheStale,
  readWeatherCache,
} from "@/services/weather-astronomy/weatherService";

type ForecastState = {
  forecast: WeatherForecast | null;
  fetchedAt: number | null;
  stale: boolean;
  loading: boolean;
  error: "offlineCached" | "weatherLoadError" | null;
};

const initialState: ForecastState = {
  forecast: null,
  fetchedAt: null,
  stale: false,
  loading: true,
  error: null,
};

export function useForecast({
  id,
  latitude,
  longitude,
  timezone,
}: SavedLocation) {
  const key = JSON.stringify([id, latitude, longitude, timezone]);
  const [result, setResult] = useState({ key, state: initialState });
  const active = useRef<AbortController | null>(null);

  const load = useCallback(
    async (allowStale = true) => {
      active.current?.abort();
      const controller = new AbortController();
      active.current = controller;
      const timeout = setTimeout(() => controller.abort(), 12000);

      const update = (changes: Partial<ForecastState>) => {
        if (active.current !== controller) return;
        setResult((previous) => ({
          key,
          state: {
            ...(previous.key === key ? previous.state : initialState),
            ...changes,
          },
        }));
      };

      update({ loading: true, error: null });
      let cached: Awaited<ReturnType<typeof readWeatherCache>> = null;
      try {
        cached = await readWeatherCache(id);
        if (active.current !== controller) return;
        if (allowStale && cached) {
          update({
            forecast: cached.forecast,
            fetchedAt: cached.fetchedAt,
            stale: isWeatherCacheStale(cached),
          });
        }

        for (let attempt = 0; attempt < 3; attempt++) {
          if (controller.signal.aborted)
            throw new Error("Forecast request cancelled");
          try {
            const forecast = await fetchWeather(
              id,
              latitude,
              longitude,
              timezone,
              undefined,
              controller.signal,
            );
            if (controller.signal.aborted)
              throw new Error("Forecast request cancelled");
            update({ forecast, fetchedAt: Date.now(), stale: false });
            return;
          } catch (error) {
            if (controller.signal.aborted || attempt === 2) throw error;
            await new Promise((resolve) =>
              setTimeout(resolve, 500 * 2 ** attempt),
            );
          }
        }
      } catch {
        update({ error: cached ? "offlineCached" : "weatherLoadError" });
      } finally {
        clearTimeout(timeout);
        update({ loading: false });
        if (active.current === controller) active.current = null;
      }
    },
    [id, key, latitude, longitude, timezone],
  );

  useFocusEffect(
    useCallback(() => {
      void load();
      return () => {
        const pending = active.current;
        active.current = null;
        pending?.abort();
      };
    }, [load]),
  );

  return { ...(result.key === key ? result.state : initialState), load };
}
