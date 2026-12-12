import type { CalendarTab } from "./calendarShared";
import { ThemedView } from "@/components/ThemedView";
import { getCalendarPalette } from "@/theme/calendarTheme";
import {
  gregorianToMyanmar,
  toBurmeseNumerals,
  toDateKey,
} from "@/utils/myanmarCalendar";
import { useTheme } from "@/theme/ThemeContext";
import PressedButton from "@/components/PressedButton";
import IconButton from "@/components/IconButton";
import { useTranslation } from "react-i18next";
import { Text, View } from "react-native";
import { styles } from "./calendarShared";

export function YearView({
  displayDate,
  setDisplayDate,
  setSelectedKey,
  setTab,
  useBurmese,
}: {
  displayDate: Date;
  setDisplayDate: (date: Date) => void;
  setSelectedKey: (key: string) => void;
  setTab: (tab: CalendarTab) => void;
  useBurmese: boolean;
}) {
  const { t } = useTranslation();
  const { scheme } = useTheme();
  const palette = getCalendarPalette(scheme);
  const year = displayDate.getFullYear();
  return (
    <ThemedView style={{ gap: 12, backgroundColor: "transparent" }}>
      <View style={styles.monthHeader}>
        <IconButton
          onIcon="chevron-back"
          offIcon="chevron-back"
          accessibilityLabel={t("calendar.previous-year")}
          onPress={() =>
            setDisplayDate(new Date(year - 1, displayDate.getMonth(), 1))
          }
          variant="subtle"
          color={palette.primary}
          size={22}
          touchTargetSize={44}
          style={styles.iconButton}
        />
        <Text style={[styles.monthTitle, { color: palette.text }]}>
          {useBurmese ? toBurmeseNumerals(year) : year}
        </Text>
        <IconButton
          onIcon="chevron-forward"
          offIcon="chevron-forward"
          accessibilityLabel={t("calendar.next-year")}
          onPress={() =>
            setDisplayDate(new Date(year + 1, displayDate.getMonth(), 1))
          }
          variant="subtle"
          color={palette.primary}
          size={22}
          touchTargetSize={44}
          style={styles.iconButton}
        />
      </View>
      <ThemedView style={styles.yearGrid}>
        {Array.from({ length: 12 }, (_, month) => {
          const date = new Date(year, month, 1);
          const my = gregorianToMyanmar(date);
          return (
            <PressedButton
              key={month}
              accessibilityRole="button"
              accessibilityLabel={date.toLocaleDateString(
                useBurmese ? "my-MM" : "en-US",
                { year: "numeric", month: "long" },
              )}
              onPress={() => {
                setDisplayDate(date);
                setSelectedKey(toDateKey(date));
                setTab("month");
              }}
              style={[
                styles.yearCard,
                {
                  borderColor: palette.border,
                  backgroundColor: palette.surface,
                },
              ]}
            >
              <Text style={[styles.yearCardTitle, { color: palette.text }]}>
                {date.toLocaleString(useBurmese ? "my-MM" : undefined, {
                  month: "short",
                })}
              </Text>
              <Text style={[styles.yearCardSubtitle, { color: palette.muted }]}>
                {useBurmese ? my.monthMy : my.monthEn}
              </Text>
            </PressedButton>
          );
        })}
      </ThemedView>
    </ThemedView>
  );
}
