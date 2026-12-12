import assert from "node:assert/strict";
import test from "node:test";
import type { LocationObject } from "expo-location";

import {
  appendRoutePoint,
  evaluateDistanceSample,
  isTrackSession,
} from "../utils/locationTracking.ts";

function fix(
  timestamp: number,
  longitude: number,
  accuracy = 5,
  speed = 0,
): LocationObject {
  return {
    timestamp,
    coords: {
      latitude: 0,
      longitude,
      accuracy,
      speed,
      altitude: null,
      altitudeAccuracy: null,
      heading: null,
    },
  };
}

test("distance tracking retains its anchor through GPS jitter and counts genuine movement", () => {
  const start = fix(1000, 0);
  assert.equal(evaluateDistanceSample(null, start).previous, start);

  const jitter = evaluateDistanceSample(start, fix(2000, 0.000004));
  assert.equal(jitter.previous, start);
  assert.equal(jitter.segment, null);

  const next = fix(3000, 0.0001, 5, 5);
  const movement = evaluateDistanceSample(jitter.previous, next);
  assert.equal(movement.previous, next);
  assert.equal(movement.speed, 5);
  assert.ok(movement.segment && movement.segment.meters > 11);
  assert.deepEqual(movement.segment.point, { latitude: 0, longitude: 0.0001 });
});

test("distance tracking ignores duplicate timestamps and implausible jumps", () => {
  const start = fix(1000, 0);
  assert.deepEqual(evaluateDistanceSample(start, fix(1000, 0.001, 5, 3)), {
    previous: start,
    speed: null,
    segment: null,
  });
  assert.deepEqual(evaluateDistanceSample(start, fix(2000, 0.01, 5, 100)), {
    previous: start,
    speed: null,
    segment: null,
  });
});

test("distance tracking starts a fresh segment after bad reception or a long gap", () => {
  const start = fix(1000, 0);
  const inaccurate = evaluateDistanceSample(start, fix(2000, 0.0001, 41));
  assert.equal(inaccurate.previous, null);
  assert.equal(inaccurate.segment, null);

  const afterGap = fix(121000, 0.01);
  const recovered = evaluateDistanceSample(start, afterGap);
  assert.equal(recovered.previous, afterGap);
  assert.equal(recovered.segment, null);
});

test("stored sessions retain the same shape and the most recent 600 route points", () => {
  const route = Array.from({ length: 600 }, (_, longitude) => ({
    latitude: 0,
    longitude: longitude / 100,
  }));
  const point = { latitude: 0, longitude: 6 };
  const next = appendRoutePoint(route, point);
  assert.equal(next.length, 600);
  assert.equal(next[0], route[1]);
  assert.equal(next.at(-1), point);
  assert.equal(route[0].longitude, 0);

  const session = {
    id: "old-session",
    startedAt: 1000,
    durationMs: 5000,
    distanceMeters: 20,
    route: next,
  };
  assert.ok(isTrackSession(session));
  assert.equal(isTrackSession({ ...session, route: [...next, point] }), false);
});
