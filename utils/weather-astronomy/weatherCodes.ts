export function getWeatherCodeLabel(code: number | null): string {
  if (code === null) return "Unknown";
  if (code === 0) return "Clear";
  if (code <= 3) return "Partly cloudy";
  if (code <= 48) return "Fog";
  if (code <= 57) return "Drizzle";
  if (code <= 67) return "Rain";
  if (code <= 77) return "Snow";
  if (code <= 82) return "Rain showers";
  if (code <= 86) return "Snow showers";
  if (code <= 99) return "Thunderstorm";
  return "Unknown";
}

export function getWeatherConditionKey(code: number | null): string {
  if (code === null) return "unknown";
  if (code === 0) return "clear";
  if (code === 1) return "mainlyClear";
  if (code === 2) return "partlyCloudy";
  if (code === 3) return "overcast";
  if (code <= 48) return "fog";
  if (code <= 57) return "drizzle";
  if (code <= 67) return "rain";
  if (code <= 77) return "snow";
  if (code <= 82) return "rainShowers";
  if (code <= 86) return "snowShowers";
  return "thunderstorm";
}

export function getWeatherIcon(code: number | null, isDay = true): keyof typeof import("@expo/vector-icons").Ionicons.glyphMap {
  if (code === null) return "cloud-outline";
  if (code === 0) return isDay ? "sunny-outline" : "moon-outline";
  if (code <= 3) return isDay ? "partly-sunny-outline" : "cloudy-night-outline";
  if (code >= 95) return "thunderstorm-outline";
  if (code >= 71) return "snow-outline";
  if (code >= 51) return "rainy-outline";
  if (code <= 48) return "cloud-outline";
  return "cloudy-outline";
}
