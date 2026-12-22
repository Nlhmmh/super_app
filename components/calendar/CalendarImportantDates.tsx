import CalendarButton from "@/components/calendar/CalendarButton";
import { Ionicons } from "@expo/vector-icons";
import { memo } from "react";
import { useTranslation } from "react-i18next";
import { StyleSheet, Text, View } from "react-native";
import type { CalendarPalette } from "@/theme/calendarTheme";
import type { ImportantDate, ImportantDateKind } from "@/utils/myanmarCalendarAgenda";
import {
  formatDateKey,
  type IoniconName,
  keyToDate,
  OCCASION_ICONS,
  relativeDayLabel,
  useCalendarDisplay,
} from "./CalendarDisplayContext";

export function kindAppearance(
  kind: ImportantDateKind,
  palette: CalendarPalette,
): { icon: IoniconName; color: string } {
  switch (kind) {
    case "public":
      return { icon: OCCASION_ICONS.public, color: palette.accents.public };
    case "provisional":
      return { icon: OCCASION_ICONS.provisional, color: palette.accents.public };
    case "sabbath":
      return { icon: OCCASION_ICONS.sabbath, color: palette.accents.sabbath };
    case "event":
      return { icon: OCCASION_ICONS.event, color: palette.accents.event };
    default:
      return { icon: OCCASION_ICONS.festival, color: palette.accents.festival };
  }
}

/** Date block: day number and abbreviated month (range end when multi-day). */
export function DateBlock({
  startDate,
  endDate,
  color,
}: {
  startDate: string;
  endDate: string;
  color: string;
}) {
  const { palette, locale, formatNumber } = useCalendarDisplay();
  const start = keyToDate(startDate);
  const end = keyToDate(endDate);
  const multi = startDate !== endDate;
  return (
    <View style={[styles.dateBlock, { backgroundColor: palette.surfaceRaised, borderLeftColor: color }]}>
      <Text style={[styles.dateDay, { color: palette.text }]}>
        {formatNumber(start.getDate())}
        {multi ? `–${formatNumber(end.getDate())}` : ""}
      </Text>
      <Text style={[styles.dateMonth, { color: palette.muted }]}>
        {start.toLocaleDateString(locale, { month: "short" })}
        {multi && end.getMonth() !== start.getMonth()
          ? `–${end.toLocaleDateString(locale, { month: "short" })}`
          : ""}
      </Text>
    </View>
  );
}

function CalendarImportantDates({
  items,
  onViewAll,
  title,
}: {
  items: readonly ImportantDate[];
  onViewAll: () => void;
  title?: string;
}) {
  const { t } = useTranslation();
  const { palette, useBurmese, locale, formatNumber } = useCalendarDisplay();

  return (
    <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
      <View style={styles.heading}>
        <Text accessibilityRole="header" style={[styles.title, { color: palette.text }]}>
          {title ?? t("calendar.important-dates")}
        </Text>
        <CalendarButton
          title={t("calendar.view-all")}
          variant="tertiary"
          size="small"
          accessibilityLabel={t("calendar.view-all-holidays")}
          onPress={onViewAll}
        />
      </View>
      {items.length === 0 ? (
        <Text style={[styles.empty, { color: palette.muted }]}>{t("calendar.no-important-dates")}</Text>
      ) : (
        items.map((item) => {
          const { icon, color } = kindAppearance(item.kind, palette);
          const name =
            item.kind === "sabbath"
              ? t(item.fullMoon ? "calendar.full-moon-sabbath" : "calendar.sabbath")
              : useBurmese
                ? item.nameMy
                : item.nameEn;
          const secondary =
            item.kind === "sabbath" || item.kind === "event"
              ? null
              : useBurmese
                ? item.nameEn
                : item.nameMy;
          const relative =
            item.daysAway < 0
              ? t("calendar.relative-ongoing")
              : relativeDayLabel(item.daysAway, t, formatNumber);
          const dateText = formatDateKey(item.startDate, locale, { day: "numeric", month: "long" });
          return (
            <View
              key={item.key}
              accessible
              accessibilityLabel={[name, secondary, dateText, relative, item.kind === "provisional" ? t("calendar.status-provisional") : null]
                .filter(Boolean)
                .join(", ")}
              style={styles.row}
            >
              <DateBlock startDate={item.startDate} endDate={item.endDate} color={color} />
              <View style={styles.copy}>
                <Text numberOfLines={2} style={[styles.name, { color: palette.text }]}>
                  {name}
                </Text>
                {!!secondary && (
                  <Text numberOfLines={1} style={[styles.secondary, { color: palette.muted }]}>
                    {secondary}
                  </Text>
                )}
              </View>
              <View style={styles.trailing}>
                <Ionicons name={icon} size={14} color={color} />
                <Text style={[styles.relative, { color: item.daysAway <= 0 ? palette.primary : palette.muted }]}>
                  {relative}
                </Text>
              </View>
            </View>
          );
        })
      )}
    </View>
  );
}

export default memo(CalendarImportantDates);

const styles = StyleSheet.create({
  card: {
    borderRadius: 18,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 14,
    paddingVertical: 10,
    gap: 8,
  },
  heading: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  title: {
    flexShrink: 1,
    fontSize: 15,
    fontWeight: "700",
  },
  empty: {
    fontSize: 12,
    paddingBottom: 6,
  },
  row: {
    minHeight: 48,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  dateBlock: {
    minWidth: 52,
    borderRadius: 10,
    borderLeftWidth: 3,
    paddingVertical: 4,
    paddingHorizontal: 6,
    alignItems: "center",
  },
  dateDay: {
    fontSize: 15,
    fontWeight: "800",
  },
  dateMonth: {
    fontSize: 10,
    fontWeight: "600",
  },
  copy: {
    flex: 1,
    minWidth: 0,
  },
  name: {
    fontSize: 13,
    fontWeight: "600",
  },
  secondary: {
    fontSize: 11,
  },
  trailing: {
    alignItems: "flex-end",
    gap: 2,
    maxWidth: 92,
  },
  relative: {
    fontSize: 11,
    fontWeight: "600",
    textAlign: "right",
  },
});
