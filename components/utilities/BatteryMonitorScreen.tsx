import AsyncStorage from "@react-native-async-storage/async-storage";
import BackBtnWithTitle from "@/components/BackBtnWithTitle";
import CustomScrollView from "@/components/CustomScrollView";
import { TextType, ThemedText } from "@/components/ThemedText";
import { ThemedView } from "@/components/ThemedView";
import { useTheme } from "@/theme/ThemeContext";
import { BatteryState, useBatteryLevel, useBatteryState } from "expo-battery";
import { useFocusEffect } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { ActivityIndicator, Alert, AppState, View } from "react-native";
import TouchableOpacity from "@/components/PressedButton";

const HISTORY_KEY = "battery-monitor-history-v1";
const SAMPLE_INTERVAL_MS = 60_000;
const MAX_SAMPLES = 1_000;
const ESTIMATE_WINDOW_MS = 6 * 60 * 60 * 1_000;
const MAX_ESTIMATE_GAP_MS = 10 * 60 * 1_000;
const MIN_ESTIMATE_SPAN_MS = 5 * 60 * 1_000;

type BatterySample = {
  at: number;
  level: number;
  state: BatteryState;
};

function isBatterySample(value: unknown): value is BatterySample {
  if (!value || typeof value !== "object") return false;
  const sample = value as Partial<BatterySample>;
  return (
    typeof sample.at === "number" &&
    Number.isFinite(sample.at) &&
    typeof sample.level === "number" &&
    sample.level >= 0 &&
    sample.level <= 1 &&
    typeof sample.state === "number" &&
    Object.values(BatteryState).includes(sample.state)
  );
}

function formatNumber(value: number, useBurmese: boolean) {
  const formatted = String(Math.round(value));
  return useBurmese
    ? formatted.replace(/[0-9]/g, (digit) => "၀၁၂၃၄၅၆၇၈၉"[Number(digit)])
    : formatted;
}

function getStateKey(state: BatteryState) {
  switch (state) {
    case BatteryState.UNPLUGGED:
      return "unplugged";
    case BatteryState.CHARGING:
      return "charging";
    case BatteryState.FULL:
      return "full";
    case BatteryState.NOT_CHARGING:
      return "not-charging";
    default:
      return "unknown";
  }
}

function formatEstimate(hours: number, useBurmese: boolean) {
  const totalMinutes = Math.max(0, Math.round(hours * 60));
  const days = Math.floor(totalMinutes / (24 * 60));
  const remainingHours = Math.floor((totalMinutes % (24 * 60)) / 60);
  const minutes = totalMinutes % 60;
  const parts: string[] = [];
  const dayUnit = useBurmese ? " ရက်" : "d";
  const hourUnit = useBurmese ? " နာရီ" : "h";
  const minuteUnit = useBurmese ? " မိနစ်" : "m";
  if (days > 0) parts.push(`${formatNumber(days, useBurmese)}${dayUnit}`);
  if (remainingHours > 0 || days > 0) {
    parts.push(`${formatNumber(remainingHours, useBurmese)}${hourUnit}`);
  }
  parts.push(`${formatNumber(minutes, useBurmese)}${minuteUnit}`);
  return parts.join(" ");
}

function estimateHours(
  samples: BatterySample[],
  level: number,
  state: BatteryState,
  now: number,
) {
  if (state !== BatteryState.UNPLUGGED && state !== BatteryState.CHARGING) {
    return null;
  }

  const recent = samples
    .filter(
      (sample) =>
        sample.state === state &&
        sample.at <= now &&
        now - sample.at <= ESTIMATE_WINDOW_MS,
    )
    .sort((left, right) => left.at - right.at);
  let segment: BatterySample[] = [];
  for (const sample of recent) {
    const previous = segment[segment.length - 1];
    if (previous && sample.at - previous.at > MAX_ESTIMATE_GAP_MS) {
      segment = [];
    }
    segment.push(sample);
  }
  if (segment.length < 3) return null;

  const first = segment[0];
  const last = segment[segment.length - 1];
  const spanHours = (last.at - first.at) / (60 * 60 * 1_000);
  if (spanHours * 60 * 60 * 1_000 < MIN_ESTIMATE_SPAN_MS) return null;
  const levelChange = last.level - first.level;
  if (Math.abs(levelChange) < 0.01) return null;
  const ratePerHour = levelChange / spanHours;
  if (state === BatteryState.UNPLUGGED && ratePerHour < 0) {
    return level / -ratePerHour;
  }
  if (state === BatteryState.CHARGING && ratePerHour > 0) {
    return (1 - level) / ratePerHour;
  }
  return null;
}

export default function BatteryMonitorScreen() {
  const { t, i18n } = useTranslation();
  const { theme } = useTheme();
  const batteryLevel = useBatteryLevel();
  const batteryState = useBatteryState();
  const useBurmese = i18n.language.toLowerCase().startsWith("my");
  const [samples, setSamples] = useState<BatterySample[]>([]);
  const [historyLoading, setHistoryLoading] = useState(true);
  const [historyLoadFailed, setHistoryLoadFailed] = useState(false);
  const [historySaveFailed, setHistorySaveFailed] = useState(false);
  const [now, setNow] = useState(Date.now());
  const samplesRef = useRef<BatterySample[]>([]);
  const levelRef = useRef(batteryLevel);
  const stateRef = useRef(batteryState);
  const writeQueueRef = useRef<Promise<void>>(Promise.resolve());

  useEffect(() => {
    levelRef.current = batteryLevel;
    stateRef.current = batteryState;
  }, [batteryLevel, batteryState]);

  useEffect(() => {
    let active = true;
    void AsyncStorage.getItem(HISTORY_KEY)
      .then((raw) => {
        if (!raw) return [];
        const parsed: unknown = JSON.parse(raw);
        if (!Array.isArray(parsed) || !parsed.every(isBatterySample)) {
          throw new Error("Invalid battery monitor history");
        }
        return parsed.slice(-MAX_SAMPLES);
      })
      .then((savedSamples) => {
        if (!active) return;
        samplesRef.current = savedSamples;
        setSamples(savedSamples);
      })
      .catch((error) => {
        console.error("Failed to load battery monitor history:", error);
        if (active) setHistoryLoadFailed(true);
      })
      .finally(() => {
        if (active) setHistoryLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const saveSamples = useCallback((nextSamples: BatterySample[]) => {
    const write = writeQueueRef.current.then(() =>
      AsyncStorage.setItem(
        HISTORY_KEY,
        JSON.stringify(nextSamples.slice(-MAX_SAMPLES)),
      ).then(() => setHistorySaveFailed(false)),
    );
    writeQueueRef.current = write.catch((error) => {
      console.error("Failed to save battery monitor history:", error);
      setHistorySaveFailed(true);
    });
  }, []);

  const recordSample = useCallback(() => {
    const level = levelRef.current;
    if (!Number.isFinite(level) || level < 0 || level > 1) return;
    const sample: BatterySample = {
      at: Date.now(),
      level,
      state: stateRef.current,
    };
    const previous = samplesRef.current[samplesRef.current.length - 1];
    if (previous && sample.at - previous.at < SAMPLE_INTERVAL_MS - 1_000) {
      return;
    }
    const nextSamples = [...samplesRef.current, sample].slice(-MAX_SAMPLES);
    samplesRef.current = nextSamples;
    setSamples(nextSamples);
    saveSamples(nextSamples);
  }, [saveSamples]);

  useFocusEffect(
    useCallback(() => {
      let timer: ReturnType<typeof setInterval> | null = null;
      const startSampling = () => {
        if (timer || AppState.currentState !== "active" || historyLoading) {
          return;
        }
        recordSample();
        timer = setInterval(() => {
          if (AppState.currentState === "active") {
            recordSample();
            setNow(Date.now());
          }
        }, SAMPLE_INTERVAL_MS);
      };
      const stopSampling = () => {
        if (timer) clearInterval(timer);
        timer = null;
      };
      startSampling();
      const subscription = AppState.addEventListener("change", (state) => {
        if (state === "active") startSampling();
        else stopSampling();
      });
      return () => {
        stopSampling();
        subscription.remove();
      };
    }, [historyLoading, recordSample]),
  );

  const clearHistory = () => {
    Alert.alert(
      t("utilities.battery.clear-title"),
      t("utilities.battery.clear-confirm"),
      [
        { text: t("cancel"), style: "cancel" },
        {
          text: t("utilities.battery.clear"),
          style: "destructive",
          onPress: () => {
            samplesRef.current = [];
            setSamples([]);
            saveSamples([]);
          },
        },
      ],
    );
  };

  const batteryAvailable =
    Number.isFinite(batteryLevel) && batteryLevel >= 0 && batteryLevel <= 1;
  const estimate = batteryAvailable
    ? estimateHours(samples, batteryLevel, batteryState, now)
    : null;
  const stateKey = getStateKey(batteryState);
  const recentSamples = samples.slice(-12).reverse();

  return (
    <ThemedView style={{ flex: 1 }} useTheme>
      <BackBtnWithTitle title={t("utilities.battery.title")} />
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
            <ThemedText type={TextType.SM}>
              {t("utilities.battery.sampling-disclosure")}
            </ThemedText>
          </ThemedView>

          <ThemedView
            style={{
              alignItems: "center",
              gap: 10,
              padding: 20,
              borderRadius: 20,
              backgroundColor: theme.surface,
            }}
          >
            <Ionicons
              name={
                stateKey === "charging" || stateKey === "full"
                  ? "battery-charging-outline"
                  : "battery-half-outline"
              }
              size={42}
              color={theme.primary}
            />
            <ThemedText type={TextType.XXL} bold>
              {batteryAvailable
                ? `${formatNumber(batteryLevel * 100, useBurmese)}%`
                : t("utilities.battery.unavailable")}
            </ThemedText>
            <ThemedText type={TextType.L}>
              {t(`utilities.battery.state.${stateKey}`)}
            </ThemedText>
            {batteryAvailable && (
              <View
                accessibilityLabel={`${Math.round(batteryLevel * 100)}%`}
                style={{
                  width: "100%",
                  height: 10,
                  overflow: "hidden",
                  borderRadius: 6,
                  backgroundColor: theme.outlineVariant,
                }}
              >
                <View
                  style={{
                    width: `${batteryLevel * 100}%`,
                    height: "100%",
                    backgroundColor: theme.primary,
                  }}
                />
              </View>
            )}
          </ThemedView>

          <ThemedView
            style={{
              padding: 16,
              borderRadius: 18,
              gap: 6,
              backgroundColor: theme.surfaceVariant,
            }}
          >
            <ThemedText type={TextType.L} bold>
              {t("utilities.battery.estimate-title")}
            </ThemedText>
            <ThemedText type={TextType.L}>
              {batteryState === BatteryState.FULL
                ? t("utilities.battery.full-now")
                : estimate === null
                  ? t("utilities.battery.estimate-unavailable")
                  : t(
                      batteryState === BatteryState.CHARGING
                        ? "utilities.battery.estimate-to-full"
                        : "utilities.battery.estimate-to-empty",
                      { time: formatEstimate(estimate, useBurmese) },
                    )}
            </ThemedText>
            <ThemedText type={TextType.XSM}>
              {t("utilities.battery.estimate-disclaimer")}
            </ThemedText>
          </ThemedView>

          {historyLoadFailed && (
            <ThemedText type={TextType.ERROR}>
              {t("utilities.battery.history-load-error")}
            </ThemedText>
          )}
          {historySaveFailed && (
            <ThemedText type={TextType.ERROR}>
              {t("utilities.battery.history-save-error")}
            </ThemedText>
          )}

          <ThemedView
            style={{
              flexDirection: "row",
              justifyContent: "space-between",
              alignItems: "center",
              backgroundColor: "transparent",
            }}
          >
            <ThemedText type={TextType.L} bold>
              {t("utilities.battery.history")}
            </ThemedText>
            <TouchableOpacity
              accessibilityRole="button"
              disabled={samples.length === 0}
              onPress={clearHistory}
              style={{ padding: 8, opacity: samples.length === 0 ? 0.5 : 1 }}
            >
              <ThemedText type={TextType.SM}>
                {t("utilities.battery.clear")}
              </ThemedText>
            </TouchableOpacity>
          </ThemedView>
          {historyLoading ? (
            <ActivityIndicator color={theme.primary} />
          ) : recentSamples.length === 0 ? (
            <ThemedText type={TextType.SM}>
              {t("utilities.battery.history-empty")}
            </ThemedText>
          ) : (
            recentSamples.map((sample) => (
              <ThemedView
                key={`${sample.at}-${sample.level}`}
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 12,
                  padding: 12,
                  borderRadius: 14,
                  backgroundColor: theme.surfaceVariant,
                }}
              >
                <ThemedText type={TextType.L} bold style={{ minWidth: 52 }}>
                  {formatNumber(sample.level * 100, useBurmese)}%
                </ThemedText>
                <ThemedText type={TextType.SM} style={{ flex: 1 }}>
                  {t(`utilities.battery.state.${getStateKey(sample.state)}`)}
                </ThemedText>
                <ThemedText type={TextType.XSM}>
                  {new Date(sample.at).toLocaleTimeString(
                    useBurmese ? "my-MM" : "en-US",
                    { hour: "numeric", minute: "2-digit" },
                  )}
                </ThemedText>
              </ThemedView>
            ))
          )}
        </ThemedView>
      </CustomScrollView>
    </ThemedView>
  );
}
