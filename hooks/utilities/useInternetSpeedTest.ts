import { useFocusEffect } from "expo-router";
import type { NetworkStateType } from "expo-network";
import { useCallback,useEffect,useRef,useState } from "react";

import {
loadSpeedTestHistory,
MAX_RESULTS,
saveSpeedTestHistory,
type SpeedTestResult,
} from "@/services/speed-test/history";
import {
measureSpeed,
SpeedTestInterrupted,
type SpeedTestStage,
type SpeedTestUpdate,
} from "@/services/speed-test/measureSpeed";

const INITIAL_MEASUREMENT = {
  currentSpeed: 0,
  speedSamples: [] as number[],
  progress: 0,
  latencyMs: null as number | null,
  jitterMs: null as number | null,
  downloadMbps: null as number | null,
  uploadMbps: null as number | null,
  uploadFailed: false,
};

export function useInternetSpeedTest(
  connected: boolean | null | undefined,
  connectionType: NetworkStateType,
) {
  const [results, setResults] = useState<SpeedTestResult[]>([]);
  const [historyLoading, setHistoryLoading] = useState(true);
  const [historyFailed, setHistoryFailed] = useState(false);
  const [historySaveFailed, setHistorySaveFailed] = useState(false);
  const [stage, setStage] = useState<SpeedTestStage | "idle" | "saving">(
    "idle",
  );
  const [measurement, setMeasurement] = useState(INITIAL_MEASUREMENT);
  const [failure, setFailure] = useState<
    "no-connection" | "timeout" | "failed" | null
  >(null);
  const [cancelled, setCancelled] = useState(false);
  const resultsRef = useRef<SpeedTestResult[]>([]);
  const writes = useRef(Promise.resolve());
  const mounted = useRef(false);
  const active = useRef<AbortController | null>(null);

  useEffect(() => {
    mounted.current = true;
    let ignore = false;
    void loadSpeedTestHistory()
      .then((saved) => {
        if (ignore) return;
        resultsRef.current = saved;
        setResults(saved);
      })
      .catch((error: unknown) => {
        console.error("Failed to load speed-test history:", error);
        if (!ignore) setHistoryFailed(true);
      })
      .finally(() => {
        if (!ignore) setHistoryLoading(false);
      });
    return () => {
      ignore = true;
      mounted.current = false;
    };
  }, []);

  useFocusEffect(
    useCallback(() => {
      return () => {
        active.current?.abort();
      };
    }, []),
  );

  function updateHistory(
    transform: (current: SpeedTestResult[]) => SpeedTestResult[],
  ) {
    const next = transform(resultsRef.current).slice(0, MAX_RESULTS);
    resultsRef.current = next;
    setResults(next);
    const write = writes.current.then(() => saveSpeedTestHistory(next));
    writes.current = write.catch(() => {});
    return write
      .then(() => {
        if (mounted.current) setHistorySaveFailed(false);
      })
      .catch((error: unknown) => {
        console.error("Failed to save speed-test history:", error);
        if (mounted.current) setHistorySaveFailed(true);
      });
  }

  async function startTest() {
    if (active.current || historyLoading) return;
    if (connected === false) {
      setFailure("no-connection");
      return;
    }

    const controller = new AbortController();
    active.current = controller;
    setFailure(null);
    setCancelled(false);
    setMeasurement(INITIAL_MEASUREMENT);

    const onUpdate = (update: SpeedTestUpdate) => {
      if (!mounted.current || controller.signal.aborted) return;
      if ("stage" in update) {
        setStage(update.stage);
        return;
      }
      setMeasurement((current) => {
        if ("progress" in update) {
          return update.sample === undefined
            ? { ...current, progress: update.progress }
            : {
                ...current,
                progress: update.progress,
                currentSpeed: update.sample,
                speedSamples: [
                  ...current.speedSamples.slice(-29),
                  update.sample,
                ],
              };
        }
        if ("uploadMbps" in update) {
          return {
            ...current,
            ...update,
            uploadFailed: update.uploadMbps === null,
          };
        }
        return { ...current, ...update };
      });
    };

    try {
      const result = await measureSpeed({
        signal: controller.signal,
        onUpdate,
      });
      if (!mounted.current || controller.signal.aborted) return;
      setStage("saving");
      setMeasurement((current) => ({ ...current, progress: 1 }));
      const at = Date.now();
      await updateHistory((current) => [
        {
          ...result,
          id: `${at}-${Math.random().toString(36).slice(2, 8)}`,
          at,
          connectionType,
        },
        ...current,
      ]);
    } catch (error) {
      if (!mounted.current) return;
      if (error instanceof SpeedTestInterrupted) {
        if (error.reason === "cancelled") setCancelled(true);
        else setFailure("timeout");
      } else {
        console.error("Internet speed test failed:", error);
        setFailure("failed");
      }
    } finally {
      active.current = null;
      if (mounted.current) {
        setStage("idle");
        setMeasurement((current) => ({ ...current, progress: 1 }));
      }
    }
  }

  return {
    results,
    historyLoading,
    historyFailed,
    historySaveFailed,
    stage,
    ...measurement,
    failure,
    cancelled,
    startTest,
    cancelTest: () => active.current?.abort(),
    deleteResult: (id: string) =>
      updateHistory((current) => current.filter((item) => item.id !== id)),
    clearResults: () => updateHistory(() => []),
  };
}
