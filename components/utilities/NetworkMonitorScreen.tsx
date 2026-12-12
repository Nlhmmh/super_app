import { useNetworkMonitor } from "@/hooks/utilities/useNetworkMonitor";
import type { NetworkEvent } from "@/services/network-monitor/sessionStats";
import BackBtnWithTitle from "@/components/BackBtnWithTitle";
import CustomScrollView from "@/components/CustomScrollView";
import { TextType,ThemedText } from "@/components/ThemedText";
import { ThemedView } from "@/components/ThemedView";
import CustomButton from "@/components/CustomButton";
import CommonButton from "@/components/CommonButton";
import { useTheme } from "@/theme/ThemeContext";
import { NetworkStateType } from "expo-network";
import * as Clipboard from "expo-clipboard";
import { useTranslation } from "react-i18next";
import { ActivityIndicator,Alert,Share,View } from "react-native";
import { Ionicons } from "@expo/vector-icons";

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
  const useBurmese = i18n.language.toLowerCase().startsWith("my");
  const {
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
    retryHistory,
    stats,
    currentConnectionDuration,
    availability,
  } = useNetworkMonitor();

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
                loading={publicIpLoading}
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
                selected={monitoring}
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
                      ? stats === null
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
                onPress={retryHistory}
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
            <CustomButton
              title={t("utilities.network.clear-history")}
              onPress={() => void confirmClearHistory()}
              variant="destructive"
              size="small"
              disabled={history.length === 0 && !historyLoadFailed}
            />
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
  loading = false,
  selected = false,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  onPress: () => void;
  disabled?: boolean;
  loading?: boolean;
  selected?: boolean;
}) {
  return (
    <CommonButton
      iconName={icon}
      text={label}
      onPress={onPress}
      disabled={disabled}
      loading={loading}
      selected={selected}
      variant="primary"
      size="small"
      style={{ minHeight: 44, flexDirection: "row", gap: 6 }}
    />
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
