export type WallClockTime = {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
};

export type ZonedTime = WallClockTime & {
  second: number;
  weekday: string;
  dateKey: string;
  offsetMinutes: number;
  abbreviation: string;
};

const PARTS_FORMATTER_OPTIONS: Intl.DateTimeFormatOptions = {
  calendar: "gregory",
  numberingSystem: "latn",
  hourCycle: "h23",
};
const numericFormatters = new Map<string, Intl.DateTimeFormat>();
const abbreviationFormatters = new Map<string, Intl.DateTimeFormat>();
const timeFormatters = new Map<string, Intl.DateTimeFormat>();
const dateFormatters = new Map<string, Intl.DateTimeFormat>();

function cachedFormatter(
  cache: Map<string, Intl.DateTimeFormat>,
  key: string,
  options: Intl.DateTimeFormatOptions,
) {
  let formatter = cache.get(key);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat(key.split("|")[0], options);
    if (cache.size > 400) cache.clear();
    cache.set(key, formatter);
  }
  return formatter;
}

export function isValidTimeZone(timeZone: string): boolean {
  try {
    new Intl.DateTimeFormat("en", { timeZone });
    return true;
  } catch {
    return false;
  }
}

function getNumericParts(date: Date, timeZone: string) {
  const key = `en-CA|${timeZone}`;
  const formatter = cachedFormatter(numericFormatters, key, {
    ...PARTS_FORMATTER_OPTIONS,
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    weekday: "short",
  });
  const parts = formatter.formatToParts(date);
  const get = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((part) => part.type === type)?.value ?? "";
  const hour = Number(get("hour"));
  return {
    year: Number(get("year")),
    month: Number(get("month")),
    day: Number(get("day")),
    hour: hour === 24 ? 0 : hour,
    minute: Number(get("minute")),
    second: Number(get("second")),
    weekday: get("weekday"),
  };
}

export function getTimeZoneOffsetMinutes(epochMs: number, timeZone: string): number {
  const date = new Date(epochMs);
  const local = getNumericParts(date, timeZone);
  const localAsUtc = Date.UTC(
    local.year,
    local.month - 1,
    local.day,
    local.hour,
    local.minute,
    local.second,
  );
  return Math.round((localAsUtc - Math.floor(epochMs / 1000) * 1000) / 60_000);
}

export function getZonedTime(epochMs: number, timeZone: string): ZonedTime {
  const date = new Date(epochMs);
  const local = getNumericParts(date, timeZone);
  const nameParts = cachedFormatter(
    abbreviationFormatters,
    `en|${timeZone}`,
    {
    timeZone,
    timeZoneName: "short",
    },
  ).formatToParts(date);
  const abbreviation =
    nameParts.find((part) => part.type === "timeZoneName")?.value ??
    formatUtcOffset(getTimeZoneOffsetMinutes(epochMs, timeZone));
  return {
    ...local,
    dateKey: `${String(local.year).padStart(4, "0")}-${String(local.month).padStart(2, "0")}-${String(local.day).padStart(2, "0")}`,
    offsetMinutes: getTimeZoneOffsetMinutes(epochMs, timeZone),
    abbreviation,
  };
}

export function formatUtcOffset(offsetMinutes: number): string {
  const sign = offsetMinutes < 0 ? "-" : "+";
  const absolute = Math.abs(offsetMinutes);
  return `UTC${sign}${String(Math.floor(absolute / 60)).padStart(2, "0")}:${String(absolute % 60).padStart(2, "0")}`;
}

export function formatWallTime(
  epochMs: number,
  timeZone: string,
  locale: string,
  hour12: boolean,
  showSeconds = false,
  useBurmeseNumerals = false,
): string {
  const numberingSystem = useBurmeseNumerals ? "mymr" : "latn";
  const key = `${locale}|${timeZone}|${hour12}|${showSeconds}|${numberingSystem}`;
  return cachedFormatter(timeFormatters, key, {
    timeZone,
    hour: "numeric",
    minute: "2-digit",
    ...(showSeconds ? { second: "2-digit" } : {}),
    hour12,
    numberingSystem,
  }).format(new Date(epochMs));
}

export function formatWallDate(epochMs: number, timeZone: string, locale: string): string {
  const key = `${locale}|${timeZone}`;
  return cachedFormatter(dateFormatters, key, {
    timeZone,
    weekday: "long",
    year: "numeric",
    month: "short",
    day: "numeric",
  }).format(new Date(epochMs));
}

function sameWallTime(a: WallClockTime, b: WallClockTime) {
  return (
    a.year === b.year &&
    a.month === b.month &&
    a.day === b.day &&
    a.hour === b.hour &&
    a.minute === b.minute
  );
}

export function getPossibleInstants(
  requested: WallClockTime,
  timeZone: string,
): number[] {
  if (
    !isValidTimeZone(timeZone) ||
    requested.year < 1900 ||
    requested.year > 2100 ||
    requested.month < 1 ||
    requested.month > 12 ||
    requested.day < 1 ||
    requested.day > 31 ||
    requested.hour < 0 ||
    requested.hour > 23 ||
    requested.minute < 0 ||
    requested.minute > 59
  ) {
    return [];
  }
  const naive = Date.UTC(
    requested.year,
    requested.month - 1,
    requested.day,
    requested.hour,
    requested.minute,
  );
  const normalized = new Date(naive);
  if (
    normalized.getUTCFullYear() !== requested.year ||
    normalized.getUTCMonth() + 1 !== requested.month ||
    normalized.getUTCDate() !== requested.day
  ) {
    return [];
  }

  const offsets = new Set<number>();
  const sixHours = 6 * 60 * 60 * 1000;
  for (let delta = -36 * 60 * 60 * 1000; delta <= 36 * 60 * 60 * 1000; delta += sixHours) {
    offsets.add(getTimeZoneOffsetMinutes(naive + delta, timeZone));
  }
  return [...offsets]
    .map((offset) => naive - offset * 60_000)
    .filter((instant) => sameWallTime(getZonedTime(instant, timeZone), requested))
    .sort((a, b) => a - b);
}

export function getDayDifference(
  epochMs: number,
  fromTimeZone: string,
  toTimeZone: string,
): number {
  const from = getZonedTime(epochMs, fromTimeZone);
  const to = getZonedTime(epochMs, toTimeZone);
  const fromOrdinal = Date.UTC(from.year, from.month - 1, from.day) / 86_400_000;
  const toOrdinal = Date.UTC(to.year, to.month - 1, to.day) / 86_400_000;
  return toOrdinal - fromOrdinal;
}

export function isApproximateNight(epochMs: number, timeZone: string): boolean {
  const hour = getZonedTime(epochMs, timeZone).hour;
  return hour < 6 || hour >= 18;
}

export function isDaylightSaving(epochMs: number, timeZone: string): boolean {
  const current = getTimeZoneOffsetMinutes(epochMs, timeZone);
  const date = new Date(epochMs);
  const january = getTimeZoneOffsetMinutes(
    Date.UTC(date.getUTCFullYear(), 0, 15, 12),
    timeZone,
  );
  const july = getTimeZoneOffsetMinutes(
    Date.UTC(date.getUTCFullYear(), 6, 15, 12),
    timeZone,
  );
  return january !== july && current !== Math.min(january, july);
}

export type TimeZoneTransition = {
  at: number;
  beforeOffsetMinutes: number;
  afterOffsetMinutes: number;
};

export function findNextTimeZoneTransition(
  timeZone: string,
  fromEpochMs = Date.now(),
  horizonDays = 370,
): TimeZoneTransition | null {
  let previousTime = fromEpochMs;
  let previousOffset = getTimeZoneOffsetMinutes(previousTime, timeZone);
  const step = 24 * 60 * 60 * 1000;
  const end = fromEpochMs + horizonDays * 86_400_000;
  for (let currentTime = previousTime + step; currentTime <= end; currentTime += step) {
    const currentOffset = getTimeZoneOffsetMinutes(currentTime, timeZone);
    if (currentOffset !== previousOffset) {
      let low = previousTime;
      let high = currentTime;
      while (high - low > 60_000) {
        const middle = Math.floor((low + high) / 2 / 60_000) * 60_000;
        if (getTimeZoneOffsetMinutes(middle, timeZone) === previousOffset) low = middle;
        else high = middle;
      }
      return {
        at: high,
        beforeOffsetMinutes: previousOffset,
        afterOffsetMinutes: currentOffset,
      };
    }
    previousTime = currentTime;
    previousOffset = currentOffset;
  }
  return null;
}

export function parseDateTimeInput(date: string, time: string): WallClockTime | null {
  const dateMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date.trim());
  const timeMatch = /^(\d{2}):(\d{2})$/.exec(time.trim());
  if (!dateMatch || !timeMatch) return null;
  const value = {
    year: Number(dateMatch[1]),
    month: Number(dateMatch[2]),
    day: Number(dateMatch[3]),
    hour: Number(timeMatch[1]),
    minute: Number(timeMatch[2]),
  };
  return getPossibleInstants(value, "UTC").length ? value : null;
}

export function getZonedDateInput(epochMs: number, timeZone: string) {
  const time = getZonedTime(epochMs, timeZone);
  return {
    date: time.dateKey,
    time: `${String(time.hour).padStart(2, "0")}:${String(time.minute).padStart(2, "0")}`,
  };
}
