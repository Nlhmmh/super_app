import { memo, type ComponentProps } from "react";
import { ActivityIndicator, Image, StyleSheet, View } from "react-native";
import Svg, { Defs, LinearGradient, Rect, Stop } from "react-native-svg";
import { Ionicons } from "@expo/vector-icons";
import { useTranslation } from "react-i18next";
import TouchableOpacity from "@/components/PressedButton";
import { TextType, ThemedText } from "@/components/ThemedText";
import { useTheme } from "@/theme/ThemeContext";
import { weatherTones } from "@/theme/weatherTokens";
import type { HomeGreetingKey, HomeWeatherStatus } from "@/utils/home/homeSummaries";
import type { HomeWeatherSummary } from "@/hooks/useHomePage";
import { HOME_RADIUS } from "./homeShared";

type IoniconName = ComponentProps<typeof Ionicons>["name"];

/** Solid glyphs read better than outlines on the coloured chip. */
const FILLED_WEATHER_ICONS: Partial<Record<string, IoniconName>> = {
  "sunny-outline": "sunny",
  "moon-outline": "moon",
  "partly-sunny-outline": "partly-sunny",
  "cloudy-night-outline": "cloudy-night",
  "thunderstorm-outline": "thunderstorm",
  "snow-outline": "snow",
  "rainy-outline": "rainy",
  "cloud-outline": "cloud",
  "cloudy-outline": "cloudy",
};

type Props = {
  username?: string;
  greetingKey: HomeGreetingKey;
  weather: HomeWeatherSummary | null;
  weatherStatus: HomeWeatherStatus;
  locationName: string;
  onOpenWeather: () => void;
};

/** Compact, flat brand header: logo, name, greeting and a weather chip. */
function HomeHeader({
  username,
  greetingKey,
  weather,
  weatherStatus,
  locationName,
  onOpenWeather,
}: Props) {
  const { t } = useTranslation();
  const { theme, scheme } = useTheme();
  const name = username || t("general.guest");
  // Colourful chip only for real data; loading/unavailable stay neutral.
  const palette =
    weather && weatherStatus !== "loading" && weatherStatus !== "unavailable"
      ? weatherTones[scheme === "dark" ? "dark" : "light"][weather.tone]
      : null;
  const foreground = palette?.foreground ?? theme.onSurfaceVariant;
  const range =
    weather?.high && weather.low ? `↑${weather.high} ↓${weather.low}` : null;
  const condition = weather
    ? t(`weatherAstronomy.conditions.${weather.conditionKey}`)
    : "";
  const weatherLabel =
    weatherStatus === "loading"
      ? t("home.headerWeather.a11yLoading")
      : weatherStatus === "unavailable" || !weather
        ? t("home.headerWeather.a11yUnavailable", { city: locationName })
        : t(
            weatherStatus === "stale"
              ? "home.headerWeather.a11yOutdated"
              : "home.headerWeather.a11y",
            {
              condition,
              temperature: weather.temperature,
              city: weather.locationName,
            },
          ) +
          (weather.high && weather.low
            ? `. ${t("home.headerWeather.rangeA11y", { high: weather.high, low: weather.low })}`
            : "");

  return (
    <View style={styles.row}>
      <Image
        source={require("../../assets/images/icon.png")}
        style={styles.logo}
        accessibilityIgnoresInvertColors
        accessible={false}
      />
      <View style={styles.copy}>
        <ThemedText
          type={TextType.XL}
          bold
          numberOfLines={1}
          accessibilityRole="header"
          style={{ color: theme.text }}
        >
          {t("general.app-name")}
        </ThemedText>
        <ThemedText
          type={TextType.SM}
          numberOfLines={2}
          style={{ color: theme.textTint }}
        >
          {t(`home.greeting.${greetingKey}`, { name })}
        </ThemedText>
      </View>
      <TouchableOpacity
        animatePress
        hapticFeedback="light"
        pressCooldownMs={400}
        showShadow={false}
        pressedBackgroundColor={theme.surfaceVariant}
        accessibilityRole="button"
        accessibilityLabel={weatherLabel}
        onPress={onOpenWeather}
        style={[
          styles.weather,
          { backgroundColor: palette ? palette.to : theme.surfaceVariant },
        ]}
      >
        {palette && (
          <Svg
            style={StyleSheet.absoluteFill}
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
            pointerEvents="none"
          >
            <Defs>
              <LinearGradient id="homeWeatherTone" x1="0" y1="0" x2="1" y2="1">
                <Stop offset="0" stopColor={palette.from} />
                <Stop offset="1" stopColor={palette.to} />
              </LinearGradient>
            </Defs>
            <Rect width="100%" height="100%" fill="url(#homeWeatherTone)" />
          </Svg>
        )}
        <View
          style={[
            styles.weatherIcon,
            {
              backgroundColor: palette
                ? palette.iconBackground
                : theme.background,
            },
          ]}
        >
          {weatherStatus === "loading" ? (
            <ActivityIndicator size="small" color={foreground} />
          ) : (
            <Ionicons
              name={
                palette && weather
                  ? (FILLED_WEATHER_ICONS[weather.iconName] ?? weather.iconName)
                  : "cloud-offline-outline"
              }
              size={20}
              color={palette?.icon ?? foreground}
            />
          )}
        </View>
        <View style={styles.weatherCopy}>
          <View style={styles.temperatureRow}>
            <ThemedText
              type={palette ? TextType.L : TextType.SM}
              bold
              numberOfLines={1}
              style={{ color: foreground, flexShrink: 1 }}
            >
              {weatherStatus === "loading"
                ? "—"
                : palette && weather
                  ? weather.temperature
                  : t("home.headerWeather.unavailable")}
            </ThemedText>
            {palette && range && (
              <ThemedText
                type={TextType.XSM}
                numberOfLines={1}
                style={{ color: foreground, opacity: 0.85, flexShrink: 0 }}
              >
                {range}
              </ThemedText>
            )}
          </View>
          <ThemedText
            type={TextType.XSM}
            numberOfLines={1}
            style={{ color: foreground, opacity: palette ? 0.9 : 1 }}
          >
            {weatherStatus === "stale"
              ? `${weather?.locationName ?? locationName} · ${t("home.headerWeather.outdated")}`
              : (weather?.locationName ?? locationName)}
          </ThemedText>
        </View>
      </TouchableOpacity>
    </View>
  );
}

export default memo(HomeHeader);

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingTop: 4,
  },
  logo: {
    width: 44,
    height: 44,
    borderRadius: HOME_RADIUS.icon,
  },
  copy: {
    flex: 1,
    minWidth: 0,
  },
  weather: {
    minHeight: 52,
    maxWidth: 184,
    flexShrink: 0,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingLeft: 8,
    paddingRight: 12,
    paddingVertical: 6,
    borderRadius: HOME_RADIUS.secondary,
    overflow: "hidden",
  },
  weatherIcon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
  },
  temperatureRow: {
    flexDirection: "row",
    alignItems: "baseline",
    gap: 6,
  },
  weatherCopy: {
    flexShrink: 1,
    minWidth: 0,
  },
});
