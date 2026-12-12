import AsyncStorage from "@react-native-async-storage/async-storage";
import { useEffect, useState, type Dispatch, type SetStateAction } from "react";

export function useStoredPreference<T>(
  key: string,
  initialValue: T,
  isValid: (value: unknown) => value is T,
): [T, Dispatch<SetStateAction<T>>, boolean] {
  const [value, setValue] = useState(initialValue);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState(false);

  useEffect(() => {
    let cancelled = false;
    void AsyncStorage.getItem(key)
      .then((stored) => {
        if (!stored || cancelled) return;
        const parsed: unknown = JSON.parse(stored);
        if (!isValid(parsed)) {
          throw new Error(`Invalid stored preference: ${key}`);
        }
        setValue(parsed);
      })
      .catch((reason) => {
        console.error(`Failed to load preference ${key}:`, reason);
        if (!cancelled) setError(true);
      })
      .finally(() => {
        if (!cancelled) setLoaded(true);
      });
    return () => {
      cancelled = true;
    };
  }, [isValid, key]);

  useEffect(() => {
    if (!loaded) return;
    void AsyncStorage.setItem(key, JSON.stringify(value)).catch((reason) => {
      console.error(`Failed to save preference ${key}:`, reason);
      setError(true);
    });
  }, [key, loaded, value]);

  return [value, setValue, error];
}
