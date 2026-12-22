import { memo } from "react";
import { StyleSheet, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useTranslation } from "react-i18next";
import TouchableOpacity from "@/components/PressedButton";
import { TextType, ThemedText } from "@/components/ThemedText";
import { useTheme } from "@/theme/ThemeContext";
import type { UsefulAppShortcut } from "@/hooks/useHomePage";
import { HomeSectionHeader } from "./homeShared";

const USEFUL_APPS: readonly [
  UsefulAppShortcut,
  keyof typeof Ionicons.glyphMap,
  string,
][] = [
  ["facebook", "logo-facebook", "home.facebook"],
  ["messenger", "chatbubbles", "home.messenger"],
  ["maps", "location", "home.google-maps"],
  ["google", "globe", "home.google"],
];

/** Existing external shortcuts as compact icons (launch behaviour unchanged). */
function UsefulAppsSection({
  onOpenUsefulApp,
}: {
  onOpenUsefulApp: (shortcut: UsefulAppShortcut) => void;
}) {
  const { t } = useTranslation();
  const { theme } = useTheme();
  return (
    <View style={styles.section}>
      <HomeSectionHeader title={t("home.useful-apps")} />
      <View style={styles.row}>
        {USEFUL_APPS.map(([shortcut, icon, labelKey]) => (
          <TouchableOpacity
            key={shortcut}
            animatePress
            hapticFeedback="light"
            pressCooldownMs={400}
            showShadow={false}
            accessibilityRole="link"
            accessibilityLabel={t(labelKey)}
            onPress={() => onOpenUsefulApp(shortcut)}
            style={styles.item}
          >
            <View
              style={[styles.icon, { backgroundColor: theme.surfaceVariant }]}
            >
              <Ionicons name={icon} size={22} color={theme.onSurfaceVariant} />
            </View>
            <ThemedText
              type={TextType.XSM}
              numberOfLines={1}
              style={{ color: theme.textTint }}
            >
              {t(labelKey)}
            </ThemedText>
          </TouchableOpacity>
        ))}
      </View>
    </View>
  );
}

export default memo(UsefulAppsSection);

const styles = StyleSheet.create({
  section: {
    gap: 8,
  },
  row: {
    flexDirection: "row",
    justifyContent: "space-between",
  },
  item: {
    flex: 1,
    minWidth: 0,
    minHeight: 72,
    alignItems: "center",
    gap: 4,
    paddingVertical: 4,
    backgroundColor: "transparent",
  },
  icon: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: "center",
    justifyContent: "center",
  },
});
