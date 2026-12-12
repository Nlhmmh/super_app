import { Accelerometer, Pedometer } from "expo-sensors";
import type { EventSubscription } from "expo";
import { useEffect, useRef, useState } from "react";
import { getNativeStepDelta } from "@/utils/stepCounter";

type MeasurementStatus =
  "checking" | "active" | "paused" | "unavailable" | "error";
type StepSource = "native" | "accelerometer" | null;

export function useStepSensor({
  active,
  loaded,
  running,
  recordSteps,
  resetStepInterval,
}: {
  active: boolean;
  loaded: boolean;
  running: boolean;
  recordSteps: (delta: number, timestamp: number) => void;
  resetStepInterval: () => void;
}) {
  const [status, setStatus] = useState<MeasurementStatus>("checking");
  const [source, setSource] = useState<StepSource>(null);
  const [permissionDenied, setPermissionDenied] = useState(false);
  const permissionAskedRef = useRef(false);
  useEffect(() => {
    let cancelled = false;
    let subscription: EventSubscription | null = null;
    let lastNativeCount = 0;
    resetStepInterval();
    setSource(null);
    if (!loaded) {
      setStatus("checking");
      return;
    }
    if (!active || !running) {
      setStatus("paused");
      return;
    }
    setStatus("checking");

    const startAccelerometerFallback = async () => {
      try {
        const available = await Accelerometer.isAvailableAsync();
        if (cancelled) return;
        if (!available) {
          setSource(null);
          setStatus("unavailable");
          return;
        }
        let gravity = 1;
        let previousHighPass = 0;
        let armed = true;
        let lastDetectedAt = 0;
        Accelerometer.setUpdateInterval(80);
        subscription = Accelerometer.addListener((reading) => {
          if (cancelled) return;
          const magnitude = Math.hypot(reading.x, reading.y, reading.z);
          gravity += 0.035 * (magnitude - gravity);
          const highPass = magnitude - gravity;
          const smoothed =
            previousHighPass + 0.42 * (highPass - previousHighPass);
          previousHighPass = smoothed;
          const now = Date.now();
          if (smoothed < 0.045) armed = true;
          if (armed && smoothed >= 0.13 && now - lastDetectedAt >= 300) {
            armed = false;
            lastDetectedAt = now;
            recordSteps(1, now);
          }
          setStatus("active");
        });
        setSource("accelerometer");
        setStatus("active");
      } catch (error) {
        console.error("Failed to start accelerometer step fallback:", error);
        if (!cancelled) setStatus("error");
      }
    };

    void (async () => {
      let nativeAvailable = false;
      try {
        nativeAvailable = await Pedometer.isAvailableAsync();
      } catch (error) {
        console.error("Failed to check native step counter:", error);
      }
      if (cancelled) return;
      if (!nativeAvailable) {
        await startAccelerometerFallback();
        return;
      }
      try {
        let permission = await Pedometer.getPermissionsAsync();
        if (cancelled) return;
        if (
          !permission.granted &&
          permission.canAskAgain &&
          !permissionAskedRef.current
        ) {
          permissionAskedRef.current = true;
          permission = await Pedometer.requestPermissionsAsync();
        }
        if (cancelled) return;
        if (!permission.granted) {
          setPermissionDenied(true);
          await startAccelerometerFallback();
          return;
        }
        setPermissionDenied(false);
        subscription = Pedometer.watchStepCount(({ steps }) => {
          if (cancelled || !Number.isFinite(steps)) return;
          const { total, delta } = getNativeStepDelta(lastNativeCount, steps);
          lastNativeCount = total;
          if (delta > 0) recordSteps(delta, Date.now());
          setSource("native");
          setStatus("active");
        });
        setSource("native");
        setStatus("active");
      } catch (error) {
        console.error(
          "Native step counter failed; trying accelerometer:",
          error,
        );
        if (!cancelled) await startAccelerometerFallback();
      }
    })();

    return () => {
      cancelled = true;
      subscription?.remove();
      resetStepInterval();
    };
  }, [active, loaded, recordSteps, resetStepInterval, running]);

  return { status, source, permissionDenied };
}
