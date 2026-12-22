import BackBtnWithTitle from "@/components/BackBtnWithTitle";
import { TextType, ThemedText } from "@/components/ThemedText";
import { ThemedView } from "@/components/ThemedView";
import TouchableOpacity from "@/components/PressedButton";
import CustomButton from "@/components/CustomButton";
import { useFeaturePreferences } from "@/contexts/FeaturePreferencesContext";
import { useInteractionPreferences } from "@/contexts/InteractionPreferencesContext";
import {
  createDefaultPreferences,
  type DashboardSection,
} from "@/features/featurePreferences";
import { useTheme } from "@/theme/ThemeContext";
import { resolveMotionPreferences } from "@/theme/motion";
import { triggerHapticFeedback } from "@/utils/haptics";
import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import DraggableFlatList, {
  ScaleDecorator,
  type RenderItemParams,
} from "react-native-draggable-flatlist";
import { useTranslation } from "react-i18next";
import { StyleSheet } from "react-native";
import Animated, {
  interpolateColor,
  LinearTransition,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from "react-native-reanimated";

export default function DashboardScreen() {
  const { t } = useTranslation();
  const { theme } = useTheme();
  const preferences = useFeaturePreferences();
  const { hapticsEnabled, hapticsReady, reducedMotion, motionPreferences } =
    useInteractionPreferences();
  const motionSettings = resolveMotionPreferences(
    motionPreferences,
    reducedMotion,
  );
  const layoutAnimation = motionSettings.pressAnimations
    ? LinearTransition.duration(motionSettings.transitionDuration)
    : undefined;
  const [draft, setDraft] = useState<DashboardSection[]>([]);

  useEffect(() => {
    setDraft(
      preferences.preferences.dashboard.map((section) => ({ ...section })),
    );
  }, [preferences.loaded, preferences.preferences.dashboard]);

  const toggleVisible = (id: DashboardSection["id"]) => {
    setDraft((current) =>
      current.map((section) =>
        section.id === id ? { ...section, visible: !section.visible } : section,
      ),
    );
  };

  const sectionIcon: Record<
    DashboardSection["id"],
    keyof typeof Ionicons.glyphMap
  > = {
    profile: "person",
    search: "search",
    featured: "musical-notes",
    discover: "compass",
    favourites: "heart",
    utilities: "grid",
    recent: "time",
    "useful-links": "link",
  };

  const renderItem = ({
    item,
    drag,
    isActive,
  }: RenderItemParams<DashboardSection>) => (
    <ScaleDecorator activeScale={1.04}>
      <ThemedView
        style={[
          styles.row,
          {
            borderColor: isActive ? theme.primary : theme.outlineVariant,
            backgroundColor: theme.surface,
            ...(isActive
              ? {
                  elevation: 5,
                  shadowColor: theme.shadow,
                  shadowOpacity: 0.22,
                  shadowRadius: 8,
                  shadowOffset: { width: 0, height: 4 },
                }
              : {}),
          },
        ]}
      >
        <TouchableOpacity
          onLongPress={drag}
          delayLongPress={180}
          accessibilityRole="button"
          accessibilityLabel={t("featurePreferences.dragToReorder")}
          style={styles.dragHandle}
        >
          <Ionicons name="reorder-three" size={24} color={theme.textTint} />
        </TouchableOpacity>
        <ThemedView
          style={[styles.icon, { backgroundColor: theme.primaryContainer }]}
        >
          <Ionicons
            name={sectionIcon[item.id]}
            size={22}
            color={theme.onPrimaryContainer}
          />
        </ThemedView>
        <ThemedText type={TextType.M} bold style={{ flex: 1 }}>
          {t(`featurePreferences.sections.${item.id}`)}
        </ThemedText>
        <DashboardVisibilityToggle
          visible={item.visible}
          label={t("featurePreferences.visibility")}
          enabled={motionSettings.pressAnimations}
          duration={motionSettings.transitionDuration}
          hapticsEnabled={hapticsEnabled && hapticsReady}
          onPress={() => toggleVisible(item.id)}
        />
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
          onDragBegin={() =>
            triggerHapticFeedback("medium", hapticsReady && hapticsEnabled)
          }
          onPlaceholderIndexChange={() =>
            triggerHapticFeedback("selection", hapticsReady && hapticsEnabled)
          }
          itemLayoutAnimation={layoutAnimation}
          enableLayoutAnimationExperimental={Boolean(layoutAnimation)}
          containerStyle={styles.listContainer}
          ListFooterComponent={
            <CustomButton
              title={t("featurePreferences.resetDashboard")}
              accessibilityLabel={t("featurePreferences.resetDashboard")}
              iconName="refresh"
              variant="tertiary"
              size="small"
              stretch
              onPress={() => setDraft(createDefaultPreferences().dashboard)}
              style={styles.reset}
            />
          }
          contentContainerStyle={styles.list}
        />
      )}
      {draft.length === 0 && <ThemedView style={styles.listContainer} />}
      {/* Cancel/Save stay pinned at the bottom; the list ends above them. */}
      <ThemedView
        style={[
          styles.actions,
          {
            backgroundColor: theme.background,
            borderTopColor: theme.outlineVariant,
          },
        ]}
      >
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

const DashboardVisibilityToggle = ({
  visible,
  label,
  enabled,
  duration,
  hapticsEnabled,
  onPress,
}: {
  visible: boolean;
  label: string;
  enabled: boolean;
  duration: number;
  hapticsEnabled: boolean;
  onPress: () => void;
}) => {
  const { theme } = useTheme();
  const progress = useSharedValue(visible ? 1 : 0);

  useEffect(() => {
    const target = visible ? 1 : 0;
    progress.value = !enabled
      ? target
      : duration <= 90
        ? withTiming(target, { duration })
        : withSpring(target, { damping: 18, stiffness: 250 });
  }, [duration, enabled, progress, visible]);

  const trackStyle = useAnimatedStyle(
    () => ({
      backgroundColor: interpolateColor(
        progress.value,
        [0, 1],
        [theme.surfaceVariant, theme.primary],
      ),
    }),
    [theme],
  );
  const dotStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: progress.value * 20 }],
  }));

  return (
    <TouchableOpacity
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityState={{ checked: visible }}
      onPress={() => {
        triggerHapticFeedback("selection", hapticsEnabled);
        onPress();
      }}
      style={{
        minWidth: 52,
        minHeight: 44,
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <Animated.View style={[styles.toggle, trackStyle]}>
        <Animated.View
          style={[
            styles.toggleDot,
            {
              backgroundColor: visible ? theme.onPrimary : theme.textTint,
            },
            dotStyle,
          ]}
        />
      </Animated.View>
    </TouchableOpacity>
  );
};

const styles = StyleSheet.create({
  listContainer: { flex: 1 },
  reset: { marginTop: 6 },
  list: { padding: 16, gap: 10, paddingBottom: 16 },
  row: {
    minHeight: 74,
    borderRadius: 18,
    borderWidth: 1,
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 10,
    paddingRight: 12,
  },
  dragHandle: {
    width: 44,
    minHeight: 74,
    alignItems: "center",
    justifyContent: "center",
  },
  icon: {
    width: 42,
    height: 42,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    marginRight: 10,
  },
  toggle: {
    width: 48,
    height: 28,
    borderRadius: 14,
    justifyContent: "center",
    padding: 3,
  },
  toggleDot: { width: 22, height: 22, borderRadius: 11 },
  actions: {
    gap: 8,
    paddingHorizontal: 16,
    paddingTop: 10,
    // Root layout's SafeAreaView already reserves the bottom inset.
    paddingBottom: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  actionRow: { flexDirection: "row", gap: 10 },
  actionWrapper: { flex: 1 },
});
