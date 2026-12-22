import { memo } from "react";
import { StyleSheet, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useTranslation } from "react-i18next";
import TouchableOpacity from "@/components/PressedButton";
import { TextType, ThemedText } from "@/components/ThemedText";
import { useTheme } from "@/theme/ThemeContext";
import HomeDownloadActivity from "./HomeDownloadActivity";
import { HOME_RADIUS } from "./homeShared";

type QuickAction = {
  featureId: string;
  labelKey: string;
  icon: keyof typeof Ionicons.glyphMap;
};

const QUICK_ACTIONS: readonly QuickAction[] = [
  { featureId: "media-tools-downloader", labelKey: "home.mediaHero.downloader", icon: "download" },
  { featureId: "media-tools-downloads", labelKey: "home.mediaHero.downloads", icon: "cloud-download" },
  { featureId: "media-tools-player", labelKey: "home.mediaHero.player", icon: "play-circle" },
];

type Props = {
  visible: boolean;
  motionAllowed: boolean;
  onOpenFeature: (featureId: string) => void;
};

/** Second featured card: warm gold surface with three quick actions. */
function MediaToolsHeroCard({ visible, motionAllowed, onOpenFeature }: Props) {
  const { t } = useTranslation();
  const { theme } = useTheme();
  return (
    <TouchableOpacity
      accessible={false}
      animatePress
      hapticFeedback="light"
      pressCooldownMs={400}
      showShadow={false}
      activeOpacity={0.96}
      onPress={() => onOpenFeature("media-tools")}
      style={[styles.card, { backgroundColor: theme.primaryContainer }]}
    >
      <View style={styles.header}>
        <View style={styles.copy}>
          <ThemedText
            type={TextType.XL}
            bold
            accessibilityRole="header"
            style={{ color: theme.onPrimaryContainer }}
          >
            {t("home.media-tools")}
          </ThemedText>
          <ThemedText
            type={TextType.SM}
            style={{ color: theme.onPrimaryContainer }}
          >
            {t("home.mediaHero.tagline")}
          </ThemedText>
        </View>
        <TouchableOpacity
          animatePress
          hapticFeedback="light"
          pressCooldownMs={400}
          showShadow={false}
          accessibilityRole="button"
          accessibilityLabel={t("home.media-tools")}
          onPress={() => onOpenFeature("media-tools")}
          style={[styles.badge, { backgroundColor: theme.onPrimaryContainer }]}
        >
          <Ionicons name="film" size={22} color={theme.primaryContainer} />
        </TouchableOpacity>
      </View>
      <View style={styles.actions}>
        {QUICK_ACTIONS.map((action) => (
          <TouchableOpacity
            key={action.featureId}
            animatePress
            hapticFeedback="light"
            pressCooldownMs={400}
            showShadow={false}
            accessibilityRole="button"
            accessibilityLabel={t(action.labelKey)}
            onPress={() => onOpenFeature(action.featureId)}
            style={[styles.action, { backgroundColor: theme.surface }]}
          >
            <Ionicons name={action.icon} size={22} color={theme.primary} />
            <ThemedText
              type={TextType.SM}
              bold
              numberOfLines={2}
              style={[styles.actionLabel, { color: theme.text }]}
            >
              {t(action.labelKey)}
            </ThemedText>
          </TouchableOpacity>
        ))}
      </View>
      <HomeDownloadActivity visible={visible} motionAllowed={motionAllowed} />
    </TouchableOpacity>
  );
}

export default memo(MediaToolsHeroCard);

const styles = StyleSheet.create({
  card: {
    borderRadius: HOME_RADIUS.featured,
    padding: 16,
    gap: 12,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  copy: {
    flex: 1,
    minWidth: 0,
  },
  badge: {
    width: 48,
    height: 48,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
  },
  actions: {
    flexDirection: "row",
    gap: 8,
  },
  action: {
    flex: 1,
    minWidth: 0,
    minHeight: 72,
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
    paddingHorizontal: 6,
    paddingVertical: 10,
    borderRadius: 16,
  },
  actionLabel: {
    textAlign: "center",
  },
});
