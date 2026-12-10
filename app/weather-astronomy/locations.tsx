import BackBtnWithTitle from "@/components/BackBtnWithTitle";
import CustomScrollView from "@/components/CustomScrollView";
import CustomButton from "@/components/CustomButton";
import { TextType, ThemedText } from "@/components/ThemedText";
import { ThemedView } from "@/components/ThemedView";
import TouchableOpacity from "@/components/PressedButton";
import { useWeatherAstronomy } from "@/contexts/WeatherAstronomyContext";
import { searchLocations } from "@/services/weather-astronomy/locationService";
import type { SavedLocation } from "@/services/weather-astronomy/types";
import { useTheme } from "@/theme/ThemeContext";
import { Ionicons } from "@expo/vector-icons";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { ActivityIndicator, TextInput } from "react-native";

export default function WeatherLocationsScreen() {
  const { t } = useTranslation();
  const { theme } = useTheme();
  const { location, locations, selectLocation, saveLocation, refreshCurrentLocation } = useWeatherAstronomy();
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<{ id: number; name: string; country?: string; latitude: number; longitude: number; timezone?: string }[]>([]);
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState("");
  const [manualOpen, setManualOpen] = useState(false);
  const [manualName, setManualName] = useState("");
  const [manualLatitude, setManualLatitude] = useState("");
  const [manualLongitude, setManualLongitude] = useState("");

  useEffect(() => {
    if (query.trim().length < 2) {
      setResults([]);
      return;
    }
    const controller = new AbortController();
    setSearching(true);
    const timer = setTimeout(() => {
      searchLocations(query.trim(), controller.signal)
        .then(setResults)
        .catch((reason) => {
          if ((reason as Error).name !== "AbortError") setError(t("weatherAstronomy.locationSearchError"));
        })
        .finally(() => setSearching(false));
    }, 350);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query, t]);

  const choose = (item: SavedLocation) => {
    saveLocation(item);
    selectLocation(item);
  };

  const saveManual = () => {
    const latitude = Number(manualLatitude);
    const longitude = Number(manualLongitude);
    if (!manualName.trim() || !Number.isFinite(latitude) || !Number.isFinite(longitude) || latitude < -90 || latitude > 90 || longitude < -180 || longitude > 180) {
      setError(t("weatherAstronomy.invalidCoordinates"));
      return;
    }
    choose({
      id: `manual-${latitude}-${longitude}`,
      name: manualName.trim(),
      latitude,
      longitude,
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC",
      lastAccessedAt: Date.now(),
    });
    setManualOpen(false);
  };

  return (
    <ThemedView style={{ flex: 1 }} useTheme>
      <BackBtnWithTitle title={t("weatherAstronomy.locations")} />
      <CustomScrollView>
        <ThemedView style={{ padding: 16, gap: 12 }}>
          <CustomButton title={t("weatherAstronomy.useCurrentLocation")} onPress={() => void refreshCurrentLocation().catch(() => setError(t("weatherAstronomy.locationPermissionDenied")))} variant="primary" stretch />
          <ThemedView style={{ flexDirection: "row", alignItems: "center", gap: 8, borderWidth: 1, borderColor: theme.outlineVariant, borderRadius: 16, paddingHorizontal: 12, backgroundColor: theme.surface }}>
            <Ionicons name="search" size={20} color={theme.textTint} />
            <TextInput value={query} onChangeText={setQuery} placeholder={t("weatherAstronomy.searchLocation")} placeholderTextColor={theme.textTint} style={{ flex: 1, minHeight: 48, color: theme.text }} />
          </ThemedView>
          {searching && <ActivityIndicator color={theme.primary} />}
          {results.map((item) => (
            <TouchableOpacity
              key={item.id}
              accessibilityRole="button"
              accessibilityLabel={`${item.name}${item.country ? `, ${item.country}` : ""}`}
              onPress={() => choose({ id: `place-${item.id}`, name: item.name, country: item.country, latitude: item.latitude, longitude: item.longitude, timezone: item.timezone || "UTC", lastAccessedAt: Date.now() })}
              style={{ minHeight: 64, borderRadius: 16, borderWidth: 1, borderColor: theme.outlineVariant, backgroundColor: theme.surface, flexDirection: "row", alignItems: "center", padding: 12, gap: 10 }}
            >
              <Ionicons name="location-outline" size={22} color={theme.primary} />
              <ThemedView style={{ flex: 1 }}>
                <ThemedText bold>{item.name}</ThemedText>
                <ThemedText type={TextType.XSM} style={{ color: theme.textTint }}>{item.country}</ThemedText>
              </ThemedView>
            </TouchableOpacity>
          ))}
          <ThemedText type={TextType.L} bold>{t("weatherAstronomy.savedLocations")}</ThemedText>
          {locations.map((item) => (
            <TouchableOpacity
              key={item.id}
              accessibilityRole="radio"
              accessibilityLabel={`${item.name}, ${item.timezone}`}
              accessibilityState={{ selected: location.id === item.id, checked: location.id === item.id }}
              onPress={() => selectLocation(item)}
              style={{ minHeight: 64, borderRadius: 16, backgroundColor: location.id === item.id ? theme.primaryContainer : theme.surface, borderWidth: 1, borderColor: location.id === item.id ? theme.primary : theme.outlineVariant, flexDirection: "row", alignItems: "center", padding: 12, gap: 10 }}
            >
              <Ionicons name={location.id === item.id ? "radio-button-on" : "radio-button-off"} size={22} color={location.id === item.id ? theme.onPrimaryContainer : theme.primary} />
              <ThemedView style={{ flex: 1, backgroundColor: "transparent" }}>
                <ThemedText bold style={{ color: location.id === item.id ? theme.onPrimaryContainer : theme.text }}>{item.name}</ThemedText>
                <ThemedText type={TextType.XSM} style={{ color: location.id === item.id ? theme.onPrimaryContainer : theme.textTint }}>{item.timezone}</ThemedText>
              </ThemedView>
            </TouchableOpacity>
          ))}
          {manualOpen ? (
            <ThemedView style={{ gap: 8, padding: 12, borderRadius: 16, borderWidth: 1, borderColor: theme.outlineVariant }}>
              <TextInput value={manualName} onChangeText={setManualName} placeholder={t("weatherAstronomy.locationName")} placeholderTextColor={theme.textTint} style={{ minHeight: 48, color: theme.text, borderBottomWidth: 1, borderColor: theme.outline }} />
              <TextInput value={manualLatitude} onChangeText={setManualLatitude} keyboardType="decimal-pad" placeholder={t("weatherAstronomy.latitude")} placeholderTextColor={theme.textTint} style={{ minHeight: 48, color: theme.text, borderBottomWidth: 1, borderColor: theme.outline }} />
              <TextInput value={manualLongitude} onChangeText={setManualLongitude} keyboardType="decimal-pad" placeholder={t("weatherAstronomy.longitude")} placeholderTextColor={theme.textTint} style={{ minHeight: 48, color: theme.text, borderBottomWidth: 1, borderColor: theme.outline }} />
              <CustomButton title={t("weatherAstronomy.saveLocation")} onPress={saveManual} variant="primary" stretch />
            </ThemedView>
          ) : (
            <CustomButton title={t("weatherAstronomy.addCoordinates")} onPress={() => setManualOpen(true)} variant="secondary" stretch />
          )}
          {!!error && <ThemedText type={TextType.ERROR}>{error}</ThemedText>}
        </ThemedView>
      </CustomScrollView>
    </ThemedView>
  );
}
