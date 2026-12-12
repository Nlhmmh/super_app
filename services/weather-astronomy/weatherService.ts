import AsyncStorage from "@react-native-async-storage/async-storage";
import type { WeatherProvider } from "./weatherProvider";
import type {
  DailyWeather,
  HourlyWeather,
  WeatherCache,
  WeatherCurrent,
  WeatherForecast,
} from "./types";

const CACHE_PREFIX = "weather_astronomy_forecast_v1:";
const CACHE_TTL_MS = 30 * 60 * 1000;

const finiteOrNull = (value: unknown): number | null =>
  typeof value === "number" && Number.isFinite(value) ? value : null;

const stringOrNull = (value: unknown): string | null =>
  typeof value === "string" ? value : null;

function alignArrays<T>(
  length: number,
  values: T[] | undefined,
  fallback: T,
): T[] {
  return Array.from({ length }, (_, index) => values?.[index] ?? fallback);
}

export class OpenMeteoProvider implements WeatherProvider {
  async fetchForecast(
    latitude: number,
    longitude: number,
    timezone: string,
    signal?: AbortSignal,
  ): Promise<WeatherForecast> {
    const params = new URLSearchParams({
      latitude: String(latitude),
      longitude: String(longitude),
      timezone,
      forecast_days: "7",
      current:
        "temperature_2m,relative_humidity_2m,apparent_temperature,is_day,precipitation,rain,showers,snowfall,weather_code,cloud_cover,surface_pressure,visibility,wind_speed_10m,wind_direction_10m,wind_gusts_10m",
      hourly:
        "temperature_2m,apparent_temperature,relative_humidity_2m,precipitation_probability,precipitation,weather_code,wind_speed_10m",
      daily:
        "weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,precipitation_sum,wind_speed_10m_max,wind_gusts_10m_max,uv_index_max,sunrise,sunset",
    });
    const response = await fetch(
      `https://api.open-meteo.com/v1/forecast?${params.toString()}`,
      {
        signal,
      },
    );
    if (!response.ok) throw new Error(`weather_http_${response.status}`);
    const json: unknown = await response.json();
    if (!json || typeof json !== "object")
      throw new Error("invalid_weather_response");
    const value = json as Record<string, any>;
    if (!value.current || !value.hourly || !value.daily)
      throw new Error("invalid_weather_response");

    const currentTime = stringOrNull(value.current.time) ?? "";
    const current: WeatherCurrent = {
      time: currentTime,
      temperature: finiteOrNull(value.current.temperature_2m),
      apparentTemperature: finiteOrNull(value.current.apparent_temperature),
      humidity: finiteOrNull(value.current.relative_humidity_2m),
      pressure: finiteOrNull(value.current.surface_pressure),
      windSpeed: finiteOrNull(value.current.wind_speed_10m),
      windDirection: finiteOrNull(value.current.wind_direction_10m),
      windGusts: finiteOrNull(value.current.wind_gusts_10m),
      precipitation: finiteOrNull(value.current.precipitation),
      cloudCover: finiteOrNull(value.current.cloud_cover),
      visibility: finiteOrNull(value.current.visibility),
      weatherCode: finiteOrNull(value.current.weather_code),
      isDay: value.current.is_day === 1,
    };

    const hourlyTime = Array.isArray(value.hourly.time)
      ? value.hourly.time
      : [];
    const hourly: HourlyWeather[] = hourlyTime.map(
      (time: unknown, index: number) => ({
        time: typeof time === "string" ? time : "",
        temperature: finiteOrNull(value.hourly.temperature_2m?.[index]),
        apparentTemperature: finiteOrNull(
          value.hourly.apparent_temperature?.[index],
        ),
        humidity: finiteOrNull(value.hourly.relative_humidity_2m?.[index]),
        precipitationProbability: finiteOrNull(
          value.hourly.precipitation_probability?.[index],
        ),
        precipitation: finiteOrNull(value.hourly.precipitation?.[index]),
        windSpeed: finiteOrNull(value.hourly.wind_speed_10m?.[index]),
        weatherCode: finiteOrNull(value.hourly.weather_code?.[index]),
      }),
    );

    const dailyTime = Array.isArray(value.daily.time) ? value.daily.time : [];
    const daily: DailyWeather[] = alignArrays(
      dailyTime.length,
      dailyTime,
      "",
    ).map((date, index) => ({
      date,
      weatherCode: finiteOrNull(value.daily.weather_code?.[index]),
      tempMax: finiteOrNull(value.daily.temperature_2m_max?.[index]),
      tempMin: finiteOrNull(value.daily.temperature_2m_min?.[index]),
      precipitationProbability: finiteOrNull(
        value.daily.precipitation_probability_max?.[index],
      ),
      precipitation: finiteOrNull(value.daily.precipitation_sum?.[index]),
      windSpeed: finiteOrNull(value.daily.wind_speed_10m_max?.[index]),
      windGusts: finiteOrNull(value.daily.wind_gusts_10m_max?.[index]),
      uvIndex: finiteOrNull(value.daily.uv_index_max?.[index]),
      sunrise: stringOrNull(value.daily.sunrise?.[index]),
      sunset: stringOrNull(value.daily.sunset?.[index]),
    }));

    return {
      timezone: typeof value.timezone === "string" ? value.timezone : timezone,
      timezoneAbbreviation:
        typeof value.timezone_abbreviation === "string"
          ? value.timezone_abbreviation
          : undefined,
      elevation: finiteOrNull(value.elevation) ?? undefined,
      current,
      hourly,
      daily,
    };
  }
}

const inFlight = new Map<string, Promise<WeatherForecast>>();

export function weatherCacheKey(locationId: string): string {
  return `${CACHE_PREFIX}${locationId}`;
}

export async function readWeatherCache(
  locationId: string,
): Promise<WeatherCache | null> {
  try {
    const raw = await AsyncStorage.getItem(weatherCacheKey(locationId));
    return raw ? (JSON.parse(raw) as WeatherCache) : null;
  } catch (error) {
    console.error("Failed to read weather cache:", error);
    return null;
  }
}

export async function writeWeatherCache(
  locationId: string,
  forecast: WeatherForecast,
): Promise<void> {
  await AsyncStorage.setItem(
    weatherCacheKey(locationId),
    JSON.stringify({ fetchedAt: Date.now(), locationId, forecast }),
  );
}

export function isWeatherCacheStale(cache: WeatherCache | null): boolean {
  return !cache || Date.now() - cache.fetchedAt > CACHE_TTL_MS;
}

export async function fetchWeather(
  locationId: string,
  latitude: number,
  longitude: number,
  timezone: string,
  provider: WeatherProvider = new OpenMeteoProvider(),
  signal?: AbortSignal,
): Promise<WeatherForecast> {
  const fetchAndCache = async () => {
    const forecast = await provider.fetchForecast(
      latitude,
      longitude,
      timezone,
      signal,
    );
    if (!signal?.aborted) await writeWeatherCache(locationId, forecast);
    return forecast;
  };

  // A caller-owned signal must never cancel another caller's request.
  if (signal) return fetchAndCache();

  const key = JSON.stringify([locationId, latitude, longitude, timezone]);
  const existing = inFlight.get(key);
  if (existing) return existing;
  const request = fetchAndCache().finally(() => inFlight.delete(key));
  inFlight.set(key, request);
  return request;
}
