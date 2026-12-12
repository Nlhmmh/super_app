import * as Location from "expo-location";
import type { LocationObject, LocationSubscription } from "expo-location";
import { useCallback, useEffect, useState } from "react";

const LOCATION_FIX_TIMEOUT_MS = 60_000;

export type ToolStatus =
  | "stopped"
  | "checking"
  | "permission-denied"
  | "services-disabled"
  | "searching"
  | "active"
  | "error";

export function useLocationFeed(enabled: boolean) {
  const [location, setLocation] = useState<LocationObject | null>(null);
  const [status, setStatus] = useState<ToolStatus>("stopped");
  const [updatedAt, setUpdatedAt] = useState<number | null>(null);
  const [retryCount, setRetryCount] = useState(0);
  const retry = useCallback(() => setRetryCount((count) => count + 1), []);

  useEffect(() => {
    let cancelled = false;
    let subscription: LocationSubscription | null = null;
    let firstFixTimeout: ReturnType<typeof setTimeout> | null = null;
    let receivedFix = false;
    let feedFailed = false;
    const clearFirstFixTimeout = () => {
      if (firstFixTimeout === null) return;
      clearTimeout(firstFixTimeout);
      firstFixTimeout = null;
    };
    setLocation(null);
    setUpdatedAt(null);

    if (!enabled) {
      setStatus("stopped");
      return;
    }

    setStatus("checking");
    void (async () => {
      try {
        const permission = await Location.requestForegroundPermissionsAsync();
        if (cancelled) return;
        if (!permission.granted) {
          setStatus("permission-denied");
          return;
        }

        if (!(await Location.hasServicesEnabledAsync())) {
          setStatus("services-disabled");
          return;
        }
        if (cancelled) return;

        setStatus("searching");
        const nextSubscription = await Location.watchPositionAsync(
          {
            accuracy: Location.Accuracy.High,
            distanceInterval: 1,
            timeInterval: 1000,
          },
          (next) => {
            if (cancelled || feedFailed) return;
            receivedFix = true;
            clearFirstFixTimeout();
            setLocation(next);
            setUpdatedAt(next.timestamp);
            setStatus("active");
          },
          (reason) => {
            feedFailed = true;
            clearFirstFixTimeout();
            subscription?.remove();
            subscription = null;
            console.error("Location update failed:", reason);
            if (!cancelled) setStatus("error");
          },
        );
        subscription = nextSubscription;
        if (cancelled || feedFailed) {
          nextSubscription.remove();
          subscription = null;
        } else if (!receivedFix) {
          firstFixTimeout = setTimeout(() => {
            firstFixTimeout = null;
            feedFailed = true;
            subscription?.remove();
            subscription = null;
            setStatus("error");
          }, LOCATION_FIX_TIMEOUT_MS);
        }
      } catch (error) {
        clearFirstFixTimeout();
        console.error("Failed to start location updates:", error);
        if (!cancelled) setStatus("error");
      }
    })();

    return () => {
      cancelled = true;
      clearFirstFixTimeout();
      subscription?.remove();
    };
  }, [enabled, retryCount]);

  return { location, status, updatedAt, retry };
}
