import { memo, useRef, useState, type ComponentRef } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useTranslation } from "react-i18next";
import AnchoredPopover from "@/components/music/AnchoredPopover";
import IconButton from "@/components/IconButton";
import TouchableOpacity from "@/components/PressedButton";
import { TextType, ThemedText } from "@/components/ThemedText";
import type { FeatureDefinition } from "@/features/featureRegistry";
import { useTheme } from "@/theme/ThemeContext";
import HomeToolChip from "./HomeToolChip";
import { HomeSectionHeader } from "./homeShared";

/** Smaller recent shortcuts; Clear history lives in the overflow menu. */
function RecentToolsSection({
  recent,
  onOpenFeature,
  onClearRecent,
}: {
  recent: FeatureDefinition[];
  onOpenFeature: (feature: FeatureDefinition) => void;
  onClearRecent: () => void;
}) {
  const { t } = useTranslation();
  const { theme } = useTheme();
  const [menuOpen, setMenuOpen] = useState(false);
  const anchorRef = useRef<ComponentRef<typeof View>>(null);
  return (
    <View style={styles.section}>
      <HomeSectionHeader
        title={t("featurePreferences.recentTools")}
        action={
          <View ref={anchorRef} collapsable={false}>
            <IconButton
              onIcon="ellipsis-horizontal"
              offIcon="ellipsis-horizontal"
              size={20}
              color={theme.onSurfaceVariant}
              accessibilityLabel={t("home.recentOptions")}
              expanded={menuOpen}
              hapticFeedback="light"
              showShadow={false}
              onPress={() => setMenuOpen(true)}
              style={styles.menuButton}
            />
          </View>
        }
      />
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.list}
      >
        {recent.map((feature) => (
          <HomeToolChip
            key={feature.id}
            feature={feature}
            tone="recent"
            onOpenFeature={onOpenFeature}
          />
        ))}
      </ScrollView>
      <AnchoredPopover
        open={menuOpen}
        onClose={() => setMenuOpen(false)}
        anchorRef={anchorRef}
        estimatedContentHeight={64}
      >
        <TouchableOpacity
          hapticFeedback="light"
          showShadow={false}
          accessibilityRole="menuitem"
          accessibilityLabel={t("featurePreferences.clearHistory")}
          onPress={() => {
            setMenuOpen(false);
            onClearRecent();
          }}
          style={styles.menuItem}
        >
          <Ionicons name="trash-outline" size={18} color={theme.error} />
          <ThemedText type={TextType.M} style={{ color: theme.error }}>
            {t("featurePreferences.clearHistory")}
          </ThemedText>
        </TouchableOpacity>
      </AnchoredPopover>
    </View>
  );
}

export default memo(RecentToolsSection);

const styles = StyleSheet.create({
  section: {
    gap: 8,
  },
  list: {
    gap: 8,
    paddingRight: 16,
  },
  menuButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
  },
  menuItem: {
    minHeight: 48,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 16,
    backgroundColor: "transparent",
  },
});
