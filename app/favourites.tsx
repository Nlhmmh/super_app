import BackBtnWithTitle from "@/components/BackBtnWithTitle";
import CustomButton from "@/components/CustomButton";
import HeaderActionButton from "@/components/HeaderActionButton";
import IconButton from "@/components/IconButton";
import { TextType, ThemedText } from "@/components/ThemedText";
import { ThemedView } from "@/components/ThemedView";
import TouchableOpacity from "@/components/PressedButton";
import { useFeaturePreferences } from "@/contexts/FeaturePreferencesContext";
import { useInteractionPreferences } from "@/contexts/InteractionPreferencesContext";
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
import Animated, {
  FadeInDown,
  FadeOutDown,
  LinearTransition,
} from "react-native-reanimated";
import { resolveMotionPreferences } from "@/theme/motion";
import { triggerHapticFeedback } from "@/utils/haptics";

export default function FavouritesScreen() {
  const { t } = useTranslation();
  const { theme } = useTheme();
  const preferences = useFeaturePreferences();
  const { hapticsEnabled, hapticsReady, reducedMotion, motionPreferences } =
    useInteractionPreferences();
  const motionSettings = resolveMotionPreferences(
    motionPreferences,
    reducedMotion,
  );
  const emptyEntrance = motionSettings.transitionDuration
    ? FadeInDown.duration(motionSettings.transitionDuration)
    : undefined;
  const enteringAnimation = motionSettings.entranceAnimations
    ? FadeInDown.duration(motionSettings.transitionDuration)
    : undefined;
  const exitingAnimation = motionSettings.entranceAnimations
    ? FadeOutDown.duration(motionSettings.transitionDuration)
    : undefined;
  const layoutAnimation = motionSettings.pressAnimations
    ? LinearTransition.duration(motionSettings.transitionDuration)
    : undefined;
  const features = preferences.favouriteIds
    .map(getFeature)
    .filter((feature) => !!feature)
    .map((feature) => feature!);

  const renderItem = ({
    item,
    drag,
    isActive,
  }: RenderItemParams<(typeof features)[number]>) => (
    <ScaleDecorator activeScale={1.04}>
      <ThemedView
        style={[
          styles.row,
          isActive && {
            opacity: 0.95,
            borderColor: theme.primary,
            elevation: 5,
            shadowColor: theme.shadow,
            shadowOpacity: 0.22,
            shadowRadius: 8,
            shadowOffset: { width: 0, height: 4 },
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
          <Ionicons name="reorder-three" size={25} color={theme.textTint} />
        </TouchableOpacity>
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel={t(item.nameKey)}
          onPress={() => {
            preferences.recordFeatureUsage(item.id);
            openFeatureRoute(item.route);
          }}
          style={styles.feature}
        >
          <ThemedView
            style={[styles.icon, { backgroundColor: theme.primaryContainer }]}
          >
            <Ionicons
              name={item.icon}
              size={24}
              color={theme.onPrimaryContainer}
            />
          </ThemedView>
          <ThemedText type={TextType.M} bold style={{ flex: 1 }}>
            {t(item.nameKey)}
          </ThemedText>
          <Ionicons name="chevron-forward" size={20} color={theme.textTint} />
        </TouchableOpacity>
        <IconButton
          onIcon="heart"
          offIcon="heart"
          color={theme.error}
          accessibilityLabel={t("featurePreferences.removeFavourite")}
          onPress={() => preferences.toggleFeatureFavourite(item.id)}
          animatePress
          hapticFeedback="light"
          style={styles.remove}
        />
      </ThemedView>
    </ScaleDecorator>
  );

  return (
    <ThemedView style={{ flex: 1 }} useTheme>
      <BackBtnWithTitle
        title={t("featurePreferences.manageFavourites")}
        rightElement={
          <HeaderActionButton
            icon="add-circle-outline"
            accessibilityLabel={t("featurePreferences.addFavourite")}
            onPress={() => router.push("/search")}
            variant="subtle"
          />
        }
      />
      {features.length ? (
        <DraggableFlatList
          data={features}
          keyExtractor={(item) => item.id}
          renderItem={renderItem}
          onDragEnd={({ data }) =>
            preferences.reorderFavourites(data.map((item) => item.id))
          }
          onDragBegin={() =>
            triggerHapticFeedback("medium", hapticsReady && hapticsEnabled)
          }
          onPlaceholderIndexChange={() =>
            triggerHapticFeedback("selection", hapticsReady && hapticsEnabled)
          }
          itemEnteringAnimation={enteringAnimation}
          itemExitingAnimation={exitingAnimation}
          itemLayoutAnimation={layoutAnimation}
          enableLayoutAnimationExperimental={Boolean(layoutAnimation)}
          contentContainerStyle={styles.list}
        />
      ) : (
        <Animated.View entering={emptyEntrance} style={styles.empty}>
          <Ionicons name="heart-outline" size={46} color={theme.textTint} />
          <ThemedText type={TextType.L} bold>
            {t("featurePreferences.favouritesEmpty")}
          </ThemedText>
          <ThemedText style={{ color: theme.textTint, textAlign: "center" }}>
            {t("featurePreferences.favouritesEmptyDescription")}
          </ThemedText>
          <CustomButton
            title={t("featurePreferences.addFavourites")}
            accessibilityLabel={t("featurePreferences.addFavourites")}
            variant="primary"
            animatePress
            hapticFeedback="light"
            onPress={() => router.push("/search")}
            style={styles.addButton}
          />
        </Animated.View>
      )}
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  list: { padding: 16, gap: 10 },
  row: {
    minHeight: 76,
    borderRadius: 18,
    borderWidth: 1,
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 10,
    paddingRight: 4,
  },
  dragHandle: {
    width: 44,
    minHeight: 76,
    alignItems: "center",
    justifyContent: "center",
  },
  feature: {
    flex: 1,
    minHeight: 76,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  icon: {
    width: 46,
    height: 46,
    borderRadius: 15,
    alignItems: "center",
    justifyContent: "center",
  },
  remove: {
    width: 44,
    minHeight: 76,
  },
  empty: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
    padding: 32,
  },
  addButton: {
    marginTop: 8,
    paddingHorizontal: 18,
  },
});
