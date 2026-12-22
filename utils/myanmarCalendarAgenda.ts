import { gregorianToMyanmar } from "./myanmarCalendar.ts";
import {
  addDaysToKey,
  daysBetweenKeys,
  getHolidaysForDate,
  type HolidayStatus,
} from "./myanmarHolidays.ts";

export type ImportantDateKind =
  | "public"
  | "provisional"
  | "festival"
  | "sabbath"
  | "event";

export type ImportantDate = {
  key: string;
  kind: ImportantDateKind;
  startDate: string;
  endDate: string;
  nameEn: string;
  nameMy: string;
  status?: HolidayStatus;
  fullMoon?: boolean;
  /** Days from the reference date to the start (0 = today). */
  daysAway: number;
};

export type AgendaEvent = { id: string; title: string; date: string };

function keyToDate(key: string): Date {
  const [year, month, day] = key.split("-").map(Number);
  return new Date(year, month - 1, day, 12);
}

/**
 * Upcoming occasions within `windowDays`, multi-day periods grouped into one
 * entry (an ongoing period is included from its real start). Sabbath days are
 * limited to `maxSabbaths` so they do not crowd out holidays.
 */
export function getImportantDates({
  fromKey,
  windowDays = 45,
  events = [],
  maxSabbaths = 2,
  limit = 8,
}: {
  fromKey: string;
  windowDays?: number;
  events?: readonly AgendaEvent[];
  maxSabbaths?: number;
  limit?: number;
}): ImportantDate[] {
  const items = new Map<string, ImportantDate>();
  let sabbaths = 0;
  for (let offset = 0; offset < windowDays; offset++) {
    const key = addDaysToKey(fromKey, offset);
    const date = keyToDate(key);
    for (const holiday of getHolidaysForDate(date)) {
      const groupKey = `${holiday.id}:${holiday.rangeStart}`;
      if (items.has(groupKey)) continue;
      const kind: ImportantDateKind = holiday.isPublicHoliday
        ? holiday.status === "confirmed"
          ? "public"
          : "provisional"
        : "festival";
      items.set(groupKey, {
        key: groupKey,
        kind,
        startDate: holiday.rangeStart,
        endDate: holiday.rangeEnd,
        nameEn: holiday.nameEn,
        nameMy: holiday.nameMy,
        status: holiday.status,
        daysAway: daysBetweenKeys(fromKey, holiday.rangeStart),
      });
    }
    const mm = gregorianToMyanmar(date);
    if (mm.sabbath === "sabbath" && sabbaths < maxSabbaths) {
      sabbaths++;
      items.set(`sabbath:${key}`, {
        key: `sabbath:${key}`,
        kind: "sabbath",
        startDate: key,
        endDate: key,
        nameEn: "",
        nameMy: "",
        fullMoon: mm.moonPhase === "full",
        daysAway: offset,
      });
    }
  }
  const lastKey = addDaysToKey(fromKey, windowDays - 1);
  for (const event of events) {
    if (event.date < fromKey || event.date > lastKey) continue;
    items.set(`event:${event.id}`, {
      key: `event:${event.id}`,
      kind: "event",
      startDate: event.date,
      endDate: event.date,
      nameEn: event.title,
      nameMy: event.title,
      daysAway: daysBetweenKeys(fromKey, event.date),
    });
  }
  return [...items.values()]
    .sort(
      (a, b) =>
        a.startDate.localeCompare(b.startDate) ||
        KIND_ORDER[a.kind] - KIND_ORDER[b.kind],
    )
    .slice(0, limit);
}

const KIND_ORDER: Record<ImportantDateKind, number> = {
  public: 0,
  provisional: 1,
  sabbath: 2,
  festival: 3,
  event: 4,
};
