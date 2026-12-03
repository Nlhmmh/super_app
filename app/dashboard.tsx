import BackBtnWithTitle from "@/components/BackBtnWithTitle";
import { TextType, ThemedText } from "@/components/ThemedText";
import { ThemedView } from "@/components/ThemedView";
import TouchableOpacity from "@/components/PressedButton";
import CustomButton from "@/components/CustomButton";
import { useFeaturePreferences } from "@/contexts/FeaturePreferencesContext";
import { createDefaultPreferences, type DashboardSection } from "@/features/featurePreferences";
import { useTheme } from "@/theme/ThemeContext";
import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import DraggableFlatList, { ScaleDecorator, type RenderItemParams } from "react-native-draggable-flatlist";
import { useTranslation } from "react-i18next";
import { StyleSheet } from "react-native";

export default function DashboardScreen() {
  const { t } = useTranslation();
  const { theme } = useTheme();
  const preferences = useFeaturePreferences();
  const [draft, setDraft] = useState<DashboardSection[]>([]);

  useEffect(() => {
    setDraft(preferences.preferences.dashboard.map((section) => ({ ...section })));
  }, [preferences.loaded, preferences.preferences.dashboard]);

  const toggleVisible = (id: DashboardSection["id"]) => {
    setDraft((current) =>
      current.map((section) =>
        section.id === id ? { ...section, visible: !section.visible } : section,
      ),
    );
  };

  const sectionIcon: Record<DashboardSection["id"], keyof typeof Ionicons.glyphMap> = {
    profile: "person",
    search: "search",
    favourites: "heart",
    recent: "time",
    modules: "grid",
    "useful-links": "link",
  };

  const renderItem = ({ item, drag, isActive }: RenderItemParams<DashboardSection>) => (
    <ScaleDecorator>
      <ThemedView
        style={[
          styles.row,
          { borderColor: isActive ? theme.primary : theme.outlineVariant, backgroundColor: theme.surface },
        ]}
      >
        <TouchableOpacity
          onLongPress={drag}
          delayLongPress={180}
          accessibilityLabel={t("featurePreferences.dragToReorder")}
          style={styles.dragHandle}
        >
          <Ionicons name="reorder-three" size={24} color={theme.textTint} />
        </TouchableOpacity>
        <ThemedView style={[styles.icon, { backgroundColor: theme.primaryContainer }]}>
          <Ionicons name={sectionIcon[item.id]} size={22} color={theme.onPrimaryContainer} />
        </ThemedView>
        <ThemedText type={TextType.M} bold style={{ flex: 1 }}>
          {t(`featurePreferences.sections.${item.id}`)}
        </ThemedText>
        <TouchableOpacity
          accessibilityRole="switch"
          accessibilityLabel={t("featurePreferences.visibility")}
          accessibilityState={{ checked: item.visible }}
          onPress={() => toggleVisible(item.id)}
          style={[styles.toggle, { backgroundColor: item.visible ? theme.primary : theme.surfaceVariant }]}
        >
          <ThemedView
            style={[
              styles.toggleDot,
              { alignSelf: item.visible ? "flex-end" : "flex-start", backgroundColor: item.visible ? theme.onPrimary : theme.textTint },
            ]}
          />
        </TouchableOpacity>
      </ThemedView>
    </ScaleDecorator>
  );

  const save = () => {
    preferences.setDashboard(draft);
    router.back();
  };

  const cancel = () => router.back();

  return (
    <ThemedView style={{ flex: 1 }} useTheme>
      <BackBtnWithTitle title={t("featurePreferences.editDashboard")} />
      {draft.length > 0 && (
        <DraggableFlatList
          data={draft}
          keyExtractor={(item) => item.id}
          renderItem={renderItem}
          onDragEnd={({ data }) => setDraft(data)}
          contentContainerStyle={styles.list}
        />
      )}
      <ThemedView style={styles.actions}>
        <TouchableOpacity
          accessibilityRole="button"
          onPress={() => setDraft(createDefaultPreferences().dashboard)}
          style={styles.resetButton}
        >
          <ThemedText bold style={{ color: theme.primary }}>
            {t("featurePreferences.resetDashboard")}
          </ThemedText>
        </TouchableOpacity>
        <ThemedView style={styles.actionRow}>
          <ThemedView style={styles.actionWrapper}>
            <CustomButton
              title={t("featurePreferences.cancel")}
              onPress={cancel}
              variant="secondary"
              stretch
            />
          </ThemedView>
          <ThemedView style={styles.actionWrapper}>
            <CustomButton
              title={t("featurePreferences.save")}
              onPress={save}
              variant="primary"
              stretch
            />
          </ThemedView>
        </ThemedView>
      </ThemedView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  list: { padding: 16, gap: 10, paddingBottom: 110 },
  row: { minHeight: 74, borderRadius: 18, borderWidth: 1, flexDirection: "row", alignItems: "center", marginBottom: 10, paddingRight: 12 },
  dragHandle: { width: 44, minHeight: 74, alignItems: "center", justifyContent: "center" },
  icon: { width: 42, height: 42, borderRadius: 14, alignItems: "center", justifyContent: "center", marginRight: 10 },
  toggle: { width: 48, height: 28, borderRadius: 14, justifyContent: "center", padding: 3 },
  toggleDot: { width: 22, height: 22, borderRadius: 11 },
  actions: { position: "absolute", left: 16, right: 16, bottom: 12, gap: 8 },
  resetButton: { minHeight: 44, alignItems: "center", justifyContent: "center" },
  actionRow: { flexDirection: "row", gap: 10 },
  actionWrapper: { flex: 1 },
});
