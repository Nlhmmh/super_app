import AsyncStorage from "@react-native-async-storage/async-storage";
import BackBtnWithTitle from "@/components/BackBtnWithTitle";
import CustomScrollView from "@/components/CustomScrollView";
import { TextType, ThemedText } from "@/components/ThemedText";
import { ThemedView } from "@/components/ThemedView";
import CustomButton from "@/components/CustomButton";
import IconButton from "@/components/IconButton";
import PressedButton from "@/components/PressedButton";
import { useTheme } from "@/theme/ThemeContext";
import { NetworkStateType, useNetworkState } from "expo-network";
import { Ionicons } from "@expo/vector-icons";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  ActivityIndicator,
  Alert,
  View,
  useWindowDimensions,
} from "react-native";

const HISTORY_KEY = "internet-speed-test-history-v1";
const DOWNLOAD_CHUNK_BYTES = 200_000;
const UPLOAD_CHUNK_BYTES = 500_000;
const MAX_RESULTS = 100;
const TEST_URL = "https://speed.cloudflare.com";

type TestStage = "idle" | "latency" | "download" | "upload" | "saving";

type SpeedTestResult = {
  id: string;
  at: number;
  downloadMbps: number;
  uploadMbps: number | null;
  latencyMs: number;
  jitterMs: number;
  connectionType: NetworkStateType;
};

function isSpeedTestResult(value: unknown): value is SpeedTestResult {
  if (!value || typeof value !== "object") return false;
  const result = value as Partial<SpeedTestResult>;
  return (
    typeof result.id === "string" &&
    typeof result.at === "number" &&
    typeof result.downloadMbps === "number" &&
    (result.uploadMbps === null || typeof result.uploadMbps === "number") &&
    typeof result.latencyMs === "number" &&
    typeof result.jitterMs === "number" &&
    typeof result.connectionType === "string"
  );
}

function average(values: number[]) {
  return values.length
    ? values.reduce((total, value) => total + value, 0) / values.length
    : 0;
}

function formatSpeed(value: number, useBurmese: boolean) {
  const formatted = value >= 100 ? value.toFixed(0) : value.toFixed(1);
  return useBurmese
    ? formatted.replace(/[0-9]/g, (digit) => "၀၁၂၃၄၅၆၇၈၉"[Number(digit)])
    : formatted;
}

function formatNumber(value: number, useBurmese: boolean) {
  const formatted = String(Math.round(value));
  return useBurmese
    ? formatted.replace(/[0-9]/g, (digit) => "၀၁၂၃၄၅၆၇၈၉"[Number(digit)])
    : formatted;
}

export default function InternetSpeedTestScreen() {
  const { t, i18n } = useTranslation();
  const { theme } = useTheme();
  const { width } = useWindowDimensions();
  const networkState = useNetworkState();
  const useBurmese = i18n.language.toLowerCase().startsWith("my");
  const connectionTypeKey = (
    networkState.type ?? NetworkStateType.UNKNOWN
  ).toLowerCase();
  const connectionType = t(`utilities.network.type-label.${connectionTypeKey}`);
  const [results, setResults] = useState<SpeedTestResult[]>([]);
  const [historyLoading, setHistoryLoading] = useState(true);
  const [historyFailed, setHistoryFailed] = useState(false);
  const [historySaveFailed, setHistorySaveFailed] = useState(false);
  const [stage, setStage] = useState<TestStage>("idle");
  const [currentSpeed, setCurrentSpeed] = useState(0);
  const [speedSamples, setSpeedSamples] = useState<number[]>([]);
  const [progress, setProgress] = useState(0);
  const [latencyMs, setLatencyMs] = useState<number | null>(null);
  const [jitterMs, setJitterMs] = useState<number | null>(null);
  const [downloadMbps, setDownloadMbps] = useState<number | null>(null);
  const [uploadMbps, setUploadMbps] = useState<number | null>(null);
  const [testError, setTestError] = useState("");
  const [uploadFailed, setUploadFailed] = useState(false);
  const [cancelled, setCancelled] = useState(false);
  const controllerRef = useRef<AbortController | null>(null);

  useEffect(() => {
    let active = true;
    void AsyncStorage.getItem(HISTORY_KEY)
      .then((raw) => {
        if (!raw) return [];
        const parsed: unknown = JSON.parse(raw);
        if (!Array.isArray(parsed) || !parsed.every(isSpeedTestResult)) {
          throw new Error("Invalid speed-test history");
        }
        return parsed.slice(-MAX_RESULTS).reverse();
      })
      .then((savedResults) => {
        if (active) setResults(savedResults);
      })
      .catch((error) => {
        console.error("Failed to load speed-test history:", error);
        if (active) setHistoryFailed(true);
      })
      .finally(() => {
        if (active) setHistoryLoading(false);
      });
    return () => {
      active = false;
      controllerRef.current?.abort();
    };
  }, []);

  const saveResults = async (nextResults: SpeedTestResult[]) => {
    setResults(nextResults);
    try {
      await AsyncStorage.setItem(
        HISTORY_KEY,
        JSON.stringify(nextResults.slice(0, MAX_RESULTS).reverse()),
      );
      setHistorySaveFailed(false);
    } catch (error) {
      console.error("Failed to save speed-test history:", error);
      setHistorySaveFailed(true);
    }
  };

  const measureLatency = async (signal: AbortSignal) => {
    const measurements: number[] = [];
    for (let index = 0; index < 5; index++) {
      const start = Date.now();
      const response = await fetch(
        `${TEST_URL}/__down?bytes=0&cache=${Date.now()}-${index}`,
        { signal, headers: { "Cache-Control": "no-cache" } },
      );
      if (!response.ok)
        throw new Error(`Latency probe failed: ${response.status}`);
      await response.arrayBuffer();
      measurements.push(Date.now() - start);
      setProgress((index + 1) / 12);
    }
    const latency = average(measurements);
    const jitter = average(
      measurements
        .slice(1)
        .map((value, index) => Math.abs(value - measurements[index])),
    );
    setLatencyMs(latency);
    setJitterMs(jitter);
    return { latency, jitter };
  };

  const measureDownload = async (
    signal: AbortSignal,
    addSample: (value: number) => void,
  ) => {
    const samples: number[] = [];
    for (let index = 0; index < 5; index++) {
      const start = Date.now();
      const response = await fetch(
        `${TEST_URL}/__down?bytes=${DOWNLOAD_CHUNK_BYTES}&cache=${Date.now()}-${index}`,
        { signal, headers: { "Cache-Control": "no-cache" } },
      );
      if (!response.ok) {
        throw new Error(`Download test failed: ${response.status}`);
      }
      const data = await response.arrayBuffer();
      const elapsed = Math.max(1, Date.now() - start);
      const measured = (data.byteLength * 8) / (elapsed * 1000);
      samples.push(measured);
      addSample(measured);
      setProgress((5 + index + 1) / 12);
    }
    return average(samples);
  };

  const measureUpload = async (
    signal: AbortSignal,
    addSample: (value: number) => void,
  ) => {
    const payload = new Uint8Array(UPLOAD_CHUNK_BYTES);
    const samples: number[] = [];
    for (let index = 0; index < 2; index++) {
      const start = Date.now();
      const response = await fetch(`${TEST_URL}/__up`, {
        method: "POST",
        body: payload,
        signal,
        headers: {
          "Content-Type": "application/octet-stream",
          "Cache-Control": "no-cache",
        },
      });
      if (!response.ok)
        throw new Error(`Upload test failed: ${response.status}`);
      await response.arrayBuffer();
      const elapsed = Math.max(1, Date.now() - start);
      const measured = (payload.byteLength * 8) / (elapsed * 1000);
      samples.push(measured);
      addSample(measured);
      setProgress((10 + index + 1) / 12);
    }
    return average(samples);
  };

  const startTest = async () => {
    if (networkState.isConnected === false) {
      setTestError(t("utilities.speed-test.no-connection"));
      return;
    }
    const controller = new AbortController();
    controllerRef.current = controller;
    let timedOut = false;
    const timeout = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, 60_000);
    setTestError("");
    setUploadFailed(false);
    setCancelled(false);
    setLatencyMs(null);
    setJitterMs(null);
    setDownloadMbps(null);
    setUploadMbps(null);
    setCurrentSpeed(0);
    setSpeedSamples([]);
    setProgress(0);
    let latency = 0;
    let jitter = 0;
    let download = 0;
    let upload: number | null = null;
    const addSample = (sample: number) => {
      setCurrentSpeed(sample);
      setSpeedSamples((current) => [...current.slice(-29), sample]);
    };
    try {
      setStage("latency");
      ({ latency, jitter } = await measureLatency(controller.signal));
      setStage("download");
      download = await measureDownload(controller.signal, addSample);
      setDownloadMbps(download);
      setStage("upload");
      try {
        upload = await measureUpload(controller.signal, addSample);
        setUploadMbps(upload);
      } catch (error) {
        if (controller.signal.aborted) throw error;
        console.error("Speed-test upload measurement failed:", error);
        setUploadFailed(true);
      }
      if (!controller.signal.aborted) {
        setStage("saving");
        setProgress(1);
        const result: SpeedTestResult = {
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
          at: Date.now(),
          downloadMbps: download,
          uploadMbps: upload,
          latencyMs: latency,
          jitterMs: jitter,
          connectionType: networkState.type ?? NetworkStateType.UNKNOWN,
        };
        await saveResults([result, ...results].slice(0, MAX_RESULTS));
      }
    } catch (error) {
      if (controller.signal.aborted && !timedOut) {
        setCancelled(true);
      } else {
        console.error("Internet speed test failed:", error);
        setTestError(
          timedOut
            ? t("utilities.speed-test.timeout")
            : t("utilities.speed-test.failed"),
        );
      }
    } finally {
      clearTimeout(timeout);
      controllerRef.current = null;
      setStage("idle");
      setProgress(1);
    }
  };

  const cancelTest = () => controllerRef.current?.abort();

  const deleteResult = async (id: string) => {
    const next = results.filter((result) => result.id !== id);
    await saveResults(next);
  };

  const clearHistory = () => {
    Alert.alert(
      t("utilities.speed-test.clear-title"),
      t("utilities.speed-test.clear-confirm"),
      [
        { text: t("cancel"), style: "cancel" },
        {
          text: t("utilities.speed-test.clear"),
          style: "destructive",
          onPress: () => void saveResults([]),
        },
      ],
    );
  };

  const quality =
    downloadMbps === null
      ? t("utilities.speed-test.quality-unknown")
      : downloadMbps >= 50
        ? t("utilities.speed-test.quality-excellent")
        : downloadMbps >= 20
          ? t("utilities.speed-test.quality-good")
          : downloadMbps >= 5
            ? t("utilities.speed-test.quality-fair")
            : t("utilities.speed-test.quality-poor");

  return (
    <ThemedView style={{ flex: 1 }} useTheme>
      <BackBtnWithTitle title={t("utilities.speed-test.title")} />
      <CustomScrollView>
        <ThemedView style={{ padding: 16, gap: 16 }}>
          <ThemedView
            style={{
              padding: 16,
              borderRadius: 18,
              gap: 8,
              backgroundColor: theme.surfaceVariant,
            }}
          >
            <ThemedText type={TextType.L} bold>
              {t("utilities.speed-test.disclosure-title")}
            </ThemedText>
            <ThemedText type={TextType.SM}>
              {t("utilities.speed-test.disclosure")}
            </ThemedText>
            <ThemedText type={TextType.SM}>
              {t("utilities.speed-test.data-estimate")}
            </ThemedText>
            <ThemedText type={TextType.XSM}>
              {t("utilities.speed-test.limitation")}
            </ThemedText>
          </ThemedView>

          <ThemedView style={{ alignItems: "center", gap: 8 }}>
            <SpeedGauge
              value={stage === "idle" ? (downloadMbps ?? 0) : currentSpeed}
              maxValue={100}
              width={Math.min(width - 48, 260)}
              useBurmese={useBurmese}
            />
            <ThemedText type={TextType.SM}>
              {t("utilities.speed-test.connection-type")}: {connectionType}
            </ThemedText>
            <ThemedText type={TextType.L} bold>
              {stage === "idle"
                ? quality
                : t(`utilities.speed-test.stage.${stage}`)}
            </ThemedText>
            {stage !== "idle" && (
              <ThemedView
                style={{
                  width: "100%",
                  height: 6,
                  overflow: "hidden",
                  borderRadius: 4,
                  backgroundColor: theme.outlineVariant,
                }}
              >
                <View
                  style={{
                    width: `${Math.min(progress * 100, 100)}%`,
                    height: "100%",
                    backgroundColor: theme.primary,
                  }}
                />
              </ThemedView>
            )}
          </ThemedView>

          <ThemedView
            style={{
              flexDirection: "row",
              flexWrap: "wrap",
              justifyContent: "space-between",
              gap: 10,
            }}
          >
            <ResultMetric
              label={t("utilities.speed-test.download")}
              value={
                downloadMbps === null
                  ? "--"
                  : `${formatSpeed(downloadMbps, useBurmese)} Mbps`
              }
            />
            <ResultMetric
              label={t("utilities.speed-test.upload")}
              value={
                uploadMbps === null
                  ? uploadFailed
                    ? t("utilities.speed-test.unavailable")
                    : "--"
                  : `${formatSpeed(uploadMbps, useBurmese)} Mbps`
              }
            />
            <ResultMetric
              label={t("utilities.speed-test.latency")}
              value={
                latencyMs === null
                  ? "--"
                  : `${formatNumber(latencyMs, useBurmese)} ${t("utilities.speed-test.ms")}`
              }
            />
            <ResultMetric
              label={t("utilities.speed-test.jitter")}
              value={
                jitterMs === null
                  ? "--"
                  : `${formatNumber(jitterMs, useBurmese)} ${t("utilities.speed-test.ms")}`
              }
            />
          </ThemedView>

          <SpeedLineGraph
            samples={speedSamples}
            label={t("utilities.speed-test.live-graph")}
          />

          {testError !== "" && (
            <ThemedText type={TextType.ERROR}>{testError}</ThemedText>
          )}
          {cancelled && (
            <ThemedText type={TextType.SM}>
              {t("utilities.speed-test.cancelled")}
            </ThemedText>
          )}
          {historySaveFailed && (
            <ThemedText type={TextType.ERROR}>
              {t("utilities.speed-test.history-save-error")}
            </ThemedText>
          )}
          {historyFailed && (
            <ThemedText type={TextType.ERROR}>
              {t("utilities.speed-test.history-load-error")}
            </ThemedText>
          )}

          <PressedButton
            accessibilityRole="button"
            accessibilityLabel={stage === "idle"
              ? t("utilities.speed-test.start")
              : t("utilities.speed-test.cancel")}
            accessibilityState={{
              disabled: stage === "saving" || (stage === "idle" && historyLoading),
              busy: stage !== "idle",
            }}
            disabled={stage === "saving" || (stage === "idle" && historyLoading)}
            onPress={stage === "idle" ? () => void startTest() : cancelTest}
            style={{
              minHeight: 52,
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "center",
              gap: 10,
              borderRadius: 16,
              backgroundColor: theme.primaryContainer,
              opacity:
                stage === "saving" || (stage === "idle" && historyLoading)
                  ? 0.6
                  : 1,
            }}
          >
            {stage !== "idle" ? (
              <ActivityIndicator color={theme.onPrimaryContainer} />
            ) : null}
            <ThemedText bold style={{ color: theme.onPrimaryContainer }}>
              {stage === "idle"
                ? t("utilities.speed-test.start")
                : t("utilities.speed-test.cancel")}
            </ThemedText>
          </PressedButton>

          <ThemedView
            style={{
              flexDirection: "row",
              justifyContent: "space-between",
              alignItems: "center",
              backgroundColor: "transparent",
            }}
          >
            <ThemedText type={TextType.L} bold>
              {t("utilities.speed-test.history")}
            </ThemedText>
            <CustomButton
              title={t("utilities.speed-test.clear")}
              onPress={clearHistory}
              variant="destructive"
              size="small"
              disabled={results.length === 0 || stage !== "idle"}
            />
          </ThemedView>
          {historyLoading ? (
            <ActivityIndicator color={theme.primary} />
          ) : results.length === 0 ? (
            <ThemedText type={TextType.SM}>
              {t("utilities.speed-test.history-empty")}
            </ThemedText>
          ) : (
            <>
              <SpeedLineGraph
                samples={results
                  .slice(0, 20)
                  .map((result) => result.downloadMbps)
                  .reverse()}
                label={t("utilities.speed-test.history-graph")}
              />
              {results.map((result) => (
                <HistoryRow
                  key={result.id}
                  result={result}
                  useBurmese={useBurmese}
                  disabled={stage !== "idle"}
                  onDelete={() => void deleteResult(result.id)}
                />
              ))}
            </>
          )}
        </ThemedView>
      </CustomScrollView>
    </ThemedView>
  );
}

function SpeedGauge({
  value,
  maxValue,
  width,
  useBurmese,
}: {
  value: number;
  maxValue: number;
  width: number;
  useBurmese: boolean;
}) {
  const { theme } = useTheme();
  const size = width;
  const center = size / 2;
  const radius = size * 0.36;
  const ticks = Array.from({ length: 30 }, (_, index) => {
    const degrees = -135 + (270 * index) / 29;
    const radians = (degrees * Math.PI) / 180;
    const active = index / 29 <= Math.min(value / maxValue, 1);
    return {
      left: center + radius * Math.cos(radians) - 3,
      top: center + radius * Math.sin(radians) - 8,
      rotation: degrees + 90,
      active,
    };
  });
  return (
    <ThemedView
      style={{
        width: size,
        height: size,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: "transparent",
      }}
    >
      {ticks.map((tick, index) => (
        <View
          key={index}
          style={{
            position: "absolute",
            left: tick.left,
            top: tick.top,
            width: 6,
            height: 16,
            borderRadius: 3,
            backgroundColor: tick.active ? theme.primary : theme.outlineVariant,
            transform: [{ rotate: `${tick.rotation}deg` }],
          }}
        />
      ))}
      <ThemedText type={TextType.XXL} bold>
        {formatSpeed(value, useBurmese)}
      </ThemedText>
      <ThemedText type={TextType.SM}>Mbps</ThemedText>
    </ThemedView>
  );
}

function ResultMetric({ label, value }: { label: string; value: string }) {
  const { theme } = useTheme();
  return (
    <ThemedView
      style={{
        flexBasis: "47%",
        flexGrow: 1,
        minHeight: 74,
        justifyContent: "center",
        gap: 4,
        padding: 12,
        borderRadius: 14,
        backgroundColor: theme.surfaceVariant,
      }}
    >
      <ThemedText type={TextType.SM}>{label}</ThemedText>
      <ThemedText type={TextType.L} bold>
        {value}
      </ThemedText>
    </ThemedView>
  );
}

function SpeedLineGraph({
  samples,
  label,
}: {
  samples: number[];
  label: string;
}) {
  const { theme } = useTheme();
  const [graphWidth, setGraphWidth] = useState(0);
  const graphHeight = 120;
  const usableWidth = Math.max(0, graphWidth - 24);
  const maxValue = Math.max(1, ...samples);
  const points = samples.map((value, index) => ({
    x:
      12 +
      (samples.length < 2 ? 0 : (usableWidth * index) / (samples.length - 1)),
    y: graphHeight - 12 - (value / maxValue) * (graphHeight - 24),
  }));
  return (
    <ThemedView
      style={{
        padding: 12,
        borderRadius: 16,
        backgroundColor: theme.surfaceVariant,
      }}
    >
      <ThemedText type={TextType.SM} bold>
        {label}
      </ThemedText>
      <View
        onLayout={(event) => setGraphWidth(event.nativeEvent.layout.width)}
        style={{ height: graphHeight, marginTop: 6 }}
      >
        {points.slice(1).map((point, index) => {
          const previous = points[index];
          const dx = point.x - previous.x;
          const dy = point.y - previous.y;
          const length = Math.sqrt(dx * dx + dy * dy);
          const angle = Math.atan2(dy, dx);
          return (
            <View
              key={index}
              style={{
                position: "absolute",
                left: (point.x + previous.x - length) / 2,
                top: (point.y + previous.y - 2) / 2,
                width: length,
                height: 3,
                borderRadius: 2,
                backgroundColor: theme.primary,
                transform: [{ rotate: `${angle}rad` }],
              }}
            />
          );
        })}
        {points.map((point, index) => (
          <View
            key={`point-${index}`}
            style={{
              position: "absolute",
              left: point.x - 4,
              top: point.y - 4,
              width: 8,
              height: 8,
              borderRadius: 4,
              backgroundColor: theme.primary,
            }}
          />
        ))}
        {samples.length === 0 && (
          <ThemedText type={TextType.XSM} style={{ marginTop: 8 }}>
            —
          </ThemedText>
        )}
      </View>
    </ThemedView>
  );
}

function HistoryRow({
  result,
  useBurmese,
  disabled,
  onDelete,
}: {
  result: SpeedTestResult;
  useBurmese: boolean;
  disabled: boolean;
  onDelete: () => void;
}) {
  const { t } = useTranslation();
  const { theme } = useTheme();
  const date = new Date(result.at).toLocaleString(
    useBurmese ? "my-MM" : "en-US",
    { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" },
  );
  return (
    <ThemedView
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: 10,
        padding: 12,
        borderRadius: 14,
        backgroundColor: theme.surfaceVariant,
      }}
    >
      <Ionicons name="speedometer-outline" size={20} color={theme.primary} />
      <ThemedView style={{ flex: 1, backgroundColor: "transparent" }}>
        <ThemedText type={TextType.SM} bold>
          {formatSpeed(result.downloadMbps, useBurmese)} Mbps ↓ ·{" "}
          {result.uploadMbps === null
            ? t("utilities.speed-test.unavailable")
            : `${formatSpeed(result.uploadMbps, useBurmese)} Mbps ↑`}
        </ThemedText>
        <ThemedText type={TextType.XSM}>
          {date} · {formatNumber(result.latencyMs, useBurmese)}{" "}
          {t("utilities.speed-test.ms")}
        </ThemedText>
      </ThemedView>
      <IconButton
        onIcon="trash-outline"
        offIcon="trash-outline"
        accessibilityLabel={t("utilities.speed-test.delete-result")}
        disabled={disabled}
        onPress={onDelete}
        variant="subtle"
        size={18}
        touchTargetSize={44}
      />
    </ThemedView>
  );
}
