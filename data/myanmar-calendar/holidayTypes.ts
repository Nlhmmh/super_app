/**
 * Types for the bundled, source-documented Myanmar public holiday datasets.
 * Dates are date-only `YYYY-MM-DD` strings in Myanmar civil time
 * (Asia/Yangon). They are never parsed with `new Date(string)`, which would
 * read them as UTC midnight and shift the day in western timezones.
 */

export type HolidayCategory =
  | "national"
  | "religious"
  | "cultural"
  | "ethnic"
  | "international";

export type OfficialHolidayStatus = "confirmed" | "provisional";

export type OfficialHolidayRecord = {
  /** Stable id, unique within a year (e.g. `thingyan`, `independence-day`). */
  id: string;
  nameEn: string;
  nameMy: string;
  /** Inclusive date-only range. */
  startDate: string;
  endDate: string;
  category: HolidayCategory;
  /** True when the government declared these days public holidays. */
  isPublicHoliday: boolean;
  status: OfficialHolidayStatus;
  /** Calculated occasions this record supersedes on the same dates. */
  observanceIds?: readonly string[];
  sourceId: string;
  notificationRef?: string;
  /** Date-only day the record was last checked against its source. */
  lastVerified: string;
  note?: string;
};

export type HolidaySource = {
  id: string;
  title: string;
  url: string;
  publisher: string;
  /** primary = government publication; secondary = cross-check only. */
  authority: "primary" | "secondary";
  publishedOn?: string;
};

export type HolidayYearDataset = {
  year: number;
  /** Whether the government list for the year has been published. */
  announced: boolean;
  records: readonly OfficialHolidayRecord[];
  sourceIds: readonly string[];
  lastVerified: string;
  notes?: readonly string[];
};
