import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";
import { ColorSchemeName } from "react-native";
import { DarkTheme, LightTheme } from "./theme";
import { Theme } from "./types";

export const SECURE_SCHEME_KEY = "secure_scheme";

export const ThemeSchemes = {
  LIGHT: "light",
  DARK: "dark",
} as const;

export type ThemeScheme = "light" | "dark";

type ThemeContextValue = {
  theme: Theme;
  scheme: ThemeScheme;
  saveScheme: (scheme: ColorSchemeName) => Promise<void>;
  clearScheme: () => Promise<void>;
};

const ThemeContext = createContext<ThemeContextValue | undefined>(undefined);

export const useTheme = () => {
  const context = useContext(ThemeContext);
  if (context === undefined) {
    throw new Error("useTheme must be used within a ThemeProvider");
  }
  return context;
};

interface ThemeProviderProps {
  children: React.ReactNode;
}

export const ThemeProvider: React.FC<ThemeProviderProps> = ({ children }) => {
  const [theme, setTheme] = useState<Theme>(LightTheme);
  const [scheme, setScheme] = useState<ThemeScheme>(ThemeSchemes.LIGHT);
  const [, setIsLoading] = useState(true);
  const [, setError] = useState<string | null>(null);

  const loadScheme = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const value = await AsyncStorage.getItem(SECURE_SCHEME_KEY);
      setScheme(
        value === ThemeSchemes.DARK ? ThemeSchemes.DARK : ThemeSchemes.LIGHT,
      );
      return value;
    } catch (err) {
      console.error("Failed to load scheme", err);
      setError("Failed to load scheme");
      return null;
    } finally {
      setIsLoading(false);
    }
  }, []);

  const saveScheme = useCallback(async (scheme: ColorSchemeName) => {
    if (!scheme) return;
    setIsLoading(true);
    setError(null);
    try {
      const nextScheme =
        scheme === ThemeSchemes.DARK ? ThemeSchemes.DARK : ThemeSchemes.LIGHT;
      setScheme(nextScheme);
      await AsyncStorage.setItem(SECURE_SCHEME_KEY, nextScheme);
    } catch (err) {
      console.error("Failed to store scheme", err);
      setError("Failed to store scheme");
    } finally {
      setIsLoading(false);
    }
  }, []);

  const clearScheme = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      await AsyncStorage.removeItem(SECURE_SCHEME_KEY);
      setScheme(ThemeSchemes.LIGHT);
    } catch (err) {
      console.error("Failed to clear scheme", err);
      setError("Failed to clear scheme");
      throw err;
    } finally {
      setIsLoading(false);
    }
  }, []);

  const setThemeByScheme = useCallback((scheme: ThemeScheme) => {
    if (scheme === ThemeSchemes.DARK) {
      setTheme(DarkTheme);
      return;
    }
    setTheme(LightTheme);
  }, []);

  useEffect(() => {
    loadScheme();
  }, [loadScheme]);

  useEffect(() => {
    setThemeByScheme(scheme);
  }, [scheme, setThemeByScheme]);

  const value: ThemeContextValue = {
    theme,
    scheme,
    saveScheme,
    clearScheme,
  };
  return (
    <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
  );
};
