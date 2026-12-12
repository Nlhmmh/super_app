import AsyncStorage from "@react-native-async-storage/async-storage";
import {
getIpAddressAsync,
NetworkStateType,
useNetworkState,
} from "expo-network";
import { useFocusEffect } from "expo-router";
import { useCallback,useEffect,useMemo,useRef,useState } from "react";
import { AppState } from "react-native";
import {
getSessionStats,
type EventKind,
type NetworkEvent,
type NetworkSnapshot,
} from "@/services/network-monitor/sessionStats";

const HISTORY_KEY = "network-monitor-history-v1";
const MAX_HISTORY_EVENTS = 500;

function toSnapshot(
  state: ReturnType<typeof useNetworkState>,
): NetworkSnapshot {
  return {
    connected: state.isConnected ?? null,
    internetReachable: state.isInternetReachable ?? null,
    type: state.type ?? NetworkStateType.UNKNOWN,
  };
}

function isNetworkEvent(value: unknown): value is NetworkEvent {
  if (!value || typeof value !== "object") return false;
  const event = value as Partial<NetworkEvent>;
  return (
    typeof event.id === "string" &&
    typeof event.at === "number" &&
    ["started", "changed", "stopped", "paused"].includes(event.kind ?? "") &&
    !!event.snapshot &&
    (event.snapshot.connected === null ||
      typeof event.snapshot.connected === "boolean") &&
    (event.snapshot.internetReachable === null ||
      typeof event.snapshot.internetReachable === "boolean") &&
    typeof event.snapshot.type === "string"
  );
}

export function useNetworkMonitor() {
  const networkState = useNetworkState();
  const snapshot = useMemo(() => toSnapshot(networkState), [networkState]);
  const [history, setHistory] = useState<NetworkEvent[]>([]);
  const [historyLoading, setHistoryLoading] = useState(true);
  const [historyLoadFailed, setHistoryLoadFailed] = useState(false);
  const [historySaveFailed, setHistorySaveFailed] = useState(false);
  const [historyLoadAttempt, setHistoryLoadAttempt] = useState(0);
  const [monitoring, setMonitoring] = useState(false);
  const [monitorStartedAt, setMonitorStartedAt] = useState<number | null>(null);
  const [now, setNow] = useState(Date.now());
  const [localIp, setLocalIp] = useState<string | null>(null);
  const [localIpFailed, setLocalIpFailed] = useState(false);
  const [publicIp, setPublicIp] = useState<string | null>(null);
  const [publicIpLoading, setPublicIpLoading] = useState(false);
  const [publicIpFailed, setPublicIpFailed] = useState(false);
  const historyRef = useRef<NetworkEvent[]>([]);
  const writeQueueRef = useRef<Promise<void>>(Promise.resolve());
  const monitoringRef = useRef(false);
  const currentSnapshotRef = useRef(snapshot);
  const previousSnapshotKeyRef = useRef(JSON.stringify(snapshot));

  useEffect(() => {
    let active = true;
    setHistoryLoading(true);
    setHistoryLoadFailed(false);
    void AsyncStorage.getItem(HISTORY_KEY)
      .then((raw) => {
        if (!raw) return [];
        const parsed: unknown = JSON.parse(raw);
        if (!Array.isArray(parsed) || !parsed.every(isNetworkEvent)) {
          throw new Error("Invalid network monitor history");
        }
        return parsed.slice(-MAX_HISTORY_EVENTS);
      })
      .then((savedEvents) => {
        if (!active) return;
        historyRef.current = savedEvents;
        setHistory(savedEvents);
      })
      .catch((error) => {
        console.error("Failed to load network monitor history:", error);
        if (active) setHistoryLoadFailed(true);
      })
      .finally(() => {
        if (active) setHistoryLoading(false);
      });
    return () => {
      active = false;
    };
  }, [historyLoadAttempt]);

  const persistHistory = useCallback((nextHistory: NetworkEvent[]) => {
    const write = writeQueueRef.current.then(() =>
      AsyncStorage.setItem(HISTORY_KEY, JSON.stringify(nextHistory)).then(() =>
        setHistorySaveFailed(false),
      ),
    );
    writeQueueRef.current = write.catch((error) => {
      console.error("Failed to save network monitor history:", error);
      setHistorySaveFailed(true);
    });
  }, []);

  const recordEvent = useCallback(
    (kind: EventKind, eventSnapshot: NetworkSnapshot) => {
      const event: NetworkEvent = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        at: Date.now(),
        kind,
        snapshot: eventSnapshot,
      };
      const nextHistory = [...historyRef.current, event].slice(
        -MAX_HISTORY_EVENTS,
      );
      historyRef.current = nextHistory;
      setHistory(nextHistory);
      persistHistory(nextHistory);
    },
    [persistHistory],
  );

  useEffect(() => {
    currentSnapshotRef.current = snapshot;
    const snapshotKey = JSON.stringify(snapshot);
    if (!monitoring) {
      previousSnapshotKeyRef.current = snapshotKey;
      return;
    }
    if (snapshot.connected === null) return;
    if (previousSnapshotKeyRef.current !== snapshotKey) {
      previousSnapshotKeyRef.current = snapshotKey;
      recordEvent("changed", snapshot);
    }
  }, [monitoring, recordEvent, snapshot]);

  useEffect(() => {
    let active = true;
    setLocalIp(null);
    setLocalIpFailed(false);
    if (networkState.isConnected !== true) return;
    void getIpAddressAsync()
      .then((address) => {
        if (active) setLocalIp(address === "0.0.0.0" ? null : address);
      })
      .catch((error) => {
        console.error("Failed to get local IP address:", error);
        if (active) setLocalIpFailed(true);
      });
    return () => {
      active = false;
    };
  }, [networkState.isConnected, networkState.type]);

  useEffect(() => {
    if (!monitoring) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [monitoring]);

  useEffect(() => {
    const subscription = AppState.addEventListener("change", (state) => {
      if (state !== "active" && monitoringRef.current) {
        monitoringRef.current = false;
        setMonitoring(false);
        recordEvent("paused", currentSnapshotRef.current);
      }
    });
    return () => subscription.remove();
  }, [recordEvent]);

  useFocusEffect(
    useCallback(
      () => () => {
        if (!monitoringRef.current) return;
        monitoringRef.current = false;
        setMonitoring(false);
        recordEvent("paused", currentSnapshotRef.current);
      },
      [recordEvent],
    ),
  );

  const startMonitoring = () => {
    const startedAt = Date.now();
    const currentSnapshot = currentSnapshotRef.current;
    previousSnapshotKeyRef.current = JSON.stringify(currentSnapshot);
    monitoringRef.current = true;
    setMonitorStartedAt(startedAt);
    setMonitoring(true);
    setNow(startedAt);
    recordEvent("started", currentSnapshot);
  };

  const stopMonitoring = () => {
    monitoringRef.current = false;
    recordEvent("stopped", currentSnapshotRef.current);
    setMonitoring(false);
  };

  const loadPublicIp = async () => {
    setPublicIpLoading(true);
    setPublicIpFailed(false);
    setPublicIp(null);
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 8000);
    try {
      const response = await fetch("https://api.ipify.org?format=json", {
        signal: controller.signal,
      });
      if (!response.ok) throw new Error(`ipify returned ${response.status}`);
      const result: unknown = await response.json();
      const address =
        result && typeof result === "object" && "ip" in result
          ? result.ip
          : null;
      if (typeof address !== "string" || address.trim().length === 0) {
        throw new Error("ipify returned an invalid IP address");
      }
      setPublicIp(address);
    } catch (error) {
      console.error("Failed to get public IP address from ipify:", error);
      setPublicIpFailed(true);
    } finally {
      clearTimeout(timeout);
      setPublicIpLoading(false);
    }
  };

  const clearHistory = async () => {
    historyRef.current = [];
    setHistory([]);
    setHistorySaveFailed(false);
    setHistoryLoadFailed(false);
    const removal = writeQueueRef.current.then(() =>
      AsyncStorage.removeItem(HISTORY_KEY),
    );
    writeQueueRef.current = removal.catch((error) => {
      console.error("Failed to clear network monitor history:", error);
      setHistorySaveFailed(true);
    });
  };

  const stats = useMemo(
    () =>
      monitorStartedAt === null
        ? null
        : getSessionStats(history, monitorStartedAt, now, monitoring),
    [history, monitorStartedAt, monitoring, now],
  );
  const currentConnectionDuration =
    monitoring &&
    stats?.connectedSince !== null &&
    stats?.connectedSince != null
      ? now - stats.connectedSince
      : null;
  const knownTime = (stats?.uptime ?? 0) + (stats?.downtime ?? 0);
  const availability =
    knownTime > 0 ? ((stats?.uptime ?? 0) / knownTime) * 100 : null;

  return {
    snapshot,
    localIp,
    localIpFailed,
    publicIp,
    publicIpLoading,
    publicIpFailed,
    loadPublicIp,
    monitoring,
    startMonitoring,
    stopMonitoring,
    history,
    historyLoading,
    historyLoadFailed,
    historySaveFailed,
    clearHistory,
    stats,
    currentConnectionDuration,
    availability,
    retryHistory: () => setHistoryLoadAttempt((attempt) => attempt + 1),
  };
}
