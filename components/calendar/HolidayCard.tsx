import { TextType, ThemedText } from "@/components/ThemedText";
import { ThemedView } from "@/components/ThemedView";
import { useTheme } from "@/theme/ThemeContext";
import { getCalendarPalette } from "@/theme/calendarTheme";
import type { MyanmarHoliday } from "@/utils/myanmarHolidays";
import { StyleSheet } from "react-native";

export default function HolidayCard({
  holiday,
  useBurmese,
}: {
  holiday: MyanmarHoliday;
  useBurmese: boolean;
}) {
  const { scheme } = useTheme();
  const palette = getCalendarPalette(scheme);
  return (
    <ThemedView
      style={[
        styles.card,
        { borderColor: palette.border, backgroundColor: palette.surface },
      ]}
    >
      <ThemedView style={{ flex: 1, backgroundColor: "transparent" }}>
        <ThemedText bold>
          {useBurmese ? holiday.nameMy : holiday.nameEn}
        </ThemedText>
        <ThemedText type={TextType.XSM}>{holiday.date}</ThemedText>
        <ThemedText type={TextType.XSM}>
          {useBurmese ? holiday.descriptionMy : holiday.descriptionEn}
        </ThemedText>
      </ThemedView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  card: {
    width: "100%",
    minHeight: 72,
    flexDirection: "row",
    alignItems: "center",
    borderRadius: 16,
    borderWidth: 1,
    padding: 12,
  },
});
