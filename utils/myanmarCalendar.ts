import { Mycal } from "mycal";

export const SUPPORTED_YEAR_MIN = 1900;
export const SUPPORTED_YEAR_MAX = 2100;
const MYANMAR_ERA_YEAR_MIN = SUPPORTED_YEAR_MIN - 639;
const MYANMAR_ERA_YEAR_MAX = SUPPORTED_YEAR_MAX - 638;

export type MoonPhase = "waxing" | "full" | "waning" | "new";

export type GregorianCivilDate = {
  year: number;
  month: number;
  day: number;
};

export type MyanmarMonthId =
  | "first-waso"
  | "tagu"
  | "kason"
  | "nayon"
  | "waso"
  | "second-waso"
  | "wagaung"
  | "tawthalin"
  | "thadingyut"
  | "tazaungmon"
  | "nadaw"
  | "pyatho"
  | "tabodwe"
  | "tabaung"
  | "late-tagu"
  | "late-kason";

export type MyanmarYearType = "common" | "small-watat" | "big-watat";

export type MyanmarCalendarDate = {
  gregorian: Date;
  gregorianKey: string;
  eraYear: number;
  eraYearMy: string;
  buddhistEraYear: number;
  monthId: MyanmarMonthId;
  monthEn: string;
  monthMy: string;
  moonPhase: MoonPhase;
  moonPhaseMy: string;
  fortnightDay: number;
  weekdayEn: string;
  weekdayMy: string;
  yearType: MyanmarYearType;
  isWatat: boolean;
  isBigWatat: boolean;
  sabbath: "sabbath" | "eve" | null;
};

export type MyanmarMonthInput = {
  year: number;
  month: string;
  moonPhase: MoonPhase;
  day: number;
};

const MYANMAR_DATE_CACHE_LIMIT = 4096;
const MYANMAR_DATE_CACHE_VERSION = "civil-jdn-v3-late-months";
const myanmarDateCache = new Map<string, MyanmarCalendarDate>();

export const MYANMAR_MONTH_NAMES = [
  "First Waso",
  "Tagu",
  "Kason",
  "Nayon",
  "Waso",
  "Second Waso",
  "Wagaung",
  "Tawthalin",
  "Thadingyut",
  "Tazaungmon",
  "Nadaw",
  "Pyatho",
  "Tabodwe",
  "Tabaung",
  "Late Tagu",
  "Late Kason",
];

const MONTH_IDS: Record<string, MyanmarMonthId> = {
  "First Waso": "first-waso",
  Tagu: "tagu",
  Kason: "kason",
  Nayon: "nayon",
  Waso: "waso",
  "Second Waso": "second-waso",
  Wagaung: "wagaung",
  Tawthalin: "tawthalin",
  Thadingyut: "thadingyut",
  Tazaungmon: "tazaungmon",
  Nadaw: "nadaw",
  Pyatho: "pyatho",
  Tabodwe: "tabodwe",
  Tabaung: "tabaung",
  "Late Tagu": "late-tagu",
  "Late Kason": "late-kason",
};

export function toDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function fromDateKey(key: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(key);
  if (!match) return null;
  const date = new Date(
    Number(match[1]),
    Number(match[2]) - 1,
    Number(match[3]),
  );
  if (
    date.getFullYear() !== Number(match[1]) ||
    date.getMonth() !== Number(match[2]) - 1 ||
    date.getDate() !== Number(match[3])
  ) {
    return null;
  }
  return date;
}

export function toBurmeseNumerals(value: number | string): string {
  const digits = ["၀", "၁", "၂", "၃", "၄", "၅", "၆", "၇", "၈", "၉"];
  return String(value).replace(/[0-9]/g, (digit) => digits[Number(digit)]);
}

export function formatMyanmarEraAndMoon(
  date: MyanmarCalendarDate,
  useBurmese: boolean,
): string {
  if (useBurmese) {
    return `${toBurmeseNumerals(date.eraYear)} မြန်မာသက္ကရာဇ် · ${date.moonPhaseMy} ${toBurmeseNumerals(date.fortnightDay)}`;
  }
  return `${date.eraYear} ME · ${date.moonPhase} ${date.fortnightDay}`;
}

export function validateGregorianCivilDate(
  year: number,
  month: number,
  day: number,
): GregorianCivilDate | null {
  if (
    !Number.isInteger(year) ||
    !Number.isInteger(month) ||
    !Number.isInteger(day) ||
    month < 1 ||
    month > 12
  ) {
    return null;
  }
  const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
  const days = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  const daysInMonth = days[month - 1];
  if (day < 1 || day > daysInMonth) return null;
  return { year, month, day };
}

export function gregorianCivilToJdn({
  year,
  month,
  day,
}: GregorianCivilDate): number {
  const civil = validateGregorianCivilDate(year, month, day);
  if (!civil) throw new RangeError("Invalid Gregorian civil date");
  const a = Math.floor((14 - civil.month) / 12);
  const y = civil.year + 4800 - a;
  const m = civil.month + 12 * a - 3;
  return (
    civil.day +
    Math.floor((153 * m + 2) / 5) +
    365 * y +
    Math.floor(y / 4) -
    Math.floor(y / 100) +
    Math.floor(y / 400) -
    32045
  );
}

export function jdnToGregorianCivil(jdn: number): GregorianCivilDate {
  if (!Number.isInteger(jdn)) throw new RangeError("JDN must be an integer");
  const a = jdn + 32044;
  const b = Math.floor((4 * a + 3) / 146097);
  const c = a - Math.floor((146097 * b) / 4);
  const d = Math.floor((4 * c + 3) / 1461);
  const e = c - Math.floor((1461 * d) / 4);
  const m = Math.floor((5 * e + 2) / 153);
  const day = e - Math.floor((153 * m + 2) / 5) + 1;
  const month = m + 3 - 12 * Math.floor(m / 10);
  const year = 100 * b + d - 4800 + Math.floor(m / 10);
  return { year, month, day };
}

export function gregorianToMyanmar(date: Date): MyanmarCalendarDate {
  const civil = validateGregorianCivilDate(
    date.getFullYear(),
    date.getMonth() + 1,
    date.getDate(),
  );
  if (!civil) {
    throw new RangeError("Invalid Gregorian date");
  }
  const dateKey = `${civil.year}-${String(civil.month).padStart(2, "0")}-${String(civil.day).padStart(2, "0")}`;
  const cacheKey = `${MYANMAR_DATE_CACHE_VERSION}:${dateKey}`;
  const cached = myanmarDateCache.get(cacheKey);
  if (cached) {
    myanmarDateCache.delete(cacheKey);
    myanmarDateCache.set(cacheKey, cached);
    return { ...cached, gregorian: date };
  }

  const cal = new Mycal(`${dateKey}T12:00:00`);
  const mp = cal.day.mp.en.toLowerCase();
  const moonPhase: MoonPhase = mp.includes("full")
    ? "full"
    : mp.includes("new")
      ? "new"
      : mp.includes("waning")
        ? "waning"
        : "waxing";
  const fortnightDay = Number(cal.day.fd.en);
  const sabbath =
    moonPhase === "full" || moonPhase === "new"
      ? "sabbath"
      : fortnightDay === 8 || fortnightDay === 15 || fortnightDay === 23
        ? "sabbath"
        : fortnightDay === 7 || fortnightDay === 14 || fortnightDay === 22
          ? "eve"
          : null;
  const isWatat = cal.watatYear.watat;
  const isBigWatat = cal.watatYear.isBigWatat;
  const yearType: MyanmarYearType = isWatat
    ? isBigWatat
      ? "big-watat"
      : "small-watat"
    : "common";

  const eraYear = Number(cal.year.en);
  const lateMonth = getLateMonth(cal.month.en, eraYear, civil);
  const monthEn = lateMonth ? lateMonth.en : cal.month.en;

  const converted: MyanmarCalendarDate = {
    gregorian: date,
    gregorianKey: dateKey,
    eraYear,
    eraYearMy: cal.year.my,
    buddhistEraYear: Number(cal.buddhistEraYear.en),
    monthId: MONTH_IDS[monthEn] ?? "tagu",
    monthEn,
    monthMy: lateMonth ? `နှောင်း${cal.month.my}` : cal.month.my,
    moonPhase,
    moonPhaseMy: cal.day.mp.my,
    fortnightDay,
    weekdayEn: cal.weekday.en,
    weekdayMy: cal.weekday.my,
    yearType,
    isWatat,
    isBigWatat,
    sabbath,
  };

  myanmarDateCache.set(cacheKey, converted);
  if (myanmarDateCache.size > MYANMAR_DATE_CACHE_LIMIT) {
    const oldestKey = myanmarDateCache.keys().next().value;
    if (oldestKey !== undefined) myanmarDateCache.delete(oldestKey);
  }

  return converted;
}

const newYearJdnCache = new Map<number, number | null>();

/** JDN of Myanmar New Year Day starting the given Myanmar Era year. */
function getMyanmarNewYearJdn(eraYear: number): number | null {
  const cached = newYearJdnCache.get(eraYear);
  if (cached !== undefined) return cached;
  const gregorianYear = eraYear + 638;
  // mycal reports the Thingyan of the Myanmar year containing the date.
  const raw = new Mycal(`${gregorianYear}-06-01T12:00:00`).thingyan.new_year_day;
  const match =
    typeof raw === "string" ? /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(raw) : null;
  const jdn =
    match && Number(match[3]) === gregorianYear
      ? gregorianCivilToJdn({
          year: gregorianYear,
          month: Number(match[1]),
          day: Number(match[2]),
        })
      : null;
  newYearJdnCache.set(eraYear, jdn);
  return jdn;
}

/**
 * Tagu/Kason days at the end of a Myanmar year (after the lunar year turns
 * but before Myanmar New Year Day) are Late Tagu/Late Kason. mycal names them
 * plain Tagu/Kason, which made one Myanmar date match two Gregorian dates.
 */
function getLateMonth(
  monthEn: string,
  eraYear: number,
  civil: GregorianCivilDate,
): { en: "Late Tagu" | "Late Kason" } | null {
  if (monthEn !== "Tagu" && monthEn !== "Kason") return null;
  const newYear = getMyanmarNewYearJdn(eraYear);
  if (newYear === null) return null;
  return gregorianCivilToJdn(civil) - newYear > 200
    ? { en: monthEn === "Tagu" ? "Late Tagu" : "Late Kason" }
    : null;
}

export function myanmarToGregorian(input: MyanmarMonthInput): Date | null {
  if (
    !Number.isInteger(input.year) ||
    input.year < MYANMAR_ERA_YEAR_MIN ||
    input.year > MYANMAR_ERA_YEAR_MAX ||
    !Number.isInteger(input.day) ||
    input.day < 1 ||
    input.day > 15
  ) {
    return null;
  }
  const monthName = resolveMonthName(input.month);
  if (!monthName) return null;
  if (
    input.moonPhase !== "waxing" &&
    input.moonPhase !== "full" &&
    input.moonPhase !== "waning" &&
    input.moonPhase !== "new"
  ) {
    return null;
  }
  if (input.moonPhase === "full" && input.day !== 15) return null;
  if (input.moonPhase === "waxing" && input.day > 14) return null;

  const span = getMyanmarYearMonths(input.year)?.get(monthName);
  if (!span) return null;
  const index =
    input.moonPhase === "waxing" || input.moonPhase === "full"
      ? input.day
      : 15 + input.day;
  if (index > span.length) return null;
  const candidate = jdnToLocalNoon(span.startJdn + index - 1);
  if (
    candidate.getFullYear() < SUPPORTED_YEAR_MIN ||
    candidate.getFullYear() > SUPPORTED_YEAR_MAX
  ) {
    return null;
  }
  // Verify with the forward engine; the walk only narrows the search.
  const converted = gregorianToMyanmar(candidate);
  return converted.eraYear === input.year &&
    converted.monthEn === monthName &&
    converted.moonPhase === input.moonPhase &&
    converted.fortnightDay === input.day
    ? candidate
    : null;
}

export function getMonthGrid(year: number, month: number, firstDay = 1) {
  const first = new Date(year, month, 1);
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const lead = (first.getDay() - firstDay + 7) % 7;
  const cells: { date: Date; inMonth: boolean }[] = [];

  for (let i = lead; i > 0; i--) {
    cells.push({
      date: new Date(year, month, 1 - i),
      inMonth: false,
    });
  }
  for (let day = 1; day <= daysInMonth; day++) {
    cells.push({ date: new Date(year, month, day), inMonth: true });
  }
  while (cells.length % 7 !== 0) {
    const last = cells[cells.length - 1].date;
    const date = new Date(last);
    date.setDate(date.getDate() + 1);
    cells.push({ date, inMonth: false });
  }
  return cells;
}

export function moonIcon(phase: MoonPhase): string {
  if (phase === "full") return "●";
  if (phase === "new") return "○";
  if (phase === "waxing") return "◔";
  return "◕";
}

export function getMyanmarMonthLength(
  eraYear: number,
  month: string,
): number | null {
  if (!Number.isInteger(eraYear)) return null;
  const monthName = resolveMonthName(month);
  if (!monthName) return null;
  return getMyanmarYearMonths(eraYear)?.get(monthName)?.length ?? null;
}

type LunarMonthSpan = { startJdn: number; length: 29 | 30 };
const YEAR_MONTHS_CACHE_LIMIT = 64;
const yearMonthsCache = new Map<number, Map<string, LunarMonthSpan> | null>();

function resolveMonthName(month: string): string | undefined {
  return MONTH_IDS[month]
    ? month
    : Object.entries(MONTH_IDS).find(([, id]) => id === month)?.[0];
}

function jdnToLocalNoon(jdn: number): Date {
  const civil = jdnToGregorianCivil(jdn);
  return new Date(civil.year, civil.month - 1, civil.day, 12);
}

/** 1-based day within the lunar month (waxing 1–15, then waning). */
function lunarDayIndex(date: MyanmarCalendarDate): number {
  return date.moonPhase === "waxing" || date.moonPhase === "full"
    ? date.fortnightDay
    : 15 + date.fortnightDay;
}

/**
 * Lunar months that occur in a Myanmar Era year, keyed by their label in
 * that year, with each month's true start and 29/30-day length. Walks month
 * by month from Myanmar New Year Day (about two conversions per month)
 * instead of scanning three Gregorian years day by day.
 */
function getMyanmarYearMonths(eraYear: number): Map<string, LunarMonthSpan> | null {
  if (yearMonthsCache.has(eraYear)) return yearMonthsCache.get(eraYear) ?? null;
  const start = getMyanmarNewYearJdn(eraYear);
  const end = getMyanmarNewYearJdn(eraYear + 1);
  let result: Map<string, LunarMonthSpan> | null = null;
  if (start !== null && end !== null && end > start) {
    result = new Map();
    let cursor = start;
    for (let guard = 0; cursor < end && guard < 16; guard++) {
      const current = gregorianToMyanmar(jdnToLocalNoon(cursor));
      if (current.eraYear !== eraYear) break;
      const monthStart = cursor - (lunarDayIndex(current) - 1);
      const probe = gregorianToMyanmar(jdnToLocalNoon(monthStart + 29));
      const length: 29 | 30 = lunarDayIndex(probe) === 30 ? 30 : 29;
      if (!result.has(current.monthEn)) {
        result.set(current.monthEn, { startJdn: monthStart, length });
      }
      cursor = monthStart + length;
    }
  }
  yearMonthsCache.set(eraYear, result);
  if (yearMonthsCache.size > YEAR_MONTHS_CACHE_LIMIT) {
    const oldest = yearMonthsCache.keys().next().value;
    if (oldest !== undefined) yearMonthsCache.delete(oldest);
  }
  return result;
}

export function findFullMoonMonthDate(
  gregorianYear: number,
  monthName: "Kason" | "Waso" | "Thadingyut" | "Tazaungmon" | "Tabaung",
): Date | null {
  for (let month = 0; month < 12; month++) {
    const days = new Date(gregorianYear, month + 1, 0).getDate();
    for (let day = 1; day <= days; day++) {
      const date = new Date(gregorianYear, month, day);
      const converted = gregorianToMyanmar(date);
      if (converted.monthEn === monthName && converted.moonPhase === "full") {
        return date;
      }
    }
  }
  return null;
}

export function findMyanmarMonthNames() {
  return [...MYANMAR_MONTH_NAMES];
}
