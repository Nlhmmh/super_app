import IconButton from "@/components/IconButton";
import PressedButton from "@/components/PressedButton";
import { getCalendarPalette } from "@/theme/calendarTheme";
import { useTheme } from "@/theme/ThemeContext";
import { getMonthGrid, gregorianToMyanmar, toDateKey } from "@/utils/myanmarCalendar";
import { getImportantDates } from "@/utils/myanmarCalendarAgenda";
import { classifyCalendarDay } from "@/utils/myanmarCalendarClassification";
import { getHolidaysForDate } from "@/utils/myanmarHolidays";
import { Ionicons } from "@expo/vector-icons";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Modal, Pressable, StyleSheet, Text, View } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, { SlideInLeft, SlideInRight } from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";
import CalendarDayCell, { type DayCellModel } from "./CalendarDayCell";
import {
  fortnightLabel,
  lunarMonthLabel,
  OCCASION_ICONS,
  useCalendarDisplay,
} from "./CalendarDisplayContext";
import CalendarImportantDates from "./CalendarImportantDates";
import CalendarSelectedDate from "./CalendarSelectedDate";
import { useDeferredComputation } from "./useDeferredComputation";
import { type PersonalEvent, styles as sharedStyles } from "./calendarShared";

const SHORT_LUNAR_EN: Record<string, string> = {
  "First Waso": "Waso I",
  "Second Waso": "Waso II",
  "Late Tagu": "L.Tagu",
  "Late Kason": "L.Kason",
};

export function MonthView({
  displayDate,
  setDisplayDate,
  selectedKey,
  setSelectedKey,
  firstDay,
  compactGrid,
  events,
  onAddEvent,
  onViewAllHolidays,
}: {
  displayDate: Date;
  setDisplayDate: (date: Date) => void;
  selectedKey: string;
  setSelectedKey: (key: string) => void;
  firstDay: number;
  compactGrid: boolean;
  events: PersonalEvent[];
  onAddEvent: (dateKey: string) => void;
  onViewAllHolidays: () => void;
}) {
  const { t } = useTranslation();
  const { palette, useBurmese, locale, formatNumber, highlights, showMoonPhases, transitionMs } =
    useCalendarDisplay();
  const year = displayDate.getFullYear();
  const month = displayDate.getMonth();
  // 0 until the user navigates, so opening the tab does not slide.
  const [direction, setDirection] = useState<1 | -1 | 0>(0);
  const [pickerVisible, setPickerVisible] = useState(false);
  const todayKey = toDateKey(new Date());

  const weekLabels = useMemo(() => {
    const formatter = new Intl.DateTimeFormat(locale, { weekday: "short", timeZone: "UTC" });
    const baseDay = firstDay === 1 ? 1 : 0;
    return Array.from({ length: 7 }, (_, index) => ({
      label: formatter.format(new Date(Date.UTC(2024, 0, baseDay + index))),
      weekend: (baseDay + index) % 7 === 0 || (baseDay + index) % 7 === 6,
    }));
  }, [firstDay, locale]);

  const eventDates = useMemo(() => new Set(events.map((event) => event.date)), [events]);

  // Calendar data per visible month; conversions and holidays are cached.
  const cells = useMemo<DayCellModel[]>(() => {
    let previousMonthId: string | null = null;
    return getMonthGrid(year, month, firstDay).map(({ date, inMonth }, index) => {
      const key = toDateKey(date);
      const mm = gregorianToMyanmar(date);
      const holidays = getHolidaysForDate(date);
      const classification = classifyCalendarDay({
        holidays,
        sabbath: mm.sabbath,
        hasPersonalEvent: eventDates.has(key),
        preferences: highlights,
      });
      const startsLunarMonth = previousMonthId !== mm.monthId;
      previousMonthId = mm.monthId;
      const monthLabel =
        index % 7 === 0 || startsLunarMonth
          ? useBurmese
            ? mm.monthMy
            : (SHORT_LUNAR_EN[mm.monthEn] ?? mm.monthEn.slice(0, 3))
          : null;
      const occasionNames = holidays.map((holiday) => (useBurmese ? holiday.nameMy : holiday.nameEn));
      if (mm.sabbath) occasionNames.push(t(mm.sabbath === "sabbath" ? "calendar.sabbath" : "calendar.sabbath-eve"));
      if (eventDates.has(key)) occasionNames.push(t("calendar.personal-event"));
      const accessibilityLabel = [
        date.toLocaleDateString(locale, { weekday: "long", day: "numeric", month: "long", year: "numeric" }),
        `${lunarMonthLabel(mm, useBurmese, t)} ${fortnightLabel(mm, { useBurmese, formatNumber }, t)}`,
        ...occasionNames,
        key === todayKey ? t("calendar.today") : null,
      ]
        .filter(Boolean)
        .join(", ");
      return {
        key,
        dayOfMonth: formatNumber(date.getDate()),
        inMonth,
        today: key === todayKey,
        mm,
        classification,
        monthLabel,
        fortnight: formatNumber(mm.fortnightDay),
        accessibilityLabel,
        weekend: date.getDay() === 0 || date.getDay() === 6,
      };
    });
  }, [eventDates, firstDay, formatNumber, highlights, locale, month, t, todayKey, useBurmese, year]);

  const weeks = useMemo(
    () => Array.from({ length: cells.length / 7 }, (_, index) => cells.slice(index * 7, index * 7 + 7)),
    [cells],
  );

  // Lunar range from the actual first/last dates of the Gregorian month.
  const monthStart = useMemo(() => gregorianToMyanmar(new Date(year, month, 1, 12)), [year, month]);
  const monthEnd = useMemo(() => gregorianToMyanmar(new Date(year, month + 1, 0, 12)), [year, month]);
  const lunarRange =
    monthStart.monthId === monthEnd.monthId
      ? lunarMonthLabel(monthStart, useBurmese, t)
      : `${lunarMonthLabel(monthStart, useBurmese, t)} – ${lunarMonthLabel(monthEnd, useBurmese, t)}`;
  const eraText =
    monthStart.eraYear === monthEnd.eraYear
      ? formatNumber(monthStart.eraYear)
      : `${formatNumber(monthStart.eraYear)}–${formatNumber(monthEnd.eraYear)}`;
  const yearType = t(
    monthEnd.isBigWatat
      ? "calendar.year-type-big-watat"
      : monthEnd.isWatat
        ? "calendar.year-type-small-watat"
        : "calendar.year-type-common",
  );

  const moveMonth = useCallback(
    (delta: number) => {
      setDirection(delta > 0 ? 1 : -1);
      setDisplayDate(new Date(year, month + delta, 1));
    },
    [month, setDisplayDate, year],
  );
  const moveRef = useRef(moveMonth);
  useEffect(() => {
    moveRef.current = moveMonth;
  }, [moveMonth]);
  const swipe = useCallback((delta: number) => moveRef.current(delta), []);

  // Horizontal-only pan: fails fast on vertical movement so scrolling wins.
  const panGesture = useMemo(
    () =>
      Gesture.Pan()
        .activeOffsetX([-24, 24])
        .failOffsetY([-14, 14])
        .onEnd((event) => {
          if (event.translationX < -48) scheduleOnRN(swipe, 1);
          else if (event.translationX > 48) scheduleOnRN(swipe, -1);
        }),
    [swipe],
  );

  const goToday = () => {
    const today = new Date();
    const target = new Date(today.getFullYear(), today.getMonth(), 1);
    setDirection(target < displayDate ? -1 : 1);
    setDisplayDate(target);
    setSelectedKey(toDateKey(today));
  };

  const onCellPress = useCallback(
    (key: string, inMonth: boolean) => {
      setSelectedKey(key);
      if (!inMonth) {
        const [y, m] = key.split("-").map(Number);
        const target = new Date(y, m - 1, 1);
        setDirection(target < new Date(year, month, 1) ? -1 : 1);
        setDisplayDate(target);
      }
    },
    [month, setDisplayDate, setSelectedKey, year],
  );

  const selectedDate = useMemo(() => {
    const [y, m, d] = selectedKey.split("-").map(Number);
    return new Date(y, m - 1, d, 12);
  }, [selectedKey]);
  const selectedMm = useMemo(() => gregorianToMyanmar(selectedDate), [selectedDate]);
  const selectedHolidays = useMemo(() => getHolidaysForDate(selectedDate), [selectedDate]);
  const computeImportantDates = useCallback(
    () => getImportantDates({ fromKey: todayKey, events, limit: 6 }),
    [events, todayKey],
  );
  const importantDates = useDeferredComputation(computeImportantDates);

  const entering =
    transitionMs > 0 && direction !== 0
      ? (direction > 0 ? SlideInRight : SlideInLeft).duration(transitionMs + 60)
      : undefined;
  const isCurrentMonth =
    new Date().getFullYear() === year && new Date().getMonth() === month;

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <IconButton
          onIcon="chevron-back"
          offIcon="chevron-back"
          accessibilityLabel={t("calendar.previous-month")}
          onPress={() => moveMonth(-1)}
          variant="subtle"
          color={palette.primary}
          size={22}
          touchTargetSize={44}
          style={sharedStyles.iconButton}
        />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t("calendar.choose-month")}
          accessibilityHint={displayDate.toLocaleDateString(locale, { month: "long", year: "numeric" })}
          onPress={() => setPickerVisible(true)}
          style={styles.titleButton}
        >
          <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} style={[styles.title, { color: palette.text }]}>
            {displayDate.toLocaleString(locale, { month: "long" })} {formatNumber(year)}
          </Text>
          <Ionicons name="chevron-down" size={15} color={palette.primary} />
        </Pressable>
        <IconButton
          onIcon="chevron-forward"
          offIcon="chevron-forward"
          accessibilityLabel={t("calendar.next-month")}
          onPress={() => moveMonth(1)}
          variant="subtle"
          color={palette.primary}
          size={22}
          touchTargetSize={44}
          style={sharedStyles.iconButton}
        />
        <PressedButton
          animatePress
          accessibilityRole="button"
          accessibilityLabel={t("calendar.go-to-today")}
          accessibilityState={{ disabled: isCurrentMonth && selectedKey === todayKey }}
          onPress={goToday}
          style={[styles.todayChip, { borderColor: palette.todayRing, backgroundColor: palette.surface }]}
        >
          <Ionicons name="today-outline" size={15} color={palette.primary} />
          <Text numberOfLines={1} style={[styles.todayChipText, { color: palette.primary }]}>
            {t("calendar.today")}
          </Text>
        </PressedButton>
      </View>

      <View style={styles.infoLine}>
        <Ionicons name="moon" size={13} color={palette.gold} />
        <Text style={[styles.infoText, { color: palette.text }]}>
          <Text style={styles.infoStrong}>{lunarRange}</Text>
          <Text style={{ color: palette.muted }}>
            {"  ·  "}
            {t("calendar.myanmar-era-short", { year: eraText })}
            {"  ·  "}
            {yearType}
          </Text>
        </Text>
      </View>

      <GestureDetector gesture={panGesture}>
        <View style={[styles.panel, { backgroundColor: palette.surface, borderColor: palette.border }]}>
          <View style={styles.weekRow}>
            {weekLabels.map(({ label, weekend }, index) => (
              <Text
                key={`${index}-${label}`}
                numberOfLines={1}
                adjustsFontSizeToFit
                style={[styles.weekLabel, { color: weekend ? palette.weekend : palette.muted }]}
              >
                {label}
              </Text>
            ))}
          </View>
          <Animated.View key={`${year}-${month}`} entering={entering}>
            {weeks.map((week) => (
              <View key={week[0].key} style={styles.gridRow}>
                {week.map((model) => (
                  <CalendarDayCell
                    key={model.key}
                    model={model}
                    selected={model.key === selectedKey}
                    palette={palette}
                    showMoonPhases={showMoonPhases}
                    compact={compactGrid}
                    onPress={onCellPress}
                  />
                ))}
              </View>
            ))}
          </Animated.View>
          <Legend />
        </View>
      </GestureDetector>

      <CalendarSelectedDate
        selectedKey={selectedKey}
        todayKey={todayKey}
        mm={selectedMm}
        holidays={selectedHolidays}
        events={events}
        onAddEvent={onAddEvent}
      />

      {importantDates && <CalendarImportantDates items={importantDates} onViewAll={onViewAllHolidays} />}

      <MonthYearPickerModal
        visible={pickerVisible}
        date={displayDate}
        onClose={() => setPickerVisible(false)}
        onSelect={(nextDate) => {
          setDirection(nextDate < displayDate ? -1 : 1);
          setDisplayDate(nextDate);
          setSelectedKey(toDateKey(nextDate));
          setPickerVisible(false);
        }}
      />
    </View>
  );
}

/** Compact legend: icon + swatch + label, only for enabled highlights. */
function Legend() {
  const { t } = useTranslation();
  const { palette, highlights } = useCalendarDisplay();
  const items = [
    highlights.publicHolidays && { tone: palette.dayTones.public, icon: OCCASION_ICONS.public, label: t("calendar.legend-holiday") },
    highlights.sabbath && { tone: palette.dayTones.sabbath, icon: OCCASION_ICONS.sabbath, label: t("calendar.legend-sabbath") },
    highlights.sabbathEve && { tone: palette.dayTones.sabbathEve, icon: OCCASION_ICONS.sabbathEve, label: t("calendar.legend-sabbath-eve") },
    highlights.festivals && { tone: palette.dayTones.festival, icon: OCCASION_ICONS.festival, label: t("calendar.legend-festival") },
    highlights.personalEvents && { tone: palette.dayTones.event, icon: OCCASION_ICONS.event, label: t("calendar.legend-personal-event") },
  ].filter((item): item is Exclude<typeof item, false> => Boolean(item));
  if (items.length === 0) return null;
  return (
    <View style={styles.legend}>
      {items.map((item) => (
        <View key={item.label} style={styles.legendItem}>
          <View style={[styles.legendSwatch, { backgroundColor: item.tone.background, borderColor: item.tone.border }]}>
            <Ionicons name={item.icon} size={9} color={item.tone.foreground} />
          </View>
          <Text style={[styles.legendLabel, { color: palette.muted }]}>{item.label}</Text>
        </View>
      ))}
    </View>
  );
}

function MonthYearPickerModal({
  visible,
  date,
  onClose,
  onSelect,
}: {
  visible: boolean;
  date: Date;
  onClose: () => void;
  onSelect: (date: Date) => void;
}) {
  const { t } = useTranslation();
  const { scheme } = useTheme();
  const palette = getCalendarPalette(scheme);
  const { locale, formatNumber } = useCalendarDisplay();
  const [year, setYear] = useState(date.getFullYear());

  useEffect(() => {
    if (visible) setYear(date.getFullYear());
  }, [date, visible]);

  return (
    <Modal visible={visible} transparent animationType="slide" statusBarTranslucent onRequestClose={onClose}>
      <View style={[styles.sheetOverlay, { backgroundColor: palette.scrim }]}>
        <Pressable accessibilityRole="button" accessibilityLabel={t("calendar.cancel")} onPress={onClose} style={StyleSheet.absoluteFill} />
        <View accessibilityViewIsModal style={[styles.sheet, { backgroundColor: palette.surface, borderColor: palette.border }]}>
          <View style={[styles.grabber, { backgroundColor: palette.border }]} />
          <View style={styles.pickerYearRow}>
            <IconButton
              onIcon="chevron-back"
              offIcon="chevron-back"
              accessibilityLabel={t("calendar.previous-year")}
              onPress={() => setYear((value) => value - 1)}
              variant="subtle"
              color={palette.primary}
              size={20}
              touchTargetSize={44}
              style={sharedStyles.iconButton}
            />
            <Text style={[styles.pickerYear, { color: palette.text }]}>{formatNumber(year)}</Text>
            <IconButton
              onIcon="chevron-forward"
              offIcon="chevron-forward"
              accessibilityLabel={t("calendar.next-year")}
              onPress={() => setYear((value) => value + 1)}
              variant="subtle"
              color={palette.primary}
              size={20}
              touchTargetSize={44}
              style={sharedStyles.iconButton}
            />
          </View>
          <View style={styles.pickerGrid}>
            {Array.from({ length: 12 }, (_, monthIndex) => {
              const selected = date.getMonth() === monthIndex && date.getFullYear() === year;
              const value = new Date(year, monthIndex, 1);
              return (
                <PressedButton
                  key={monthIndex}
                  animatePress
                  accessibilityRole="radio"
                  accessibilityLabel={value.toLocaleDateString(locale, { year: "numeric", month: "long" })}
                  accessibilityState={{ selected, checked: selected }}
                  onPress={() => onSelect(value)}
                  style={[styles.pickerMonth, { backgroundColor: selected ? palette.primary : palette.surfaceRaised }]}
                >
                  <Text numberOfLines={1} adjustsFontSizeToFit style={[styles.pickerMonthText, { color: selected ? palette.selectedText : palette.text }]}>
                    {value.toLocaleString(locale, { month: "short" })}
                  </Text>
                </PressedButton>
              );
            })}
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: 10,
  },
  header: {
    minHeight: 48,
    flexDirection: "row",
    alignItems: "center",
    gap: 2,
  },
  titleButton: {
    flex: 1,
    minWidth: 0,
    minHeight: 44,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
  },
  title: {
    flexShrink: 1,
    fontSize: 20,
    fontWeight: "800",
  },
  todayChip: {
    minHeight: 44,
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    borderRadius: 22,
    borderWidth: 1.5,
    paddingHorizontal: 10,
    marginLeft: 4,
    maxWidth: 120,
  },
  todayChipText: {
    flexShrink: 1,
    fontSize: 12,
    fontWeight: "700",
  },
  infoLine: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingHorizontal: 4,
    marginTop: -4,
  },
  infoText: {
    flexShrink: 1,
    fontSize: 12,
    lineHeight: 18,
    textAlign: "center",
  },
  infoStrong: {
    fontWeight: "700",
  },
  panel: {
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 5,
    overflow: "hidden",
  },
  weekRow: {
    flexDirection: "row",
    minHeight: 26,
    alignItems: "center",
  },
  weekLabel: {
    flex: 1,
    textAlign: "center",
    fontSize: 11,
    fontWeight: "700",
  },
  gridRow: {
    flexDirection: "row",
    alignItems: "stretch",
  },
  legend: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "center",
    columnGap: 10,
    rowGap: 4,
    paddingTop: 8,
    paddingBottom: 2,
  },
  legendItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  legendSwatch: {
    width: 16,
    height: 16,
    borderRadius: 5,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: "center",
    justifyContent: "center",
  },
  legendLabel: {
    fontSize: 10,
  },
  sheetOverlay: {
    flex: 1,
    justifyContent: "flex-end",
  },
  sheet: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 28,
  },
  grabber: {
    alignSelf: "center",
    width: 40,
    height: 4,
    borderRadius: 2,
    marginBottom: 8,
  },
  pickerYearRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 10,
  },
  pickerYear: {
    fontSize: 21,
    fontWeight: "700",
  },
  pickerGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  pickerMonth: {
    flexBasis: "30%",
    flexGrow: 1,
    minHeight: 46,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 12,
    paddingHorizontal: 6,
  },
  pickerMonthText: {
    fontSize: 13,
    fontWeight: "600",
  },
});
