import BackBtnWithTitle from "@/components/BackBtnWithTitle";
import CustomButton from "@/components/CustomButton";
import IconButton from "@/components/IconButton";
import { TextType, ThemedText } from "@/components/ThemedText";
import { ThemedView } from "@/components/ThemedView";
import TouchableOpacity from "@/components/PressedButton";
import { useInteractionPreferences } from "@/contexts/InteractionPreferencesContext";
import { resolveMotionPreferences } from "@/theme/motion";
import { useFeaturePreferences } from "@/contexts/FeaturePreferencesContext";
import {
  FEATURE_REGISTRY,
  type FeatureDefinition,
} from "@/features/featureRegistry";
import { openFeatureRoute } from "@/features/navigation";
import { searchFeatures } from "@/features/featureSearch";
import { useTheme } from "@/theme/ThemeContext";
import { Ionicons } from "@expo/vector-icons";
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  FlatList,
  TextInput,
  StyleSheet,
  View,
  ScrollView,
} from "react-native";
import Animated, { FadeInDown } from "react-native-reanimated";

export default function FeatureSearchScreen() {
  const { t } = useTranslation();
  const { theme } = useTheme();
  const preferences = useFeaturePreferences();
  const { reducedMotion, motionPreferences } = useInteractionPreferences();
  const motionSettings = resolveMotionPreferences(
    motionPreferences,
    reducedMotion,
  );
  const emptyEntrance = motionSettings.transitionDuration
    ? FadeInDown.duration(motionSettings.transitionDuration)
    : undefined;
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
      <ThemedView
        style={[
          styles.result,
          { borderColor: theme.outlineVariant, backgroundColor: theme.surface },
        ]}
      >
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel={`${t(item.nameKey)}. ${t(item.descriptionKey)}`}
          onPress={() => openFeature(item)}
          animatePress
          hapticFeedback="light"
          style={styles.resultContent}
        >
          <ThemedView
            style={[
              styles.resultIcon,
              { backgroundColor: theme.primaryContainer },
            ]}
          >
            <Ionicons
              name={item.icon}
              size={24}
              color={theme.onPrimaryContainer}
            />
          </ThemedView>
          <ThemedView style={styles.resultText}>
            <ThemedText type={TextType.M} bold>
              {t(item.nameKey)}
            </ThemedText>
            <ThemedText
              type={TextType.XSM}
              numberOfLines={2}
              style={{ color: theme.textTint }}
            >
              {t(item.descriptionKey)}
            </ThemedText>
          </ThemedView>
          <Ionicons name="chevron-forward" size={18} color={theme.textTint} />
        </TouchableOpacity>
        {item.favouriteEligible && (
          <IconButton
            onIcon="heart"
            offIcon="heart-outline"
            isOn={favourite}
            selected={favourite}
            color={favourite ? theme.error : theme.textTint}
            accessibilityLabel={
              favourite
                ? t("featurePreferences.removeFavourite")
                : t("featurePreferences.addFavourite")
            }
            onPress={() => preferences.toggleFeatureFavourite(item.id)}
            hapticFeedback={favourite ? "light" : "success"}
            animatePress
            animateIcon
            style={styles.heart}
          />
        )}
      </ThemedView>
    );
  };

  const suggestions = ["battery", "internet", "gps", "calendar", "music"]
    .map(
      (keyword) =>
        searchFeatures(FEATURE_REGISTRY, keyword, (key) => t(key))[0],
    )
    .filter((feature): feature is FeatureDefinition => !!feature);

  return (
    <ThemedView style={{ flex: 1 }} useTheme>
      <BackBtnWithTitle title={t("featurePreferences.searchTitle")} />
      <View
        style={[
          styles.searchBox,
          { borderColor: theme.outline, backgroundColor: theme.surface },
        ]}
      >
        <Ionicons name="search" size={22} color={theme.textTint} />
        <TextInput
          value={query}
          onChangeText={setQuery}
          onSubmitEditing={() =>
            query.trim() && preferences.addSearchHistory(query.trim())
          }
          placeholder={t("featurePreferences.searchPlaceholder")}
          placeholderTextColor={theme.textTint}
          style={[styles.input, { color: theme.text }]}
          autoFocus
          returnKeyType="search"
        />
        {query.length > 0 && (
          <IconButton
            onIcon="close-circle"
            offIcon="close-circle"
            accessibilityLabel={t("featurePreferences.clearSearch")}
            onPress={() => setQuery("")}
          />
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
                <ThemedText
                  type={TextType.SM}
                  bold
                  style={{ textTransform: "capitalize" }}
                >
                  {t(`featurePreferences.categories.${category}`, {
                    defaultValue: category,
                  })}
                </ThemedText>
                {features.map((feature) => (
                  <View key={feature.id}>
                    {renderFeature({ item: feature })}
                  </View>
                ))}
              </ThemedView>
            )}
          />
        ) : (
          <Animated.View entering={emptyEntrance} style={styles.empty}>
            <Ionicons name="search-outline" size={44} color={theme.textTint} />
            <ThemedText type={TextType.L} bold>
              {t("featurePreferences.noResults")}
            </ThemedText>
            <ThemedText style={{ color: theme.textTint }}>
              {t("featurePreferences.noResultsDescription")}
            </ThemedText>
          </Animated.View>
        )
      ) : (
        <ScrollView contentContainerStyle={{ flexGrow: 1 }}>
          <ThemedView style={styles.list}>
            {!!preferences.preferences.searchHistory.length && (
              <ThemedView style={styles.category}>
                <ThemedView style={styles.sectionHeader}>
                  <ThemedText type={TextType.L} bold>
                    {t("featurePreferences.recentSearches")}
                  </ThemedText>
                  <CustomButton
                    title={t("featurePreferences.clear")}
                    accessibilityLabel={t("featurePreferences.clear")}
                    onPress={preferences.clearSearchHistory}
                    variant="secondary"
                    size="small"
                    textType={TextType.SM}
                    showShadow={false}
                  />
                </ThemedView>
                {preferences.preferences.searchHistory.map(
                  (history: string) => (
                    <TouchableOpacity
                      key={history}
                      accessibilityRole="button"
                      accessibilityLabel={history}
                      onPress={() => setQuery(history)}
                      style={styles.historyRow}
                    >
                      <Ionicons
                        name="time-outline"
                        size={20}
                        color={theme.textTint}
                      />
                      <ThemedText>{history}</ThemedText>
                    </TouchableOpacity>
                  ),
                )}
              </ThemedView>
            )}
            <ThemedView style={styles.category}>
              <ThemedText type={TextType.L} bold>
                {t("featurePreferences.suggested")}
              </ThemedText>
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
  searchBox: {
    marginHorizontal: 16,
    marginBottom: 8,
    minHeight: 52,
    borderRadius: 18,
    borderWidth: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 14,
  },
  input: { flex: 1, minHeight: 48, fontSize: 16 },
  list: { paddingHorizontal: 16, paddingBottom: 28, gap: 16 },
  category: { gap: 8 },
  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  historyRow: {
    minHeight: 48,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  result: {
    minHeight: 76,
    borderRadius: 18,
    borderWidth: 1,
    flexDirection: "row",
    alignItems: "center",
    padding: 10,
    marginBottom: 8,
  },
  resultContent: {
    flex: 1,
    minWidth: 0,
    minHeight: 56,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  resultIcon: {
    width: 48,
    height: 48,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
  },
  resultText: { flex: 1, gap: 2 },
  heart: {
    minWidth: 44,
    minHeight: 44,
    alignItems: "center",
    justifyContent: "center",
  },
  empty: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    padding: 32,
  },
});
