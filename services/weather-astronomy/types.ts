export type SavedLocation = {
  id: string;
  name: string;
  country?: string;
  latitude: number;
  longitude: number;
  timezone: string;
  lastAccessedAt: number;
};

export type WeatherCurrent = {
  time: string;
  temperature: number | null;
  apparentTemperature: number | null;
  humidity: number | null;
  pressure: number | null;
  windSpeed: number | null;
  windDirection: number | null;
  windGusts: number | null;
  precipitation: number | null;
  cloudCover: number | null;
  visibility: number | null;
  weatherCode: number | null;
  isDay: boolean;
};

export type HourlyWeather = {
  time: string;
  temperature: number | null;
  apparentTemperature: number | null;
  humidity: number | null;
  precipitationProbability: number | null;
  precipitation: number | null;
  windSpeed: number | null;
  weatherCode: number | null;
};

export type DailyWeather = {
  date: string;
  weatherCode: number | null;
  tempMax: number | null;
  tempMin: number | null;
  precipitationProbability: number | null;
  precipitation: number | null;
  windSpeed: number | null;
  windGusts: number | null;
  uvIndex: number | null;
  sunrise: string | null;
  sunset: string | null;
};

export type WeatherForecast = {
  timezone: string;
  timezoneAbbreviation?: string;
  elevation?: number;
  current: WeatherCurrent;
  hourly: HourlyWeather[];
  daily: DailyWeather[];
};

export type WeatherCache = {
  fetchedAt: number;
  locationId: string;
  forecast: WeatherForecast;
};
