export const MAX_HISTORY_DAYS = 180;
const DEFAULT_GOAL = 10_000;
export const STEP_LENGTH_METERS = 0.72;
export const CALORIES_PER_STEP = 0.04;
export type StepDay = { date: string; steps: number; walkingMs: number };
export type StepData = {
  goal: number;
  notifications: boolean;
  days: StepDay[];
};
export type Period = "daily" | "weekly" | "monthly";

export const EMPTY_DATA: StepData = {
  goal: DEFAULT_GOAL,
  notifications: false,
  days: [],
};

export function localDateKey(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function validStepData(value: unknown): StepData {
  if (!value || typeof value !== "object") return EMPTY_DATA;
  const parsed = value as Record<string, unknown>;
  const days = Array.isArray(parsed.days)
    ? parsed.days
        .filter(
          (item): item is StepDay =>
            Boolean(item) &&
            typeof item === "object" &&
            /^\d{4}-\d{2}-\d{2}$/.test((item as StepDay).date) &&
            Number.isFinite((item as StepDay).steps) &&
            Number.isFinite((item as StepDay).walkingMs),
        )
        .map((item) => ({
          date: item.date,
          steps: Math.max(0, Math.floor(item.steps)),
          walkingMs: Math.max(0, Math.floor(item.walkingMs)),
        }))
        .sort((a, b) => b.date.localeCompare(a.date))
        .slice(0, MAX_HISTORY_DAYS)
    : [];
  return {
    goal:
      typeof parsed.goal === "number" && Number.isFinite(parsed.goal)
        ? Math.max(1_000, Math.min(50_000, Math.round(parsed.goal / 500) * 500))
        : DEFAULT_GOAL,
    notifications:
      typeof parsed.notifications === "boolean" ? parsed.notifications : false,
    days,
  };
}

export function makeChartValues(records: StepDay[], period: Period, now: Date) {
  const byDate = new Map(records.map((record) => [record.date, record.steps]));
  if (period === "daily") {
    return Array.from({ length: 7 }, (_, index) => {
      const date = new Date(now);
      date.setDate(now.getDate() - (6 - index));
      const key = localDateKey(date);
      return {
        label: date.toLocaleDateString(undefined, { weekday: "short" }),
        value: byDate.get(key) ?? 0,
      };
    });
  }
  if (period === "weekly") {
    return Array.from({ length: 4 }, (_, index) => {
      const daysAgo = (3 - index) * 7;
      const end = new Date(now);
      end.setDate(now.getDate() - daysAgo);
      const start = new Date(end);
      start.setDate(end.getDate() - 6);
      let total = 0;
      for (let day = 0; day < 7; day += 1) {
        const date = new Date(start);
        date.setDate(start.getDate() + day);
        total += byDate.get(localDateKey(date)) ?? 0;
      }
      return {
        label: start.toLocaleDateString(undefined, {
          month: "numeric",
          day: "numeric",
        }),
        value: total,
      };
    });
  }
  return Array.from({ length: 6 }, (_, index) => {
    const date = new Date(now.getFullYear(), now.getMonth() - 5 + index, 1);
    const prefix = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
    const total = records.reduce(
      (sum, record) =>
        sum + (record.date.startsWith(prefix) ? record.steps : 0),
      0,
    );
    return {
      label: date.toLocaleDateString(undefined, { month: "short" }),
      value: total,
    };
  });
}

export function getNativeStepDelta(previous: number, sample: number) {
  if (!Number.isFinite(sample)) return { total: previous, delta: 0 };
  const total = Math.max(0, Math.floor(sample));
  return { total, delta: Math.max(0, total - previous) };
}

export function recordStepDelta(
  data: StepData,
  delta: number,
  timestamp: number,
  previousStepAt: number | null,
) {
  if (!Number.isFinite(delta) || delta <= 0) return null;
  const date = new Date(timestamp);
  const dayKey = localDateKey(date);
  const previousDay = data.days.find((day) => day.date === dayKey);
  const interval = previousStepAt === null ? 0 : timestamp - previousStepAt;
  // Walking time after midnight belongs to the new local day.
  const midnight = new Date(
    date.getFullYear(),
    date.getMonth(),
    date.getDate(),
  ).getTime();
  const walkingMs =
    interval > 0 && interval <= 5000
      ? Math.min(interval, timestamp - midnight)
      : 0;
  const day: StepDay = {
    date: dayKey,
    steps: (previousDay?.steps ?? 0) + delta,
    walkingMs: (previousDay?.walkingMs ?? 0) + walkingMs,
  };
  return {
    day,
    goalReached:
      (previousDay?.steps ?? 0) < data.goal && day.steps >= data.goal,
    data: {
      ...data,
      days: [day, ...data.days.filter((item) => item.date !== dayKey)]
        .sort((a, b) => b.date.localeCompare(a.date))
        .slice(0, MAX_HISTORY_DAYS),
    },
  };
}

export function getStepDaySummary(data: StepData, today: string) {
  const day = data.days.find((record) => record.date === today);
  const steps = day?.steps ?? 0;
  return {
    steps,
    walkingMs: day?.walkingMs ?? 0,
    distanceMeters: steps * STEP_LENGTH_METERS,
    calories: steps * CALORIES_PER_STEP,
    goalProgress: Math.min(1, steps / data.goal),
  };
}
