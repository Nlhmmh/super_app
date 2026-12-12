import type { NetworkStateType } from "expo-network";

export type EventKind = "started" | "changed" | "stopped" | "paused";

export type NetworkSnapshot = {
  connected: boolean | null;
  internetReachable: boolean | null;
  type: NetworkStateType;
};

export type NetworkEvent = {
  id: string;
  at: number;
  kind: EventKind;
  snapshot: NetworkSnapshot;
};

type SessionStats = {
  uptime: number;
  downtime: number;
  connectedSince: number | null;
};

export function getSessionStats(
  events: readonly NetworkEvent[],
  startedAt: number,
  now: number,
  active: boolean,
): SessionStats {
  let cursor = startedAt;
  let connected: boolean | null = null;
  let connectedSince: number | null = null;
  let uptime = 0;
  let downtime = 0;
  let closed = false;

  const addInterval = (end: number) => {
    const elapsed = Math.max(0, end - cursor);
    if (connected === true) uptime += elapsed;
    if (connected === false) downtime += elapsed;
    cursor = end;
  };

  const ordered = events.some(
    (event, index) => index > 0 && event.at < events[index - 1].at,
  )
    ? [...events].sort((first, second) => first.at - second.at)
    : events;
  let hasStarted = false;
  for (const event of ordered) {
    if (event.at < startedAt) continue;
    if (event.kind === "started") {
      if (hasStarted) continue;
      hasStarted = true;
      connected = event.snapshot.connected;
      connectedSince = connected === true ? event.at : null;
      cursor = event.at;
    } else if (event.kind === "changed") {
      addInterval(event.at);
      if (event.snapshot.connected !== connected) {
        connectedSince = event.snapshot.connected === true ? event.at : null;
      }
      connected = event.snapshot.connected;
    } else if (event.kind === "stopped" || event.kind === "paused") {
      addInterval(event.at);
      connectedSince = null;
      closed = true;
      break;
    }
  }

  if (active && !closed) addInterval(now);
  return { uptime, downtime, connectedSince };
}
