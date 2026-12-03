import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type PropsWithChildren,
} from "react";
import {
  DEFAULT_LOCATION,
  loadActiveLocation,
  loadLocations,
  saveActiveLocation,
  saveLocations,
  getCurrentLocation,
} from "@/services/weather-astronomy/locationService";
import type { SavedLocation } from "@/services/weather-astronomy/types";

export type WeatherUnits = {
  temperature: "celsius" | "fahrenheit";
  wind: "kmh" | "ms" | "mph" | "knots";
  pressure: "hpa" | "kpa" | "inhg";
  distance: "km" | "mi";
  precipitation: "mm" | "in";
  timeFormat: "12" | "24";
};

type ContextValue = {
  location: SavedLocation;
  locations: SavedLocation[];
  units: WeatherUnits;
  locationLoaded: boolean;
  selectLocation: (location: SavedLocation) => void;
  saveLocation: (location: SavedLocation) => void;
  removeLocation: (locationId: string) => void;
  refreshCurrentLocation: () => Promise<void>;
  setUnits: (units: Partial<WeatherUnits>) => void;
};

const UNITS_KEY = "weather_astronomy_units_v1";
const DEFAULT_UNITS: WeatherUnits = {
  temperature: "celsius",
  wind: "kmh",
  pressure: "hpa",
  distance: "km",
  precipitation: "mm",
  timeFormat: "24",
};

const WeatherAstronomyContext = createContext<ContextValue | null>(null);

export function WeatherAstronomyProvider({ children }: PropsWithChildren) {
  const [location, setLocation] = useState<SavedLocation>(DEFAULT_LOCATION);
  const [locations, setLocations] = useState<SavedLocation[]>([DEFAULT_LOCATION]);
  const [units, setUnitsState] = useState<WeatherUnits>(DEFAULT_UNITS);
  const [locationLoaded, setLocationLoaded] = useState(false);

  useEffect(() => {
    let cancelled = false;
    void Promise.all([
      loadActiveLocation(),
      loadLocations(),
      AsyncStorage.getItem(UNITS_KEY),
    ]).then(([active, savedLocations, storedUnits]) => {
      if (cancelled) return;
      const activeLocation = active ?? DEFAULT_LOCATION;
      const withDefault =
        savedLocations.some((item) => item.id === activeLocation.id)
          ? savedLocations
          : [activeLocation, ...savedLocations];
      setLocation(activeLocation);
      setLocations(withDefault);
      if (storedUnits) {
        try {
          setUnitsState({ ...DEFAULT_UNITS, ...(JSON.parse(storedUnits) as Partial<WeatherUnits>) });
        } catch {
          setUnitsState(DEFAULT_UNITS);
        }
      }
      setLocationLoaded(true);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (locationLoaded) void saveLocations(locations);
  }, [locationLoaded, locations]);

  const selectLocation = useCallback((next: SavedLocation) => {
    const selected = { ...next, lastAccessedAt: Date.now() };
    setLocation(selected);
    setLocations((current) => {
      const others = current.filter((item) => item.id !== selected.id);
      return [selected, ...others].sort((a, b) => b.lastAccessedAt - a.lastAccessedAt);
    });
    void saveActiveLocation(selected);
  }, []);

  const saveLocation = useCallback((next: SavedLocation) => {
    const saved = { ...next, lastAccessedAt: Date.now() };
    setLocations((current) => [
      saved,
      ...current.filter((item) => item.id !== saved.id),
    ]);
  }, []);

  const removeLocation = useCallback((locationId: string) => {
    setLocations((current) => current.filter((item) => item.id !== locationId));
  }, []);

  const refreshCurrentLocation = useCallback(async () => {
    const current = await getCurrentLocation();
    selectLocation(current);
  }, [selectLocation]);

  const setUnits = useCallback((partial: Partial<WeatherUnits>) => {
    setUnitsState((current) => {
      const next = { ...current, ...partial };
      void AsyncStorage.setItem(UNITS_KEY, JSON.stringify(next));
      return next;
    });
  }, []);

  const value = useMemo(
    () => ({
      location,
      locations,
      units,
      locationLoaded,
      selectLocation,
      saveLocation,
      removeLocation,
      refreshCurrentLocation,
      setUnits,
    }),
    [
      location,
      locations,
      units,
      locationLoaded,
      selectLocation,
      saveLocation,
      removeLocation,
      refreshCurrentLocation,
      setUnits,
    ],
  );

  return (
    <WeatherAstronomyContext.Provider value={value}>
      {children}
    </WeatherAstronomyContext.Provider>
  );
}

export function useWeatherAstronomy() {
  const value = useContext(WeatherAstronomyContext);
  if (!value) throw new Error("useWeatherAstronomy must be used within WeatherAstronomyProvider");
  return value;
}
