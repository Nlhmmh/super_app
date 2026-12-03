import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Location from "expo-location";
import type { SavedLocation } from "./types";

export const DEFAULT_LOCATION: SavedLocation = {
  id: "yangon",
  name: "Yangon",
  country: "Myanmar",
  latitude: 16.8409,
  longitude: 96.1735,
  timezone: "Asia/Yangon",
  lastAccessedAt: 0,
};

export const LOCATIONS_KEY = "weather_astronomy_locations_v1";
export const ACTIVE_LOCATION_KEY = "weather_astronomy_active_location_v1";

export async function loadLocations(): Promise<SavedLocation[]> {
  try {
    const raw = await AsyncStorage.getItem(LOCATIONS_KEY);
    const locations = raw ? (JSON.parse(raw) as SavedLocation[]) : [];
    return Array.isArray(locations) ? locations : [DEFAULT_LOCATION];
  } catch (error) {
    console.error("Failed to load saved locations:", error);
    return [DEFAULT_LOCATION];
  }
}

export async function saveLocations(locations: SavedLocation[]): Promise<void> {
  await AsyncStorage.setItem(LOCATIONS_KEY, JSON.stringify(locations));
}

export async function loadActiveLocation(): Promise<SavedLocation | null> {
  const raw = await AsyncStorage.getItem(ACTIVE_LOCATION_KEY);
  if (!raw) return DEFAULT_LOCATION;
  try {
    return JSON.parse(raw) as SavedLocation;
  } catch {
    return DEFAULT_LOCATION;
  }
}

export async function saveActiveLocation(location: SavedLocation): Promise<void> {
  await AsyncStorage.setItem(ACTIVE_LOCATION_KEY, JSON.stringify(location));
}

export async function getCurrentLocation(): Promise<SavedLocation> {
  const permission = await Location.requestForegroundPermissionsAsync();
  if (permission.status !== "granted") throw new Error("location_permission_denied");
  const position = await Location.getCurrentPositionAsync({
    accuracy: Location.Accuracy.Balanced,
  });
  const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || "Asia/Yangon";
  return {
    id: `gps-${position.coords.latitude.toFixed(4)}-${position.coords.longitude.toFixed(4)}`,
    name: "Current Location",
    latitude: position.coords.latitude,
    longitude: position.coords.longitude,
    timezone,
    lastAccessedAt: Date.now(),
  };
}

export type GeocodingResult = {
  id: number;
  name: string;
  latitude: number;
  longitude: number;
  country?: string;
  timezone?: string;
};

export async function searchLocations(query: string, signal?: AbortSignal): Promise<GeocodingResult[]> {
  const response = await fetch(
    `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(query)}&count=10&language=en&format=json`,
    { signal },
  );
  if (!response.ok) throw new Error(`geocoding_http_${response.status}`);
  const value = await response.json();
  if (!value || !Array.isArray(value.results)) return [];
  return value.results.map((item: any) => ({
    id: item.id,
    name: item.name,
    latitude: item.latitude,
    longitude: item.longitude,
    country: item.country,
    timezone: item.timezone,
  })).filter((item: GeocodingResult) =>
    Number.isFinite(item.latitude) && Number.isFinite(item.longitude),
  );
}
