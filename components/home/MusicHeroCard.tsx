import { memo } from "react";
import { StyleSheet, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useTranslation } from "react-i18next";
import TouchableOpacity from "@/components/PressedButton";
import { TextType, ThemedText } from "@/components/ThemedText";
import { useTheme } from "@/theme/ThemeContext";
import type { HomeMusicSummary } from "@/hooks/useHomeMusicSummary";
import HeroVinyl from "./HeroVinyl";
import { HOME_RADIUS } from "./homeShared";

type Props = {
  summary: HomeMusicSummary;
  visible: boolean;
  motionAllowed: boolean;
  onOpenMusic: () => void;
  onOpenPlaylists: () => void;
};

/** Primary hero: the strongest surface on Home (mini-player charcoal). */
function MusicHeroCard({
  summary,
  visible,
  motionAllowed,
  onOpenMusic,
  onOpenPlaylists,
}: Props) {
  const { t } = useTranslation();
  const { theme } = useTheme();
  const stats = [
    summary.songCount !== null
      ? t("home.musicHero.songCount", { count: summary.songCount })
      : null,
    summary.playlistCount !== null
      ? t("home.musicHero.playlistCount", { count: summary.playlistCount })
      : null,
  ].filter((value): value is string => value !== null);

  return (
    <TouchableOpacity
      // The buttons inside carry the accessible actions; the card surface is
      // an extra touch target so TalkBack does not merge them into one node.
      accessible={false}
      animatePress
      hapticFeedback="light"
      pressCooldownMs={400}
      showShadow={false}
      activeOpacity={0.96}
      onPress={onOpenMusic}
      style={[styles.card, { backgroundColor: theme.miniPlayerBackground }]}
    >
      <View style={styles.row}>
        <View style={styles.copy}>
          <ThemedText
            type={TextType.XSM}
            bold
            style={[styles.eyebrow, { color: theme.miniPlayerAccent }]}
          >
            {t("home.musicHero.eyebrow")}
          </ThemedText>
          <ThemedText
            type={TextType.XXL}
            bold
            accessibilityRole="header"
            style={{ color: theme.miniPlayerForeground }}
          >
            {t("home.music-player")}
          </ThemedText>
          <ThemedText
            type={TextType.SM}
            style={{ color: theme.miniPlayerSecondaryText }}
          >
            {t("home.musicHero.tagline")}
          </ThemedText>
          {stats.length > 0 && (
            <ThemedText
              type={TextType.XSM}
              style={[styles.stats, { color: theme.miniPlayerSecondaryText }]}
            >
              {stats.join(" · ")}
            </ThemedText>
          )}
        </View>
        <View style={styles.vinylSlot}>
          <HeroVinyl size={104} visible={visible} motionAllowed={motionAllowed} />
        </View>
      </View>
      <View style={styles.actions}>
        <TouchableOpacity
          animatePress
          hapticFeedback="light"
          pressCooldownMs={400}
          showShadow={false}
          accessibilityRole="button"
          accessibilityLabel={t("home.musicHero.openLibrary")}
          onPress={onOpenMusic}
          style={[styles.action, { backgroundColor: theme.miniPlayerAccent }]}
        >
          <Ionicons
            name="musical-notes"
            size={18}
            color={theme.miniPlayerOnAccent}
          />
          <ThemedText
            type={TextType.SM}
            bold
            numberOfLines={1}
            style={{ color: theme.miniPlayerOnAccent, flexShrink: 1 }}
          >
            {t("home.musicHero.openLibrary")}
          </ThemedText>
        </TouchableOpacity>
        <TouchableOpacity
          animatePress
          hapticFeedback="light"
          pressCooldownMs={400}
          showShadow={false}
          accessibilityRole="button"
          accessibilityLabel={t("music.playlists")}
          onPress={onOpenPlaylists}
          style={[
            styles.action,
            { backgroundColor: theme.miniPlayerProgressTrack },
          ]}
        >
          <Ionicons
            name="list"
            size={18}
            color={theme.miniPlayerForeground}
          />
          <ThemedText
            type={TextType.SM}
            bold
            numberOfLines={1}
            style={{ color: theme.miniPlayerForeground, flexShrink: 1 }}
          >
            {t("music.playlists")}
          </ThemedText>
        </TouchableOpacity>
      </View>
    </TouchableOpacity>
  );
}

export default memo(MusicHeroCard);

const styles = StyleSheet.create({
  card: {
    minHeight: 156,
    borderRadius: HOME_RADIUS.featured,
    padding: 18,
    gap: 14,
    overflow: "hidden",
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  copy: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  eyebrow: {
    letterSpacing: 1.2,
    textTransform: "uppercase",
  },
  stats: {
    marginTop: 4,
  },
  vinylSlot: {
    width: 104,
    height: 104,
    marginRight: -6,
  },
  actions: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
  },
  action: {
    minHeight: 48,
    flexGrow: 1,
    flexBasis: 120,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingHorizontal: 14,
    borderRadius: 24,
  },
});
