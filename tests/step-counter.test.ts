import assert from "node:assert/strict";
import test from "node:test";
import {
  EMPTY_DATA,
  getNativeStepDelta,
  getStepDaySummary,
  localDateKey,
  makeChartValues,
  recordStepDelta,
} from "../utils/stepCounter.ts";

test("a native counter reset does not subtract stored steps", () => {
  assert.deepEqual(getNativeStepDelta(24, 0), { total: 0, delta: 0 });
  assert.deepEqual(getNativeStepDelta(0, 3), { total: 3, delta: 3 });
  assert.deepEqual(getNativeStepDelta(3, 3), { total: 3, delta: 0 });
  assert.deepEqual(getNativeStepDelta(3, Number.NaN), { total: 3, delta: 0 });
});

test("steps and walking time roll over by local date while preserving yesterday's totals", () => {
  const before = new Date(2026, 11, 11, 23, 59, 59, 500);
  const after = new Date(2026, 11, 12, 0, 0, 0, 500);
  const first = recordStepDelta(EMPTY_DATA, 5, before.getTime(), null);
  assert.ok(first);
  assert.equal(getStepDaySummary(first.data, localDateKey(after)).steps, 0);
  const next = recordStepDelta(
    first.data,
    2,
    after.getTime(),
    before.getTime(),
  );
  assert.ok(next);
  assert.deepEqual(next.data.days, [
    { date: localDateKey(after), steps: 2, walkingMs: 500 },
    { date: localDateKey(before), steps: 5, walkingMs: 0 },
  ]);
  assert.deepEqual(
    makeChartValues(next.data.days, "daily", after)
      .slice(-2)
      .map((item) => item.value),
    [5, 2],
  );
});
