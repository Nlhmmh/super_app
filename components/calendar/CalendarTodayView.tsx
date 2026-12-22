import AstrologyCard from "./AstrologyCard";
import CalendarMoonPhaseIcon from "@/components/calendar/CalendarMoonPhaseIcon";
import { gregorianToMyanmar, toDateKey } from "@/utils/myanmarCalendar";
import { getImportantDates } from "@/utils/myanmarCalendarAgenda";
import { getHolidaysForDate } from "@/utils/myanmarHolidays";
import { Ionicons } from "@expo/vector-icons";
import { useCallback, useMemo, useState } from "react";
import { useDeferredComputation } from "./useDeferredComputation";
import { useTranslation } from "react-i18next";
import { StyleSheet, Switch, Text, View } from "react-native";
import Svg, { Circle, Path } from "react-native-svg";
import {
  fortnightLabel,
  lunarMonthLabel,
  OCCASION_ICONS,
  useCalendarDisplay,
} from "./CalendarDisplayContext";
import CalendarImportantDates, { DateBlock, kindAppearance } from "./CalendarImportantDates";
import { holidayStatusLabelKey } from "./CalendarSelectedDate";
import type { PersonalEvent } from "./calendarShared";

export function TodayView({
  updateAstrology,
  events,
  onViewAllHolidays,
}: {
  updateAstrology: (enabled: boolean) => void;
  events: PersonalEvent[];
  onViewAllHolidays: () => void;
}) {
  const { t } = useTranslation();
  const display = useCalendarDisplay();
  const { palette, useBurmese, locale, formatNumber, astrologyEnabled, showMoonPhases } = display;
  // Fixed for the screen's lifetime; reopening the tab refreshes it.
  const [now] = useState(() => new Date());
  const todayKey = toDateKey(now);
  const mm = useMemo(() => gregorianToMyanmar(now), [now]);
  const holidays = useMemo(() => getHolidaysForDate(now), [now]);
  const computeUpcoming = useCallback(
    () => getImportantDates({ fromKey: todayKey, windowDays: 120, events, maxSabbaths: 0, limit: 40 }),
    [events, todayKey],
  );
  const upcoming = useDeferredComputation(computeUpcoming) ?? [];
  const upcomingHolidays = upcoming
    .filter((item) => (item.kind === "public" || item.kind === "provisional") && item.daysAway > 0)
    .slice(0, 4);
  const computeSabbaths = useCallback(
    () => getImportantDates({ fromKey: todayKey, windowDays: 31, maxSabbaths: 3, limit: 40 }).filter((item) => item.kind === "sabbath" && item.daysAway > 0),
    [todayKey],
  );
  const sabbaths = useDeferredComputation(computeSabbaths) ?? [];
  const todayEvents = events.filter((event) => event.date === todayKey);
  const nextEvents = upcoming.filter((item) => item.kind === "event" && item.daysAway > 0).slice(0, 3);
  const hero = palette.primaryDeep;

  return (
    <View style={styles.container}>
      <View style={[styles.hero, { backgroundColor: hero }]}>
        <Svg pointerEvents="none" style={StyleSheet.absoluteFill} viewBox="0 0 360 200" preserveAspectRatio="xMidYMid slice">
          <Path d="M0 176c60-26 120-26 180 0s120 26 180 0" fill="none" stroke={palette.gold} strokeOpacity={0.22} strokeWidth={1.4} />
          <Path d="M0 188c60-26 120-26 180 0s120 26 180 0" fill="none" stroke={palette.gold} strokeOpacity={0.12} />
          <Circle cx="24" cy="22" r="2" fill={palette.gold} opacity={0.5} />
        </Svg>
        <View style={styles.heroTop}>
          <View style={styles.heroCopy}>
            <Text style={[styles.heroWeekday, { color: palette.gold }]}>
              {now.toLocaleDateString(locale, { weekday: "long" })}
              {useBurmese ? "" : ` · ${mm.weekdayMy}`}
            </Text>
            <Text style={[styles.heroDate, { color: palette.selectedText }]}>
              {now.toLocaleDateString(locale, { day: "numeric", month: "long", year: "numeric" })}
            </Text>
            <Text style={[styles.heroLunar, { color: palette.selectedText }]}>
              {lunarMonthLabel(mm, useBurmese, t)} {fortnightLabel(mm, display, t)}
            </Text>
            <Text style={[styles.heroMeta, { color: palette.goldSoft }]}>
              {useBurmese ? mm.eraYearMy : t("calendar.myanmar-era-full", { year: formatNumber(mm.eraYear) })}
            </Text>
          </View>
          {showMoonPhases && (
            <View style={[styles.heroMoon, { borderColor: palette.gold }]}>
              <CalendarMoonPhaseIcon phase={mm.moonPhase} size={56} color={palette.gold} backgroundColor={hero} />
            </View>
          )}
        </View>
        {(holidays.length > 0 || mm.sabbath) && (
          <View style={styles.heroChips}>
            {holidays.map((holiday) => (
              <View
                key={holiday.id}
                style={[styles.heroChip, { backgroundColor: holiday.isPublicHoliday ? palette.dayTones.public.background : palette.dayTones.festival.background }]}
              >
                <Ionicons
                  name={holiday.isPublicHoliday ? OCCASION_ICONS.public : OCCASION_ICONS.festival}
                  size={12}
                  color={holiday.isPublicHoliday ? palette.dayTones.public.foreground : palette.dayTones.festival.foreground}
                />
                <Text
                  style={[styles.heroChipText, { color: holiday.isPublicHoliday ? palette.dayTones.public.foreground : palette.dayTones.festival.foreground }]}
                >
                  {useBurmese ? holiday.nameMy : holiday.nameEn}
                </Text>
              </View>
            ))}
            {mm.sabbath && (
              <View style={[styles.heroChip, { backgroundColor: palette.dayTones[mm.sabbath === "sabbath" ? "sabbath" : "sabbathEve"].background }]}>
                <Ionicons
                  name={mm.sabbath === "sabbath" ? OCCASION_ICONS.sabbath : OCCASION_ICONS.sabbathEve}
                  size={12}
                  color={palette.dayTones[mm.sabbath === "sabbath" ? "sabbath" : "sabbathEve"].foreground}
                />
                <Text style={[styles.heroChipText, { color: palette.dayTones[mm.sabbath === "sabbath" ? "sabbath" : "sabbathEve"].foreground }]}>
                  {t(mm.sabbath === "sabbath" ? "calendar.sabbath" : "calendar.sabbath-eve")}
                </Text>
              </View>
            )}
          </View>
        )}
      </View>

      <Section title={t("calendar.today-occasions")}>
        {holidays.length === 0 && !mm.sabbath && todayEvents.length === 0 ? (
          <Text style={[styles.muted, { color: palette.muted }]}>{t("calendar.no-special-day")}</Text>
        ) : (
          <>
            {holidays.map((holiday) => (
              <Row
                key={holiday.id}
                icon={holiday.isPublicHoliday ? OCCASION_ICONS.public : OCCASION_ICONS.festival}
                color={holiday.isPublicHoliday ? palette.accents.public : palette.accents.festival}
                title={useBurmese ? holiday.nameMy : holiday.nameEn}
                detail={`${useBurmese ? holiday.nameEn : holiday.nameMy} · ${t(holidayStatusLabelKey(holiday))}`}
              />
            ))}
            {todayEvents.map((event) => (
              <Row key={event.id} icon={OCCASION_ICONS.event} color={palette.accents.event} title={event.title} detail={t("calendar.personal-event")} />
            ))}
          </>
        )}
      </Section>

      <CalendarImportantDates title={t("calendar.upcoming")} items={upcomingHolidays} onViewAll={onViewAllHolidays} />

      <Section title={t("calendar.upcoming-sabbath")}>
        {sabbaths.map((item) => {
          const { color } = kindAppearance("sabbath", palette);
          return (
            <View key={item.key} style={styles.sabbathRow}>
              <DateBlock startDate={item.startDate} endDate={item.endDate} color={color} />
              <Text style={[styles.rowTitle, { color: palette.text }]}>
                {t(item.fullMoon ? "calendar.full-moon-sabbath" : "calendar.sabbath")}
              </Text>
            </View>
          );
        })}
      </Section>

      {nextEvents.length > 0 && (
        <Section title={t("calendar.upcoming-events")}>
          {nextEvents.map((item) => (
            <View key={item.key} style={styles.sabbathRow}>
              <DateBlock startDate={item.startDate} endDate={item.endDate} color={palette.accents.event} />
              <Text style={[styles.rowTitle, { color: palette.text }]}>{item.nameEn}</Text>
            </View>
          ))}
        </Section>
      )}

      <View style={[styles.section, { backgroundColor: palette.surface, borderColor: palette.border }]}>
        <View style={styles.switchRow}>
          <View style={styles.switchCopy}>
            <Text style={[styles.sectionTitle, { color: palette.text }]}>{t("calendar.astrology-setting")}</Text>
            <Text style={[styles.muted, { color: palette.muted }]}>{t("calendar.astrology-disclaimer")}</Text>
          </View>
          <Switch
            accessibilityLabel={t("calendar.astrology-setting")}
            value={astrologyEnabled}
            onValueChange={updateAstrology}
            trackColor={{ false: palette.switchTrackOff, true: palette.switchTrackOn }}
            thumbColor={astrologyEnabled ? palette.switchThumbOn : palette.switchThumbOff}
          />
        </View>
        {astrologyEnabled && <AstrologyCard date={mm} />}
      </View>
    </View>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  const { palette } = useCalendarDisplay();
  return (
    <View style={[styles.section, { backgroundColor: palette.surface, borderColor: palette.border }]}>
      <Text accessibilityRole="header" style={[styles.sectionTitle, { color: palette.text }]}>
        {title}
      </Text>
      {children}
    </View>
  );
}

function Row({ icon, color, title, detail }: { icon: React.ComponentProps<typeof Ionicons>["name"]; color: string; title: string; detail: string }) {
  const { palette } = useCalendarDisplay();
  return (
    <View style={styles.row}>
      <Ionicons name={icon} size={16} color={color} />
      <View style={styles.rowCopy}>
        <Text style={[styles.rowTitle, { color: palette.text }]}>{title}</Text>
        <Text style={[styles.muted, { color: palette.muted }]}>{detail}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: 10,
  },
  hero: {
    borderRadius: 20,
    padding: 16,
    gap: 12,
    overflow: "hidden",
  },
  heroTop: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  heroCopy: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  heroWeekday: {
    fontSize: 13,
    fontWeight: "700",
    letterSpacing: 0.3,
  },
  heroDate: {
    fontSize: 22,
    fontWeight: "800",
  },
  heroLunar: {
    fontSize: 16,
    fontWeight: "700",
  },
  heroMeta: {
    fontSize: 12,
  },
  heroMoon: {
    width: 76,
    height: 76,
    borderRadius: 38,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  heroChips: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
  },
  heroChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    borderRadius: 10,
    paddingHorizontal: 8,
    paddingVertical: 4,
    maxWidth: "100%",
  },
  heroChipText: {
    flexShrink: 1,
    fontSize: 12,
    fontWeight: "700",
  },
  section: {
    borderRadius: 18,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 14,
    paddingVertical: 12,
    gap: 8,
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: "700",
  },
  muted: {
    fontSize: 12,
    lineHeight: 18,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  rowCopy: {
    flex: 1,
    minWidth: 0,
  },
  rowTitle: {
    flexShrink: 1,
    fontSize: 13,
    fontWeight: "600",
  },
  sabbathRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  switchRow: {
    minHeight: 48,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  switchCopy: {
    flex: 1,
    minWidth: 0,
  },
});
