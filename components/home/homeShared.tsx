import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { TextType, ThemedText } from "@/components/ThemedText";
import { useTheme } from "@/theme/ThemeContext";

/** Home design-system spacing (dp); guidance values from the redesign. */
export const HOME_SPACING = {
  screen: 16,
  section: 20,
  card: 12,
} as const;

export const HOME_RADIUS = {
  featured: 22,
  secondary: 18,
  icon: 14,
} as const;

/** Gap between the mini-player and the floating tab bar. */
export const HOME_FLOATING_GAP = 8;

export function HomeSectionHeader({
  title,
  action,
}: {
  title: string;
  action?: ReactNode;
}) {
  const { theme } = useTheme();
  return (
    <View style={styles.header}>
      <ThemedText
        type={TextType.L}
        bold
        accessibilityRole="header"
        style={[styles.title, { color: theme.text }]}
      >
        {title}
      </ThemedText>
      {action}
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    minHeight: 32,
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    columnGap: 8,
    rowGap: 4,
  },
  title: {
    flexGrow: 1,
    flexShrink: 1,
  },
});
