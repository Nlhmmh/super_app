import type { MyanmarHoliday } from "./myanmarHolidays.ts";

/** Cell background tone, highest-priority occasion wins. */
export type DayTone =
  | "public"
  | "publicProvisional"
  | "sabbath"
  | "sabbathEve"
  | "festival"
  | "event"
  | "normal";

export type CalendarHighlightPreferences = {
  publicHolidays: boolean;
  sabbath: boolean;
  sabbathEve: boolean;
  festivals: boolean;
  personalEvents: boolean;
};

export const DEFAULT_HIGHLIGHTS: CalendarHighlightPreferences = {
  publicHolidays: true,
  sabbath: true,
  sabbathEve: true,
  festivals: true,
  personalEvents: true,
};

export type DayMarkers = {
  publicHoliday: boolean;
  provisionalHoliday: boolean;
  sabbath: boolean;
  sabbathEve: boolean;
  festival: boolean;
  personalEvent: boolean;
};

export type DayClassification = {
  tone: DayTone;
  /** Every occasion present (subject to preferences), not just the winner. */
  markers: DayMarkers;
};

/**
 * Background priority: public holiday → Sabbath → Sabbath eve →
 * cultural/religious festival → personal event → normal. Secondary occasions
 * remain in `markers` so cells and details can still show them.
 */
export function classifyCalendarDay({
  holidays,
  sabbath,
  hasPersonalEvent,
  preferences = DEFAULT_HIGHLIGHTS,
}: {
  holidays: readonly MyanmarHoliday[];
  sabbath: "sabbath" | "eve" | null;
  hasPersonalEvent: boolean;
  preferences?: CalendarHighlightPreferences;
}): DayClassification {
  const confirmedPublic = holidays.some(
    (holiday) => holiday.isPublicHoliday && holiday.status === "confirmed",
  );
  const provisionalPublic =
    !confirmedPublic &&
    holidays.some(
      (holiday) => holiday.isPublicHoliday && holiday.status === "provisional",
    );
  const festival = holidays.some((holiday) => !holiday.isPublicHoliday);

  const markers: DayMarkers = {
    publicHoliday: preferences.publicHolidays && confirmedPublic,
    provisionalHoliday: preferences.publicHolidays && provisionalPublic,
    sabbath: preferences.sabbath && sabbath === "sabbath",
    sabbathEve: preferences.sabbathEve && sabbath === "eve",
    festival: preferences.festivals && festival,
    personalEvent: preferences.personalEvents && hasPersonalEvent,
  };

  const tone: DayTone = markers.publicHoliday
    ? "public"
    : markers.provisionalHoliday
      ? "publicProvisional"
      : markers.sabbath
        ? "sabbath"
        : markers.sabbathEve
          ? "sabbathEve"
          : markers.festival
            ? "festival"
            : markers.personalEvent
              ? "event"
              : "normal";
  return { tone, markers };
}

/** Validates persisted highlight preferences, keeping defaults for gaps. */
export function parseHighlightPreferences(
  raw: string | null,
  legacyObservances: string | null,
): CalendarHighlightPreferences {
  // Before per-type toggles existed one switch hid every occasion marker.
  const legacyOff = legacyObservances === "false";
  const base: CalendarHighlightPreferences = {
    ...DEFAULT_HIGHLIGHTS,
    publicHolidays: !legacyOff,
    sabbath: !legacyOff,
    sabbathEve: !legacyOff,
    festivals: !legacyOff,
  };
  if (!raw) return base;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== "object" || parsed === null) return base;
    const result = { ...base };
    for (const key of Object.keys(base) as (keyof CalendarHighlightPreferences)[]) {
      if (key in parsed) {
        const value = (parsed as Record<string, unknown>)[key];
        if (typeof value === "boolean") result[key] = value;
      }
    }
    return result;
  } catch {
    return base;
  }
}
