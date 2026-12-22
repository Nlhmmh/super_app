import MyanmarCalendarHelp from "@/components/calendar/MyanmarCalendarHelp";
import IconButton from "@/components/IconButton";
import { StyleSheet, Text, View } from "react-native";
import { router } from "expo-router";
import Svg, { Circle, Path } from "react-native-svg";
import { useTranslation } from "react-i18next";
import { useTheme } from "@/theme/ThemeContext";
import { getCalendarPalette } from "@/theme/calendarTheme";

export default function CalendarHeritageHeader({
  useBurmese,
  onSettingsPress,
  showSeasonalArt,
}: {
  useBurmese: boolean;
  onSettingsPress: () => void;
  showSeasonalArt: boolean;
}) {
  const { t } = useTranslation();
  const { scheme } = useTheme();
  const palette = getCalendarPalette(scheme);
  const goBack = () => {
    if (router.canGoBack()) {
      router.back();
      return;
    }
    router.replace("/(tabs)/home");
  };

  return (
    <View style={[styles.header, { backgroundColor: palette.primaryDeep }]}>
      {showSeasonalArt && (
        <Svg
          pointerEvents="none"
          style={StyleSheet.absoluteFill}
          viewBox="0 0 420 108"
          preserveAspectRatio="xMidYMid slice"
        >
          <Path
            d="M0 94c56-30 98-30 151 0s97 30 151 0 76-28 118-4"
            fill="none"
            stroke={palette.gold}
            strokeOpacity={0.28}
            strokeWidth="1.5"
          />
          <Path
            d="M0 103c56-30 98-30 151 0s97 30 151 0 76-28 118-4"
            fill="none"
            stroke={palette.gold}
            strokeOpacity={0.16}
          />
          <Circle cx="34" cy="24" r="2" fill={palette.gold} opacity={0.6} />
          <Circle cx="380" cy="30" r="2" fill={palette.gold} opacity={0.55} />
          <Path
            d="M333 80V52l12-12 12 12v28m-18 0V58h12v22m-44 0V62l10-10 10 10v18"
            fill="none"
            stroke={palette.gold}
            strokeOpacity={0.34}
            strokeWidth="1.3"
          />
        </Svg>
      )}

      <IconButton
        onIcon="arrow-back"
        offIcon="arrow-back"
        accessibilityLabel={t("calendar.back")}
        onPress={goBack}
        color={palette.goldSoft}
        variant="subtle"
        size={22}
        touchTargetSize={44}
        style={styles.actionButton}
      />

      <View style={styles.titleContainer}>
        <Text
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.8}
          style={[styles.title, { color: palette.headerTitle }]}
        >
          {useBurmese ? "မြန်မာပြက္ခဒိန်" : t("calendar.title")}
        </Text>
        <Text style={[styles.subtitle, { color: palette.goldSoft }]}>
          {useBurmese ? "MYANMAR CALENDAR" : "မြန်မာပြက္ခဒိန်"}
        </Text>
      </View>

      <MyanmarCalendarHelp />
      <IconButton
        onIcon="settings-outline"
        offIcon="settings-outline"
        accessibilityLabel={t("calendar.settings")}
        onPress={onSettingsPress}
        color={palette.goldSoft}
        variant="subtle"
        size={21}
        touchTargetSize={44}
        style={styles.actionButton}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    minHeight: 84,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    overflow: "hidden",
  },
  titleContainer: {
    flex: 1,
    minWidth: 0,
    gap: 2,
    backgroundColor: "transparent",
  },
  title: {
    fontSize: 19,
    fontWeight: "700",
  },
  subtitle: {
    fontSize: 9,
    fontWeight: "700",
    letterSpacing: 1.1,
  },
  actionButton: {
    width: 44,
    height: 44,
    flexShrink: 0,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 16,
  },
});
