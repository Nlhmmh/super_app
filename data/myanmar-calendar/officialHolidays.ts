/**
 * Bundled Myanmar public holiday datasets (offline).
 *
 * Provenance policy:
 * - `confirmed`: read on a government-hosted page, or in a news report that
 *   reproduces the State Gazette list for the year.
 * - `provisional`: only aggregator/secondary sources were available, or the
 *   day was announced separately and not read in an official text.
 * No primary State Gazette notification text was readable when these were
 * compiled; notification numbers are therefore not recorded. Update a year by
 * editing its records and `lastVerified`; the resolver needs no changes.
 * Burmese names are standard Myanmar usage, not copied from official text.
 */
import type {
  HolidayCategory,
  HolidaySource,
  HolidayYearDataset,
  OfficialHolidayRecord,
  OfficialHolidayStatus,
} from "./holidayTypes.ts";

export const HOLIDAY_DATASET_VERSION = "2026.12.23-1";
const VERIFIED_ON = "2026-12-23";

export const HOLIDAY_SOURCES: readonly HolidaySource[] = [
  {
    id: "maccs-2025",
    title: "National Holidays",
    url: "https://www.maccs.gov.mm/National%20Holidays",
    publisher: "Myanmar Customs (MACCS), Government of Myanmar",
    authority: "primary",
  },
  {
    id: "star-2027",
    title: "Myanmar to have 34 public holidays in 2027, including nine-day Thingyan break",
    url: "https://www.thestar.com.my/aseanplus/aseanplus-news/2026/10/31/myanmar-to-have-34-public-holidays-in-2027-including-nine-day-thingyan-break",
    publisher: "The Star / Eleven Media (reporting the State Gazette)",
    authority: "secondary",
    publishedOn: "2026-10-31",
  },
  {
    id: "mln-2026",
    title: "There will be 32 public holidays in 2026",
    url: "https://www.myanmarlabournews.com/en/posts/there-will-be-32-public-holidays-in-2026",
    publisher: "Myanmar Labour News",
    authority: "secondary",
    publishedOn: "2025-12-31",
  },
  {
    id: "officeholidays",
    title: "Public holidays in Myanmar",
    url: "https://www.officeholidays.com/countries/myanmar",
    publisher: "Office Holidays (aggregator, cross-check only)",
    authority: "secondary",
  },
  {
    id: "nation-cny-2024",
    title: "Myanmar adds Chinese New Year to public holidays from 2025",
    url: "https://www.nationthailand.com/news/world/40039542",
    publisher: "Nation Thailand",
    authority: "secondary",
    publishedOn: "2024-07-09",
  },
];

type Draft = [
  id: string,
  start: string,
  end: string,
  nameEn: string,
  nameMy: string,
  category: HolidayCategory,
  status: OfficialHolidayStatus,
  sourceId: string,
  extra?: { observanceIds?: string[]; note?: string },
];

function records(drafts: Draft[]): OfficialHolidayRecord[] {
  return drafts.map(([id, startDate, endDate, nameEn, nameMy, category, status, sourceId, extra]) => ({
    id,
    nameEn,
    nameMy,
    startDate,
    endDate,
    category,
    isPublicHoliday: true,
    status,
    sourceId,
    lastVerified: VERIFIED_ON,
    observanceIds: extra?.observanceIds,
    note: extra?.note,
  }));
}

const N = {
  newYear: ["International New Year's Day", "အပြည်ပြည်ဆိုင်ရာ နှစ်သစ်ကူးနေ့"],
  independence: ["Independence Day", "လွတ်လပ်ရေးနေ့"],
  karen: ["Karen New Year Day", "ကရင်နှစ်သစ်ကူးနေ့"],
  chinese: ["Chinese New Year", "တရုတ်နှစ်သစ်ကူးနေ့"],
  union: ["Union Day", "ပြည်ထောင်စုနေ့"],
  peasants: ["Peasants' Day", "တောင်သူလယ်သမားနေ့"],
  tabaung: ["Full Moon Day of Tabaung", "တပေါင်းလပြည့်နေ့"],
  armed: ["Armed Forces Day", "တပ်မတော်နေ့"],
  thingyan: ["Thingyan and Myanmar New Year holidays", "သင်္ကြန်နှင့် မြန်မာနှစ်သစ် ရုံးပိတ်ရက်များ"],
  labour: ["Labour Day", "အလုပ်သမားနေ့"],
  kason: ["Full Moon Day of Kason", "ကဆုန်လပြည့် ဗုဒ္ဓနေ့"],
  eid: ["Eid al-Adha", "အိဒ်နေ့"],
  waso: ["Full Moon Day of Waso", "ဝါဆိုလပြည့် ဓမ္မစကြာနေ့"],
  martyrs: ["Martyrs' Day", "အာဇာနည်နေ့"],
  thadingyut: ["Thadingyut holidays", "သီတင်းကျွတ် ရုံးပိတ်ရက်များ"],
  deepavali: ["Deepavali", "ဒီပါဝလီနေ့"],
  tazaungdaing: ["Tazaungdaing holidays", "တန်ဆောင်တိုင် ရုံးပိတ်ရက်များ"],
  national: ["National Day", "အမျိုးသားနေ့"],
  christmas: ["Christmas Day", "ခရစ္စမတ်နေ့"],
} as const;

const THINGYAN_IDS = { observanceIds: ["thingyan", "thingyan-eve", "myanmar-new-year", "tagu-waxing-1"] };

function d(
  id: string,
  start: string,
  end: string,
  name: readonly [string, string],
  category: HolidayCategory,
  status: OfficialHolidayStatus,
  sourceId: string,
  extra?: Draft[8],
): Draft {
  return [id, start, end, name[0], name[1], category, status, sourceId, extra];
}

export const HOLIDAY_DATASETS: readonly HolidayYearDataset[] = [
  {
    year: 2024,
    announced: true,
    lastVerified: VERIFIED_ON,
    sourceIds: ["officeholidays", "nation-cny-2024"],
    notes: [
      "Only aggregator sources were readable; all 2024 days are provisional.",
      "An aggregator's 31 December entry was not included: no supporting source.",
      "Tazaungdaing is normally two days; only the full-moon day was listed.",
    ],
    records: records([
      d("new-year-day", "2024-01-01", "2024-01-01", N.newYear, "international", "provisional", "officeholidays"),
      d("independence-day", "2024-01-04", "2024-01-04", N.independence, "national", "provisional", "officeholidays"),
      d("karen-new-year", "2024-01-11", "2024-01-11", N.karen, "ethnic", "provisional", "officeholidays"),
      d("union-day", "2024-02-12", "2024-02-12", N.union, "national", "provisional", "officeholidays"),
      d("peasants-day", "2024-03-02", "2024-03-02", N.peasants, "national", "provisional", "officeholidays"),
      d("tabaung-full-moon", "2024-03-24", "2024-03-24", N.tabaung, "religious", "provisional", "officeholidays"),
      d("armed-forces-day", "2024-03-27", "2024-03-27", N.armed, "national", "provisional", "officeholidays"),
      d("thingyan", "2024-04-13", "2024-04-21", N.thingyan, "cultural", "provisional", "officeholidays", THINGYAN_IDS),
      d("labour-day", "2024-05-01", "2024-05-01", N.labour, "international", "provisional", "officeholidays"),
      d("kason-full-moon", "2024-05-22", "2024-05-22", N.kason, "religious", "provisional", "officeholidays"),
      d("eid-al-adha", "2024-06-17", "2024-06-17", N.eid, "religious", "provisional", "officeholidays", { note: "Announced separately; date subject to change." }),
      d("martyrs-day", "2024-07-19", "2024-07-19", N.martyrs, "national", "provisional", "officeholidays"),
      d("waso-full-moon", "2024-07-20", "2024-07-20", N.waso, "religious", "provisional", "officeholidays"),
      d("thadingyut", "2024-10-16", "2024-10-18", N.thadingyut, "religious", "provisional", "officeholidays", { observanceIds: ["thadingyut-full-moon"] }),
      d("deepavali", "2024-11-01", "2024-11-01", N.deepavali, "religious", "provisional", "officeholidays", { note: "Announced separately; date subject to change." }),
      d("tazaungdaing", "2024-11-15", "2024-11-15", N.tazaungdaing, "religious", "provisional", "officeholidays", { observanceIds: ["tazaungdaing-full-moon"] }),
      d("national-day", "2024-11-25", "2024-11-25", N.national, "national", "provisional", "officeholidays"),
      d("christmas-day", "2024-12-25", "2024-12-25", N.christmas, "religious", "provisional", "officeholidays"),
      d("karen-new-year", "2024-12-30", "2024-12-30", N.karen, "ethnic", "provisional", "officeholidays"),
    ]),
  },
  {
    year: 2025,
    announced: true,
    lastVerified: VERIFIED_ON,
    sourceIds: ["maccs-2025", "officeholidays"],
    notes: [
      "Read from the Myanmar Customs government holiday page (no notification number shown).",
      "Kason full moon (11 May) is missing from that page and comes from an aggregator: provisional.",
      "Aggregators list Waso on 10 Jul and National Day on 15 Nov; the government page (9 Jul, 14 Nov) was used.",
      "Eid al-Adha and Deepavali were announced separately and not read in official text: provisional.",
    ],
    records: records([
      d("new-year-day", "2025-01-01", "2025-01-01", N.newYear, "international", "confirmed", "maccs-2025"),
      d("independence-day", "2025-01-04", "2025-01-04", N.independence, "national", "confirmed", "maccs-2025"),
      d("chinese-new-year", "2025-01-29", "2025-01-29", N.chinese, "cultural", "confirmed", "maccs-2025"),
      d("union-day", "2025-02-12", "2025-02-12", N.union, "national", "confirmed", "maccs-2025"),
      d("peasants-day", "2025-03-02", "2025-03-02", N.peasants, "national", "confirmed", "maccs-2025"),
      d("tabaung", "2025-03-12", "2025-03-14", ["Tabaung holidays", "တပေါင်းပွဲတော် ရုံးပိတ်ရက်များ"], "religious", "confirmed", "maccs-2025", { observanceIds: ["tabaung-full-moon"] }),
      d("armed-forces-day", "2025-03-27", "2025-03-27", N.armed, "national", "confirmed", "maccs-2025"),
      d("thingyan", "2025-04-13", "2025-04-21", N.thingyan, "cultural", "confirmed", "maccs-2025", THINGYAN_IDS),
      d("labour-day", "2025-05-01", "2025-05-01", N.labour, "international", "confirmed", "maccs-2025"),
      d("kason-full-moon", "2025-05-11", "2025-05-11", N.kason, "religious", "provisional", "officeholidays"),
      d("eid-al-adha", "2025-06-07", "2025-06-07", N.eid, "religious", "provisional", "officeholidays"),
      d("waso-full-moon", "2025-07-09", "2025-07-09", N.waso, "religious", "confirmed", "maccs-2025"),
      d("martyrs-day", "2025-07-19", "2025-07-19", N.martyrs, "national", "confirmed", "maccs-2025"),
      d("thadingyut", "2025-10-05", "2025-10-07", N.thadingyut, "religious", "confirmed", "maccs-2025", { observanceIds: ["thadingyut-full-moon"] }),
      d("deepavali", "2025-10-20", "2025-10-20", N.deepavali, "religious", "provisional", "officeholidays", { note: "Reported as a separately declared holiday; official text not read." }),
      d("tazaungdaing", "2025-11-03", "2025-11-04", N.tazaungdaing, "religious", "confirmed", "maccs-2025", { observanceIds: ["tazaungdaing-full-moon"] }),
      d("national-day", "2025-11-14", "2025-11-14", N.national, "national", "confirmed", "maccs-2025"),
      d("karen-new-year", "2025-12-19", "2025-12-19", N.karen, "ethnic", "confirmed", "maccs-2025"),
      d("christmas-day", "2025-12-25", "2025-12-26", ["Christmas holidays", "ခရစ္စမတ် ရုံးပိတ်ရက်များ"], "religious", "confirmed", "maccs-2025"),
    ]),
  },
  {
    year: 2026,
    announced: true,
    lastVerified: VERIFIED_ON,
    sourceIds: ["mln-2026", "officeholidays"],
    notes: [
      "Announced around 31 Dec 2025 (32 days). The official notification was not readable; all 2026 days are provisional.",
      "Myanmar Labour News: Union Day 12–13 Feb, Chinese New Year 16–17 Feb, 9-day Thingyan, 3-day Thadingyut, 2-day Tazaungdaing, Karen New Year not listed; exact dates from an aggregator.",
      "Full moon of Tabaung falls on 2 Mar, the same day as Peasants' Day (matches the lunar calculation).",
      "Eid al-Adha and Deepavali were to be announced separately; no confirmed dates, not included.",
    ],
    records: records([
      d("new-year-day", "2026-01-01", "2026-01-02", N.newYear, "international", "provisional", "officeholidays"),
      d("independence-day", "2026-01-04", "2026-01-04", N.independence, "national", "provisional", "officeholidays"),
      d("union-day", "2026-02-12", "2026-02-13", N.union, "national", "provisional", "mln-2026"),
      d("chinese-new-year", "2026-02-16", "2026-02-17", N.chinese, "cultural", "provisional", "mln-2026"),
      d("peasants-day", "2026-03-02", "2026-03-02", N.peasants, "national", "provisional", "officeholidays"),
      d("tabaung-full-moon", "2026-03-02", "2026-03-02", N.tabaung, "religious", "provisional", "officeholidays"),
      d("armed-forces-day", "2026-03-27", "2026-03-27", N.armed, "national", "provisional", "officeholidays"),
      d("thingyan", "2026-04-11", "2026-04-19", N.thingyan, "cultural", "provisional", "officeholidays", THINGYAN_IDS),
      d("kason-full-moon", "2026-04-30", "2026-04-30", N.kason, "religious", "provisional", "officeholidays"),
      d("labour-day", "2026-05-01", "2026-05-01", N.labour, "international", "provisional", "officeholidays"),
      d("martyrs-day", "2026-07-19", "2026-07-19", N.martyrs, "national", "provisional", "officeholidays"),
      d("waso-full-moon", "2026-07-29", "2026-07-29", N.waso, "religious", "provisional", "officeholidays"),
      d("thadingyut", "2026-10-25", "2026-10-27", N.thadingyut, "religious", "provisional", "officeholidays", { observanceIds: ["thadingyut-full-moon"] }),
      d("tazaungdaing", "2026-11-23", "2026-11-24", N.tazaungdaing, "religious", "provisional", "officeholidays", { observanceIds: ["tazaungdaing-full-moon"] }),
      d("national-day", "2026-12-04", "2026-12-04", N.national, "national", "provisional", "officeholidays"),
      d("christmas-day", "2026-12-25", "2026-12-25", N.christmas, "religious", "provisional", "officeholidays"),
    ]),
  },
  {
    year: 2027,
    announced: true,
    lastVerified: VERIFIED_ON,
    sourceIds: ["star-2027"],
    notes: [
      "From a 31 Oct 2026 news report reproducing the State Gazette list (34 days); notification number not shown.",
      "Eid al-Adha and Deepavali (1 day each) are to be announced; not included until dated.",
      "The report names 22–23 Nov 'National Victory Day holidays', which appears to replace National Day.",
      "An aggregator lists Chinese New Year on 6 Feb; the Gazette report (7 Feb) was used.",
    ],
    records: records([
      d("new-year-day", "2027-01-01", "2027-01-01", N.newYear, "international", "confirmed", "star-2027"),
      d("independence-day", "2027-01-04", "2027-01-04", N.independence, "national", "confirmed", "star-2027"),
      d("karen-new-year", "2027-01-08", "2027-01-08", N.karen, "ethnic", "confirmed", "star-2027"),
      d("chinese-new-year", "2027-02-07", "2027-02-07", N.chinese, "cultural", "confirmed", "star-2027"),
      d("union-day", "2027-02-12", "2027-02-12", N.union, "national", "confirmed", "star-2027"),
      d("peasants-day", "2027-03-01", "2027-03-02", ["Peasants' Day holidays", "တောင်သူလယ်သမားနေ့ ရုံးပိတ်ရက်များ"], "national", "confirmed", "star-2027"),
      d("tabaung-full-moon", "2027-03-22", "2027-03-22", N.tabaung, "religious", "confirmed", "star-2027"),
      d("armed-forces-day", "2027-03-27", "2027-03-27", N.armed, "national", "confirmed", "star-2027"),
      d("thingyan", "2027-04-10", "2027-04-18", N.thingyan, "cultural", "confirmed", "star-2027", THINGYAN_IDS),
      d("labour-day", "2027-05-01", "2027-05-01", N.labour, "international", "confirmed", "star-2027"),
      d("kason-full-moon", "2027-05-20", "2027-05-21", ["Full Moon of Kason holidays", "ကဆုန်လပြည့် ရုံးပိတ်ရက်များ"], "religious", "confirmed", "star-2027"),
      d("waso-full-moon", "2027-07-18", "2027-07-18", N.waso, "religious", "confirmed", "star-2027"),
      d("martyrs-day", "2027-07-19", "2027-07-19", N.martyrs, "national", "confirmed", "star-2027"),
      d("thadingyut", "2027-10-14", "2027-10-16", N.thadingyut, "religious", "confirmed", "star-2027", { observanceIds: ["thadingyut-full-moon"] }),
      d("tazaungdaing", "2027-11-13", "2027-11-13", N.tazaungdaing, "religious", "confirmed", "star-2027", { observanceIds: ["tazaungdaing-full-moon"] }),
      d("national-day", "2027-11-22", "2027-11-23", ["National Victory Day holidays", "အမျိုးသားနေ့ ရုံးပိတ်ရက်များ"], "national", "confirmed", "star-2027", { note: "Name as reported; Burmese name not verified." }),
      d("christmas-day", "2027-12-25", "2027-12-25", N.christmas, "religious", "confirmed", "star-2027"),
      d("karen-new-year", "2027-12-27", "2027-12-28", ["Karen New Year holidays", "ကရင်နှစ်သစ်ကူး ရုံးပိတ်ရက်များ"], "ethnic", "confirmed", "star-2027"),
    ]),
  },
];
