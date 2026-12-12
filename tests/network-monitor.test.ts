import assert from "node:assert/strict";
import test from "node:test";
import {
getSessionStats,
type NetworkEvent,
} from "../services/network-monitor/sessionStats.ts";

function event(
  at: number,
  kind: NetworkEvent["kind"],
  connected: boolean | null,
): NetworkEvent {
  return {
    at,
    kind,
    id: `${kind}-${at}`,
    snapshot: {
      connected,
      internetReachable: connected,
      type: "wifi" as NetworkEvent["snapshot"]["type"],
    },
  };
}

test("session statistics handle repeated and out-of-order records without counting time after pause", () => {
  const events = [
    event(1000, "started", true),
    event(3000, "changed", false),
    event(1500, "started", true),
    event(2000, "changed", true),
    event(4000, "paused", false),
    event(5000, "changed", true),
  ];
  assert.deepEqual(getSessionStats(events, 1000, 6000, true), {
    uptime: 2000,
    downtime: 1000,
    connectedSince: null,
  });
  assert.equal(events[1].at, 3000);
});

test("session statistics exclude unknown connectivity while an active session continues", () => {
  assert.deepEqual(
    getSessionStats(
      [
        event(1000, "started", null),
        event(3000, "changed", true),
        event(3500, "changed", true),
      ],
      1000,
      4000,
      true,
    ),
    { uptime: 1000, downtime: 0, connectedSince: 3000 },
  );
});
