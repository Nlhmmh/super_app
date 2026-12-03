import { Accelerometer } from "expo-sensors";
import type { AccelerometerMeasurement } from "expo-sensors";
import type { EventSubscription } from "expo";
import { useEffect, useRef, useState } from "react";

export type AccelerometerStatus =
  "checking" | "active" | "unavailable" | "error";

type AccelerometerReading = {
  gravity: AccelerometerMeasurement;
  linear: AccelerometerMeasurement;
};

export function useAccelerometer(enabled: boolean) {
  const [status, setStatus] = useState<AccelerometerStatus>("checking");
  const [reading, setReading] = useState<AccelerometerReading | null>(null);
  const subscriptionRef = useRef<EventSubscription | null>(null);

  useEffect(() => {
    let cancelled = false;
    let gravityEstimate: AccelerometerMeasurement | null = null;
    let smoothed: AccelerometerMeasurement | null = null;
    setReading(null);

    if (!enabled) {
      setStatus("checking");
      return;
    }

    const unsubscribe = () => {
      subscriptionRef.current?.remove();
      subscriptionRef.current = null;
    };

    void (async () => {
      try {
        const available = await Accelerometer.isAvailableAsync();
        if (cancelled) return;
        if (!available) {
          setStatus("unavailable");
          return;
        }

        Accelerometer.setUpdateInterval(80);
        subscriptionRef.current = Accelerometer.addListener((next) => {
          if (
            !Number.isFinite(next.x) ||
            !Number.isFinite(next.y) ||
            !Number.isFinite(next.z)
          ) {
            return;
          }

          const smoothing = 0.28;
          smoothed = smoothed
            ? {
                x: smoothed.x + smoothing * (next.x - smoothed.x),
                y: smoothed.y + smoothing * (next.y - smoothed.y),
                z: smoothed.z + smoothing * (next.z - smoothed.z),
                timestamp: next.timestamp,
              }
            : next;
          gravityEstimate = gravityEstimate
            ? {
                x: gravityEstimate.x + 0.012 * (smoothed.x - gravityEstimate.x),
                y: gravityEstimate.y + 0.012 * (smoothed.y - gravityEstimate.y),
                z: gravityEstimate.z + 0.012 * (smoothed.z - gravityEstimate.z),
                timestamp: next.timestamp,
              }
            : smoothed;

          setReading({
            gravity: smoothed,
            linear: {
              x: smoothed.x - gravityEstimate.x,
              y: smoothed.y - gravityEstimate.y,
              z: smoothed.z - gravityEstimate.z,
              timestamp: next.timestamp,
            },
          });
          setStatus("active");
        });
      } catch (error) {
        console.error("Failed to start accelerometer:", error);
        if (!cancelled) setStatus("error");
      }
    })();

    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, [enabled]);

  return { reading, status };
}
