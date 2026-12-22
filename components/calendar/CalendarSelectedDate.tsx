import AstrologyCard from "./AstrologyCard";
import CalendarMoonPhaseIcon from "@/components/calendar/CalendarMoonPhaseIcon";
import CalendarButton from "@/components/calendar/CalendarButton";
import { Ionicons } from "@expo/vector-icons";
import { memo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Pressable, StyleSheet, Text, View } from "react-native";
import Animated, { FadeIn, LinearTransition } from "react-native-reanimated";
import type { MyanmarCalendarDate } from "@/utils/myanmarCalendar";
import type { MyanmarHoliday } from "@/utils/myanmarHolidays";
import {
  fortnightLabel,
  type IoniconName,
  keyToDate,
  lunarMonthLabel,
  OCCASION_ICONS,
  useCalendarDisplay,
} from "./CalendarDisplayContext";
import type { PersonalEvent } from "./calendarShared";

export function holidayStatusLabelKey(holiday: Pick<MyanmarHoliday, "status" | "isPublicHoliday">): string {
  if (holiday.status === "confirmed") return "calendar.status-official";
  if (holiday.status === "provisional") return "calendar.status-provisional";
  return "calendar.status-calculated";
}

function OccasionRow({
  icon,
  color,
  title,
  subtitle,
  badge,
}: {
  icon: IoniconName;
  color: string;
  title: string;
  subtitle?: string;
  badge?: string;
}) {
  const { palette } = useCalendarDisplay();
  return (
    <View style={styles.occasion}>
      <View style={[styles.occasionIcon, { backgroundColor: palette.surfaceRaised }]}>
        <Ionicons name={icon} size={15} color={color} />
      </View>
      <View style={styles.occasionCopy}>
        <Text style={[styles.occasionTitle, { color: palette.text }]}>{title}</Text>
        {!!subtitle && (
          <Text style={[styles.occasionSubtitle, { color: palette.muted }]}>{subtitle}</Text>
        )}
      </View>
      {!!badge && (
        <View style={[styles.badge, { borderColor: color }]}>
          <Text style={[styles.badgeText, { color }]}>{badge}</Text>
        </View>
      )}
    </View>
  );
}

function CalendarSelectedDate({
  selectedKey,
  todayKey,
  mm,
  holidays,
  events,
  onAddEvent,
}: {
  selectedKey: string;
  todayKey: string;
  mm: MyanmarCalendarDate;
  holidays: readonly MyanmarHoliday[];
  events: readonly PersonalEvent[];
  onAddEvent: (dateKey: string) => void;
}) {
  const { t } = useTranslation();
  const display = useCalendarDisplay();
  const { palette, useBurmese, locale, formatNumber, highlights, transitionMs } = display;
  const [expanded, setExpanded] = useState(false);
  const date = keyToDate(selectedKey);
  const gregorian = date.toLocaleDateString(locale, {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });
  const lunar = `${lunarMonthLabel(mm, useBurmese, t)} ${fortnightLabel(mm, display, t)}`;
  const yearType = t(
    mm.isBigWatat
      ? "calendar.year-type-big-watat"
      : mm.isWatat
        ? "calendar.year-type-small-watat"
        : "calendar.year-type-common",
  );
  const dayEvents = events.filter((event) => event.date === selectedKey);
  const entering = transitionMs > 0 ? FadeIn.duration(transitionMs) : undefined;
  const layout = transitionMs > 0 ? LinearTransition.duration(transitionMs) : undefined;

  return (
    <Animated.View
      layout={layout}
      style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}
    >
      <Animated.View key={selectedKey} entering={entering} style={styles.body}>
        <View style={styles.header}>
          <View style={styles.headerCopy}>
            <View style={styles.titleRow}>
              <Text style={[styles.title, { color: palette.text }]}>{gregorian}</Text>
              {selectedKey === todayKey && (
                <View style={[styles.todayPill, { borderColor: palette.todayRing }]}>
                  <Text style={[styles.todayPillText, { color: palette.primary }]}>
                    {t("calendar.today")}
                  </Text>
                </View>
              )}
            </View>
            <Text style={[styles.lunarLine, { color: palette.primary }]}>{lunar}</Text>
            <Text style={[styles.meta, { color: palette.muted }]}>
              {t("calendar.myanmar-era-short", { year: formatNumber(mm.eraYear) })} · {yearType}
            </Text>
          </View>
          {display.showMoonPhases && (
            <View style={[styles.moon, { backgroundColor: palette.surfaceRaised }]}>
              <CalendarMoonPhaseIcon
                phase={mm.moonPhase}
                size={30}
                color={palette.gold}
                backgroundColor={palette.surfaceRaised}
              />
            </View>
          )}
        </View>

        <View style={styles.occasions}>
          {holidays.map((holiday) => {
            const color = holiday.isPublicHoliday
              ? palette.accents.public
              : palette.accents.festival;
            return (
              <OccasionRow
                key={`${holiday.id}-${holiday.date}`}
                icon={
                  holiday.isPublicHoliday
                    ? holiday.status === "confirmed"
                      ? OCCASION_ICONS.public
                      : OCCASION_ICONS.provisional
                    : OCCASION_ICONS.festival
                }
                color={color}
                title={useBurmese ? holiday.nameMy : holiday.nameEn}
                subtitle={useBurmese ? holiday.nameEn : holiday.nameMy}
                badge={t(holidayStatusLabelKey(holiday))}
              />
            );
          })}
          {mm.sabbath && (
            <OccasionRow
              icon={mm.sabbath === "sabbath" ? OCCASION_ICONS.sabbath : OCCASION_ICONS.sabbathEve}
              color={mm.sabbath === "sabbath" ? palette.accents.sabbath : palette.accents.sabbathEve}
              title={t(mm.sabbath === "sabbath" ? "calendar.sabbath" : "calendar.sabbath-eve")}
              subtitle={t(mm.sabbath === "sabbath" ? "calendar.sabbath-hint" : "calendar.sabbath-eve-hint")}
            />
          )}
          {dayEvents.map((event) => (
            <OccasionRow
              key={event.id}
              icon={OCCASION_ICONS.event}
              color={palette.accents.event}
              title={event.title}
              subtitle={event.reminder ? t("calendar.reminder-set") : t("calendar.personal-event")}
            />
          ))}
          {holidays.length === 0 && !mm.sabbath && dayEvents.length === 0 && (
            <Text style={[styles.empty, { color: palette.muted }]}>
              {t("calendar.no-special-day")}
            </Text>
          )}
          {!highlights.publicHolidays && holidays.some((holiday) => holiday.isPublicHoliday) && (
            <Text style={[styles.empty, { color: palette.muted }]}>
              {t("calendar.highlight-hidden-note")}
            </Text>
          )}
        </View>
      </Animated.View>

      <View style={styles.actions}>
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ expanded }}
          accessibilityLabel={t(expanded ? "calendar.less-details" : "calendar.more-details")}
          onPress={() => setExpanded((value) => !value)}
          style={styles.expandButton}
        >
          <Text style={[styles.expandText, { color: palette.primary }]}>
            {t(expanded ? "calendar.less-details" : "calendar.more-details")}
          </Text>
          <Ionicons name={expanded ? "chevron-up" : "chevron-down"} size={16} color={palette.primary} />
        </Pressable>
        <CalendarButton
          title={t("calendar.add-event")}
          iconName="add"
          variant="tertiary"
          size="small"
          accessibilityLabel={t("calendar.add-event-for-date", { date: gregorian })}
          onPress={() => onAddEvent(selectedKey)}
        />
      </View>

      {expanded && (
        <Animated.View entering={entering} style={styles.details}>
          <Text style={[styles.meta, { color: palette.text }]}>
            {useBurmese ? mm.eraYearMy : t("calendar.myanmar-era-full", { year: formatNumber(mm.eraYear) })}
          </Text>
          <Text style={[styles.meta, { color: palette.muted }]}>
            {t("calendar.buddhist-era", { year: formatNumber(mm.buddhistEraYear) })}
            {" · "}
            {useBurmese ? mm.weekdayMy : mm.weekdayEn}
          </Text>
          {mm.isWatat && (
            <Text style={[styles.meta, { color: palette.muted }]}>
              {t("calendar.intercalary-year")}
              {mm.isBigWatat ? ` · ${t("calendar.intercalary-day")}` : ""}
            </Text>
          )}
          {display.astrologyEnabled ? (
            <AstrologyCard date={mm} />
          ) : (
            <Text style={[styles.empty, { color: palette.muted }]}>
              {t("calendar.astrology-disabled-hint")}
            </Text>
          )}
        </Animated.View>
      )}
    </Animated.View>
  );
}

export default memo(CalendarSelectedDate);

const styles = StyleSheet.create({
  card: {
    borderRadius: 18,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 14,
    gap: 10,
    overflow: "hidden",
  },
  body: {
    gap: 10,
  },
  header: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
  },
  headerCopy: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  titleRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 6,
  },
  title: {
    flexShrink: 1,
    fontSize: 16,
    fontWeight: "700",
  },
  todayPill: {
    borderWidth: 1.5,
    borderRadius: 9,
    paddingHorizontal: 7,
    paddingVertical: 1,
  },
  todayPillText: {
    fontSize: 11,
    fontWeight: "700",
  },
  lunarLine: {
    fontSize: 15,
    fontWeight: "700",
  },
  meta: {
    fontSize: 12,
    lineHeight: 18,
  },
  moon: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: "center",
    justifyContent: "center",
  },
  occasions: {
    gap: 8,
  },
  occasion: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  occasionIcon: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: "center",
    justifyContent: "center",
  },
  occasionCopy: {
    flex: 1,
    minWidth: 0,
  },
  occasionTitle: {
    fontSize: 14,
    fontWeight: "600",
  },
  occasionSubtitle: {
    fontSize: 11,
    lineHeight: 16,
  },
  badge: {
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 6,
    paddingVertical: 2,
    maxWidth: 110,
  },
  badgeText: {
    fontSize: 10,
    fontWeight: "700",
    textAlign: "center",
  },
  empty: {
    fontSize: 12,
    lineHeight: 18,
  },
  actions: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    flexWrap: "wrap",
    gap: 8,
  },
  expandButton: {
    minHeight: 44,
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingRight: 8,
  },
  expandText: {
    fontSize: 13,
    fontWeight: "700",
  },
  details: {
    gap: 4,
  },
});
