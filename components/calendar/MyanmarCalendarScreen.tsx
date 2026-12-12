import AsyncStorage from "@react-native-async-storage/async-storage";
import CalendarHeritageHeader from "@/components/calendar/CalendarHeritageHeader";
import CalendarSettingsModal from "@/components/calendar/CalendarSettingsModal";
import HolidaysView from "@/components/calendar/HolidaysView";
import CustomScrollView from "@/components/CustomScrollView";
import { ThemedView } from "@/components/ThemedView";
import { getCalendarPalette } from "@/theme/calendarTheme";
import {
  fromDateKey,
  gregorianToMyanmar,
  toDateKey,
} from "@/utils/myanmarCalendar";
import { getHolidaysForDate } from "@/utils/myanmarHolidays";
import { useTheme } from "@/theme/ThemeContext";
import CommonButton from "@/components/CommonButton";
import { Ionicons } from "@expo/vector-icons";
import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  Alert,
  Text,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from "react-native";
import { MonthView } from "./CalendarMonthView";
import { YearView } from "./CalendarYearView";
import { TodayView } from "./CalendarTodayView";
import { ConverterView } from "./CalendarConverterView";
import { EventsView } from "./CalendarEventsView";
import { type CalendarTab, type PersonalEvent, styles } from "./calendarShared";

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
          style={[styles.todayFabArea, { bottom: insets.bottom + 4 }]}
        >
          <CommonButton
            iconName="today-outline"
            text={t("calendar.today")}
            accessibilityLabel={t("calendar.today")}
            onPress={() => {
              const today = new Date();
              setDisplayDate(
                new Date(today.getFullYear(), today.getMonth(), 1),
              );
              setSelectedKey(toDateKey(today));
            }}
            variant="primary"
            size="medium"
            bold
            iconColor={palette.selectedText}
            textColor={palette.selectedText}
            style={{
              flexDirection: "row",
              backgroundColor: palette.primary,
              borderRadius: 24,
            }}
          />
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
