import HolidayCard from "@/components/calendar/HolidayCard";
import { TextType, ThemedText } from "@/components/ThemedText";
import { ThemedView } from "@/components/ThemedView";
import { useTheme } from "@/theme/ThemeContext";
import { getCalendarPalette } from "@/theme/calendarTheme";
import PressedButton from "@/components/PressedButton";
import {
  getMyanmarHolidaysAsync,
  type MyanmarHoliday,
} from "@/utils/myanmarHolidays";
import { toBurmeseNumerals } from "@/utils/myanmarCalendar";
import { Ionicons } from "@expo/vector-icons";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { ActivityIndicator, StyleSheet } from "react-native";

export default function HolidaysView() {
  const { i18n, t } = useTranslation();
  const { scheme } = useTheme();
  const palette = getCalendarPalette(scheme);
  const [year, setYear] = useState(() => new Date().getFullYear());
  const [holidays, setHolidays] = useState<MyanmarHoliday[]>([]);
  const [loading, setLoading] = useState(true);
  const useBurmese = (i18n.language ?? "").toLowerCase().startsWith("my");

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setHolidays([]);
    void getMyanmarHolidaysAsync(year, () => cancelled).then((result) => {
      if (!cancelled) {
        setHolidays(result);
        setLoading(false);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [year]);

  return (
    <ThemedView style={{ gap: 12, backgroundColor: "transparent" }}>
      <ThemedView
        style={[
          styles.yearHeader,
          { backgroundColor: palette.surface, borderColor: palette.border },
        ]}
      >
        <PressedButton
          accessibilityRole="button"
          accessibilityLabel={t("calendar.previous-year")}
          onPress={() => setYear((value) => value - 1)}
          style={[
            styles.iconButton,
            { backgroundColor: palette.surfaceRaised },
          ]}
        >
          <Ionicons name="chevron-back" size={22} color={palette.primary} />
        </PressedButton>
        <ThemedText type={TextType.XL} bold>
          {useBurmese ? toBurmeseNumerals(year) : year}
        </ThemedText>
        <PressedButton
          accessibilityRole="button"
          accessibilityLabel={t("calendar.next-year")}
          onPress={() => setYear((value) => value + 1)}
          style={[
            styles.iconButton,
            { backgroundColor: palette.surfaceRaised },
          ]}
        >
          <Ionicons name="chevron-forward" size={22} color={palette.primary} />
        </PressedButton>
      </ThemedView>
      {loading ? (
        <ThemedView style={styles.loading}>
          <ActivityIndicator size="small" color={palette.primary} />
          <ThemedText type={TextType.SM}>{t("general.loading")}</ThemedText>
        </ThemedView>
      ) : holidays.length === 0 ? (
        <ThemedText>{t("calendar.no-special-day")}</ThemedText>
      ) : (
        holidays.map((holiday) => (
          <HolidayCard
            key={`${holiday.date}-${holiday.nameEn}`}
            holiday={holiday}
            useBurmese={useBurmese}
          />
        ))
      )}
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  yearHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    minHeight: 58,
    borderRadius: 16,
    borderWidth: 1,
    paddingHorizontal: 10,
  },
  iconButton: {
    width: 44,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 14,
  },
  loading: {
    minHeight: 72,
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
});
