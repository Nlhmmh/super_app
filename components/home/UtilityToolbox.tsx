import { memo, useState } from "react";
import { StyleSheet, useWindowDimensions, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useTranslation } from "react-i18next";
import TouchableOpacity from "@/components/PressedButton";
import { TextType, ThemedText } from "@/components/ThemedText";
import { getFeature } from "@/features/featureRegistry";
import { useTheme } from "@/theme/ThemeContext";
import { HOME_RADIUS, HomeSectionHeader } from "./homeShared";

/** Supporting modules, by stable registry id, with short Home labels. */
const UTILITY_ITEMS: readonly { featureId: string; labelKey: string }[] = [
  { featureId: "health-lifestyle", labelKey: "home.utilities.health" },
  { featureId: "sensor", labelKey: "home.utilities.sensors" },
  { featureId: "utilities", labelKey: "home.utilities.device" },
  { featureId: "weather-astronomy", labelKey: "home.utilities.weather" },
  { featureId: "everyday-tools", labelKey: "home.utilities.everyday" },
];

type Props = {
  onOpenFeature: (featureId: string) => void;
  onOpenAllTools: () => void;
};

const GRID_GAP = 8;

/** 4 tiles per row; 3 on narrow screens or large font scales. */
function getColumnCount(windowWidth: number, fontScale: number) {
  return windowWidth < 360 || fontScale > 1.3 ? 3 : 4;
}

function ToolboxItem({
  icon,
  label,
  accessibilityLabel,
  width,
  onPress,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  accessibilityLabel: string;
  width: number | undefined;
  onPress: () => void;
}) {
  const { theme } = useTheme();
  return (
    <TouchableOpacity
      animatePress
      hapticFeedback="light"
      pressCooldownMs={400}
      showShadow={false}
      pressedBackgroundColor={theme.primaryContainer}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      onPress={onPress}
      style={[
        styles.item,
        // Until the grid is measured, fall back to a percentage basis.
        width === undefined ? styles.itemFallback : { width },
        { backgroundColor: theme.background },
      ]}
    >
      <View style={[styles.iconBox, { backgroundColor: theme.surfaceVariant }]}>
        <Ionicons name={icon} size={22} color={theme.primary} />
      </View>
      <ThemedText
        type={TextType.SM}
        bold
        numberOfLines={2}
        style={[styles.label, { color: theme.onSurfaceVariant }]}
      >
        {label}
      </ThemedText>
    </TouchableOpacity>
  );
}

/**
 * One shared surface for the supporting modules. Tiles span the full width
 * between the surface padding, so the outer tiles align with the title on
 * both sides. Opening Home starts no sensors, permissions, rate fetches or
 * utility services — items only navigate.
 */
function UtilityToolbox({ onOpenFeature, onOpenAllTools }: Props) {
  const { t } = useTranslation();
  const { theme } = useTheme();
  const { width: windowWidth, fontScale } = useWindowDimensions();
  const [gridWidth, setGridWidth] = useState(0);
  const columns = getColumnCount(windowWidth, fontScale);
  const itemWidth =
    gridWidth > 0
      ? (gridWidth - GRID_GAP * (columns - 1)) / columns
      : undefined;
  return (
    <View style={[styles.surface, { backgroundColor: theme.surfaceVariant }]}>
      <HomeSectionHeader title={t("home.utilities.title")} />
      <View
        style={styles.grid}
        onLayout={(event) => {
          const next = event.nativeEvent.layout.width;
          setGridWidth((current) => (current === next ? current : next));
        }}
      >
        {UTILITY_ITEMS.map(({ featureId, labelKey }) => {
          const feature = getFeature(featureId);
          if (!feature) return null;
          return (
            <ToolboxItem
              key={featureId}
              icon={feature.icon}
              label={t(labelKey)}
              accessibilityLabel={t(feature.nameKey)}
              width={itemWidth}
              onPress={() => onOpenFeature(featureId)}
            />
          );
        })}
        <ToolboxItem
          icon="apps"
          label={t("home.utilities.allTools")}
          accessibilityLabel={t("home.utilities.allTools")}
          width={itemWidth}
          onPress={onOpenAllTools}
        />
      </View>
    </View>
  );
}

export default memo(UtilityToolbox);

const styles = StyleSheet.create({
  surface: {
    borderRadius: HOME_RADIUS.featured,
    padding: 14,
    gap: 10,
  },
  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: GRID_GAP,
  },
  item: {
    minHeight: 84,
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingHorizontal: 4,
    paddingVertical: 10,
    borderRadius: HOME_RADIUS.icon,
  },
  itemFallback: {
    flexBasis: "22%",
    flexGrow: 1,
  },
  iconBox: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  label: {
    textAlign: "center",
  },
});
