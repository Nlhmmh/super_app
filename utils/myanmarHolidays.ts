/**
 * Myanmar holiday resolution layer.
 *
 * Combines, in priority order:
 *  1. Bundled official government holiday datasets (data/myanmar-calendar),
 *     which are authoritative for public-holiday status in announced years.
 *  2. Statutory fixed Gregorian national days and lunar-calendar occasions
 *     calculated with the validated mycal engine. In a year with an official
 *     dataset these are shown as calculated observances only (never as public
 *     holidays) unless an official record covers the same occasion. In a year
 *     without one they are shown as provisional public holidays.
 *
 * All dates are date-only keys (`YYYY-MM-DD`) in Myanmar civil time; ranges
 * are expanded with civil JDN arithmetic so DST and UTC offsets cannot shift
 * a day. Personal events and Sabbath are layered on by callers.
 */
import { Mycal } from "mycal";
import {
  HOLIDAY_DATASETS,
  HOLIDAY_SOURCES,
} from "../data/myanmar-calendar/officialHolidays.ts";
import type {
  HolidayCategory,
  HolidaySource,
  HolidayYearDataset,
} from "../data/myanmar-calendar/holidayTypes.ts";
import {
  gregorianCivilToJdn,
  gregorianToMyanmar,
  jdnToGregorianCivil,
  toDateKey,
  type MyanmarCalendarDate,
} from "./myanmarCalendar.ts";

export type HolidayType = "public" | "religious" | "festival";
/**
 * confirmed: declared in an official dataset.
 * provisional: normally a public holiday, but the year's official list is
 *   not bundled (not yet announced or outside verified coverage).
 * calculated: traditional occasion from the lunar calendar; not declared a
 *   public holiday by this data.
 */
export type HolidayStatus = "confirmed" | "provisional" | "calculated";

export type MyanmarHoliday = {
  /** Stable occasion id, shared across all days of a multi-day period. */
  id: string;
  date: string;
  nameEn: string;
  nameMy: string;
  descriptionEn: string;
  descriptionMy: string;
  type: HolidayType;
  category: HolidayCategory;
  isPublicHoliday: boolean;
  status: HolidayStatus;
  /** Inclusive period this day belongs to (equal to `date` for one day). */
  rangeStart: string;
  rangeEnd: string;
  sourceId?: string;
  note?: string;
};

type RuleOccasion = {
  id: string;
  nameEn: string;
  nameMy: string;
  category: HolidayCategory;
  /** Usually declared a public holiday each year. */
  usuallyPublic: boolean;
};

const FIXED_RULES: readonly (RuleOccasion & { month: number; day: number })[] = [
  { id: "new-year-day", month: 1, day: 1, nameEn: "International New Year's Day", nameMy: "အပြည်ပြည်ဆိုင်ရာ နှစ်သစ်ကူးနေ့", category: "international", usuallyPublic: true },
  { id: "independence-day", month: 1, day: 4, nameEn: "Independence Day", nameMy: "လွတ်လပ်ရေးနေ့", category: "national", usuallyPublic: true },
  { id: "union-day", month: 2, day: 12, nameEn: "Union Day", nameMy: "ပြည်ထောင်စုနေ့", category: "national", usuallyPublic: true },
  { id: "peasants-day", month: 3, day: 2, nameEn: "Peasants' Day", nameMy: "တောင်သူလယ်သမားနေ့", category: "national", usuallyPublic: true },
  { id: "armed-forces-day", month: 3, day: 27, nameEn: "Armed Forces Day", nameMy: "တပ်မတော်နေ့", category: "national", usuallyPublic: true },
  { id: "labour-day", month: 5, day: 1, nameEn: "Labour Day", nameMy: "အလုပ်သမားနေ့", category: "international", usuallyPublic: true },
  { id: "martyrs-day", month: 7, day: 19, nameEn: "Martyrs' Day", nameMy: "အာဇာနည်နေ့", category: "national", usuallyPublic: true },
  { id: "christmas-day", month: 12, day: 25, nameEn: "Christmas Day", nameMy: "ခရစ္စမတ်နေ့", category: "religious", usuallyPublic: true },
];

const LUNAR_RULES = {
  tabaung: { id: "tabaung-full-moon", nameEn: "Full Moon Day of Tabaung", nameMy: "တပေါင်းလပြည့်နေ့", category: "religious", usuallyPublic: true },
  kason: { id: "kason-full-moon", nameEn: "Full Moon Day of Kason", nameMy: "ကဆုန်လပြည့် ဗုဒ္ဓနေ့", category: "religious", usuallyPublic: true },
  waso: { id: "waso-full-moon", nameEn: "Full Moon Day of Waso", nameMy: "ဝါဆိုလပြည့် ဓမ္မစကြာနေ့", category: "religious", usuallyPublic: true },
  thadingyut: { id: "thadingyut-full-moon", nameEn: "Full Moon Day of Thadingyut", nameMy: "သီတင်းကျွတ်လပြည့်နေ့", category: "religious", usuallyPublic: true },
  tazaungdaing: { id: "tazaungdaing-full-moon", nameEn: "Full Moon Day of Tazaungmon", nameMy: "တန်ဆောင်တိုင်လပြည့်နေ့", category: "religious", usuallyPublic: true },
  nationalDay: { id: "national-day", nameEn: "National Day", nameMy: "အမျိုးသားနေ့", category: "national", usuallyPublic: true },
  karenNewYear: { id: "karen-new-year", nameEn: "Karen New Year Day", nameMy: "ကရင်နှစ်သစ်ကူးနေ့", category: "ethnic", usuallyPublic: true },
  taguWaxing1: { id: "tagu-waxing-1", nameEn: "1st Waxing Day of Tagu", nameMy: "တန်ခူးလဆန်း ၁ ရက်", category: "cultural", usuallyPublic: false },
} as const satisfies Record<string, RuleOccasion>;

const THINGYAN_RULES = {
  akyo: { id: "thingyan-eve", nameEn: "Thingyan Eve (Akyo)", nameMy: "သင်္ကြန်အကြိုနေ့", category: "cultural", usuallyPublic: false },
  thingyan: { id: "thingyan", nameEn: "Thingyan Water Festival", nameMy: "သင်္ကြန်ပွဲတော်", category: "cultural", usuallyPublic: true },
  newYear: { id: "myanmar-new-year", nameEn: "Myanmar New Year Day", nameMy: "မြန်မာနှစ်ဆန်းတစ်ရက်နေ့", category: "cultural", usuallyPublic: true },
} as const satisfies Record<string, RuleOccasion>;

const DESCRIPTIONS: Record<HolidayStatus, { en: string; my: string }> = {
  confirmed: {
    en: "Official public holiday declared by the Government of Myanmar.",
    my: "မြန်မာနိုင်ငံအစိုးရက ကြေညာထားသော တရားဝင် အများပြည်သူ ရုံးပိတ်ရက်။",
  },
  provisional: {
    en: "Usually a public holiday. This year's official list is not available, so the date is provisional.",
    my: "ပုံမှန်အားဖြင့် ရုံးပိတ်ရက်ဖြစ်သည်။ ယခုနှစ် တရားဝင်စာရင်း မရရှိသေးသဖြင့် ယာယီသာ ဖြစ်သည်။",
  },
  calculated: {
    en: "Traditional occasion calculated from the Myanmar lunar calendar; not listed here as a public holiday.",
    my: "မြန်မာ လပြက္ခဒိန်အရ တွက်ချက်ထားသော ရိုးရာနေ့ဖြစ်ပြီး ရုံးပိတ်ရက်အဖြစ် မဖော်ပြထားပါ။",
  },
};

const HOLIDAY_DATE_CACHE_LIMIT = 4096;
const holidayDateCache = new Map<string, MyanmarHoliday[]>();
const holidayYearCache = new Map<number, MyanmarHoliday[]>();
const thingyanCache = new Map<number, Map<string, RuleOccasion>>();
let officialIndex: Map<string, MyanmarHoliday[]> | null = null;
const datasetByYear = new Map<number, HolidayYearDataset>(
  HOLIDAY_DATASETS.map((dataset) => [dataset.year, dataset]),
);

// ---------------------------------------------------------------------------
// Date-key helpers (pure, timezone-safe)

function keyToJdn(key: string): number | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(key);
  if (!match) return null;
  try {
    return gregorianCivilToJdn({
      year: Number(match[1]),
      month: Number(match[2]),
      day: Number(match[3]),
    });
  } catch {
    return null;
  }
}

function jdnToKey(jdn: number): string {
  const { year, month, day } = jdnToGregorianCivil(jdn);
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

/** Adds whole days to a date-only key. */
export function addDaysToKey(key: string, days: number): string {
  const jdn = keyToJdn(key);
  if (jdn === null) throw new RangeError(`Invalid date key: ${key}`);
  return jdnToKey(jdn + days);
}

/** Inclusive number of days between two date-only keys (b − a). */
export function daysBetweenKeys(a: string, b: string): number {
  const start = keyToJdn(a);
  const end = keyToJdn(b);
  if (start === null || end === null) throw new RangeError("Invalid date key");
  return end - start;
}

/** Expands an inclusive date-only range; invalid or reversed ranges are empty. */
export function expandDateRange(startDate: string, endDate: string): string[] {
  const start = keyToJdn(startDate);
  const end = keyToJdn(endDate);
  if (start === null || end === null || end < start || end - start > 366) {
    return [];
  }
  const keys: string[] = [];
  for (let jdn = start; jdn <= end; jdn++) keys.push(jdnToKey(jdn));
  return keys;
}

// ---------------------------------------------------------------------------
// Dataset access

export function getHolidayDataset(year: number): HolidayYearDataset | null {
  return datasetByYear.get(year) ?? null;
}

export function getHolidaySources(): readonly HolidaySource[] {
  return HOLIDAY_SOURCES;
}

export function getVerifiedHolidayYears(): number[] {
  return HOLIDAY_DATASETS.filter((dataset) => dataset.announced)
    .map((dataset) => dataset.year)
    .sort((a, b) => a - b);
}

function isAnnouncedYear(year: number): boolean {
  return datasetByYear.get(year)?.announced === true;
}

function getOfficialIndex(): Map<string, MyanmarHoliday[]> {
  if (officialIndex) return officialIndex;
  const index = new Map<string, MyanmarHoliday[]>();
  for (const dataset of HOLIDAY_DATASETS) {
    for (const record of dataset.records) {
      const status = record.status;
      for (const date of expandDateRange(record.startDate, record.endDate)) {
        const holiday: MyanmarHoliday = {
          id: record.id,
          date,
          nameEn: record.nameEn,
          nameMy: record.nameMy,
          descriptionEn: DESCRIPTIONS[status].en,
          descriptionMy: DESCRIPTIONS[status].my,
          type: record.isPublicHoliday ? "public" : categoryToType(record.category),
          category: record.category,
          isPublicHoliday: record.isPublicHoliday,
          status,
          rangeStart: record.startDate,
          rangeEnd: record.endDate,
          sourceId: record.sourceId,
          note: record.note,
        };
        const existing = index.get(date);
        if (existing) existing.push(holiday);
        else index.set(date, [holiday]);
      }
    }
  }
  officialIndex = index;
  return index;
}

/** Occasion ids an official record covers on a date (incl. its own id). */
function supersededIds(date: string): Set<string> {
  const ids = new Set<string>();
  for (const dataset of HOLIDAY_DATASETS) {
    for (const record of dataset.records) {
      if (record.startDate <= date && date <= record.endDate) {
        ids.add(record.id);
        record.observanceIds?.forEach((id) => ids.add(id));
      }
    }
  }
  return ids;
}

function categoryToType(category: HolidayCategory): HolidayType {
  return category === "religious" ? "religious" : "festival";
}

// ---------------------------------------------------------------------------
// Rule-based occasions

function getThingyanRules(year: number): Map<string, RuleOccasion> {
  const cached = thingyanCache.get(year);
  if (cached) return cached;
  // mycal reports the Thingyan of the Myanmar year containing the given date;
  // mid-year is always after that year's Myanmar New Year Day.
  const thingyan = new Mycal(`${year}-06-01`).thingyan;
  const result = new Map<string, RuleOccasion>();
  const add = (raw: unknown, rule: RuleOccasion) => {
    const values = Array.isArray(raw) ? raw : [raw];
    for (const value of values) {
      if (typeof value !== "string") continue;
      const match = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(value);
      if (!match || Number(match[3]) !== year) continue;
      const key = `${match[3]}-${match[1].padStart(2, "0")}-${match[2].padStart(2, "0")}`;
      result.set(key, rule);
    }
  };
  add(thingyan.akyo, THINGYAN_RULES.akyo);
  add(thingyan.akya, THINGYAN_RULES.thingyan);
  add(thingyan.akyat, THINGYAN_RULES.thingyan);
  add(thingyan.atat, THINGYAN_RULES.thingyan);
  add(thingyan.new_year_day, THINGYAN_RULES.newYear);
  thingyanCache.set(year, result);
  return result;
}

function lunarRuleForDate(mm: MyanmarCalendarDate): RuleOccasion | null {
  if (mm.moonPhase === "full") {
    switch (mm.monthId) {
      case "tabaung":
        return LUNAR_RULES.tabaung;
      case "kason":
        return LUNAR_RULES.kason;
      // In watat years the inserted month is First Waso; Waso full moon
      // (Dhammasekya, start of Buddhist Lent) falls in Second Waso.
      case "waso":
      case "second-waso":
        return LUNAR_RULES.waso;
      case "thadingyut":
        return LUNAR_RULES.thadingyut;
      case "tazaungmon":
        return LUNAR_RULES.tazaungdaing;
      default:
        return null;
    }
  }
  if (mm.monthId === "tazaungmon" && mm.moonPhase === "waning" && mm.fortnightDay === 10) {
    return LUNAR_RULES.nationalDay;
  }
  if (mm.monthId === "pyatho" && mm.moonPhase === "waxing" && mm.fortnightDay === 1) {
    return LUNAR_RULES.karenNewYear;
  }
  if (
    (mm.monthId === "tagu" || mm.monthId === "late-tagu") &&
    mm.moonPhase === "waxing" &&
    mm.fortnightDay === 1
  ) {
    return LUNAR_RULES.taguWaxing1;
  }
  return null;
}

function ruleHoliday(
  date: string,
  rule: RuleOccasion,
  announced: boolean,
): MyanmarHoliday {
  const status: HolidayStatus =
    !announced && rule.usuallyPublic ? "provisional" : "calculated";
  const isPublicHoliday = status === "provisional";
  return {
    id: rule.id,
    date,
    nameEn: rule.nameEn,
    nameMy: rule.nameMy,
    descriptionEn: DESCRIPTIONS[status].en,
    descriptionMy: DESCRIPTIONS[status].my,
    type: isPublicHoliday ? "public" : categoryToType(rule.category),
    category: rule.category,
    isPublicHoliday,
    status,
    rangeStart: date,
    rangeEnd: date,
  };
}

function resolveRuleOccasions(
  date: Date,
  key: string,
  mm: MyanmarCalendarDate,
): MyanmarHoliday[] {
  const year = date.getFullYear();
  const announced = isAnnouncedYear(year);
  const rules: RuleOccasion[] = [];
  const month = date.getMonth() + 1;
  const day = date.getDate();
  // Statutory fixed days come only from the official list in announced years.
  if (!announced) {
    for (const rule of FIXED_RULES) {
      if (rule.month === month && rule.day === day) rules.push(rule);
    }
  }
  const lunar = lunarRuleForDate(mm);
  if (lunar) rules.push(lunar);
  const thingyan = getThingyanRules(year).get(key);
  if (thingyan) rules.push(thingyan);

  if (rules.length === 0) return [];
  const superseded = announced ? supersededIds(key) : new Set<string>();
  return rules
    .filter((rule) => !superseded.has(rule.id))
    .map((rule) => ruleHoliday(key, rule, announced));
}

/** Merges consecutive provisional/calculated days of the same id into ranges. */
function linkRuleRanges(holidays: MyanmarHoliday[]): MyanmarHoliday[] {
  const byId = new Map<string, MyanmarHoliday[]>();
  for (const holiday of holidays) {
    if (holiday.status === "confirmed") continue;
    const list = byId.get(holiday.id);
    if (list) list.push(holiday);
    else byId.set(holiday.id, [holiday]);
  }
  for (const list of byId.values()) {
    list.sort((a, b) => a.date.localeCompare(b.date));
    let runStart = 0;
    for (let index = 1; index <= list.length; index++) {
      const contiguous =
        index < list.length &&
        daysBetweenKeys(list[index - 1].date, list[index].date) === 1;
      if (contiguous) continue;
      const start = list[runStart].date;
      const end = list[index - 1].date;
      for (let item = runStart; item < index; item++) {
        list[item].rangeStart = start;
        list[item].rangeEnd = end;
      }
      runStart = index;
    }
  }
  return holidays;
}

const PRIORITY: Record<HolidayStatus, number> = {
  confirmed: 0,
  provisional: 1,
  calculated: 2,
};

function sortHolidays(holidays: MyanmarHoliday[]): MyanmarHoliday[] {
  return holidays
    .filter(
      (holiday, index, all) =>
        all.findIndex(
          (item) => item.date === holiday.date && item.id === holiday.id,
        ) === index,
    )
    .sort(
      (a, b) =>
        a.date.localeCompare(b.date) ||
        Number(b.isPublicHoliday) - Number(a.isPublicHoliday) ||
        PRIORITY[a.status] - PRIORITY[b.status],
    );
}

// ---------------------------------------------------------------------------
// Public API

/** Every occasion on a date; overlapping occasions are all retained. */
export function getHolidaysForDate(date: Date): MyanmarHoliday[] {
  const key = toDateKey(date);
  const cached = holidayDateCache.get(key);
  if (cached) return cached;
  const yearCache = holidayYearCache.get(date.getFullYear());
  if (yearCache) {
    const fromYear = yearCache.filter((holiday) => holiday.date === key);
    cacheDate(key, fromYear);
    return fromYear;
  }

  const official = getOfficialIndex().get(key) ?? [];
  const rules = resolveRuleOccasions(date, key, gregorianToMyanmar(date));
  // Ranges of multi-day calculated occasions (Thingyan) need neighbours.
  if (rules.some((rule) => rule.id === THINGYAN_RULES.thingyan.id)) {
    const year = date.getFullYear();
    const keys = [...getThingyanRules(year).keys()].sort();
    const all = keys.flatMap((dayKey) => {
      const [y, m, d] = dayKey.split("-").map(Number);
      const dayDate = new Date(y, m - 1, d, 12);
      return resolveRuleOccasions(dayDate, dayKey, gregorianToMyanmar(dayDate));
    });
    linkRuleRanges(all);
    for (const rule of rules) {
      const linked = all.find((item) => item.id === rule.id && item.date === key);
      if (linked) {
        rule.rangeStart = linked.rangeStart;
        rule.rangeEnd = linked.rangeEnd;
      }
    }
  }
  const result = sortHolidays([...official, ...rules]);
  cacheDate(key, result);
  return result;
}

function cacheDate(key: string, holidays: MyanmarHoliday[]): void {
  holidayDateCache.set(key, holidays);
  if (holidayDateCache.size > HOLIDAY_DATE_CACHE_LIMIT) {
    const oldest = holidayDateCache.keys().next().value;
    if (oldest !== undefined) holidayDateCache.delete(oldest);
  }
}

function finalizeYear(year: number, holidays: MyanmarHoliday[]): MyanmarHoliday[] {
  const result = sortHolidays(linkRuleRanges(holidays));
  holidayYearCache.set(year, result);
  return result;
}

function officialForYear(year: number): MyanmarHoliday[] {
  const prefix = `${year}-`;
  const result: MyanmarHoliday[] = [];
  for (const [key, list] of getOfficialIndex()) {
    if (key.startsWith(prefix)) result.push(...list);
  }
  return result;
}

export function getMyanmarHolidays(year: number): MyanmarHoliday[] {
  const cached = holidayYearCache.get(year);
  if (cached) return cached;
  const holidays = officialForYear(year);
  for (let month = 0; month < 12; month++) {
    const days = new Date(year, month + 1, 0).getDate();
    for (let day = 1; day <= days; day++) {
      const date = new Date(year, month, day, 12);
      holidays.push(
        ...resolveRuleOccasions(date, toDateKey(date), gregorianToMyanmar(date)),
      );
    }
  }
  return finalizeYear(year, holidays);
}

/** Year list built in small batches so the JS thread stays responsive. */
export async function getMyanmarHolidaysAsync(
  year: number,
  shouldCancel: () => boolean = () => false,
): Promise<MyanmarHoliday[]> {
  const cached = holidayYearCache.get(year);
  if (cached) return cached;
  const holidays = officialForYear(year);
  const date = new Date(year, 0, 1, 12);
  let processed = 0;
  while (date.getFullYear() === year) {
    if (shouldCancel()) return [];
    holidays.push(
      ...resolveRuleOccasions(date, toDateKey(date), gregorianToMyanmar(date)),
    );
    date.setDate(date.getDate() + 1);
    processed++;
    if (processed % 30 === 0) {
      await new Promise<void>((resolve) => setTimeout(resolve, 0));
    }
  }
  if (shouldCancel()) return [];
  return finalizeYear(year, holidays);
}

/** Upcoming per-day occasions starting at `from` (used by the AI tool too). */
export async function getUpcomingHolidays(
  from: Date,
  count = 10,
  shouldCancel: () => boolean = () => false,
): Promise<MyanmarHoliday[]> {
  const holidays: MyanmarHoliday[] = [];
  await new Promise<void>((resolve) => setTimeout(resolve, 0));
  const date = new Date(from.getFullYear(), from.getMonth(), from.getDate(), 12);
  const lastYear = from.getFullYear() + 2;
  let processed = 0;
  while (date.getFullYear() <= lastYear) {
    if (shouldCancel()) return [];
    holidays.push(...getHolidaysForDate(date));
    if (holidays.length >= count) return holidays.slice(0, count);
    date.setDate(date.getDate() + 1);
    processed++;
    if (processed % 30 === 0) {
      await new Promise<void>((resolve) => setTimeout(resolve, 0));
    }
  }
  return holidays;
}

// ---------------------------------------------------------------------------
// Derived summaries

export type HolidayGroup = {
  id: string;
  nameEn: string;
  nameMy: string;
  startDate: string;
  endDate: string;
  dayCount: number;
  category: HolidayCategory;
  isPublicHoliday: boolean;
  status: HolidayStatus;
  sourceId?: string;
  note?: string;
};

/** Collapses per-day rows into one entry per occasion period. */
export function groupHolidays(holidays: readonly MyanmarHoliday[]): HolidayGroup[] {
  const groups = new Map<string, HolidayGroup>();
  for (const holiday of holidays) {
    const groupKey = `${holiday.id}:${holiday.rangeStart}:${holiday.status}`;
    const existing = groups.get(groupKey);
    if (existing) {
      if (holiday.date < existing.startDate) existing.startDate = holiday.date;
      if (holiday.date > existing.endDate) existing.endDate = holiday.date;
      existing.dayCount += 1;
      continue;
    }
    groups.set(groupKey, {
      id: holiday.id,
      nameEn: holiday.nameEn,
      nameMy: holiday.nameMy,
      startDate: holiday.date,
      endDate: holiday.date,
      dayCount: 1,
      category: holiday.category,
      isPublicHoliday: holiday.isPublicHoliday,
      status: holiday.status,
      sourceId: holiday.sourceId,
      note: holiday.note,
    });
  }
  return [...groups.values()].sort(
    (a, b) =>
      a.startDate.localeCompare(b.startDate) ||
      Number(b.isPublicHoliday) - Number(a.isPublicHoliday),
  );
}

/** Unique confirmed public-holiday dates; overlapping occasions count once. */
export function countPublicHolidayDays(
  holidays: readonly MyanmarHoliday[],
  status: HolidayStatus = "confirmed",
): number {
  return new Set(
    holidays
      .filter((holiday) => holiday.isPublicHoliday && holiday.status === status)
      .map((holiday) => holiday.date),
  ).size;
}
