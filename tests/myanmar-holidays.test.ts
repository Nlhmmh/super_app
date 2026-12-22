import assert from "node:assert/strict";
import test from "node:test";

import { HOLIDAY_DATASETS, HOLIDAY_SOURCES } from "../data/myanmar-calendar/officialHolidays.ts";
import {
  addDaysToKey,
  countPublicHolidayDays,
  expandDateRange,
  getHolidaysForDate,
  getMyanmarHolidays,
  getMyanmarHolidaysAsync,
  getUpcomingHolidays,
  groupHolidays,
} from "../utils/myanmarHolidays.ts";
import {
  classifyCalendarDay,
  DEFAULT_HIGHLIGHTS,
  parseHighlightPreferences,
} from "../utils/myanmarCalendarClassification.ts";
import { gregorianToMyanmar, myanmarToGregorian, toDateKey } from "../utils/myanmarCalendar.ts";

const at = (y: number, m: number, d: number) => new Date(y, m - 1, d, 12);
const ids = (y: number, m: number, d: number) => getHolidaysForDate(at(y, m, d)).map((h) => h.id);

test("dataset records are well-formed, sourced and inside their year", () => {
  const sourceIds = new Set(HOLIDAY_SOURCES.map((s) => s.id));
  for (const dataset of HOLIDAY_DATASETS) {
    for (const record of dataset.records) {
      assert.match(record.startDate, /^\d{4}-\d{2}-\d{2}$/);
      assert.ok(record.startDate <= record.endDate, record.id);
      assert.ok(record.startDate.startsWith(String(dataset.year)), record.id);
      assert.ok(expandDateRange(record.startDate, record.endDate).length > 0, record.id);
      assert.ok(sourceIds.has(record.sourceId), record.sourceId);
      assert.ok(record.nameMy.length > 0 && record.nameEn.length > 0);
    }
  }
});

test("date-key arithmetic is timezone-safe across month, year and leap days", () => {
  assert.equal(addDaysToKey("2024-02-28", 1), "2024-02-29");
  assert.equal(addDaysToKey("2025-12-31", 1), "2026-01-01");
  assert.deepEqual(expandDateRange("2025-04-13", "2025-04-21").length, 9);
  assert.deepEqual(expandDateRange("2025-04-21", "2025-04-13"), []);
});

test("every day of a multi-day official period is a confirmed public holiday", () => {
  for (const day of expandDateRange("2025-04-13", "2025-04-21")) {
    const [y, m, d] = day.split("-").map(Number);
    const thingyan = getHolidaysForDate(at(y, m, d)).find((h) => h.id === "thingyan");
    assert.ok(thingyan, day);
    assert.equal(thingyan.status, "confirmed");
    assert.equal(thingyan.isPublicHoliday, true);
    assert.equal(thingyan.rangeStart, "2025-04-13");
    assert.equal(thingyan.rangeEnd, "2025-04-21");
  }
  assert.ok(!ids(2025, 4, 22).includes("thingyan"));
});

test("official records supersede the calculated occasion they cover", () => {
  // Thadingyut full moon 2025-10-06 is inside the official 5–7 Oct period.
  const day = getHolidaysForDate(at(2025, 10, 6));
  assert.deepEqual(day.map((h) => h.id), ["thadingyut"]);
});

test("overlapping occasions on one date are all retained", () => {
  const day = getHolidaysForDate(at(2026, 3, 2));
  assert.deepEqual(new Set(day.map((h) => h.id)), new Set(["peasants-day", "tabaung-full-moon"]));
  const groups = groupHolidays(getMyanmarHolidays(2026));
  assert.ok(groups.some((g) => g.id === "peasants-day"));
  assert.ok(groups.some((g) => g.id === "tabaung-full-moon"));
});

test("Waso full moon falls in Second Waso in a watat year", () => {
  assert.equal(gregorianToMyanmar(at(2026, 7, 29)).monthId, "second-waso");
  assert.ok(ids(2026, 7, 29).includes("waso-full-moon"));
  // First Waso full moon (29 Jun 2026) is not the Waso holiday.
  assert.ok(!ids(2026, 6, 29).includes("waso-full-moon"));
});

test("years without a dataset use provisional rules, never confirmed", async () => {
  const holidays = await getMyanmarHolidaysAsync(2030);
  assert.ok(holidays.length > 10);
  assert.ok(holidays.every((h) => h.status !== "confirmed"));
  const independence = holidays.find((h) => h.id === "independence-day");
  assert.equal(independence?.status, "provisional");
  assert.equal(independence?.date, "2030-01-04");
  // Calculated Thingyan of the same Gregorian year is present and linked as a range.
  const thingyan = holidays.filter((h) => h.id === "thingyan");
  assert.ok(thingyan.length >= 2);
  assert.ok(thingyan.every((h) => h.date.startsWith("2030-04")));
  assert.equal(new Set(thingyan.map((h) => h.rangeStart)).size, 1);
  assert.equal(countPublicHolidayDays(holidays), 0);
  // Gazette-only holidays are never invented for unannounced years.
  assert.ok(!holidays.some((h) => h.id === "chinese-new-year" || h.id === "eid-al-adha"));
});

test("public holiday day counts are unique by date", () => {
  const holidays = getMyanmarHolidays(2027);
  const days = countPublicHolidayDays(holidays);
  assert.equal(days, 32); // 34 announced minus Eid/Deepavali (to be dated)
  assert.equal(countPublicHolidayDays(getMyanmarHolidays(2026), "provisional"), 29);
});

test("groupHolidays merges consecutive days of one period", () => {
  const groups = groupHolidays(getMyanmarHolidays(2027)).filter((g) => g.id === "thingyan");
  assert.equal(groups.length, 1);
  assert.equal(groups[0].dayCount, 9);
  assert.equal(groups[0].startDate, "2027-04-10");
});

test("upcoming holidays start at the given date and respect cancellation", async () => {
  const upcoming = await getUpcomingHolidays(at(2026, 12, 23), 3);
  assert.equal(upcoming[0].id, "christmas-day");
  assert.ok(upcoming.every((h) => h.date >= "2026-12-23"));
  let cancelled = true;
  assert.deepEqual(await getUpcomingHolidays(at(2026, 1, 1), 3, () => cancelled), []);
  cancelled = false;
});

test("day classification follows background priority and keeps markers", () => {
  const publicDay = getHolidaysForDate(at(2025, 7, 9)); // Waso full moon: also Sabbath
  const both = classifyCalendarDay({ holidays: publicDay, sabbath: "sabbath", hasPersonalEvent: true });
  assert.equal(both.tone, "public");
  assert.equal(both.markers.sabbath, true);
  assert.equal(both.markers.personalEvent, true);

  assert.equal(classifyCalendarDay({ holidays: [], sabbath: "eve", hasPersonalEvent: true }).tone, "sabbathEve");
  // Traditional festival outranks Sabbath; the Sabbath marker is kept.
  const synthetic = classifyCalendarDay({
    holidays: [{ ...publicDay[0], isPublicHoliday: false, status: "calculated" }],
    sabbath: "sabbath",
    hasPersonalEvent: false,
  });
  assert.equal(synthetic.tone, "festival");
  assert.equal(synthetic.markers.sabbath, true);
  assert.equal(classifyCalendarDay({ holidays: [], sabbath: null, hasPersonalEvent: true }).tone, "event");
  assert.equal(classifyCalendarDay({ holidays: [], sabbath: null, hasPersonalEvent: false }).tone, "normal");
  const provisional = classifyCalendarDay({ holidays: getHolidaysForDate(at(2030, 1, 4)), sabbath: null, hasPersonalEvent: false });
  assert.equal(provisional.tone, "publicProvisional");
  const hidden = classifyCalendarDay({
    holidays: publicDay, sabbath: "sabbath", hasPersonalEvent: false,
    preferences: { ...DEFAULT_HIGHLIGHTS, publicHolidays: false },
  });
  assert.equal(hidden.tone, "sabbath");
});

test("highlight preferences migrate the legacy observance switch and validate input", () => {
  assert.deepEqual(parseHighlightPreferences(null, null), DEFAULT_HIGHLIGHTS);
  assert.equal(parseHighlightPreferences(null, "false").sabbath, false);
  assert.equal(parseHighlightPreferences(null, "false").personalEvents, true);
  assert.equal(parseHighlightPreferences('{"sabbath":false,"festivals":"no"}', null).sabbath, false);
  assert.equal(parseHighlightPreferences('{"sabbath":false,"festivals":"no"}', null).festivals, true);
  assert.deepEqual(parseHighlightPreferences("not json", null), DEFAULT_HIGHLIGHTS);
});

test("Gregorian ⇄ Myanmar conversion round-trips across a watat year", () => {
  for (let offset = 0; offset < 400; offset += 7) {
    const date = at(2026, 1, 1);
    date.setDate(date.getDate() + offset);
    const mm = gregorianToMyanmar(date);
    const back = myanmarToGregorian({ year: mm.eraYear, month: mm.monthEn, moonPhase: mm.moonPhase, day: mm.fortnightDay });
    assert.ok(back, toDateKey(date));
    assert.equal(toDateKey(back), toDateKey(date));
  }
});

test("Tagu days before Myanmar New Year are Late Tagu, so dates are unique", () => {
  const late = gregorianToMyanmar(at(2026, 4, 9));
  assert.equal(late.monthId, "late-tagu");
  assert.equal(late.eraYear, 1387);
  assert.equal(late.monthMy.startsWith("နှောင်း"), true);
  assert.equal(gregorianToMyanmar(at(2025, 4, 20)).monthId, "tagu");
  assert.equal(gregorianToMyanmar(at(2026, 4, 17)).monthId, "kason"); // New Year Day 1388 is not "late"
  const back = myanmarToGregorian({ year: 1387, month: "Late Tagu", moonPhase: "waning", day: 8 });
  assert.equal(back && toDateKey(back), "2026-04-09");
});
