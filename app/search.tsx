import BackBtnWithTitle from "@/components/BackBtnWithTitle";
import { TextType, ThemedText } from "@/components/ThemedText";
import { ThemedView } from "@/components/ThemedView";
import TouchableOpacity from "@/components/PressedButton";
import { useFeaturePreferences } from "@/contexts/FeaturePreferencesContext";
import { FEATURE_REGISTRY, type FeatureDefinition } from "@/features/featureRegistry";
import { openFeatureRoute } from "@/features/navigation";
import { searchFeatures } from "@/features/featureSearch";
import { useTheme } from "@/theme/ThemeContext";
import { Ionicons } from "@expo/vector-icons";
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { FlatList, TextInput, StyleSheet, View, ScrollView } from "react-native";

export default function FeatureSearchScreen() {
  const { t } = useTranslation();
  const { theme } = useTheme();
  const preferences = useFeaturePreferences();
  const [query, setQuery] = useState("");

  const results = useMemo(
    () => searchFeatures(FEATURE_REGISTRY, query, (key) => t(key)),
    [query, t],
  );

  const groupedResults = useMemo(() => {
    if (!query.trim()) return [];
    const byCategory = new Map<string, FeatureDefinition[]>();
    results.forEach((feature) => {
      const items = byCategory.get(feature.category) ?? [];
      items.push(feature);
      byCategory.set(feature.category, items);
    });
    return [...byCategory.entries()];
  }, [query, results]);

  const openFeature = (feature: FeatureDefinition) => {
    if (query.trim()) preferences.addSearchHistory(query.trim());
    preferences.recordFeatureUsage(feature.id);
    openFeatureRoute(feature.route);
  };

  const renderFeature = ({ item }: { item: FeatureDefinition }) => {
    const favourite = preferences.favouriteIds.includes(item.id);
    return (
      <TouchableOpacity
        accessibilityRole="button"
        accessibilityLabel={`${t(item.nameKey)}. ${t(item.descriptionKey)}`}
        onPress={() => openFeature(item)}
        style={[
          styles.result,
          { borderColor: theme.outlineVariant, backgroundColor: theme.surface },
        ]}
      >
        <ThemedView style={[styles.resultIcon, { backgroundColor: theme.primaryContainer }]}>
          <Ionicons name={item.icon} size={24} color={theme.onPrimaryContainer} />
        </ThemedView>
        <ThemedView style={styles.resultText}>
          <ThemedText type={TextType.M} bold>{t(item.nameKey)}</ThemedText>
          <ThemedText type={TextType.XSM} numberOfLines={2} style={{ color: theme.textTint }}>
            {t(item.descriptionKey)}
          </ThemedText>
        </ThemedView>
        {item.favouriteEligible && (
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel={
              favourite
                ? t("featurePreferences.removeFavourite")
                : t("featurePreferences.addFavourite")
            }
            onPress={() => preferences.toggleFeatureFavourite(item.id)}
            style={styles.heart}
          >
            <Ionicons
              name={favourite ? "heart" : "heart-outline"}
              size={25}
              color={favourite ? theme.error : theme.textTint}
            />
          </TouchableOpacity>
        )}
        <Ionicons name="chevron-forward" size={18} color={theme.textTint} />
      </TouchableOpacity>
    );
  };

  const suggestions = [
    "battery",
    "internet",
    "gps",
    "calendar",
    "music",
  ].map((keyword) => searchFeatures(FEATURE_REGISTRY, keyword, (key) => t(key))[0])
    .filter((feature): feature is FeatureDefinition => !!feature);

  return (
    <ThemedView style={{ flex: 1 }} useTheme>
      <BackBtnWithTitle title={t("featurePreferences.searchTitle")} />
      <View style={[styles.searchBox, { borderColor: theme.outline, backgroundColor: theme.surface }]}>
        <Ionicons name="search" size={22} color={theme.textTint} />
        <TextInput
          value={query}
          onChangeText={setQuery}
          onSubmitEditing={() => query.trim() && preferences.addSearchHistory(query.trim())}
          placeholder={t("featurePreferences.searchPlaceholder")}
          placeholderTextColor={theme.textTint}
          style={[styles.input, { color: theme.text }]}
          autoFocus
          returnKeyType="search"
        />
        {query.length > 0 && (
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel={t("featurePreferences.clearSearch")}
            onPress={() => setQuery("")}
          >
            <Ionicons name="close-circle" size={22} color={theme.textTint} />
          </TouchableOpacity>
        )}
      </View>

      {query.trim() ? (
        results.length > 0 ? (
          <FlatList
            data={groupedResults}
            keyExtractor={([category]) => category}
            contentContainerStyle={styles.list}
            renderItem={({ item: [category, features] }) => (
              <ThemedView style={styles.category}>
                <ThemedText type={TextType.SM} bold style={{ textTransform: "capitalize" }}>
                  {t(`featurePreferences.categories.${category}`, { defaultValue: category })}
                </ThemedText>
                {features.map((feature) => (
                  <View key={feature.id}>{renderFeature({ item: feature })}</View>
                ))}
              </ThemedView>
            )}
          />
        ) : (
          <ThemedView style={styles.empty}>
            <Ionicons name="search-outline" size={44} color={theme.textTint} />
            <ThemedText type={TextType.L} bold>{t("featurePreferences.noResults")}</ThemedText>
            <ThemedText style={{ color: theme.textTint }}>{t("featurePreferences.noResultsDescription")}</ThemedText>
          </ThemedView>
        )
      ) : (
        <ScrollView
          contentContainerStyle={{ flexGrow: 1 }}
        >
            <ThemedView style={styles.list}>
              {!!preferences.preferences.searchHistory.length && (
                <ThemedView style={styles.category}>
                  <ThemedView style={styles.sectionHeader}>
                    <ThemedText type={TextType.L} bold>{t("featurePreferences.recentSearches")}</ThemedText>
                    <TouchableOpacity onPress={preferences.clearSearchHistory}>
                      <ThemedText type={TextType.SM} style={{ color: theme.primary }}>
                        {t("featurePreferences.clear")}
                      </ThemedText>
                    </TouchableOpacity>
                  </ThemedView>
                  {preferences.preferences.searchHistory.map((history: string) => (
                    <TouchableOpacity
                      key={history}
                      onPress={() => setQuery(history)}
                      style={styles.historyRow}
                    >
                      <Ionicons name="time-outline" size={20} color={theme.textTint} />
                      <ThemedText>{history}</ThemedText>
                    </TouchableOpacity>
                  ))}
                </ThemedView>
              )}
              <ThemedView style={styles.category}>
                <ThemedText type={TextType.L} bold>{t("featurePreferences.suggested")}</ThemedText>
                {suggestions.map((feature) => (
                  <View key={feature.id}>{renderFeature({ item: feature })}</View>
                ))}
              </ThemedView>
            </ThemedView>
        </ScrollView>
      )}
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  searchBox: { marginHorizontal: 16, marginBottom: 8, minHeight: 52, borderRadius: 18, borderWidth: 1, flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 14 },
  input: { flex: 1, minHeight: 48, fontSize: 16 },
  list: { paddingHorizontal: 16, paddingBottom: 28, gap: 16 },
  category: { gap: 8 },
  sectionHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  historyRow: { minHeight: 48, flexDirection: "row", alignItems: "center", gap: 10 },
  result: { minHeight: 76, borderRadius: 18, borderWidth: 1, flexDirection: "row", alignItems: "center", gap: 12, padding: 10, marginBottom: 8 },
  resultIcon: { width: 48, height: 48, borderRadius: 16, alignItems: "center", justifyContent: "center" },
  resultText: { flex: 1, gap: 2 },
  heart: { minWidth: 44, minHeight: 44, alignItems: "center", justifyContent: "center" },
  empty: { flex: 1, alignItems: "center", justifyContent: "center", gap: 8, padding: 32 },
});
