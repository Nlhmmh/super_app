import { createContext, useContext } from "react";
import type { Ionicons } from "@expo/vector-icons";
import type { CalendarPalette } from "@/theme/calendarTheme";
import type { CalendarHighlightPreferences } from "@/utils/myanmarCalendarClassification";
import { toBurmeseNumerals, type MyanmarCalendarDate } from "@/utils/myanmarCalendar";
import type { TFunction } from "i18next";
import { MONTH_LABEL_KEYS } from "./calendarShared";

export type NumeralPreference = "auto" | "western" | "myanmar";

export type CalendarDisplay = {
  useBurmese: boolean;
  locale: "my-MM" | "en-US";
  palette: CalendarPalette;
  highlights: CalendarHighlightPreferences;
  showMoonPhases: boolean;
  astrologyEnabled: boolean;
  /** 0 when motion is reduced or disabled. */
  transitionMs: number;
  formatNumber: (value: number | string) => string;
};

export const CalendarDisplayContext = createContext<CalendarDisplay | null>(null);

export function useCalendarDisplay(): CalendarDisplay {
  const value = useContext(CalendarDisplayContext);
  if (!value) {
    throw new Error("useCalendarDisplay must be used inside MyanmarCalendarScreen");
  }
  return value;
}

export function createNumberFormatter(
  preference: NumeralPreference,
  useBurmese: boolean,
): (value: number | string) => string {
  const myanmar = preference === "myanmar" || (preference === "auto" && useBurmese);
  return (value) => (myanmar ? toBurmeseNumerals(value) : String(value));
}

export type IoniconName = keyof typeof Ionicons.glyphMap;

/** Occasion icons, shared by cells, legends and lists (not colour-only). */
export const OCCASION_ICONS = {
  public: "ribbon",
  provisional: "ribbon-outline",
  sabbath: "flower",
  sabbathEve: "flower-outline",
  festival: "sparkles",
  event: "bookmark",
} as const satisfies Record<string, IoniconName>;

export function lunarMonthLabel(
  mm: Pick<MyanmarCalendarDate, "monthEn" | "monthMy">,
  useBurmese: boolean,
  t: TFunction,
): string {
  if (useBurmese) return mm.monthMy;
  const key = MONTH_LABEL_KEYS[mm.monthEn];
  return key ? t(`calendar.${key}`) : mm.monthEn;
}

export function moonPhaseLabel(
  mm: Pick<MyanmarCalendarDate, "moonPhase" | "moonPhaseMy">,
  useBurmese: boolean,
  t: TFunction,
): string {
  return useBurmese ? mm.moonPhaseMy : t(`calendar.phase-${mm.moonPhase}`);
}

/** "Waxing 8" / "လဆန်း ၈"; full and new moon days omit the number. */
export function fortnightLabel(
  mm: Pick<MyanmarCalendarDate, "moonPhase" | "moonPhaseMy" | "fortnightDay">,
  display: Pick<CalendarDisplay, "useBurmese" | "formatNumber">,
  t: TFunction,
): string {
  const phase = moonPhaseLabel(mm, display.useBurmese, t);
  return mm.moonPhase === "full" || mm.moonPhase === "new"
    ? phase
    : `${phase} ${display.formatNumber(mm.fortnightDay)}`;
}

export function keyToDate(key: string): Date {
  const [year, month, day] = key.split("-").map(Number);
  return new Date(year, month - 1, day, 12);
}

export function formatDateKey(
  key: string,
  locale: string,
  options: Intl.DateTimeFormatOptions,
): string {
  return keyToDate(key).toLocaleDateString(locale, options);
}

/** Localised "Today", "Tomorrow", "In 5 days". */
export function relativeDayLabel(daysAway: number, t: TFunction, formatNumber: (value: number) => string): string {
  if (daysAway <= 0) return t("calendar.relative-today");
  if (daysAway === 1) return t("calendar.relative-tomorrow");
  return t("calendar.relative-days", { count: daysAway, days: formatNumber(daysAway) });
}
