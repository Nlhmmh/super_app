import assert from "node:assert/strict";
import test from "node:test";
import { Mycal, validateFullMoonDay, validateWatatYear } from "mycal";

import {
  formatMyanmarEraAndMoon,
  gregorianCivilToJdn,
  gregorianToMyanmar,
  jdnToGregorianCivil,
  myanmarToGregorian,
  validateGregorianCivilDate,
} from "../utils/myanmarCalendar.ts";
import {
  CALENDAR_CORRECTIONS,
  CALENDAR_CORRECTION_VERSION,
} from "../utils/calendarCorrections.ts";
import { getMyanmarHolidaysAsync } from "../utils/myanmarHolidays.ts";

test("Myanmar Gregorian conversion formats Burmese waning and Myanmar Era labels", () => {
  const date = gregorianToMyanmar(new Date(2026, 11, 2));

  assert.equal(date.moonPhase, "waning");
  assert.equal(
    formatMyanmarEraAndMoon(date, true),
    "၁၃၈၈ မြန်မာသက္ကရာဇ် · လပြည့်ကျော် ၈",
  );
  assert.equal(formatMyanmarEraAndMoon(date, false), "1388 ME · waning 8");
});

test("Gregorian civil-date JDN conversion handles leap years and century rules", () => {
  assert.equal(gregorianCivilToJdn({ year: 2000, month: 2, day: 29 }), 2451604);
  assert.equal(gregorianCivilToJdn({ year: 1900, month: 3, day: 1 }), 2415080);
  assert.deepEqual(
    jdnToGregorianCivil(gregorianCivilToJdn({ year: 2026, month: 12, day: 2 })),
    { year: 2026, month: 12, day: 2 },
  );
  assert.equal(validateGregorianCivilDate(2024, 2, 29)?.day, 29);
  assert.equal(validateGregorianCivilDate(2023, 2, 29), null);
  assert.equal(validateGregorianCivilDate(1900, 2, 29), null);
  assert.equal(validateGregorianCivilDate(2000, 2, 29)?.day, 29);
});

test("Myanmar reverse conversion round-trips valid dates", () => {
  const original = new Date(2026, 11, 2, 12);
  const mm = gregorianToMyanmar(original);
  const reversed = myanmarToGregorian({
    year: mm.eraYear,
    month: mm.monthEn,
    moonPhase: mm.moonPhase,
    day: mm.fortnightDay,
  });

  assert.ok(reversed);
  assert.equal(
    gregorianToMyanmar(reversed as Date).gregorianKey,
    mm.gregorianKey,
  );
  assert.equal(
    myanmarToGregorian({
      year: mm.eraYear,
      month: mm.monthEn,
      moonPhase: "full",
      day: 14,
    }),
    null,
  );
});

test("Gregorian conversion is timezone-independent for civil-date selections", () => {
  const originalTimezone = process.env.TZ;
  try {
    const samples: [string, string, number, string][] = [];
    for (const timezone of [
      "America/Los_Angeles",
      "Asia/Yangon",
      "Pacific/Auckland",
      "Asia/Tokyo",
      "America/New_York",
      "UTC",
    ]) {
      process.env.TZ = timezone;
      const converted = gregorianToMyanmar(new Date(1991, 7, 29, 12));
      const raw = new Mycal("1991-08-29T12:00:00");
      const dateOnly = new Mycal("1991-08-29");
      samples.push([
        converted.gregorianKey,
        converted.moonPhase,
        converted.fortnightDay,
        converted.weekdayEn,
      ]);
      assert.deepEqual(
        [
          raw.year.en,
          raw.month.en,
          raw.day.mp.en,
          raw.day.fd.en,
          raw.weekday.en,
        ],
        ["1353", "Wagaung", "Waning", "4", "Thursday"],
      );
      assert.deepEqual(
        [
          dateOnly.year.en,
          dateOnly.month.en,
          dateOnly.day.mp.en,
          dateOnly.day.fd.en,
        ],
        ["1353", "Wagaung", "Waning", "4"],
      );
    }
    assert.deepEqual(
      samples,
      Array(6).fill(["1991-08-29", "waning", 4, "Thursday"]),
    );
  } finally {
    if (originalTimezone === undefined) delete process.env.TZ;
    else process.env.TZ = originalTimezone;
  }
});

test("1991 Myanmar dates match the reference calendar's month and moon sequence", () => {
  const samples = [
    [1, "Second Waso", "waning", 6],
    [11, "Wagaung", "waxing", 1],
    [25, "Wagaung", "full", 15],
    [29, "Wagaung", "waning", 4],
  ] as const;

  for (const [day, month, phase, fortnightDay] of samples) {
    const converted = gregorianToMyanmar(new Date(1991, 7, day, 12));
    assert.deepEqual(
      [converted.monthEn, converted.moonPhase, converted.fortnightDay],
      [month, phase, fortnightDay],
    );
  }
});

test("Forward conversion covers Gregorian 1900-2100 with valid Myanmar fields", () => {
  let count = 0;
  for (let year = 1900; year <= 2100; year++) {
    for (let month = 1; month <= 12; month++) {
      const civil = validateGregorianCivilDate(year, month, 1);
      if (!civil) continue;
      const days = new Date(year, month, 0).getDate();
      for (let day = 1; day <= days; day++) {
        const converted = gregorianToMyanmar(
          new Date(year, month - 1, day, 12),
        );
        assert.ok(converted.eraYear >= 1261 && converted.eraYear <= 1462);
        assert.ok(converted.fortnightDay >= 1 && converted.fortnightDay <= 15);
        assert.ok(
          ["waxing", "full", "waning", "new"].includes(converted.moonPhase),
        );
        count++;
      }
    }
  }
  assert.equal(count, 73414);
});

test("Documented mycal exception years are exposed and retained by the engine", () => {
  assert.equal(CALENDAR_CORRECTION_VERSION, "mycal-2.2.0-exceptions-1");
  assert.equal(CALENDAR_CORRECTIONS.length, 8);
  for (const correction of CALENDAR_CORRECTIONS) {
    if (correction.type === "watat") {
      const result = validateWatatYear(correction.year);
      assert.equal(result.isWatat, correction.correction === 1);
    } else {
      const result = validateFullMoonDay(correction.year);
      assert.equal(result.fullMoonValid, true);
    }
  }
});

test("Holiday year preparation is cancellable and produces a complete sorted result", async () => {
  let cancelled = false;
  const holidays = await getMyanmarHolidaysAsync(2026, () => cancelled);
  assert.ok(holidays.length >= 7);
  assert.deepEqual(
    holidays.map((holiday) => holiday.date),
    [...holidays.map((holiday) => holiday.date)].sort(),
  );

  cancelled = true;
  const cancelledResult = await getMyanmarHolidaysAsync(2027, () => cancelled);
  assert.deepEqual(cancelledResult, []);
});
