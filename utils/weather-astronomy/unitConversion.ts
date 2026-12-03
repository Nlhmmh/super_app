import type { WeatherUnits } from "@/contexts/WeatherAstronomyContext";

export function convertTemperature(value: number | null, unit: WeatherUnits["temperature"]): number | null {
  if (value === null) return null;
  return unit === "fahrenheit" ? value * 9 / 5 + 32 : value;
}

export function convertWind(value: number | null, unit: WeatherUnits["wind"]): number | null {
  if (value === null) return null;
  if (unit === "ms") return value / 3.6;
  if (unit === "mph") return value / 1.609344;
  if (unit === "knots") return value / 1.852;
  return value;
}

export function convertPressure(value: number | null, unit: WeatherUnits["pressure"]): number | null {
  if (value === null) return null;
  if (unit === "kpa") return value / 10;
  if (unit === "inhg") return value / 33.8639;
  return value;
}

export function convertPrecipitation(value: number | null, unit: WeatherUnits["precipitation"]): number | null {
  if (value === null) return null;
  return unit === "in" ? value / 25.4 : value;
}

export function formatCoordinate(value: number): string {
  return `${Math.abs(value).toFixed(3)}°${value >= 0 ? "N" : "S"}`;
}
