import AstrologyCard from "./AstrologyCard";
import CalendarMoonPhaseIcon from "@/components/calendar/CalendarMoonPhaseIcon";
import { getCalendarPalette } from "@/theme/calendarTheme";
import {
  getMonthGrid,
  gregorianToMyanmar,
  toBurmeseNumerals,
  toDateKey,
} from "@/utils/myanmarCalendar";
import {
  getHolidaysForDate,
  type MyanmarHoliday,
} from "@/utils/myanmarHolidays";
import { useTheme } from "@/theme/ThemeContext";
import PressedButton from "@/components/PressedButton";
import IconButton from "@/components/IconButton";
import { Ionicons } from "@expo/vector-icons";
import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Modal,
  PanResponder,
  Pressable,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { type PersonalEvent, MONTH_LABEL_KEYS, styles } from "./calendarShared";

export function MonthView({
  displayDate,
  setDisplayDate,
  selectedKey,
  setSelectedKey,
  firstDay,
  compactGrid,
  showMoonPhases,
  showObservances,
  events,
  useBurmese,
  mm,
  holidays,
  astrologyEnabled,
  showSeasonalArt,
}: {
  displayDate: Date;
  setDisplayDate: (date: Date) => void;
  selectedKey: string;
  setSelectedKey: (key: string) => void;
  firstDay: number;
  compactGrid: boolean;
  showMoonPhases: boolean;
  showObservances: boolean;
  events: PersonalEvent[];
  useBurmese: boolean;
  mm: ReturnType<typeof gregorianToMyanmar>;
  holidays: MyanmarHoliday[];
  astrologyEnabled: boolean;
  showSeasonalArt: boolean;
}) {
  const { t } = useTranslation();
  const { scheme } = useTheme();
  const palette = getCalendarPalette(scheme);
  const year = displayDate.getFullYear();
  const month = displayDate.getMonth();
  const cells = useMemo(
    () => getMonthGrid(year, month, firstDay),
    [year, month, firstDay],
  );
  const weeks = useMemo(
    () =>
      Array.from({ length: cells.length / 7 }, (_, index) =>
        cells.slice(index * 7, index * 7 + 7),
      ),
    [cells],
  );
  const monthName = displayDate.toLocaleString(useBurmese ? "my-MM" : "en-US", {
    month: "long",
  });
  const [detailsExpanded, setDetailsExpanded] = useState(false);
  const [monthPickerVisible, setMonthPickerVisible] = useState(false);
  const weekLabels = useMemo(() => {
    const locale = useBurmese ? "my-MM" : "en-US";
    const baseDay = firstDay === 1 ? 1 : 0;
    return Array.from({ length: 7 }, (_, index) =>
      new Intl.DateTimeFormat(locale, {
        weekday: "short",
        timeZone: "UTC",
      }).format(new Date(Date.UTC(2024, 0, baseDay + index))),
    );
  }, [firstDay, useBurmese]);
  const eventDates = useMemo(
    () => new Set(events.map((event) => event.date)),
    [events],
  );
  const todayKey = toDateKey(new Date());
  const dayModels = useMemo(() => {
    let previousMonthId: string | null = null;
    return cells.map(({ date, inMonth }, index) => {
      const key = toDateKey(date);
      const dayMyanmar = gregorianToMyanmar(date);
      const dayHolidays = showObservances ? getHolidaysForDate(date) : [];
      const showMonth =
        !compactGrid ||
        index % 7 === 0 ||
        previousMonthId !== dayMyanmar.monthId;
      previousMonthId = dayMyanmar.monthId;
      return {
        key,
        date,
        inMonth,
        dayMyanmar,
        dayHolidays,
        today: key === todayKey,
        hasEvent: eventDates.has(key),
        showMonth,
      };
    });
  }, [cells, compactGrid, eventDates, showObservances, todayKey]);
  const startOfMonth = useMemo(
    () => gregorianToMyanmar(new Date(year, month, 1, 12)),
    [year, month],
  );
  const endOfMonth = useMemo(
    () => gregorianToMyanmar(new Date(year, month + 1, 0, 12)),
    [year, month],
  );
  const monthRange = (value: ReturnType<typeof gregorianToMyanmar>) =>
    useBurmese
      ? value.monthMy
      : t(`calendar.${MONTH_LABEL_KEYS[value.monthEn]}`);
  const monthWindow =
    startOfMonth.monthId === endOfMonth.monthId
      ? monthRange(startOfMonth)
      : `${monthRange(startOfMonth)} – ${monthRange(endOfMonth)}`;
  const selectedDateText = selectedKey;

  const moveMonth = (delta: number) =>
    setDisplayDate(new Date(year, month + delta, 1));
  const swipeResponder = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_, gesture) =>
          Math.abs(gesture.dx) > 36 &&
          Math.abs(gesture.dx) > Math.abs(gesture.dy),
        onPanResponderRelease: (_, gesture) => {
          if (gesture.dx < -48) setDisplayDate(new Date(year, month + 1, 1));
          if (gesture.dx > 48) setDisplayDate(new Date(year, month - 1, 1));
        },
      }),
    [month, setDisplayDate, year],
  );

  const yearTypeLabel = (value: ReturnType<typeof gregorianToMyanmar>) =>
    t(
      value.isBigWatat
        ? "calendar.year-type-big-watat"
        : value.isWatat
          ? "calendar.year-type-small-watat"
          : "calendar.year-type-common",
    );

  return (
    <View style={styles.monthView}>
      <View style={styles.monthHeader}>
        <IconButton
          onIcon="chevron-back"
          offIcon="chevron-back"
          accessibilityLabel={t("calendar.previous-month")}
          onPress={() => moveMonth(-1)}
          variant="subtle"
          color={palette.primary}
          size={22}
          touchTargetSize={44}
          style={styles.iconButton}
        />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t("calendar.choose-month")}
          onPress={() => setMonthPickerVisible(true)}
          style={[styles.monthTitleButton, { minHeight: 44 }]}
        >
          <Text
            numberOfLines={1}
            style={[styles.monthTitle, { color: palette.text }]}
          >
            {monthName} {useBurmese ? toBurmeseNumerals(year) : year}
          </Text>
          <Ionicons name="chevron-down" size={16} color={palette.primary} />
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
          style={styles.iconButton}
        />
      </View>

      <View
        style={[
          styles.monthInfoCard,
          { backgroundColor: palette.surface, borderColor: palette.border },
        ]}
      >
        {showSeasonalArt && (
          <View
            accessibilityElementsHidden
            style={[
              styles.seasonalMark,
              { backgroundColor: palette.surfaceRaised },
            ]}
          >
            <Ionicons name="flower-outline" size={23} color={palette.gold} />
            <Ionicons name="moon-outline" size={15} color={palette.primary} />
          </View>
        )}
        <View style={styles.monthInfoText}>
          <Text style={[styles.infoLabel, { color: palette.muted }]}>
            {t("calendar.myanmar-month-range")}
          </Text>
          <Text style={[styles.infoValue, { color: palette.text }]}>
            {monthWindow}
          </Text>
        </View>
        <View
          style={[styles.infoDivider, { backgroundColor: palette.border }]}
        />
        <View style={styles.monthInfoText}>
          <Text style={[styles.infoLabel, { color: palette.muted }]}>
            {t("calendar.myanmar-era")}
          </Text>
          <Text style={[styles.infoValue, { color: palette.text }]}>
            {t("calendar.myanmar-era-short", {
              year: useBurmese
                ? toBurmeseNumerals(startOfMonth.eraYear)
                : startOfMonth.eraYear,
            })}
          </Text>
          <Text style={[styles.infoCaption, { color: palette.muted }]}>
            {yearTypeLabel(startOfMonth)}
          </Text>
        </View>
      </View>

      <View
        style={[
          styles.calendarPanel,
          { backgroundColor: palette.surface, borderColor: palette.border },
        ]}
        {...swipeResponder.panHandlers}
      >
        <View
          style={[styles.weekRow, { backgroundColor: palette.surfaceRaised }]}
        >
          {weekLabels.map((label, index) => (
            <Text
              key={`${index}-${label}`}
              numberOfLines={1}
              adjustsFontSizeToFit
              style={[
                styles.weekLabel,
                { color: index >= 5 ? palette.primary : palette.muted },
              ]}
            >
              {label}
            </Text>
          ))}
        </View>
        {weeks.map((week, weekIndex) => (
          <View key={`week-${weekIndex}`} style={styles.gridRow}>
            {week.map(({ date, inMonth }, dayIndex) => {
              const key = toDateKey(date);
              const model = dayModels[weekIndex * 7 + dayIndex];
              const selected = selectedKey === key;
              const dayPalette = selected
                ? {
                    backgroundColor: palette.primary,
                    borderColor: palette.gold,
                    textColor: palette.selectedText,
                  }
                : {
                    backgroundColor: palette.surface,
                    borderColor: model.today ? palette.gold : palette.border,
                    textColor: model.today ? palette.primary : palette.text,
                  };
              const accessibleDate = `${
                useBurmese
                  ? model.dayMyanmar.weekdayMy
                  : model.dayMyanmar.weekdayEn
              }, ${key}; ${
                useBurmese ? model.dayMyanmar.monthMy : model.dayMyanmar.monthEn
              } ${
                useBurmese
                  ? model.dayMyanmar.moonPhaseMy
                  : model.dayMyanmar.moonPhase
              }, ${
                useBurmese
                  ? toBurmeseNumerals(model.dayMyanmar.fortnightDay)
                  : model.dayMyanmar.fortnightDay
              }`;
              return (
                <TouchableOpacity
                  key={key}
                  accessibilityRole="button"
                  accessibilityLabel={accessibleDate}
                  accessibilityState={{ selected }}
                  onPress={() => {
                    setSelectedKey(key);
                    if (!inMonth) {
                      setDisplayDate(
                        new Date(date.getFullYear(), date.getMonth(), 1),
                      );
                    }
                  }}
                  style={[
                    styles.dayCell,
                    {
                      backgroundColor: dayPalette.backgroundColor,
                      borderColor: dayPalette.borderColor,
                      opacity: inMonth ? 1 : 0.5,
                      minHeight: compactGrid ? 50 : 62,
                    },
                    model.today && !selected && styles.todayCell,
                  ]}
                >
                  <Text
                    style={[styles.dayNumber, { color: dayPalette.textColor }]}
                  >
                    {useBurmese
                      ? toBurmeseNumerals(date.getDate())
                      : date.getDate()}
                  </Text>
                  <Text
                    numberOfLines={1}
                    adjustsFontSizeToFit
                    minimumFontScale={0.7}
                    style={[
                      styles.dayMonth,
                      {
                        color: selected ? palette.goldSoft : palette.muted,
                      },
                    ]}
                  >
                    {model.showMonth
                      ? useBurmese
                        ? model.dayMyanmar.monthMy
                        : model.dayMyanmar.monthEn.slice(0, 3)
                      : " "}
                  </Text>
                  {showMoonPhases ? (
                    <View style={styles.lunarMeta}>
                      <CalendarMoonPhaseIcon
                        phase={model.dayMyanmar.moonPhase}
                        size={12}
                        color={selected ? palette.gold : palette.primary}
                        backgroundColor={
                          selected ? palette.primary : palette.surface
                        }
                      />
                      <Text
                        style={[
                          styles.lunarDay,
                          { color: dayPalette.textColor },
                        ]}
                      >
                        {useBurmese
                          ? toBurmeseNumerals(model.dayMyanmar.fortnightDay)
                          : model.dayMyanmar.fortnightDay}
                      </Text>
                    </View>
                  ) : (
                    <View style={styles.indicatorSpacer} />
                  )}
                  {(showObservances &&
                    (model.dayHolidays.length > 0 ||
                      model.dayMyanmar.sabbath !== null)) ||
                  model.hasEvent ? (
                    <View style={styles.dayIndicators}>
                      {showObservances && model.dayHolidays.length > 0 && (
                        <View
                          style={[
                            styles.indicatorDot,
                            { backgroundColor: palette.holiday },
                          ]}
                        />
                      )}
                      {model.hasEvent && (
                        <View
                          style={[
                            styles.indicatorDot,
                            { backgroundColor: palette.gold },
                          ]}
                        />
                      )}
                      {showObservances && model.dayMyanmar.sabbath && (
                        <View
                          style={[
                            styles.indicatorDot,
                            { backgroundColor: palette.observance },
                          ]}
                        />
                      )}
                    </View>
                  ) : null}
                </TouchableOpacity>
              );
            })}
          </View>
        ))}
        <Text style={[styles.swipeHint, { color: palette.muted }]}>
          {t("calendar.swipe-month-hint")}
        </Text>
      </View>

      <View
        style={[
          styles.legendCard,
          { backgroundColor: palette.surface, borderColor: palette.border },
        ]}
      >
        <LegendItem
          color={palette.gold}
          label={t("calendar.legend-today")}
          palette={palette}
        />
        {showObservances && (
          <>
            <LegendItem
              color={palette.holiday}
              label={t("calendar.legend-holiday")}
              palette={palette}
            />
            <LegendItem
              color={palette.observance}
              label={t("calendar.legend-sabbath")}
              palette={palette}
            />
          </>
        )}
        <LegendItem
          color={palette.gold}
          label={t("calendar.legend-personal-event")}
          palette={palette}
        />
      </View>

      <View
        style={[
          styles.selectedDateCard,
          { backgroundColor: palette.surface, borderColor: palette.border },
        ]}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ expanded: detailsExpanded }}
          accessibilityLabel={t("calendar.selected-date-details")}
          onPress={() => setDetailsExpanded((expanded) => !expanded)}
          style={styles.selectedDateHeader}
        >
          <View style={styles.selectedDateCopy}>
            <Text style={[styles.selectedDateTitle, { color: palette.text }]}>
              {useBurmese ? mm.weekdayMy : mm.weekdayEn}
            </Text>
            <Text style={[styles.selectedDateSub, { color: palette.muted }]}>
              {selectedDateText} · {useBurmese ? mm.monthMy : mm.monthEn}
            </Text>
          </View>
          <View
            style={[
              styles.phaseBadge,
              { backgroundColor: palette.surfaceRaised },
            ]}
          >
            {showMoonPhases && (
              <CalendarMoonPhaseIcon
                phase={mm.moonPhase}
                size={20}
                color={palette.primary}
                backgroundColor={palette.surfaceRaised}
              />
            )}
            <Text style={[styles.phaseText, { color: palette.text }]}>
              {useBurmese ? mm.moonPhaseMy : mm.moonPhase}{" "}
              {useBurmese
                ? toBurmeseNumerals(mm.fortnightDay)
                : mm.fortnightDay}
            </Text>
          </View>
          <Ionicons
            name={detailsExpanded ? "chevron-up" : "chevron-down"}
            size={19}
            color={palette.primary}
          />
        </Pressable>
        <View
          style={[styles.dateDivider, { backgroundColor: palette.border }]}
        />
        <View style={styles.eraLine}>
          <Ionicons name="calendar-outline" size={17} color={palette.gold} />
          <Text style={[styles.eraLineText, { color: palette.text }]}>
            {useBurmese
              ? `${toBurmeseNumerals(mm.eraYear)} · ${mm.eraYearMy}`
              : `${mm.eraYear} Myanmar Era`}
          </Text>
        </View>
        {showObservances && mm.sabbath && (
          <View style={styles.eraLine}>
            <Ionicons
              name="leaf-outline"
              size={17}
              color={palette.observance}
            />
            <Text style={[styles.eraLineText, { color: palette.text }]}>
              {mm.sabbath === "sabbath"
                ? t("calendar.sabbath")
                : t("calendar.sabbath-eve")}
            </Text>
          </View>
        )}
        {showObservances &&
          holidays.map((holiday) => (
            <View
              key={`${holiday.date}-${holiday.nameEn}`}
              style={styles.eraLine}
            >
              <Ionicons name="gift-outline" size={17} color={palette.holiday} />
              <Text style={[styles.eraLineText, { color: palette.text }]}>
                {useBurmese ? holiday.nameMy : holiday.nameEn}
              </Text>
            </View>
          ))}
        {eventDates.has(selectedKey) && (
          <View style={styles.eraLine}>
            <Ionicons name="bookmark-outline" size={17} color={palette.gold} />
            <Text style={[styles.eraLineText, { color: palette.text }]}>
              {t("calendar.personal-event-on-date")}
            </Text>
          </View>
        )}
        {detailsExpanded && (
          <View style={styles.expandedDetails}>
            <Text style={[styles.yearTypeText, { color: palette.muted }]}>
              {yearTypeLabel(mm)}
              {mm.isWatat ? ` · ${t("calendar.intercalary-year")}` : ""}
              {mm.isBigWatat ? ` · ${t("calendar.intercalary-day")}` : ""}
            </Text>
            {astrologyEnabled && <AstrologyCard date={mm} />}
          </View>
        )}
        {selectedKey === todayKey && (
          <View
            style={[
              styles.todayBadge,
              { backgroundColor: palette.surfaceRaised },
            ]}
          >
            <Text style={[styles.todayBadgeText, { color: palette.primary }]}>
              {t("calendar.today")}
            </Text>
          </View>
        )}
      </View>

      <MonthYearPickerModal
        visible={monthPickerVisible}
        date={displayDate}
        useBurmese={useBurmese}
        onClose={() => setMonthPickerVisible(false)}
        onSelect={(nextDate) => {
          setDisplayDate(nextDate);
          setSelectedKey(toDateKey(nextDate));
          setMonthPickerVisible(false);
        }}
      />
    </View>
  );
}

function LegendItem({
  color,
  label,
  palette,
}: {
  color: string;
  label: string;
  palette: ReturnType<typeof getCalendarPalette>;
}) {
  return (
    <View style={styles.legendItem}>
      <View style={[styles.indicatorDot, { backgroundColor: color }]} />
      <Text style={[styles.legendLabel, { color: palette.muted }]}>
        {label}
      </Text>
    </View>
  );
}

function MonthYearPickerModal({
  visible,
  date,
  useBurmese,
  onClose,
  onSelect,
}: {
  visible: boolean;
  date: Date;
  useBurmese: boolean;
  onClose: () => void;
  onSelect: (date: Date) => void;
}) {
  const { t } = useTranslation();
  const { scheme } = useTheme();
  const palette = getCalendarPalette(scheme);
  const [year, setYear] = useState(date.getFullYear());

  useEffect(() => {
    if (visible) setYear(date.getFullYear());
  }, [date, visible]);

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={onClose}
    >
      <View style={styles.pickerOverlay}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t("calendar.cancel")}
          onPress={onClose}
          style={styles.pickerScrim}
        />
        <View
          style={[
            styles.pickerCard,
            { backgroundColor: palette.surface, borderColor: palette.border },
          ]}
        >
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
              style={styles.iconButton}
            />
            <Text style={[styles.pickerYear, { color: palette.text }]}>
              {useBurmese ? toBurmeseNumerals(year) : year}
            </Text>
            <IconButton
              onIcon="chevron-forward"
              offIcon="chevron-forward"
              accessibilityLabel={t("calendar.next-year")}
              onPress={() => setYear((value) => value + 1)}
              variant="subtle"
              color={palette.primary}
              size={20}
              touchTargetSize={44}
              style={styles.iconButton}
            />
          </View>
          <View style={styles.pickerMonthGrid}>
            {Array.from({ length: 12 }, (_, monthIndex) => (
              <PressedButton
                key={monthIndex}
                accessibilityRole="radio"
                accessibilityLabel={new Date(
                  year,
                  monthIndex,
                  1,
                ).toLocaleDateString(useBurmese ? "my-MM" : "en-US", {
                  year: "numeric",
                  month: "long",
                })}
                accessibilityState={{
                  selected:
                    date.getMonth() === monthIndex &&
                    date.getFullYear() === year,
                  checked:
                    date.getMonth() === monthIndex &&
                    date.getFullYear() === year,
                }}
                onPress={() => onSelect(new Date(year, monthIndex, 1))}
                style={[
                  styles.pickerMonth,
                  { backgroundColor: palette.surfaceRaised },
                ]}
              >
                <Text
                  adjustsFontSizeToFit
                  numberOfLines={1}
                  style={[styles.pickerMonthText, { color: palette.text }]}
                >
                  {new Date(year, monthIndex, 1).toLocaleString(
                    useBurmese ? "my-MM" : "en-US",
                    { month: "short" },
                  )}
                </Text>
              </PressedButton>
            ))}
          </View>
        </View>
      </View>
    </Modal>
  );
}
