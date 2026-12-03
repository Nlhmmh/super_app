import AsyncStorage from "@react-native-async-storage/async-storage";
import BackBtnWithTitle from "@/components/BackBtnWithTitle";
import CustomScrollView from "@/components/CustomScrollView";
import { TextType, ThemedText } from "@/components/ThemedText";
import { ThemedView } from "@/components/ThemedView";
import { useTheme } from "@/theme/ThemeContext";
import {
  getIpAddressAsync,
  NetworkStateType,
  useNetworkState,
} from "expo-network";
import { useFocusEffect } from "expo-router";
import * as Clipboard from "expo-clipboard";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  ActivityIndicator,
  Alert,
  AppState,
  Share,
  TouchableOpacity,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";

const HISTORY_KEY = "network-monitor-history-v1";
const MAX_HISTORY_EVENTS = 500;

type EventKind = "started" | "changed" | "stopped" | "paused";

type NetworkSnapshot = {
  connected: boolean | null;
  internetReachable: boolean | null;
  type: NetworkStateType;
};

type NetworkEvent = {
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

function getSessionStats(
  events: NetworkEvent[],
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

  for (const event of events) {
    if (event.at < startedAt) continue;
    if (event.kind === "started") {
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

function formatDuration(milliseconds: number, useBurmese: boolean) {
  const totalSeconds = Math.max(0, Math.floor(milliseconds / 1000));
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  const formatted = [hours, minutes, seconds]
    .map((value) => String(value).padStart(2, "0"))
    .join(":");
  if (!useBurmese) return formatted;
  return formatted.replace(/[0-9]/g, (digit) => "၀၁၂၃၄၅၆၇၈၉"[Number(digit)]);
}

export default function NetworkMonitorScreen() {
  const { t, i18n } = useTranslation();
  const { theme } = useTheme();
  const networkState = useNetworkState();
  const snapshot = useMemo(() => toSnapshot(networkState), [networkState]);
  const useBurmese = i18n.language.toLowerCase().startsWith("my");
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

  const getSummary = () => {
    const connection = t(
      `utilities.network.status.${snapshot.connected === true ? "connected" : snapshot.connected === false ? "disconnected" : "unknown"}`,
    );
    const reachability = t(
      `utilities.network.status.${snapshot.internetReachable === true ? "reachable" : snapshot.internetReachable === false ? "unreachable" : "unknown"}`,
    );
    return [
      `${t("utilities.network.connection")}: ${connection}`,
      `${t("utilities.network.type")}: ${getNetworkTypeLabel(snapshot.type, t)}`,
      `${t("utilities.network.internet")}: ${reachability}`,
      `${t("utilities.network.local-ip")}: ${localIp ?? t("utilities.network.unavailable")}`,
      ...(publicIp ? [`${t("utilities.network.public-ip")}: ${publicIp}`] : []),
    ].join("\n");
  };

  const copySummary = async () => {
    try {
      await Clipboard.setStringAsync(getSummary());
      Alert.alert(t("utilities.network.copied-title"));
    } catch (error) {
      console.error("Failed to copy network information:", error);
      Alert.alert(t("utilities.network.share-error"));
    }
  };

  const shareSummary = async () => {
    try {
      await Share.share({ message: getSummary() });
    } catch (error) {
      console.error("Failed to share network information:", error);
      Alert.alert(t("utilities.network.share-error"));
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

  const confirmClearHistory = () => {
    Alert.alert(
      t("utilities.network.clear-history-title"),
      t("utilities.network.clear-history-confirm"),
      [
        { text: t("utilities.network.cancel"), style: "cancel" },
        {
          text: t("utilities.network.clear-history"),
          style: "destructive",
          onPress: () => void clearHistory(),
        },
      ],
    );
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

  const typeLabel = getNetworkTypeLabel(snapshot.type, t);
  const connectedLabel =
    snapshot.connected === null
      ? t("utilities.network.status.unknown")
      : t(
          `utilities.network.status.${snapshot.connected ? "connected" : "disconnected"}`,
        );
  const reachabilityLabel =
    snapshot.internetReachable === null
      ? t("utilities.network.status.unknown")
      : t(
          `utilities.network.status.${snapshot.internetReachable ? "reachable" : "unreachable"}`,
        );

  return (
    <ThemedView style={{ flex: 1 }} useTheme>
      <BackBtnWithTitle title={t("utilities.network.title")} />
      <CustomScrollView>
        <ThemedView style={{ padding: 16, gap: 16 }}>
          <ThemedView
            style={{
              padding: 18,
              borderRadius: 22,
              gap: 12,
              backgroundColor: theme.primaryContainer,
            }}
          >
            <ThemedView
              style={{
                flexDirection: "row",
                alignItems: "center",
                gap: 12,
                backgroundColor: "transparent",
              }}
            >
              <Ionicons
                name={
                  snapshot.connected === true
                    ? "globe-outline"
                    : snapshot.connected === false
                      ? "cloud-offline-outline"
                      : "help-circle-outline"
                }
                size={32}
                color={theme.onPrimaryContainer}
              />
              <ThemedView style={{ flex: 1, backgroundColor: "transparent" }}>
                <ThemedText type={TextType.XL} bold>
                  {connectedLabel}
                </ThemedText>
                <ThemedText type={TextType.SM}>
                  {typeLabel} · {reachabilityLabel}
                </ThemedText>
              </ThemedView>
            </ThemedView>
          </ThemedView>

          <ThemedView style={{ gap: 10 }}>
            <ThemedText type={TextType.L} bold>
              {t("utilities.network.current-details")}
            </ThemedText>
            <NetworkInfoRow
              icon="wifi-outline"
              title={t("utilities.network.connection")}
              value={connectedLabel}
            />
            <NetworkInfoRow
              icon="globe-outline"
              title={t("utilities.network.internet")}
              value={reachabilityLabel}
            />
            <NetworkInfoRow
              icon="hardware-chip-outline"
              title={t("utilities.network.type")}
              value={typeLabel}
            />
            <NetworkInfoRow
              icon="laptop-outline"
              title={t("utilities.network.local-ip")}
              value={
                localIpFailed
                  ? t("utilities.network.lookup-failed")
                  : (localIp ?? t("utilities.network.unavailable"))
              }
            />
          </ThemedView>

          <ThemedView
            style={{
              padding: 16,
              borderRadius: 18,
              gap: 10,
              backgroundColor: theme.surfaceVariant,
            }}
          >
            <ThemedText type={TextType.L} bold>
              {t("utilities.network.public-ip")}
            </ThemedText>
            <ThemedText type={TextType.SM}>
              {t("utilities.network.public-ip-disclosure")}
            </ThemedText>
            <ThemedView
              style={{
                flexDirection: "row",
                alignItems: "center",
                gap: 12,
                backgroundColor: "transparent",
              }}
            >
              <ThemedText style={{ flex: 1 }}>
                {publicIp ??
                  (publicIpFailed
                    ? t("utilities.network.lookup-failed")
                    : t("utilities.network.not-looked-up"))}
              </ThemedText>
              <ActionButton
                icon="search-outline"
                label={t("utilities.network.lookup")}
                onPress={() => void loadPublicIp()}
                disabled={publicIpLoading}
              />
            </ThemedView>
            {publicIpLoading && <ActivityIndicator color={theme.primary} />}
          </ThemedView>

          <ThemedView
            style={{
              padding: 16,
              borderRadius: 18,
              gap: 12,
              backgroundColor: theme.surfaceVariant,
            }}
          >
            <ThemedView
              style={{
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 12,
                backgroundColor: "transparent",
              }}
            >
              <ThemedView style={{ flex: 1, backgroundColor: "transparent" }}>
                <ThemedText type={TextType.L} bold>
                  {t("utilities.network.monitoring")}
                </ThemedText>
                <ThemedText type={TextType.SM}>
                  {t("utilities.network.monitoring-description")}
                </ThemedText>
              </ThemedView>
              <ActionButton
                icon={
                  monitoring ? "stop-circle-outline" : "play-circle-outline"
                }
                label={
                  monitoring
                    ? t("utilities.network.stop")
                    : t("utilities.network.start")
                }
                onPress={monitoring ? stopMonitoring : startMonitoring}
                disabled={historyLoading}
              />
            </ThemedView>
            {historyLoading ? (
              <ActivityIndicator color={theme.primary} />
            ) : (
              <ThemedView style={{ gap: 8, backgroundColor: "transparent" }}>
                <MetricRow
                  title={t("utilities.network.connection-duration")}
                  value={
                    currentConnectionDuration === null
                      ? monitorStartedAt === null
                        ? t("utilities.network.not-monitored")
                        : t("utilities.network.not-connected")
                      : formatDuration(currentConnectionDuration, useBurmese)
                  }
                />
                <MetricRow
                  title={t("utilities.network.uptime")}
                  value={
                    stats === null
                      ? t("utilities.network.not-enough-data")
                      : formatDuration(stats.uptime, useBurmese)
                  }
                />
                <MetricRow
                  title={t("utilities.network.downtime")}
                  value={
                    stats === null
                      ? t("utilities.network.not-enough-data")
                      : formatDuration(stats.downtime, useBurmese)
                  }
                />
                <MetricRow
                  title={t("utilities.network.availability")}
                  value={
                    availability === null
                      ? t("utilities.network.not-enough-data")
                      : `${availability.toFixed(1)}%`
                  }
                />
              </ThemedView>
            )}
          </ThemedView>

          <ThemedView
            style={{
              flexDirection: "row",
              justifyContent: "center",
              gap: 12,
              backgroundColor: "transparent",
            }}
          >
            <ActionButton
              icon="copy-outline"
              label={t("utilities.network.copy")}
              onPress={() => void copySummary()}
            />
            <ActionButton
              icon="share-outline"
              label={t("utilities.network.share")}
              onPress={() => void shareSummary()}
            />
          </ThemedView>

          {historySaveFailed && (
            <ThemedText type={TextType.ERROR}>
              {t("utilities.network.history-save-error")}
            </ThemedText>
          )}
          {historyLoadFailed && (
            <ThemedView style={{ gap: 8, backgroundColor: "transparent" }}>
              <ThemedText type={TextType.ERROR}>
                {t("utilities.network.history-load-error")}
              </ThemedText>
              <ActionButton
                icon="refresh-outline"
                label={t("utilities.network.retry")}
                onPress={() => setHistoryLoadAttempt((attempt) => attempt + 1)}
              />
            </ThemedView>
          )}

          <ThemedView
            style={{
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 12,
              backgroundColor: "transparent",
            }}
          >
            <ThemedText type={TextType.L} bold>
              {t("utilities.network.history")}
            </ThemedText>
            <TouchableOpacity
              accessibilityRole="button"
              disabled={history.length === 0 && !historyLoadFailed}
              onPress={confirmClearHistory}
              style={{
                padding: 8,
                opacity: history.length === 0 && !historyLoadFailed ? 0.5 : 1,
              }}
            >
              <ThemedText type={TextType.SM}>
                {t("utilities.network.clear-history")}
              </ThemedText>
            </TouchableOpacity>
          </ThemedView>
          {historyLoading ? (
            <ActivityIndicator color={theme.primary} />
          ) : history.length === 0 ? (
            <ThemedText type={TextType.SM}>
              {t("utilities.network.history-empty")}
            </ThemedText>
          ) : (
            history
              .slice(-20)
              .reverse()
              .map((event) => (
                <NetworkEventRow
                  key={event.id}
                  event={event}
                  label={getEventLabel(event, t)}
                  useBurmese={useBurmese}
                />
              ))
          )}
        </ThemedView>
      </CustomScrollView>
    </ThemedView>
  );
}

function NetworkInfoRow({
  icon,
  title,
  value,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  value: string;
}) {
  const { theme } = useTheme();
  return (
    <ThemedView
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: 12,
        padding: 12,
        borderRadius: 14,
        backgroundColor: theme.surface,
      }}
    >
      <Ionicons name={icon} size={20} color={theme.primary} />
      <ThemedText style={{ flex: 1 }}>{title}</ThemedText>
      <ThemedText bold style={{ maxWidth: "55%", textAlign: "right" }}>
        {value}
      </ThemedText>
    </ThemedView>
  );
}

function MetricRow({ title, value }: { title: string; value: string }) {
  return (
    <ThemedView
      style={{
        flexDirection: "row",
        justifyContent: "space-between",
        gap: 12,
        backgroundColor: "transparent",
      }}
    >
      <ThemedText type={TextType.SM}>{title}</ThemedText>
      <ThemedText type={TextType.SM} bold>
        {value}
      </ThemedText>
    </ThemedView>
  );
}

function ActionButton({
  icon,
  label,
  onPress,
  disabled = false,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  onPress: () => void;
  disabled?: boolean;
}) {
  const { theme } = useTheme();
  return (
    <TouchableOpacity
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={disabled}
      onPress={onPress}
      style={{
        minHeight: 40,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        gap: 6,
        paddingHorizontal: 12,
        borderRadius: 14,
        backgroundColor: theme.primaryContainer,
        opacity: disabled ? 0.6 : 1,
      }}
    >
      <Ionicons name={icon} size={18} color={theme.onPrimaryContainer} />
      <ThemedText
        type={TextType.SM}
        bold
        style={{ color: theme.onPrimaryContainer }}
      >
        {label}
      </ThemedText>
    </TouchableOpacity>
  );
}

function NetworkEventRow({
  event,
  label,
  useBurmese,
}: {
  event: NetworkEvent;
  label: string;
  useBurmese: boolean;
}) {
  const { theme } = useTheme();
  const time = new Date(event.at).toLocaleString(
    useBurmese ? "my-MM" : "en-US",
    { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" },
  );
  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "flex-start",
        gap: 10,
        paddingVertical: 8,
        borderBottomWidth: 1,
        borderBottomColor: theme.outlineVariant,
      }}
    >
      <Ionicons
        name={event.kind === "changed" ? "swap-horizontal" : "time-outline"}
        size={18}
        color={theme.primary}
        style={{ marginTop: 2 }}
      />
      <ThemedView style={{ flex: 1, backgroundColor: "transparent" }}>
        <ThemedText type={TextType.SM}>{label}</ThemedText>
        <ThemedText type={TextType.XSM} style={{ color: theme.textTint }}>
          {time}
        </ThemedText>
      </ThemedView>
    </View>
  );
}

function getNetworkTypeLabel(
  type: NetworkStateType,
  t: (key: string) => string,
) {
  const key =
    type === NetworkStateType.WIFI
      ? "wifi"
      : type === NetworkStateType.CELLULAR
        ? "cellular"
        : type === NetworkStateType.ETHERNET
          ? "ethernet"
          : type === NetworkStateType.VPN
            ? "vpn"
            : type === NetworkStateType.BLUETOOTH
              ? "bluetooth"
              : type === NetworkStateType.WIMAX
                ? "wimax"
                : type === NetworkStateType.OTHER
                  ? "other"
                  : type === NetworkStateType.NONE
                    ? "none"
                    : "unknown";
  return t(`utilities.network.type-label.${key}`);
}

function getEventLabel(event: NetworkEvent, t: (key: string) => string) {
  if (event.kind === "started") return t("utilities.network.event-started");
  if (event.kind === "stopped") return t("utilities.network.event-stopped");
  if (event.kind === "paused") return t("utilities.network.event-paused");
  const connection =
    event.snapshot.connected === null
      ? t("utilities.network.status.unknown")
      : t(
          `utilities.network.status.${event.snapshot.connected ? "connected" : "disconnected"}`,
        );
  const internet =
    event.snapshot.internetReachable === null
      ? t("utilities.network.status.unknown")
      : t(
          `utilities.network.status.${event.snapshot.internetReachable ? "reachable" : "unreachable"}`,
        );
  return `${t("utilities.network.event-state")}: ${connection} · ${getNetworkTypeLabel(event.snapshot.type, t)} · ${internet}`;
}
