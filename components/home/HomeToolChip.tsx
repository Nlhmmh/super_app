import { memo } from "react";
import { StyleSheet, View } from "react-native";
import { useTranslation } from "react-i18next";
import { Ionicons } from "@expo/vector-icons";
import TouchableOpacity from "@/components/PressedButton";
import { TextType, ThemedText } from "@/components/ThemedText";
import type { FeatureDefinition } from "@/features/featureRegistry";
import { useTheme } from "@/theme/ThemeContext";

/** Compact horizontal shortcut used by Favourite and Recent tools. */
function HomeToolChip({
  feature,
  tone,
  onOpenFeature,
}: {
  feature: FeatureDefinition;
  tone: "favourite" | "recent";
  onOpenFeature: (feature: FeatureDefinition) => void;
}) {
  const { t } = useTranslation();
  const { theme } = useTheme();
  const favourite = tone === "favourite";
  const label = t(feature.nameKey);
  return (
    <TouchableOpacity
      animatePress
      hapticFeedback="light"
      pressCooldownMs={400}
      showShadow={false}
      pressedBackgroundColor={theme.primaryContainer}
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={() => onOpenFeature(feature)}
      style={[
        styles.chip,
        favourite ? styles.favourite : styles.recent,
        {
          backgroundColor: favourite
            ? theme.secondaryContainer
            : theme.surfaceVariant,
        },
      ]}
    >
      <View
        style={[
          styles.icon,
          favourite ? styles.iconFavourite : styles.iconRecent,
          { backgroundColor: theme.background },
        ]}
      >
        <Ionicons
          name={feature.icon}
          size={favourite ? 20 : 16}
          color={theme.primary}
        />
      </View>
      <ThemedText
        type={favourite ? TextType.SM : TextType.XSM}
        bold
        numberOfLines={1}
        style={[
          styles.label,
          {
            color: favourite
              ? theme.onSecondaryContainer
              : theme.onSurfaceVariant,
          },
        ]}
      >
        {label}
      </ThemedText>
    </TouchableOpacity>
  );
}

export default memo(HomeToolChip);

const styles = StyleSheet.create({
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderRadius: 16,
  },
  favourite: {
    minHeight: 52,
    maxWidth: 200,
    paddingLeft: 6,
    paddingRight: 14,
  },
  recent: {
    minHeight: 48,
    maxWidth: 180,
    paddingLeft: 6,
    paddingRight: 12,
  },
  icon: {
    alignItems: "center",
    justifyContent: "center",
  },
  iconFavourite: {
    width: 38,
    height: 38,
    borderRadius: 12,
  },
  iconRecent: {
    width: 32,
    height: 32,
    borderRadius: 10,
  },
  label: {
    flexShrink: 1,
  },
});
