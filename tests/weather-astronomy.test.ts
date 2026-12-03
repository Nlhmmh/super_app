import assert from "node:assert/strict";
import test from "node:test";
import {
  findNextMajorMoonPhase,
  getMoonInfo,
  getSolarInfo,
} from "../services/weather-astronomy/astronomyService.ts";

test("Yangon solar calculations include a valid sunrise and sunset", () => {
  const date = new Date(2026, 11, 1, 12, 0, 0);
  const solar = getSolarInfo(date, 16.8409, 96.1735);
  assert.ok(solar.sunrise);
  assert.ok(solar.sunset);
  assert.ok(solar.sunset.getTime() > solar.sunrise.getTime());
});

test("Auckland lunar calculation reports a valid illumination and phase", () => {
  const moon = getMoonInfo(new Date(2026, 11, 1, 12, 0, 0), -36.8485, 174.7633);
  assert.ok(moon.fraction >= 0 && moon.fraction <= 1);
  assert.ok(moon.phase >= 0 && moon.phase < 1);
  assert.ok(moon.ageDays >= 0 && moon.ageDays < 29.53058867);
});

test("Major lunar phase search returns a future date", () => {
  const from = new Date(2026, 11, 1, 12, 0, 0);
  const fullMoon = findNextMajorMoonPhase(from, 0.5);
  assert.ok(fullMoon.getTime() > from.getTime());
});
