import {
  gregorianToMyanmar,
  toDateKey,
} from "./myanmarCalendar.ts";
import { Mycal } from "mycal";

export type HolidayType = "public" | "religious" | "festival";
export type HolidayStatus = "confirmed" | "tentative";

export type MyanmarHoliday = {
  date: string;
  nameEn: string;
  nameMy: string;
  descriptionEn: string;
  descriptionMy: string;
  type: HolidayType;
  status: HolidayStatus;
};

const holidayCache = new Map<number, MyanmarHoliday[]>();
const holidayDateCache = new Map<string, MyanmarHoliday[]>();
const thingyanCache = new Map<number, MyanmarHoliday[]>();
const HOLIDAY_DATE_CACHE_LIMIT = 4096;
const fixedHolidays = [
  [1, 1, "New Year's Day", "နှစ်သစ်ကူးနေ့", "public"],
  [1, 4, "Independence Day", "လွတ်လပ်ရေးနေ့", "public"],
  [2, 12, "Union Day", "ပြည်ထောင်စုနေ့", "public"],
  [3, 2, "Peasants' Day", "တောင်သူလယ်သမားနေ့", "public"],
  [3, 27, "Armed Forces Day", "တပ်မတော်နေ့", "public"],
  [7, 19, "Martyrs' Day", "အာဇာနည်နေ့", "public"],
  [12, 25, "Christmas Day", "ခရစ္စမတ်နေ့", "public"],
] as const;

export function getMyanmarHolidays(year: number): MyanmarHoliday[] {
  const cached = holidayCache.get(year);
  if (cached) return cached;

  const holidays: MyanmarHoliday[] = [];
  for (const [month, day, nameEn, nameMy, type] of fixedHolidays) {
    holidays.push({
      date: toDateKey(new Date(year, month - 1, day)),
      nameEn,
      nameMy,
      descriptionEn: "Official Myanmar public holiday.",
      descriptionMy: "မြန်မာနိုင်ငံ၏ တရားဝင် အများပြည်သူအားလပ်ရက်။",
      type,
      status: "confirmed",
    });
  }

  for (let month = 0; month < 12; month++) {
    const days = new Date(year, month + 1, 0).getDate();
    for (let day = 1; day <= days; day++) {
      const date = new Date(year, month, day);
      const mm = gregorianToMyanmar(date);
      const holiday = getMyanmarHolidayForDate(date, mm);
      if (holiday) holidays.push(holiday);
    }
  }

  holidays.push(...getThingyanHolidays(year));

  const result = finalizeHolidays(holidays);
  holidayCache.set(year, result);
  return result;
}

export async function getMyanmarHolidaysAsync(
  year: number,
  shouldCancel: () => boolean = () => false,
): Promise<MyanmarHoliday[]> {
  const cached = holidayCache.get(year);
  if (cached) return cached;

  const holidays: MyanmarHoliday[] = [];
  for (const [month, day, nameEn, nameMy, type] of fixedHolidays) {
    if (shouldCancel()) return [];
    holidays.push({
      date: toDateKey(new Date(year, month - 1, day, 12)),
      nameEn,
      nameMy,
      descriptionEn: "Official Myanmar public holiday.",
      descriptionMy: "မြန်မာနိုင်ငံ၏ တရားဝင် အများပြည်သူအားလပ်ရက်။",
      type,
      status: "confirmed",
    });
  }

  holidays.push(...getThingyanHolidays(year));

  const start = new Date(year, 0, 1, 12);
  const end = new Date(year + 1, 0, 1, 12);
  let processed = 0;
  for (
    const date = start;
    date < end;
    date.setDate(date.getDate() + 1)
  ) {
    if (shouldCancel()) return [];
    const mm = gregorianToMyanmar(date);
    const holiday = getMyanmarHolidayForDate(date, mm);
    if (holiday) holidays.push(holiday);
    processed++;
    if (processed % 30 === 0) {
      await new Promise<void>((resolve) => setTimeout(resolve, 0));
    }
  }

  const result = finalizeHolidays(holidays);
  holidayCache.set(year, result);
  return result;
}

function getThingyanHolidays(year: number): MyanmarHoliday[] {
  const cached = thingyanCache.get(year);
  if (cached) return cached;

  const thingyan = new Mycal(`${year}-04-14`).thingyan;
  const holidays: MyanmarHoliday[] = [];
  for (const key of ["akya", "akyat", "atat", "new_year_day"]) {
    const value = thingyan[key as keyof typeof thingyan];
    const values = Array.isArray(value) ? value : [value];
    for (const raw of values) {
      if (typeof raw !== "string") continue;
      const match = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(raw);
      if (!match) continue;
      const date = new Date(
        Number(match[3]),
        Number(match[1]) - 1,
        Number(match[2]),
      );
      if (date.getFullYear() === year) {
        holidays.push(
          makeHoliday(date, "Thingyan Festival", "သင်္ကြန်ပွဲတော်", "festival"),
        );
      }
    }
  }

  const result = finalizeHolidays(holidays);
  thingyanCache.set(year, result);
  return result;
}

function getMyanmarHolidayForDate(
  date: Date,
  mm: ReturnType<typeof gregorianToMyanmar>,
): MyanmarHoliday | null {
  if (mm.moonPhase === "full") {
    if (mm.monthEn === "Thadingyut") {
      return makeHoliday(date, "Full Moon Day of Thadingyut", "သီတင်းကျွတ်လပြည့်နေ့", "religious");
    }
    if (mm.monthEn === "Tazaungmon") {
      return makeHoliday(date, "Full Moon Day of Tazaungmon", "တန်ဆောင်မုန်းလပြည့်နေ့", "religious");
    }
    if (mm.monthEn === "Kason") {
      return makeHoliday(date, "Full Moon Day of Kason", "ကဆုန်လပြည့်နေ့", "religious");
    }
    if (mm.monthEn === "Waso" || mm.monthEn === "First Waso") {
      return makeHoliday(date, "Full Moon Day of Waso", "ဝါဆိုလပြည့်နေ့", "religious");
    }
    if (mm.monthEn === "Tabaung") {
      return makeHoliday(date, "Tabaung Festival", "တပေါင်းပွဲတော်", "festival");
    }
  }

  if (mm.monthEn === "Tagu" && mm.fortnightDay === 1 && mm.moonPhase === "waxing") {
    return makeHoliday(date, "Myanmar New Year", "မြန်မာနှစ်ဆန်းတစ်ရက်နေ့", "festival");
  }

  return null;
}

function finalizeHolidays(holidays: MyanmarHoliday[]): MyanmarHoliday[] {
  return holidays
    .filter((holiday, index, all) =>
      all.findIndex(
        (item) => item.date === holiday.date && item.nameEn === holiday.nameEn,
      ) === index,
    )
    .sort((a, b) => a.date.localeCompare(b.date));
}

function makeHoliday(
  date: Date,
  nameEn: string,
  nameMy: string,
  type: HolidayType,
): MyanmarHoliday {
  return {
    date: toDateKey(date),
    nameEn,
    nameMy,
    descriptionEn:
      type === "religious"
        ? "Traditional Buddhist religious occasion; confirmation status may vary."
        : "Traditional Myanmar cultural occasion.",
    descriptionMy:
      type === "religious"
        ? "ရိုးရာဗုဒ္ဓဘာသာ အခမ်းအနားဖြစ်ပြီး တရားဝင်အတည်ပြုမှုကွဲပြားနိုင်သည်။"
        : "မြန်မာရိုးရာ ယဉ်ကျေးမှုပွဲတော်။",
    type,
    status: type === "public" ? "confirmed" : "tentative",
  };
}

export async function getUpcomingHolidays(
  from: Date,
  count = 10,
  shouldCancel: () => boolean = () => false,
): Promise<MyanmarHoliday[]> {
  const startKey = toDateKey(from);
  const holidays: MyanmarHoliday[] = [];

  await new Promise<void>((resolve) => setTimeout(resolve, 0));

  const date = new Date(from);
  let daysProcessed = 0;
  while (date.getFullYear() <= from.getFullYear() + 2) {
    if (shouldCancel()) return [];

    holidays.push(
      ...getHolidaysForDate(date).filter((holiday) => holiday.date >= startKey),
    );
    if (holidays.length >= count) return holidays.slice(0, count);

    date.setDate(date.getDate() + 1);
    daysProcessed++;
    if (daysProcessed % 30 === 0) {
      await new Promise<void>((resolve) => setTimeout(resolve, 0));
    }
  }

  return holidays;
}

export function getHolidaysForDate(
  date: Date,
): MyanmarHoliday[] {
  const key = toDateKey(date);
  const cached = holidayDateCache.get(key);
  if (cached) return cached;

  const year = date.getFullYear();
  const yearCache = holidayCache.get(year);
  if (yearCache) {
    const holidays = yearCache.filter((holiday) => holiday.date === key);
    cacheHolidaysForDate(key, holidays);
    return holidays;
  }

  const holidays: MyanmarHoliday[] = fixedHolidays
    .filter(([month, day]) => toDateKey(new Date(year, month - 1, day)) === key)
    .map(([month, day, nameEn, nameMy, type]) => ({
      date: toDateKey(new Date(year, month - 1, day)),
      nameEn,
      nameMy,
      descriptionEn: "Official Myanmar public holiday.",
      descriptionMy: "မြန်မာနိုင်ငံ၏ တရားဝင် အများပြည်သူအားလပ်ရက်။",
      type,
      status: "confirmed" as const,
    }));
  const myanmarHoliday = getMyanmarHolidayForDate(
    date,
    gregorianToMyanmar(date),
  );
  if (myanmarHoliday) holidays.push(myanmarHoliday);
  holidays.push(
    ...getThingyanHolidays(year).filter((holiday) => holiday.date === key),
  );

  const result = finalizeHolidays(holidays);
  cacheHolidaysForDate(key, result);
  return result;
}

function cacheHolidaysForDate(key: string, holidays: MyanmarHoliday[]): void {
  holidayDateCache.set(key, holidays);
  if (holidayDateCache.size > HOLIDAY_DATE_CACHE_LIMIT) {
    const oldestKey = holidayDateCache.keys().next().value;
    if (oldestKey !== undefined) holidayDateCache.delete(oldestKey);
  }
}
