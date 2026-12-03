import type { WeatherForecast } from "./types";

export interface WeatherProvider {
  fetchForecast(
    latitude: number,
    longitude: number,
    timezone: string,
    signal?: AbortSignal,
  ): Promise<WeatherForecast>;
}
