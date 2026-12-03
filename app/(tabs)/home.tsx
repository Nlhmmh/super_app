import CommonButton from "@/components/CommonButton";
import Pad from "@/components/Pad";
import TrackPlayer from "@/components/radio/TrackPlayer";
import { TextType, ThemedText } from "@/components/ThemedText";
import { ThemedView } from "@/components/ThemedView";
import { useTheme } from "@/theme/ThemeContext";
import { useCommonStyles } from "@/utils/useCommonStyles";
import { Ionicons } from "@expo/vector-icons";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import TouchableOpacity from "@/components/PressedButton";
import { Image, ScrollView, StyleSheet } from "react-native";
import { useHomePage } from "@/hooks/useHomePage";

export default function HomePage() {
  const { t } = useTranslation();
  const { theme } = useTheme();
  const commonStyles = useCommonStyles();
  const {
    username,
    currentTrack,
    visibleSections,
    favourites,
    recent,
    modules,
    weather,
    openFeature,
    openWeather,
    openSearch,
    manageFavourites,
    clearRecent,
    openUsefulApp,
  } = useHomePage();

  return (
    <ThemedView style={{ flex: 1 }} useTheme>
      <ScrollView
        contentContainerStyle={[
          styles.content,
          { paddingBottom: currentTrack ? 180 : 110 },
        ]}
        showsVerticalScrollIndicator={false}
      >
        {visibleSections.get("profile") !== false && (
          <ThemedView
            style={[styles.profileCard, { backgroundColor: theme.primaryContainer }, commonStyles.lightShadow]}
          >
            <ThemedView style={styles.profileHeader}>
              <Image
                source={require("../../assets/images/icon.png")}
                style={styles.appIcon}
                accessibilityLabel={t("general.app-name")}
              />
              <ThemedView style={styles.profileCopy}>
                <ThemedText type={TextType.XL} bold style={{ color: theme.onPrimaryContainer }}>
                  {t("general.app-name")}
                </ThemedText>
                <ThemedText type={TextType.SM} bold style={{ color: theme.onPrimaryContainer }}>
                  {`${t("home.welcome")} ${username || t("general.guest")}!`}
                </ThemedText>
              </ThemedView>
            </ThemedView>
            <ThemedText type={TextType.SM} style={[styles.tagline, { color: theme.onPrimaryContainer }]}>
                {t("about.tagline")}
            </ThemedText>
            {weather && (
              <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel={`${t("weatherAstronomy.viewWeather")}: ${weather.locationName}`}
                onPress={openWeather}
                style={[
                  styles.homeWeatherRow,
                  { backgroundColor: theme.surface, borderColor: theme.outlineVariant },
                ]}
              >
                <ThemedView style={[styles.weatherIcon, { backgroundColor: theme.primaryContainer }]}>
                  <Ionicons
                    name={weather.iconName}
                    size={25}
                    color={theme.onPrimaryContainer}
                  />
                </ThemedView>
                <ThemedView style={styles.weatherSummary}>
                  <ThemedText type={TextType.M} bold style={{ color: theme.text }}>
                    {weather.temperature}
                  </ThemedText>
                  <ThemedText type={TextType.XSM} numberOfLines={1} style={{ color: theme.textTint }}>
                    {t(`weatherAstronomy.conditions.${weather.conditionKey}`)}
                    {" · "}
                    {weather.locationName}
                  </ThemedText>
                </ThemedView>
                <Ionicons name="chevron-forward" size={18} color={theme.textTint} />
              </TouchableOpacity>
            )}
          </ThemedView>
        )}
        {visibleSections.get("search") !== false && (
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel={t("featurePreferences.searchTitle")}
            onPress={openSearch}
            style={[
              {
                minHeight: 56,
                borderRadius: 18,
                borderWidth: StyleSheet.hairlineWidth,
                borderColor: theme.outlineVariant,
                backgroundColor: theme.surface,
                flexDirection: "row",
                alignItems: "center",
                gap: 10,
                paddingHorizontal: 16,
              },
              commonStyles.lightShadow,
            ]}
          >
            <Ionicons name="search" size={23} color={theme.textTint} />
            <ThemedText style={{ flex: 1, color: theme.textTint }}>
              {t("featurePreferences.searchPlaceholder")}
            </ThemedText>
            <Ionicons name="options-outline" size={20} color={theme.primary} />
          </TouchableOpacity>
        )}

        {visibleSections.get("favourites") !== false && favourites.length > 0 && (
          <ThemedView style={styles.sectionBlock}>
            <ThemedView style={styles.sectionHeader}>
              <ThemedText type={TextType.L} bold>{t("featurePreferences.favouriteTools")}</ThemedText>
              <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel={t("featurePreferences.manageFavourites")}
                onPress={manageFavourites}
              >
                <ThemedText type={TextType.SM} bold style={{ color: theme.primary }}>
                  {t("featurePreferences.manage")}
                </ThemedText>
              </TouchableOpacity>
            </ThemedView>
            {favourites.length ? (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.horizontalList}>
                {favourites.map((feature) => (
                  <TouchableOpacity
                    key={feature.id}
                    accessibilityRole="button"
                    onPress={() => openFeature(feature)}
                    style={[styles.homeTool, { backgroundColor: theme.secondaryContainer }]}
                  >
                    <Ionicons name={feature.icon} size={26} color={theme.onSecondaryContainer} />
                    <ThemedText type={TextType.SM} bold numberOfLines={2} style={{ color: theme.onSecondaryContainer, textAlign: "center" }}>
                      {t(feature.nameKey)}
                    </ThemedText>
                  </TouchableOpacity>
                ))}
              </ScrollView>
            ) : (
              <TouchableOpacity
                onPress={openSearch}
                style={[
                  styles.emptyHomeSection,
                  {
                    borderColor: theme.outlineVariant,
                    backgroundColor: theme.surface,
                  },
                ]}
              >
                <Ionicons name="heart-outline" size={28} color={theme.textTint} />
                <ThemedView style={{ flex: 1 }}>
                  <ThemedText bold>{t("featurePreferences.favouritesEmpty")}</ThemedText>
                  <ThemedText type={TextType.XSM} style={{ color: theme.textTint }}>
                    {t("featurePreferences.addFavourites")}
                  </ThemedText>
                </ThemedView>
                <Ionicons name="chevron-forward" size={18} color={theme.textTint} />
              </TouchableOpacity>
            )}
          </ThemedView>
        )}

        {visibleSections.get("recent") !== false && recent.length > 0 && (
          <ThemedView style={styles.sectionBlock}>
            <ThemedView style={styles.sectionHeader}>
              <ThemedText type={TextType.L} bold>{t("featurePreferences.recentTools")}</ThemedText>
              {recent.length > 0 && (
                <TouchableOpacity onPress={clearRecent}>
                  <ThemedText type={TextType.SM} style={{ color: theme.primary }}>
                    {t("featurePreferences.clearHistory")}
                  </ThemedText>
                </TouchableOpacity>
              )}
            </ThemedView>
            {recent.length ? (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.horizontalList}>
                {recent.map((feature) => (
                  <TouchableOpacity
                    key={feature.id}
                    onPress={() => openFeature(feature)}
                    style={[styles.homeTool, { backgroundColor: theme.surfaceVariant }]}
                  >
                    <Ionicons name={feature.icon} size={26} color={theme.onSurfaceVariant} />
                    <ThemedText type={TextType.SM} bold numberOfLines={2} style={{ textAlign: "center" }}>
                      {t(feature.nameKey)}
                    </ThemedText>
                  </TouchableOpacity>
                ))}
              </ScrollView>
            ) : (
              <ThemedView style={[styles.emptyHomeSection, { borderColor: theme.outlineVariant }]}>
                <Ionicons name="time-outline" size={28} color={theme.textTint} />
                <ThemedText type={TextType.SM} style={{ color: theme.textTint }}>
                  {t("featurePreferences.recentEmpty")}
                </ThemedText>
              </ThemedView>
            )}
          </ThemedView>
        )}

        {visibleSections.get("modules") !== false && (
          <>
            <ThemedText type={TextType.L} style={styles.sectionTitle}>
              {t("home.explore")}
            </ThemedText>
            <ThemedView style={styles.shortcutGrid}>
              {modules.map((feature) => (
                <CommonButton
                  key={feature.id}
                  iconName={feature.icon}
                  text={t(feature.nameKey)}
                  onPress={() => openFeature(feature)}
                  variant="secondary"
                  style={styles.shortcut}
                />
              ))}
            </ThemedView>
          </>
        )}

        {visibleSections.get("useful-links") !== false && (
          <>
            <ThemedText type={TextType.L} style={styles.sectionTitle}>
              {t("home.useful-apps")}
            </ThemedText>
            <ThemedView style={styles.usefulAppsGrid}>
          <AppCard
            iconName="logo-facebook"
            text={t("home.facebook")}
            onPress={() => openUsefulApp("facebook")}
          />
          <AppCard
            iconName="chatbubbles"
            text={t("home.messenger")}
            onPress={() => openUsefulApp("messenger")}
          />
          <AppCard
            iconName="location"
            text={t("home.google-maps")}
            onPress={() => openUsefulApp("maps")}
          />
          <AppCard
            iconName="globe"
            text={t("home.google")}
            onPress={() => openUsefulApp("google")}
          />
            </ThemedView>
          </>
        )}
      </ScrollView>

      <Pad height={currentTrack ? 50 : 20} />

      {currentTrack && (
        <ThemedView
          style={{ position: "absolute", bottom: 90, alignSelf: "center" }}
        >
          <TrackPlayer />
        </ThemedView>
      )}
    </ThemedView>
  );
}

const AppCard = ({
  iconName,
  text,
  onPress,
}: {
  iconName: keyof typeof Ionicons.glyphMap;
  text: string;
  onPress: () => void;
}) => {
  const { theme } = useTheme();
  const commonStyles = useCommonStyles();
  const [pressed, setPressed] = useState(false);
  return (
    <TouchableOpacity
      onPress={onPress}
      onPressIn={() => setPressed(true)}
      onPressOut={() => setPressed(false)}
      activeOpacity={0.8}
      style={[
        {
          flexBasis: "22%",
          flexGrow: 1,
          minHeight: 72,
          justifyContent: "center",
          alignItems: "center",
          gap: 5,
          padding: 8,
          borderRadius: 14,
          borderWidth: StyleSheet.hairlineWidth,
          borderColor: theme.outlineVariant,
          backgroundColor: theme.secondaryContainer,
        },
        !pressed ? commonStyles.lightShadow : undefined,
      ]}
    >
      <Ionicons name={iconName} size={25} color={theme.onSecondaryContainer} />
      <ThemedText style={{ color: theme.onSecondaryContainer }}>
        {text}
      </ThemedText>
    </TouchableOpacity>
  );
};

const styles = StyleSheet.create({
  content: {
    padding: 18,
    gap: 12,
  },
  profileCard: {
    gap: 12,
    padding: 16,
    borderRadius: 24,
  },
  profileHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  profileCopy: {
    flex: 1,
    gap: 1,
    backgroundColor: "transparent",
  },
  tagline: {
    marginLeft: 70,
    marginTop: -8,
  },
  appIcon: {
    width: 56,
    height: 56,
    borderRadius: 17,
  },
  homeWeatherRow: {
    minHeight: 64,
    borderRadius: 18,
    borderWidth: StyleSheet.hairlineWidth,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  weatherIcon: {
    width: 42,
    height: 42,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  weatherSummary: {
    flex: 1,
    minWidth: 0,
    backgroundColor: "transparent",
  },
  sectionTitle: {
    marginTop: 12,
    marginBottom: 2,
  },
  shortcutGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 12,
  },
  shortcut: {
    flexBasis: "45%",
    flexGrow: 1,
    minHeight: 112,
    borderRadius: 20,
  },
  usefulAppsGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 12,
  },
  sectionBlock: {
    gap: 8,
  },
  sectionHeader: {
    minHeight: 36,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  horizontalList: {
    gap: 10,
    paddingRight: 16,
  },
  homeTool: {
    width: 112,
    height: 104,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    padding: 10,
  },
  emptyHomeSection: {
    minHeight: 64,
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 14,
  },
});
