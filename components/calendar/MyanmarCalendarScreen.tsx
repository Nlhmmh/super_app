import AsyncStorage from "@react-native-async-storage/async-storage";
import CalendarHeritageHeader from "@/components/calendar/CalendarHeritageHeader";
import CalendarSettingsModal from "@/components/calendar/CalendarSettingsModal";
import HolidaysView from "@/components/calendar/HolidaysView";
import CustomScrollView from "@/components/CustomScrollView";
import { ThemedView } from "@/components/ThemedView";
import { useInteractionPreferences } from "@/contexts/InteractionPreferencesContext";
import { getCalendarPalette } from "@/theme/calendarTheme";
import { resolveMotionPreferences } from "@/theme/motion";
import { useTheme } from "@/theme/ThemeContext";
import { fromDateKey, toDateKey } from "@/utils/myanmarCalendar";
import {
  type CalendarHighlightPreferences,
  DEFAULT_HIGHLIGHTS,
  parseHighlightPreferences,
} from "@/utils/myanmarCalendarClassification";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Alert, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ConverterView } from "./CalendarConverterView";
import {
  type CalendarDisplay,
  CalendarDisplayContext,
  createNumberFormatter,
  type NumeralPreference,
} from "./CalendarDisplayContext";
import { EventsView } from "./CalendarEventsView";
import { MonthView } from "./CalendarMonthView";
import CalendarNavigation from "./CalendarNavigation";
import { TodayView } from "./CalendarTodayView";
import { YearView } from "./CalendarYearView";
import type { CalendarTab, PersonalEvent } from "./calendarShared";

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
    typeof event.reminder === "boolean" &&
    (event.notificationId === undefined ||
      typeof event.notificationId === "string")
  );
}

const EVENT_KEY = "myanmar_calendar_events";
const ASTROLOGY_KEY = "myanmar_calendar_astrology";
const FIRST_DAY_KEY = "myanmar_calendar_first_day";
const COMPACT_GRID_KEY = "myanmar_calendar_compact_grid";
const SEASONAL_ART_KEY = "myanmar_calendar_seasonal_art";
const MOON_PHASES_KEY = "myanmar_calendar_moon_phases";
/** Legacy single switch; read once to seed per-type highlights. */
const OBSERVANCES_KEY = "myanmar_calendar_observances";
const HIGHLIGHTS_KEY = "myanmar_calendar_highlights_v1";
const NUMERALS_KEY = "myanmar_calendar_numerals";

function parseNumerals(value: string | null): NumeralPreference {
  return value === "western" || value === "myanmar" ? value : "auto";
}

export default function MyanmarCalendarScreen() {
  const { t, i18n } = useTranslation();
  const { scheme } = useTheme();
  const palette = getCalendarPalette(scheme);
  const insets = useSafeAreaInsets();
  const { reducedMotion, motionPreferences } = useInteractionPreferences();
  const transitionMs = resolveMotionPreferences(
    motionPreferences,
    reducedMotion,
  ).transitionDuration;
  const [tab, setTab] = useState<CalendarTab>("month");
  const [displayDate, setDisplayDate] = useState(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });
  const [selectedKey, setSelectedKey] = useState(() => toDateKey(new Date()));
  const [firstDay, setFirstDay] = useState(1);
  const [astrologyEnabled, setAstrologyEnabled] = useState(false);
  const [compactGrid, setCompactGrid] = useState(false);
  const [showSeasonalArt, setShowSeasonalArt] = useState(true);
  const [showMoonPhases, setShowMoonPhases] = useState(true);
  const [highlights, setHighlights] =
    useState<CalendarHighlightPreferences>(DEFAULT_HIGHLIGHTS);
  const [numerals, setNumerals] = useState<NumeralPreference>("auto");
  const [settingsVisible, setSettingsVisible] = useState(false);
  const [events, setEvents] = useState<PersonalEvent[]>([]);
  const [createRequest, setCreateRequest] = useState<string | null>(null);
  // Tabs stay mounted after their first visit so switching back is instant.
  const [visited, setVisited] = useState<ReadonlySet<CalendarTab>>(
    () => new Set(["month"]),
  );
  const changeTab = useCallback((next: CalendarTab) => {
    setVisited((current) =>
      current.has(next) ? current : new Set([...current, next]),
    );
    setTab(next);
  }, []);
  const preferenceEdits = useRef(new Set<string>());

  useEffect(() => {
    let active = true;
    void AsyncStorage.multiGet([
      FIRST_DAY_KEY,
      ASTROLOGY_KEY,
      EVENT_KEY,
      COMPACT_GRID_KEY,
      SEASONAL_ART_KEY,
      MOON_PHASES_KEY,
      OBSERVANCES_KEY,
      HIGHLIGHTS_KEY,
      NUMERALS_KEY,
    ])
      .then((entries) => {
        if (!active) return;
        const stored = new Map(entries);
        const get = (key: string) => stored.get(key) ?? null;
        const untouched = (key: string) => !preferenceEdits.current.has(key);
        if (untouched(FIRST_DAY_KEY))
          setFirstDay(get(FIRST_DAY_KEY) === "0" ? 0 : 1);
        if (untouched(ASTROLOGY_KEY))
          setAstrologyEnabled(get(ASTROLOGY_KEY) === "true");
        if (untouched(COMPACT_GRID_KEY))
          setCompactGrid(get(COMPACT_GRID_KEY) === "true");
        if (untouched(SEASONAL_ART_KEY))
          setShowSeasonalArt(get(SEASONAL_ART_KEY) !== "false");
        if (untouched(MOON_PHASES_KEY))
          setShowMoonPhases(get(MOON_PHASES_KEY) !== "false");
        if (untouched(HIGHLIGHTS_KEY)) {
          setHighlights(
            parseHighlightPreferences(
              get(HIGHLIGHTS_KEY),
              get(OBSERVANCES_KEY),
            ),
          );
        }
        if (untouched(NUMERALS_KEY))
          setNumerals(parseNumerals(get(NUMERALS_KEY)));
        const storedEvents = get(EVENT_KEY);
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
      })
      .catch((error: unknown) => {
        console.error("Failed to load Myanmar calendar preferences", error);
      });
    return () => {
      active = false;
    };
  }, []);

  const savePreference = useCallback(
    async (key: string, value: string) => {
      preferenceEdits.current.add(key);
      try {
        await AsyncStorage.setItem(key, value);
      } catch (error) {
        console.error("Failed to save Myanmar calendar preference", error);
        Alert.alert(t("calendar.error"), t("calendar.preference-save-error"));
      }
    },
    [t],
  );

  const updateAstrology = useCallback(
    (enabled: boolean) => {
      setAstrologyEnabled(enabled);
      void savePreference(ASTROLOGY_KEY, String(enabled));
    },
    [savePreference],
  );

  const updateBoolean = (
    key: string,
    setter: (value: boolean) => void,
    value: boolean,
  ) => {
    setter(value);
    void savePreference(key, String(value));
  };

  const updateHighlight = (
    key: keyof CalendarHighlightPreferences,
    enabled: boolean,
  ) => {
    setHighlights((current) => {
      const next = { ...current, [key]: enabled };
      void savePreference(HIGHLIGHTS_KEY, JSON.stringify(next));
      return next;
    });
  };

  const saveEvents = useCallback(
    async (next: PersonalEvent[]) => {
      setEvents(next);
      try {
        await AsyncStorage.setItem(EVENT_KEY, JSON.stringify(next));
      } catch (error) {
        console.error("Failed to save Myanmar calendar events", error);
        Alert.alert(t("calendar.error"), t("calendar.event-save-error"));
      }
    },
    [t],
  );

  const useBurmese = (i18n.language ?? "").toLowerCase().startsWith("my");
  const display = useMemo<CalendarDisplay>(
    () => ({
      useBurmese,
      locale: useBurmese ? "my-MM" : "en-US",
      palette,
      highlights,
      showMoonPhases,
      astrologyEnabled,
      transitionMs,
      formatNumber: createNumberFormatter(numerals, useBurmese),
    }),
    [
      astrologyEnabled,
      highlights,
      numerals,
      palette,
      showMoonPhases,
      transitionMs,
      useBurmese,
    ],
  );

  const openAddEvent = useCallback(
    (dateKey: string) => {
      setCreateRequest(dateKey);
      changeTab("events");
    },
    [changeTab],
  );
  const viewAllHolidays = useCallback(() => changeTab("holidays"), [changeTab]);
  const pane = (key: CalendarTab) => ({
    style: tab === key ? undefined : styles.hidden,
    accessibilityElementsHidden: tab !== key,
    importantForAccessibility:
      tab === key ? ("auto" as const) : ("no-hide-descendants" as const),
  });
  const clearCreateRequest = useCallback(() => setCreateRequest(null), []);

  return (
    <CalendarDisplayContext.Provider value={display}>
      <ThemedView style={{ flex: 1, backgroundColor: palette.background }}>
        <CalendarHeritageHeader
          useBurmese={useBurmese}
          showSeasonalArt={showSeasonalArt}
          onSettingsPress={() => setSettingsVisible(true)}
        />
        <CustomScrollView
          contentContainerStyle={[
            styles.content,
            { paddingBottom: 24 + insets.bottom },
          ]}
          showsHorizontalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          <CalendarNavigation tab={tab} onChange={changeTab} />

          {visited.has("month") && (
            <View {...pane("month")}>
              <MonthView
                displayDate={displayDate}
                setDisplayDate={setDisplayDate}
                selectedKey={selectedKey}
                setSelectedKey={setSelectedKey}
                firstDay={firstDay}
                compactGrid={compactGrid}
                events={events}
                onAddEvent={openAddEvent}
                onViewAllHolidays={viewAllHolidays}
              />
            </View>
          )}
          {visited.has("year") && (
            <View {...pane("year")}>
              <YearView
                displayDate={displayDate}
                setDisplayDate={setDisplayDate}
                setSelectedKey={setSelectedKey}
                setTab={changeTab}
              />
            </View>
          )}
          {visited.has("today") && (
            <View {...pane("today")}>
              <TodayView
                updateAstrology={updateAstrology}
                events={events}
                onViewAllHolidays={viewAllHolidays}
              />
            </View>
          )}
          {visited.has("convert") && (
            <View {...pane("convert")}>
              <ConverterView />
            </View>
          )}
          {visited.has("events") && (
            <View {...pane("events")}>
              <EventsView
                events={events}
                saveEvents={saveEvents}
                createRequest={createRequest}
                onCreateRequestHandled={clearCreateRequest}
              />
            </View>
          )}
          {visited.has("holidays") && (
            <View {...pane("holidays")}>
              <HolidaysView />
            </View>
          )}
        </CustomScrollView>
        <CalendarSettingsModal
          visible={settingsVisible}
          onClose={() => setSettingsVisible(false)}
          firstDay={firstDay}
          onFirstDayChange={(day) => {
            setFirstDay(day);
            void savePreference(FIRST_DAY_KEY, String(day));
          }}
          astrologyEnabled={astrologyEnabled}
          onAstrologyChange={updateAstrology}
          compactGrid={compactGrid}
          onCompactGridChange={(value) =>
            updateBoolean(COMPACT_GRID_KEY, setCompactGrid, value)
          }
          showSeasonalArt={showSeasonalArt}
          onSeasonalArtChange={(value) =>
            updateBoolean(SEASONAL_ART_KEY, setShowSeasonalArt, value)
          }
          showMoonPhases={showMoonPhases}
          onMoonPhasesChange={(value) =>
            updateBoolean(MOON_PHASES_KEY, setShowMoonPhases, value)
          }
          highlights={highlights}
          onHighlightChange={updateHighlight}
          numerals={numerals}
          onNumeralsChange={(value) => {
            setNumerals(value);
            void savePreference(NUMERALS_KEY, value);
          }}
        />
      </ThemedView>
    </CalendarDisplayContext.Provider>
  );
}

const styles = StyleSheet.create({
  content: {
    paddingHorizontal: 12,
    paddingTop: 10,
    gap: 12,
  },
  hidden: {
    display: "none",
  },
});
