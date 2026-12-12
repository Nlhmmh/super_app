import type { LocationObject } from "expo-location";

const MAX_ROUTE_POINTS = 600;

const MAX_ACCEPTED_ACCURACY_METERS = 40;

export const MAX_PLAUSIBLE_SPEED_MPS = 60;

export type RoutePoint = { latitude: number; longitude: number };

export type TrackSession = {
  id: string;
  startedAt: number;
  durationMs: number;
  distanceMeters: number;
  route: RoutePoint[];
};

export function isAccurate(location: LocationObject) {
  return (
    Number.isFinite(location.coords.latitude) &&
    Number.isFinite(location.coords.longitude) &&
    location.coords.accuracy !== null &&
    location.coords.accuracy <= MAX_ACCEPTED_ACCURACY_METERS
  );
}

export function toRoutePoint(location: LocationObject): RoutePoint {
  return {
    latitude: location.coords.latitude,
    longitude: location.coords.longitude,
  };
}

export function haversineMeters(start: RoutePoint, end: RoutePoint) {
  const radius = 6_371_000;
  const radians = (value: number) => (value * Math.PI) / 180;
  const latDelta = radians(end.latitude - start.latitude);
  const lngDelta = radians(end.longitude - start.longitude);
  const haversine =
    Math.sin(latDelta / 2) ** 2 +
    Math.cos(radians(start.latitude)) *
      Math.cos(radians(end.latitude)) *
      Math.sin(lngDelta / 2) ** 2;
  return (
    2 * radius * Math.atan2(Math.sqrt(haversine), Math.sqrt(1 - haversine))
  );
}

export function isTrackSession(value: unknown): value is TrackSession {
  if (!value || typeof value !== "object") return false;
  const session = value as Record<string, unknown>;
  return (
    typeof session.id === "string" &&
    typeof session.startedAt === "number" &&
    Number.isFinite(session.startedAt) &&
    typeof session.durationMs === "number" &&
    Number.isFinite(session.durationMs) &&
    session.durationMs >= 0 &&
    typeof session.distanceMeters === "number" &&
    Number.isFinite(session.distanceMeters) &&
    session.distanceMeters >= 0 &&
    Array.isArray(session.route) &&
    session.route.length <= MAX_ROUTE_POINTS &&
    session.route.every(isRoutePoint)
  );
}

function isRoutePoint(value: unknown): value is RoutePoint {
  if (!value || typeof value !== "object") return false;
  const point = value as Partial<RoutePoint>;
  return (
    typeof point.latitude === "number" &&
    Number.isFinite(point.latitude) &&
    point.latitude >= -90 &&
    point.latitude <= 90 &&
    typeof point.longitude === "number" &&
    Number.isFinite(point.longitude) &&
    point.longitude >= -180 &&
    point.longitude <= 180
  );
}

type DistanceSample = {
  previous: LocationObject | null;
  speed: number | null;
  segment: { meters: number; point: RoutePoint } | null;
};

/** Keep the last accepted fix until movement clears the GPS noise threshold. */
export function evaluateDistanceSample(
  previous: LocationObject | null,
  location: LocationObject,
): DistanceSample {
  const pending = { previous, speed: null, segment: null };
  if (previous?.timestamp === location.timestamp) return pending;
  if (!isAccurate(location)) return { ...pending, previous: null };

  const measuredSpeed = location.coords.speed;
  const speed =
    measuredSpeed !== null &&
    Number.isFinite(measuredSpeed) &&
    measuredSpeed <= MAX_PLAUSIBLE_SPEED_MPS
      ? Math.max(0, measuredSpeed)
      : null;

  if (!previous) return { previous: location, speed, segment: null };
  if (!isAccurate(previous)) return { ...pending, speed };

  const seconds = (location.timestamp - previous.timestamp) / 1000;
  if (seconds >= 120) return { previous: location, speed, segment: null };

  const point = toRoutePoint(location);
  const meters = haversineMeters(toRoutePoint(previous), point);
  const noiseGate = Math.max(
    2,
    ((previous.coords.accuracy ?? 0) + (location.coords.accuracy ?? 0)) * 0.2,
  );
  if (!(
    seconds > 0 &&
    meters >= noiseGate &&
    meters / seconds <= MAX_PLAUSIBLE_SPEED_MPS
  )) {
    return { ...pending, speed };
  }

  return { previous: location, speed, segment: { meters, point } };
}

export function appendRoutePoint(
  route: RoutePoint[],
  point: RoutePoint,
): RoutePoint[] {
  return [...route.slice(-(MAX_ROUTE_POINTS - 1)), point];
}
