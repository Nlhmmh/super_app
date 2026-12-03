import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  CalendarOptionPicker,
  GregorianDatePicker,
} from "@/components/calendar/CalendarPickerControls";
import CalendarHeritageHeader from "@/components/calendar/CalendarHeritageHeader";
import CalendarMoonPhaseIcon from "@/components/calendar/CalendarMoonPhaseIcon";
import CalendarSettingsModal from "@/components/calendar/CalendarSettingsModal";
import HolidaysView from "@/components/calendar/HolidaysView";
import HolidayCard from "@/components/calendar/HolidayCard";
import CustomButton from "@/components/CustomButton";
import CustomScrollView from "@/components/CustomScrollView";
import { TextType, ThemedText } from "@/components/ThemedText";
import { ThemedView } from "@/components/ThemedView";
import { getCalendarPalette } from "@/theme/calendarTheme";
import {
  fromDateKey,
  getMonthGrid,
  gregorianToMyanmar,
  formatMyanmarEraAndMoon,
  MYANMAR_MONTH_NAMES,
  moonIcon,
  myanmarToGregorian,
  toBurmeseNumerals,
  toDateKey,
  type MoonPhase,
} from "@/utils/myanmarCalendar";
import {
  getHolidaysForDate,
  getUpcomingHolidays,
  type MyanmarHoliday,
} from "@/utils/myanmarHolidays";
import { getMyanmarAstrology } from "@/utils/myanmarAstrology";
import { useTheme } from "@/theme/ThemeContext";
import PressedButton from "@/components/PressedButton";
import { Ionicons } from "@expo/vector-icons";
import * as Notifications from "expo-notifications";
import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  ActivityIndicator,
  Alert,
  Modal,
  PanResponder,
  Pressable,
  Share,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from "react-native";

type CalendarTab =
  "month" | "year" | "today" | "convert" | "events" | "holidays";
type PersonalEvent = {
  id: string;
  title: string;
  date: string;
  calendar: "gregorian" | "myanmar";
  recurring: boolean;
  reminder: boolean;
};

function isPersonalEvent(value: unknown): value is PersonalEvent {
  if (typeof value !== "object" || value === null) return false;
  const event = value as Record<string, unknown>;
  return (
    typeof event.id === "string" &&
    typeof event.title === "string" &&
    typeof event.date === "string" &&
    Boolean(fromDateKey(event.date)) &&
    (event.calendar === "gregorian" || event.calendar === "myanmar") &&
    typeof event.recurring === "boolean" &&
    typeof event.reminder === "boolean"
  );
}

const EVENT_KEY = "myanmar_calendar_events";
const ASTROLOGY_KEY = "myanmar_calendar_astrology";
const FIRST_DAY_KEY = "myanmar_calendar_first_day";
const COMPACT_GRID_KEY = "myanmar_calendar_compact_grid";
const SEASONAL_ART_KEY = "myanmar_calendar_seasonal_art";
const MOON_PHASES_KEY = "myanmar_calendar_moon_phases";
const OBSERVANCES_KEY = "myanmar_calendar_observances";

const MONTH_LABEL_KEYS: Record<string, string> = {
  "First Waso": "month-first-waso",
  Tagu: "month-tagu",
  Kason: "month-kason",
  Nayon: "month-nayon",
  Waso: "month-waso",
  "Second Waso": "month-second-waso",
  Wagaung: "month-wagaung",
  Tawthalin: "month-tawthalin",
  Thadingyut: "month-thadingyut",
  Tazaungmon: "month-tazaungmon",
  Nadaw: "month-nadaw",
  Pyatho: "month-pyatho",
  Tabodwe: "month-tabodwe",
  Tabaung: "month-tabaung",
  "Late Tagu": "month-late-tagu",
  "Late Kason": "month-late-kason",
};

export default function MyanmarCalendarScreen() {
  const { t, i18n } = useTranslation();
  const { scheme } = useTheme();
  const palette = getCalendarPalette(scheme);
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const [tab, setTab] = useState<CalendarTab>("month");
  const [displayDate, setDisplayDate] = useState(() => new Date());
  const [selectedKey, setSelectedKey] = useState(() => toDateKey(new Date()));
  const [firstDay, setFirstDay] = useState(1);
  const [astrologyEnabled, setAstrologyEnabled] = useState(false);
  const [compactGrid, setCompactGrid] = useState(false);
  const [showSeasonalArt, setShowSeasonalArt] = useState(true);
  const [showMoonPhases, setShowMoonPhases] = useState(true);
  const [showObservances, setShowObservances] = useState(true);
  const [settingsVisible, setSettingsVisible] = useState(false);
  const [events, setEvents] = useState<PersonalEvent[]>([]);
  const preferenceEdits = useRef(new Set<string>());

  useEffect(() => {
    let active = true;
    void Promise.all([
      AsyncStorage.getItem(FIRST_DAY_KEY),
      AsyncStorage.getItem(ASTROLOGY_KEY),
      AsyncStorage.getItem(EVENT_KEY),
      AsyncStorage.getItem(COMPACT_GRID_KEY),
      AsyncStorage.getItem(SEASONAL_ART_KEY),
      AsyncStorage.getItem(MOON_PHASES_KEY),
      AsyncStorage.getItem(OBSERVANCES_KEY),
    ])
      .then(
        ([
          storedFirstDay,
          storedAstrology,
          storedEvents,
          storedCompactGrid,
          storedSeasonalArt,
          storedMoonPhases,
          storedObservances,
        ]) => {
          if (!active) return;
          if (!preferenceEdits.current.has(FIRST_DAY_KEY)) {
            setFirstDay(storedFirstDay === "0" ? 0 : 1);
          }
          if (!preferenceEdits.current.has(ASTROLOGY_KEY)) {
            setAstrologyEnabled(storedAstrology === "true");
          }
          if (!preferenceEdits.current.has(COMPACT_GRID_KEY)) {
            setCompactGrid(storedCompactGrid === "true");
          }
          if (!preferenceEdits.current.has(SEASONAL_ART_KEY)) {
            setShowSeasonalArt(storedSeasonalArt !== "false");
          }
          if (!preferenceEdits.current.has(MOON_PHASES_KEY)) {
            setShowMoonPhases(storedMoonPhases !== "false");
          }
          if (!preferenceEdits.current.has(OBSERVANCES_KEY)) {
            setShowObservances(storedObservances !== "false");
          }
          if (storedEvents) {
            try {
              const parsed: unknown = JSON.parse(storedEvents);
              if (Array.isArray(parsed)) {
                const validEvents = parsed.filter(isPersonalEvent);
                if (validEvents.length !== parsed.length) {
                  console.warn("Ignoring malformed Myanmar calendar events");
                }
                setEvents(validEvents);
              } else {
                console.warn("Ignoring malformed Myanmar calendar event data");
              }
            } catch (error) {
              console.error("Failed to parse Myanmar calendar events", error);
            }
          }
        },
      )
      .catch((error: unknown) => {
        console.error("Failed to load Myanmar calendar preferences", error);
      });
    return () => {
      active = false;
    };
  }, []);

  const savePreference = async (key: string, value: string) => {
    preferenceEdits.current.add(key);
    try {
      await AsyncStorage.setItem(key, value);
    } catch (error) {
      console.error("Failed to save Myanmar calendar preference", error);
      Alert.alert(t("calendar.error"), t("calendar.preference-save-error"));
    }
  };

  const updateAstrology = (enabled: boolean) => {
    setAstrologyEnabled(enabled);
    void savePreference(ASTROLOGY_KEY, String(enabled));
  };

  const updateFirstDay = (day: number) => {
    setFirstDay(day);
    void savePreference(FIRST_DAY_KEY, String(day));
  };

  const updateBooleanPreference = (
    key: string,
    setter: (value: boolean) => void,
    value: boolean,
  ) => {
    setter(value);
    void savePreference(key, String(value));
  };

  const saveEvents = async (next: PersonalEvent[]) => {
    setEvents(next);
    try {
      await AsyncStorage.setItem(EVENT_KEY, JSON.stringify(next));
    } catch (error) {
      console.error("Failed to save Myanmar calendar events", error);
      Alert.alert(t("calendar.error"), t("calendar.event-save-error"));
    }
  };

  const selectedDate = useMemo(
    () => fromDateKey(selectedKey) ?? new Date(),
    [selectedKey],
  );
  const mm = useMemo(() => gregorianToMyanmar(selectedDate), [selectedDate]);
  const holidays = useMemo(
    () => getHolidaysForDate(selectedDate),
    [selectedDate],
  );
  const useBurmese = (i18n.language ?? "").toLowerCase().startsWith("my");

  const tabs: [CalendarTab, string, keyof typeof Ionicons.glyphMap][] = [
    ["month", t("calendar.month"), "calendar-outline"],
    ["year", t("calendar.year"), "grid-outline"],
    ["today", t("calendar.today"), "today-outline"],
    ["convert", t("calendar.converter"), "swap-horizontal-outline"],
    ["events", t("calendar.events"), "notifications-outline"],
    ["holidays", t("calendar.holidays"), "gift-outline"],
  ];

  return (
    <ThemedView style={{ flex: 1, backgroundColor: palette.background }}>
      <CalendarHeritageHeader
        useBurmese={useBurmese}
        showSeasonalArt={showSeasonalArt}
        onSettingsPress={() => setSettingsVisible(true)}
      />
      <CustomScrollView
        contentContainerStyle={[
          styles.content,
          tab === "month" && styles.contentWithTodayFab,
        ]}
        showsHorizontalScrollIndicator={false}
      >
        <View style={styles.tabRow}>
          {tabs.map(([key, label, icon]) => (
            <TouchableOpacity
              key={key}
              onPress={() => setTab(key)}
              accessibilityRole="button"
              accessibilityState={{ selected: tab === key }}
              accessibilityLabel={label}
              style={[
                styles.tab,
                {
                  flexBasis: width < 520 ? "48%" : "31%",
                  backgroundColor:
                    tab === key ? palette.primary : palette.surface,
                  borderColor: tab === key ? palette.primary : palette.border,
                },
              ]}
            >
              <Ionicons
                name={icon}
                size={16}
                color={tab === key ? palette.selectedText : palette.primary}
              />
              <Text
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.75}
                style={[
                  styles.tabLabel,
                  { color: tab === key ? palette.selectedText : palette.text },
                ]}
              >
                {label}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        {tab === "month" && (
          <MonthView
            displayDate={displayDate}
            setDisplayDate={setDisplayDate}
            selectedKey={selectedKey}
            setSelectedKey={setSelectedKey}
            firstDay={firstDay}
            compactGrid={compactGrid}
            showMoonPhases={showMoonPhases}
            showObservances={showObservances}
            events={events}
            useBurmese={useBurmese}
            mm={mm}
            holidays={holidays}
            astrologyEnabled={astrologyEnabled}
            showSeasonalArt={showSeasonalArt}
          />
        )}
        {tab === "year" && (
          <YearView
            displayDate={displayDate}
            setDisplayDate={setDisplayDate}
            setSelectedKey={setSelectedKey}
            setTab={setTab}
            useBurmese={useBurmese}
          />
        )}
        {tab === "today" && (
          <TodayView
            astrologyEnabled={astrologyEnabled}
            updateAstrology={updateAstrology}
            showMoonPhases={showMoonPhases}
          />
        )}
        {tab === "convert" && <ConverterView useBurmese={useBurmese} />}
        {tab === "events" && (
          <EventsView
            events={events}
            saveEvents={saveEvents}
            selectedKey={selectedKey}
          />
        )}
        {tab === "holidays" && <HolidaysView />}
      </CustomScrollView>
      {tab === "month" && (
        <View
          pointerEvents="box-none"
          style={[styles.todayFabArea, { bottom: insets.bottom + 16 }]}
        >
          <PressedButton
            accessibilityRole="button"
            accessibilityLabel={t("calendar.today")}
            onPress={() => {
              const today = new Date();
              setDisplayDate(
                new Date(today.getFullYear(), today.getMonth(), 1),
              );
              setSelectedKey(toDateKey(today));
            }}
            style={[styles.todayFab, { backgroundColor: palette.primary }]}
          >
            <Ionicons name="today-outline" size={18} color={palette.gold} />
            <Text
              style={[styles.todayFabText, { color: palette.selectedText }]}
            >
              {t("calendar.today")}
            </Text>
          </PressedButton>
        </View>
      )}
      <CalendarSettingsModal
        visible={settingsVisible}
        onClose={() => setSettingsVisible(false)}
        firstDay={firstDay}
        onFirstDayChange={updateFirstDay}
        astrologyEnabled={astrologyEnabled}
        onAstrologyChange={updateAstrology}
        compactGrid={compactGrid}
        onCompactGridChange={(value) =>
          updateBooleanPreference(COMPACT_GRID_KEY, setCompactGrid, value)
        }
        showSeasonalArt={showSeasonalArt}
        onSeasonalArtChange={(value) =>
          updateBooleanPreference(SEASONAL_ART_KEY, setShowSeasonalArt, value)
        }
        showMoonPhases={showMoonPhases}
        onMoonPhasesChange={(value) =>
          updateBooleanPreference(MOON_PHASES_KEY, setShowMoonPhases, value)
        }
        showObservances={showObservances}
        onObservancesChange={(value) =>
          updateBooleanPreference(OBSERVANCES_KEY, setShowObservances, value)
        }
      />
    </ThemedView>
  );
}

function MonthView({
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
        <PressedButton
          accessibilityRole="button"
          accessibilityLabel={t("calendar.previous-month")}
          onPress={() => moveMonth(-1)}
          style={[styles.iconButton, { backgroundColor: palette.surface }]}
        >
          <Ionicons name="chevron-back" size={22} color={palette.primary} />
        </PressedButton>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t("calendar.choose-month")}
          onPress={() => setMonthPickerVisible(true)}
          style={styles.monthTitleButton}
        >
          <Text
            numberOfLines={1}
            style={[styles.monthTitle, { color: palette.text }]}
          >
            {monthName} {useBurmese ? toBurmeseNumerals(year) : year}
          </Text>
          <Ionicons name="chevron-down" size={16} color={palette.primary} />
        </Pressable>
        <PressedButton
          accessibilityRole="button"
          accessibilityLabel={t("calendar.next-month")}
          onPress={() => moveMonth(1)}
          style={[styles.iconButton, { backgroundColor: palette.surface }]}
        >
          <Ionicons name="chevron-forward" size={22} color={palette.primary} />
        </PressedButton>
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
            <PressedButton
              accessibilityRole="button"
              accessibilityLabel={t("calendar.previous-year")}
              onPress={() => setYear((value) => value - 1)}
              style={[
                styles.iconButton,
                { backgroundColor: palette.surfaceRaised },
              ]}
            >
              <Ionicons name="chevron-back" size={20} color={palette.primary} />
            </PressedButton>
            <Text style={[styles.pickerYear, { color: palette.text }]}>
              {useBurmese ? toBurmeseNumerals(year) : year}
            </Text>
            <PressedButton
              accessibilityRole="button"
              accessibilityLabel={t("calendar.next-year")}
              onPress={() => setYear((value) => value + 1)}
              style={[
                styles.iconButton,
                { backgroundColor: palette.surfaceRaised },
              ]}
            >
              <Ionicons
                name="chevron-forward"
                size={20}
                color={palette.primary}
              />
            </PressedButton>
          </View>
          <View style={styles.pickerMonthGrid}>
            {Array.from({ length: 12 }, (_, monthIndex) => (
              <PressedButton
                key={monthIndex}
                accessibilityRole="button"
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

function YearView({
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
        <PressedButton
          accessibilityRole="button"
          accessibilityLabel={t("calendar.previous-year")}
          onPress={() =>
            setDisplayDate(new Date(year - 1, displayDate.getMonth(), 1))
          }
          style={[styles.iconButton, { backgroundColor: palette.surface }]}
        >
          <Ionicons name="chevron-back" size={22} color={palette.primary} />
        </PressedButton>
        <Text style={[styles.monthTitle, { color: palette.text }]}>
          {useBurmese ? toBurmeseNumerals(year) : year}
        </Text>
        <PressedButton
          accessibilityRole="button"
          accessibilityLabel={t("calendar.next-year")}
          onPress={() =>
            setDisplayDate(new Date(year + 1, displayDate.getMonth(), 1))
          }
          style={[styles.iconButton, { backgroundColor: palette.surface }]}
        >
          <Ionicons name="chevron-forward" size={22} color={palette.primary} />
        </PressedButton>
      </View>
      <ThemedView style={styles.yearGrid}>
        {Array.from({ length: 12 }, (_, month) => {
          const date = new Date(year, month, 1);
          const my = gregorianToMyanmar(date);
          return (
            <PressedButton
              key={month}
              accessibilityRole="button"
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

function TodayView({
  astrologyEnabled,
  updateAstrology,
  showMoonPhases,
}: {
  astrologyEnabled: boolean;
  updateAstrology: (enabled: boolean) => void;
  showMoonPhases: boolean;
}) {
  const { t, i18n } = useTranslation();
  const { scheme } = useTheme();
  const palette = getCalendarPalette(scheme);
  const [now] = useState(() => new Date());
  const [upcoming, setUpcoming] = useState<MyanmarHoliday[] | null>(null);
  const mm = useMemo(() => gregorianToMyanmar(now), [now]);
  const holidays = useMemo(() => getHolidaysForDate(now), [now]);
  const useBurmese = (i18n.language ?? "").toLowerCase().startsWith("my");

  useEffect(() => {
    let cancelled = false;
    setUpcoming(null);
    void getUpcomingHolidays(now, 5, () => cancelled).then((result) => {
      if (!cancelled) setUpcoming(result);
    });
    return () => {
      cancelled = true;
    };
  }, [now]);

  return (
    <ThemedView style={{ gap: 12, backgroundColor: "transparent" }}>
      <ThemedView
        style={[
          styles.detailCard,
          { backgroundColor: palette.surface, borderColor: palette.border },
        ]}
      >
        <View style={styles.todayDateHeading}>
          {showMoonPhases && (
            <CalendarMoonPhaseIcon
              phase={mm.moonPhase}
              size={28}
              color={palette.gold}
              backgroundColor={palette.surface}
            />
          )}
          <ThemedText type={TextType.XL} bold>
            {useBurmese ? mm.weekdayMy : mm.weekdayEn}
          </ThemedText>
        </View>
        <ThemedText type={TextType.L}>
          {useBurmese ? mm.monthMy : mm.monthEn}
          {showMoonPhases ? ` · ${moonIcon(mm.moonPhase)}` : " ·"}{" "}
          {useBurmese ? toBurmeseNumerals(mm.fortnightDay) : mm.fortnightDay}
        </ThemedText>
        <ThemedText>
          {useBurmese ? mm.eraYearMy : `${mm.eraYear} Myanmar Era`}
        </ThemedText>
        {mm.sabbath && (
          <ThemedText>
            {mm.sabbath === "sabbath"
              ? t("calendar.sabbath")
              : t("calendar.sabbath-eve")}
          </ThemedText>
        )}
      </ThemedView>
      <CustomButton
        title={
          astrologyEnabled
            ? t("calendar.astrology-on")
            : t("calendar.astrology-off")
        }
        variant="secondary"
        textType={TextType.SM}
        onPress={() => updateAstrology(!astrologyEnabled)}
      />
      {astrologyEnabled && <AstrologyCard date={mm} />}

      <ThemedText type={TextType.L}>{t("calendar.today-holidays")}</ThemedText>
      {holidays.length ? (
        holidays.map((holiday) => (
          <HolidayCard
            key={`${holiday.date}-${holiday.nameEn}`}
            holiday={holiday}
            useBurmese={useBurmese}
          />
        ))
      ) : (
        <ThemedText>{t("calendar.no-special-day")}</ThemedText>
      )}

      <ThemedText type={TextType.L}>{t("calendar.upcoming")}</ThemedText>
      {upcoming === null ? (
        <ActivityIndicator size="small" color={palette.primary} />
      ) : (
        upcoming.map((holiday) => (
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

function AstrologyCard({
  date,
}: {
  date: ReturnType<typeof gregorianToMyanmar>;
}) {
  const { i18n } = useTranslation();
  const { scheme } = useTheme();
  const palette = getCalendarPalette(scheme);
  const astrology = getMyanmarAstrology(date);
  const useBurmese = (i18n.language ?? "").toLowerCase().startsWith("my");
  return (
    <ThemedView
      style={[
        styles.detailCard,
        { backgroundColor: palette.surfaceRaised, borderColor: palette.border },
      ]}
    >
      <ThemedText type={TextType.L} bold>
        {useBurmese ? "ရိုးရာဗေဒင်" : "Traditional astrology"}
      </ThemedText>
      <ThemedText>
        {useBurmese ? "ရက်ရာဇာ" : "Yatyaza"}: {astrology.yatyaza}
      </ThemedText>
      <ThemedText>
        {useBurmese ? "ပြဿဒါး" : "Pyathada"}: {astrology.pyathada}
      </ThemedText>
      <ThemedText>
        {useBurmese ? "နဂါးလှည့်" : "Nagahle"}: {astrology.nagahle}
      </ThemedText>
      <ThemedText>
        {useBurmese ? "နက္ခတ်" : "Nakhat"}: {astrology.nakhat}
      </ThemedText>
      <ThemedText type={TextType.XSM}>
        {useBurmese
          ? "ယင်းအချက်များသည် ဗေဒင်ယုံကြည်ချက်သာဖြစ်ပြီး သိပ္ပံနည်းဆိုင်ရာခန့်မှန်းချက် မဟုတ်ပါ။"
          : "These are traditional cultural beliefs, not scientifically proven predictions."}
      </ThemedText>
    </ThemedView>
  );
}

function ConverterView({ useBurmese }: { useBurmese: boolean }) {
  const { t } = useTranslation();
  const { scheme } = useTheme();
  const palette = getCalendarPalette(scheme);
  const [gregorianDate, setGregorianDate] = useState(() => new Date());
  const [convertedGregorianKey, setConvertedGregorianKey] = useState<
    string | null
  >(() => toDateKey(new Date()));
  const gregorianResult = useMemo(() => {
    // Fast Refresh can retain the old result object in this state slot.
    const convertedKey =
      typeof convertedGregorianKey === "string"
        ? convertedGregorianKey
        : convertedGregorianKey === null
          ? null
          : toDateKey(gregorianDate);
    if (convertedKey !== toDateKey(gregorianDate)) return null;
    return gregorianToMyanmar(gregorianDate);
  }, [gregorianDate, convertedGregorianKey]);
  const [year, setYear] = useState(() =>
    String(gregorianToMyanmar(new Date()).eraYear),
  );
  const [month, setMonth] = useState(
    () => gregorianToMyanmar(new Date()).monthEn,
  );
  const [moonPhase, setMoonPhase] = useState<MoonPhase>(
    () => gregorianToMyanmar(new Date()).moonPhase,
  );
  const [day, setDay] = useState(() =>
    String(gregorianToMyanmar(new Date()).fortnightDay),
  );
  const [myanmarResult, setMyanmarResult] = useState<Date | null>(null);
  const [error, setError] = useState("");

  const monthOptions = MYANMAR_MONTH_NAMES.map((value) => ({
    value,
    label: t(`calendar.${MONTH_LABEL_KEYS[value]}`),
  }));
  const phaseOptions = [
    { value: "waxing", label: t("calendar.phase-waxing") },
    { value: "full", label: t("calendar.phase-full") },
    { value: "waning", label: t("calendar.phase-waning") },
    { value: "new", label: t("calendar.phase-new") },
  ] as const;

  const convertGregorian = () => {
    setError("");
    setConvertedGregorianKey(toDateKey(gregorianDate));
  };

  const convertMyanmar = () => {
    const converted = myanmarToGregorian({
      year: Number(year),
      month,
      moonPhase,
      day: Number(day),
    });
    if (!converted) {
      setError(t("calendar.invalid-date"));
      setMyanmarResult(null);
      return;
    }
    setError("");
    setMyanmarResult(converted);
  };

  const shareText = gregorianResult
    ? `${toDateKey(gregorianDate)} = ${useBurmese ? gregorianResult.monthMy : gregorianResult.monthEn} ${useBurmese ? toBurmeseNumerals(gregorianResult.fortnightDay) : gregorianResult.fortnightDay}, ${useBurmese ? `${toBurmeseNumerals(gregorianResult.eraYear)} မြန်မာသက္ကရာဇ်` : `${gregorianResult.eraYear} ME`} · ${useBurmese ? gregorianResult.moonPhaseMy : gregorianResult.moonPhase}`
    : "";

  return (
    <ThemedView style={{ gap: 12, backgroundColor: "transparent" }}>
      <ThemedView
        style={[
          styles.detailCard,
          { backgroundColor: palette.surface, borderColor: palette.border },
        ]}
      >
        <ThemedText type={TextType.L}>
          {t("calendar.gregorian-to-myanmar")}
        </ThemedText>
        <GregorianDatePicker
          date={gregorianDate}
          onChange={(date) => {
            setGregorianDate(date);
            setConvertedGregorianKey(null);
            setError("");
          }}
          useBurmese={useBurmese}
        />
        <CustomButton
          title={t("calendar.convert")}
          onPress={convertGregorian}
          variant="primary"
          large
        />
        {gregorianResult && (
          <ThemedView style={{ backgroundColor: "transparent", gap: 4 }}>
            <ThemedText type={TextType.L}>
              {useBurmese ? gregorianResult.monthMy : gregorianResult.monthEn}
            </ThemedText>
            <ThemedText>
              {formatMyanmarEraAndMoon(gregorianResult, useBurmese)}
            </ThemedText>
            <PressedButton
              accessibilityRole="button"
              accessibilityLabel={t("calendar.share")}
              onPress={() => Share.share({ message: shareText })}
              style={[
                styles.smallAction,
                { backgroundColor: palette.surfaceRaised },
              ]}
            >
              <Text style={{ color: palette.text }}>{t("calendar.share")}</Text>
            </PressedButton>
          </ThemedView>
        )}
      </ThemedView>

      <ThemedView
        style={[
          styles.detailCard,
          { backgroundColor: palette.surface, borderColor: palette.border },
        ]}
      >
        <ThemedText type={TextType.L}>
          {t("calendar.myanmar-to-gregorian")}
        </ThemedText>
        <View style={styles.fieldRow}>
          <ThemedText style={styles.flexInput}>
            {t("calendar.myanmar-year")}
          </ThemedText>
          <ThemedText style={styles.flexInput}>
            {t("calendar.fortnight-day")}
          </ThemedText>
        </View>
        <View style={styles.fieldRow}>
          <TextInput
            value={year}
            accessibilityLabel={t("calendar.myanmar-year")}
            onChangeText={(value) => {
              setYear(value);
              setMyanmarResult(null);
              setError("");
            }}
            keyboardType="number-pad"
            placeholder={t("calendar.myanmar-year")}
            placeholderTextColor="#888"
            style={[styles.input, styles.flexInput]}
          />
          <TextInput
            value={day}
            accessibilityLabel={t("calendar.fortnight-day")}
            onChangeText={(value) => {
              setDay(value);
              setMyanmarResult(null);
              setError("");
            }}
            keyboardType="number-pad"
            placeholder={t("calendar.fortnight-day")}
            placeholderTextColor="#888"
            style={[styles.input, styles.flexInput]}
          />
        </View>
        <CalendarOptionPicker
          title={t("calendar.select-month")}
          value={month}
          options={monthOptions}
          onChange={(value) => {
            setMonth(value);
            setMyanmarResult(null);
            setError("");
          }}
        />
        <CalendarOptionPicker
          title={t("calendar.select-moon-phase")}
          value={moonPhase}
          options={phaseOptions}
          onChange={(value) => {
            setMoonPhase(value);
            setMyanmarResult(null);
            setError("");
          }}
        />
        <CustomButton
          title={t("calendar.convert")}
          onPress={convertMyanmar}
          variant="primary"
          large
        />
        {myanmarResult && (
          <ThemedText type={TextType.L}>{toDateKey(myanmarResult)}</ThemedText>
        )}
      </ThemedView>
      {!!error && <ThemedText type={TextType.ERROR}>{error}</ThemedText>}
    </ThemedView>
  );
}

function EventsView({
  events,
  saveEvents,
  selectedKey,
}: {
  events: PersonalEvent[];
  saveEvents: (events: PersonalEvent[]) => Promise<void>;
  selectedKey: string;
}) {
  const { t } = useTranslation();
  const { scheme } = useTheme();
  const palette = getCalendarPalette(scheme);
  const [title, setTitle] = useState("");
  const [date, setDate] = useState(selectedKey);
  const [reminder, setReminder] = useState(false);

  const addEvent = async () => {
    if (!title.trim() || !fromDateKey(date)) {
      Alert.alert(t("calendar.error"), t("calendar.invalid-date"));
      return;
    }
    const event: PersonalEvent = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
      title: title.trim(),
      date,
      calendar: "gregorian",
      recurring: false,
      reminder,
    };
    await saveEvents([event, ...events]);
    if (reminder) {
      const permission = await Notifications.requestPermissionsAsync();
      if (permission.granted) {
        const triggerDate = fromDateKey(date);
        if (triggerDate) {
          triggerDate.setHours(9, 0, 0, 0);
          if (triggerDate.getTime() > Date.now()) {
            await Notifications.scheduleNotificationAsync({
              content: {
                title: event.title,
                body: t("calendar.event-reminder"),
              },
              trigger: {
                type: Notifications.SchedulableTriggerInputTypes.DATE,
                date: triggerDate,
              },
            });
          }
        }
      }
    }
    setTitle("");
  };

  const deleteEvent = async (event: PersonalEvent) => {
    await saveEvents(events.filter((item) => item.id !== event.id));
  };

  return (
    <ThemedView style={{ gap: 12, backgroundColor: "transparent" }}>
      <ThemedView
        style={[
          styles.detailCard,
          { backgroundColor: palette.surface, borderColor: palette.border },
        ]}
      >
        <ThemedText type={TextType.L}>{t("calendar.create-event")}</ThemedText>
        <TextInput
          value={title}
          onChangeText={setTitle}
          accessibilityLabel={t("calendar.event-title")}
          placeholder={t("calendar.event-title")}
          placeholderTextColor={palette.muted}
          style={[
            styles.input,
            {
              color: palette.text,
              backgroundColor: palette.surfaceRaised,
              borderColor: palette.border,
            },
          ]}
        />
        <TextInput
          value={date}
          onChangeText={setDate}
          accessibilityLabel={t("calendar.choose-gregorian-date")}
          placeholder="YYYY-MM-DD"
          placeholderTextColor={palette.muted}
          style={[
            styles.input,
            {
              color: palette.text,
              backgroundColor: palette.surfaceRaised,
              borderColor: palette.border,
            },
          ]}
        />
        <PressedButton
          accessibilityRole="button"
          accessibilityLabel={
            reminder ? t("calendar.reminder-on") : t("calendar.reminder-off")
          }
          onPress={() => setReminder((value) => !value)}
          style={[
            styles.smallAction,
            {
              backgroundColor: reminder
                ? palette.goldSoft
                : palette.surfaceRaised,
            },
          ]}
        >
          <Text style={{ color: palette.text }}>
            {reminder ? t("calendar.reminder-on") : t("calendar.reminder-off")}
          </Text>
        </PressedButton>
        <CustomButton
          title={t("calendar.save-event")}
          onPress={addEvent}
          variant="primary"
          large
        />
      </ThemedView>

      {events.length === 0 ? (
        <ThemedText>{t("calendar.no-events")}</ThemedText>
      ) : (
        events.map((event) => (
          <ThemedView
            key={event.id}
            style={[
              styles.detailCard,
              {
                backgroundColor: palette.surface,
                borderColor: palette.border,
              },
            ]}
          >
            <ThemedText type={TextType.L} bold>
              {event.title}
            </ThemedText>
            <ThemedText>{event.date}</ThemedText>
            <PressedButton
              accessibilityRole="button"
              accessibilityLabel={`${t("calendar.delete")}: ${event.title}`}
              onPress={() => void deleteEvent(event)}
              style={[
                styles.smallAction,
                { backgroundColor: palette.surfaceRaised },
              ]}
            >
              <Text style={{ color: palette.primary }}>
                {t("calendar.delete")}
              </Text>
            </PressedButton>
          </ThemedView>
        ))
      )}
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  content: {
    paddingHorizontal: 12,
    paddingTop: 12,
    gap: 12,
    paddingBottom: 28,
  },
  contentWithTodayFab: {
    paddingBottom: 100,
  },
  tabRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 7,
  },
  tab: {
    flexBasis: "31%",
    flexGrow: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    minHeight: 48,
    borderRadius: 15,
    borderWidth: 1,
    paddingHorizontal: 7,
    paddingVertical: 8,
  },
  tabLabel: {
    flexShrink: 1,
    fontSize: 12,
    fontWeight: "600",
  },
  monthView: {
    gap: 12,
  },
  monthHeader: {
    minHeight: 48,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  monthTitleButton: {
    flex: 1,
    minHeight: 44,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 5,
  },
  monthTitle: {
    flexShrink: 1,
    fontSize: 20,
    fontWeight: "700",
  },
  iconButton: {
    width: 44,
    height: 44,
    flexShrink: 0,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
  },
  todayFab: {
    minHeight: 48,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    borderRadius: 24,
    paddingHorizontal: 16,
  },
  todayFabArea: {
    position: "absolute",
    right: 16,
    alignItems: "flex-end",
    justifyContent: "center",
  },
  todayFabText: {
    fontSize: 14,
    fontWeight: "700",
  },
  monthInfoCard: {
    minHeight: 78,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    borderRadius: 18,
    borderWidth: 1,
    padding: 12,
  },
  seasonalMark: {
    width: 46,
    height: 46,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 16,
    gap: 1,
  },
  monthInfoText: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  infoLabel: {
    fontSize: 10,
    fontWeight: "700",
    letterSpacing: 0.6,
  },
  infoValue: {
    fontSize: 14,
    fontWeight: "700",
  },
  infoCaption: {
    fontSize: 10,
  },
  infoDivider: {
    width: StyleSheet.hairlineWidth,
    height: 46,
  },
  calendarPanel: {
    borderRadius: 18,
    borderWidth: 1,
    padding: 7,
    overflow: "hidden",
  },
  smallAction: {
    minHeight: 44,
    alignItems: "center",
    justifyContent: "center",
    alignSelf: "flex-start",
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  weekRow: {
    flexDirection: "row",
    alignItems: "center",
    minHeight: 36,
    borderRadius: 10,
    marginBottom: 4,
  },
  weekLabel: {
    flex: 1,
    textAlign: "center",
    fontSize: 11,
    fontWeight: "700",
    paddingHorizontal: 1,
  },
  gridRow: {
    flexDirection: "row",
    alignItems: "stretch",
  },
  dayCell: {
    flex: 1,
    minWidth: 0,
    minHeight: 62,
    alignItems: "center",
    justifyContent: "flex-start",
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 9,
    margin: 1,
    paddingHorizontal: 1,
    paddingTop: 3,
    paddingBottom: 2,
  },
  dayNumber: {
    fontSize: 15,
    lineHeight: 19,
    fontWeight: "700",
  },
  dayMonth: {
    width: "100%",
    minHeight: 12,
    textAlign: "center",
    fontSize: 8,
    lineHeight: 11,
  },
  lunarMeta: {
    minHeight: 13,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 2,
  },
  lunarDay: {
    fontSize: 8,
    lineHeight: 11,
  },
  indicatorSpacer: {
    minHeight: 13,
  },
  dayIndicators: {
    minHeight: 6,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 3,
    marginTop: 1,
  },
  indicatorDot: {
    width: 5,
    height: 5,
    borderRadius: 3,
  },
  todayCell: {
    borderWidth: 1.5,
  },
  swipeHint: {
    paddingTop: 7,
    textAlign: "center",
    fontSize: 10,
  },
  legendCard: {
    minHeight: 44,
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-around",
    gap: 8,
    borderRadius: 15,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 9,
  },
  legendItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
  },
  legendLabel: {
    fontSize: 10,
  },
  selectedDateCard: {
    gap: 9,
    borderRadius: 18,
    borderWidth: 1,
    padding: 14,
  },
  selectedDateHeader: {
    minHeight: 46,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  selectedDateCopy: {
    flex: 1,
    minWidth: 0,
    gap: 3,
  },
  selectedDateTitle: {
    fontSize: 17,
    fontWeight: "700",
  },
  selectedDateSub: {
    fontSize: 11,
  },
  phaseBadge: {
    minHeight: 40,
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    borderRadius: 14,
    paddingHorizontal: 8,
  },
  phaseText: {
    fontSize: 10,
    fontWeight: "600",
  },
  dateDivider: {
    height: StyleSheet.hairlineWidth,
  },
  eraLine: {
    minHeight: 24,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  eraLineText: {
    flex: 1,
    fontSize: 13,
  },
  expandedDetails: {
    gap: 8,
    paddingTop: 4,
  },
  yearTypeText: {
    fontSize: 12,
  },
  todayBadge: {
    alignSelf: "flex-start",
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  todayBadgeText: {
    fontSize: 11,
    fontWeight: "700",
  },
  pickerOverlay: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 20,
    backgroundColor: "rgba(0,0,0,0.5)",
  },
  pickerScrim: {
    position: "absolute",
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
  },
  pickerCard: {
    width: "100%",
    maxWidth: 420,
    borderRadius: 22,
    borderWidth: 1,
    padding: 16,
  },
  pickerYearRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 14,
  },
  pickerYear: {
    fontSize: 21,
    fontWeight: "700",
  },
  pickerMonthGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  pickerMonth: {
    flexBasis: "30%",
    flexGrow: 1,
    minHeight: 48,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 14,
    paddingHorizontal: 7,
  },
  pickerMonthText: {
    fontSize: 13,
    fontWeight: "600",
  },
  todayDateHeading: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  detailCard: {
    borderRadius: 18,
    borderWidth: 1,
    padding: 14,
    gap: 7,
  },
  yearGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  yearCard: {
    flexBasis: "30%",
    flexGrow: 1,
    minHeight: 88,
    borderRadius: 14,
    borderWidth: 1,
    padding: 10,
    justifyContent: "center",
    gap: 4,
  },
  yearCardTitle: {
    fontSize: 14,
    fontWeight: "700",
  },
  yearCardSubtitle: {
    fontSize: 11,
  },
  input: {
    minHeight: 44,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 12,
  },
  fieldRow: {
    flexDirection: "row",
    gap: 8,
  },
  flexInput: {
    flex: 1,
  },
});
