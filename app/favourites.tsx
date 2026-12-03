import BackBtnWithTitle from "@/components/BackBtnWithTitle";
import { TextType, ThemedText } from "@/components/ThemedText";
import { ThemedView } from "@/components/ThemedView";
import TouchableOpacity from "@/components/PressedButton";
import { useFeaturePreferences } from "@/contexts/FeaturePreferencesContext";
import { getFeature } from "@/features/featureRegistry";
import { openFeatureRoute } from "@/features/navigation";
import { useTheme } from "@/theme/ThemeContext";
import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import DraggableFlatList, {
  ScaleDecorator,
  type RenderItemParams,
} from "react-native-draggable-flatlist";
import { useTranslation } from "react-i18next";
import { StyleSheet } from "react-native";

export default function FavouritesScreen() {
  const { t } = useTranslation();
  const { theme } = useTheme();
  const preferences = useFeaturePreferences();
  const features = preferences.favouriteIds
    .map(getFeature)
    .filter((feature) => !!feature)
    .map((feature) => feature!);

  const renderItem = ({ item, drag, isActive }: RenderItemParams<(typeof features)[number]>) => (
    <ScaleDecorator>
      <ThemedView style={[styles.row, isActive && { opacity: 0.9, borderColor: theme.primary }]}>
        <TouchableOpacity
          onLongPress={drag}
          delayLongPress={180}
          accessibilityLabel={t("featurePreferences.dragToReorder")}
          style={styles.dragHandle}
        >
          <Ionicons name="reorder-three" size={25} color={theme.textTint} />
        </TouchableOpacity>
        <TouchableOpacity
          accessibilityRole="button"
          onPress={() => {
            preferences.recordFeatureUsage(item.id);
            openFeatureRoute(item.route);
          }}
          style={styles.feature}
        >
          <ThemedView style={[styles.icon, { backgroundColor: theme.primaryContainer }]}>
            <Ionicons name={item.icon} size={24} color={theme.onPrimaryContainer} />
          </ThemedView>
          <ThemedText type={TextType.M} bold style={{ flex: 1 }}>{t(item.nameKey)}</ThemedText>
          <Ionicons name="chevron-forward" size={20} color={theme.textTint} />
        </TouchableOpacity>
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel={t("featurePreferences.removeFavourite")}
          onPress={() => preferences.toggleFeatureFavourite(item.id)}
          style={styles.remove}
        >
          <Ionicons name="heart" size={23} color={theme.error} />
        </TouchableOpacity>
      </ThemedView>
    </ScaleDecorator>
  );

  return (
    <ThemedView style={{ flex: 1 }} useTheme>
      <BackBtnWithTitle
        title={t("featurePreferences.manageFavourites")}
        rightElement={
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel={t("featurePreferences.addFavourite")}
            onPress={() => router.push("/search")}
          >
            <Ionicons name="add-circle-outline" size={26} color={theme.primary} />
          </TouchableOpacity>
        }
      />
      {features.length ? (
        <DraggableFlatList
          data={features}
          keyExtractor={(item) => item.id}
          renderItem={renderItem}
          onDragEnd={({ data }) => preferences.reorderFavourites(data.map((item) => item.id))}
          contentContainerStyle={styles.list}
        />
      ) : (
        <ThemedView style={styles.empty}>
          <Ionicons name="heart-outline" size={46} color={theme.textTint} />
          <ThemedText type={TextType.L} bold>{t("featurePreferences.favouritesEmpty")}</ThemedText>
          <ThemedText style={{ color: theme.textTint, textAlign: "center" }}>
            {t("featurePreferences.favouritesEmptyDescription")}
          </ThemedText>
          <TouchableOpacity
            onPress={() => router.push("/search")}
            style={[styles.addButton, { backgroundColor: theme.primaryContainer }]}
          >
            <ThemedText bold style={{ color: theme.onPrimaryContainer }}>
              {t("featurePreferences.addFavourites")}
            </ThemedText>
          </TouchableOpacity>
        </ThemedView>
      )}
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  list: { padding: 16, gap: 10 },
  row: { minHeight: 76, borderRadius: 18, borderWidth: 1, flexDirection: "row", alignItems: "center", marginBottom: 10, paddingRight: 4 },
  dragHandle: { width: 44, minHeight: 76, alignItems: "center", justifyContent: "center" },
  feature: { flex: 1, minHeight: 76, flexDirection: "row", alignItems: "center", gap: 10 },
  icon: { width: 46, height: 46, borderRadius: 15, alignItems: "center", justifyContent: "center" },
  remove: { width: 44, minHeight: 76, alignItems: "center", justifyContent: "center" },
  empty: { flex: 1, alignItems: "center", justifyContent: "center", gap: 10, padding: 32 },
  addButton: { marginTop: 8, minHeight: 48, borderRadius: 16, alignItems: "center", justifyContent: "center", paddingHorizontal: 18 },
});
