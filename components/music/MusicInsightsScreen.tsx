import BackBtnWithTitle from "@/components/BackBtnWithTitle";
import CustomButton from "@/components/CustomButton";
import CustomModal from "@/components/CustomModal";
import MusicPageNav from "@/components/music/MusicPageNav";
import MusicChartColumn from "@/components/music/MusicChartColumn";
import PressedButton from "@/components/PressedButton";
import { TextType, ThemedText } from "@/components/ThemedText";
import { ThemedView } from "@/components/ThemedView";
import { useAudioPlayer } from "@/contexts";
import { useTheme } from "@/theme/ThemeContext";
import {
  getStaggerDelay,
  motion,
  resolveMusicMotionPreferences,
} from "@/theme/motion";
import { useInteractionPreferences } from "@/contexts/InteractionPreferencesContext";
import { triggerHapticFeedback } from "@/utils/haptics";
import { Ionicons } from "@expo/vector-icons";
import { Image } from "expo-image";
import { router, usePathname } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, FlatList, TextInput } from "react-native";
import Animated, {
  Easing,
  FadeInDown,
  useAnimatedProps,
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withTiming,
} from "react-native-reanimated";

import { useTranslation } from "react-i18next";
import {
  clearPlaybackHistory,
  getDailyListening,
  getPlaybackEvents,
  getPlaybackSummary,
  getTopArtists,
  getTopPlayedTracks,
  type ArtistAggregate,
  type DailyListening,
  type PlaybackAggregate,
  type PlaybackEvent,
  type PlaybackSummary,
} from "@/services/music/playbackHistoryStore";

const AnimatedTextInput = Animated.createAnimatedComponent(TextInput);

type Period = "week" | "month" | "year" | "all";
type ViewMode = "overview" | "history";

const startOfDay = (date: Date) => {
  const start = new Date(date);
  start.setHours(0, 0, 0, 0);
  return start.getTime();
};

const getPeriodStart = (period: Period) => {
  const now = new Date();
  if (period === "all") return 0;
  const days = period === "week" ? 7 : period === "month" ? 30 : 365;
  return startOfDay(new Date(now.getTime() - (days - 1) * 24 * 60 * 60 * 1000));
};

const formatDuration = (seconds: number) => {
  const totalMinutes = Math.floor(Math.max(0, seconds) / 60);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  return hours > 0 ? `${hours}h ${minutes}m` : `${totalMinutes}m`;
};

const getChartData = (
  period: Period,
  dailyListening: DailyListening[],
): DailyListening[] => {
  const values = new Map(
    dailyListening.map((item) => [item.date, item.listenedSeconds]),
  );
  const now = new Date();
  if (period === "week" || period === "month") {
    const days = period === "week" ? 7 : 30;
    return Array.from({ length: days }, (_, index) => {
      const date = new Date(now);
      date.setHours(0, 0, 0, 0);
      date.setDate(date.getDate() - (days - index - 1));
      const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
      return { date: key, listenedSeconds: values.get(key) ?? 0 };
    });
  }
  const monthValues = new Map<string, number>();
  for (const [date, seconds] of values) {
    const month = date.slice(0, 7);
    monthValues.set(month, (monthValues.get(month) ?? 0) + seconds);
  }
  return Array.from({ length: 12 }, (_, index) => {
    const date = new Date(now.getFullYear(), now.getMonth() - 11 + index, 1);
    const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
    return { date: key, listenedSeconds: monthValues.get(key) ?? 0 };
  });
};

export default function MusicInsightsScreen() {
  const { t, i18n } = useTranslation();
  const { theme } = useTheme();
  const { hapticsEnabled, hapticsReady, motionPreferences, reducedMotion } =
    useInteractionPreferences();
  const motionSettings = resolveMusicMotionPreferences(
    motionPreferences,
    reducedMotion,
  );
  const player = useAudioPlayer();
  const pathname = usePathname();
  const [period, setPeriod] = useState<Period>("month");
  const [view, setView] = useState<ViewMode>("overview");
  const [summary, setSummary] = useState<PlaybackSummary | null>(null);
  const [topTracks, setTopTracks] = useState<PlaybackAggregate[]>([]);
  const [topArtists, setTopArtists] = useState<ArtistAggregate[]>([]);
  const [events, setEvents] = useState<PlaybackEvent[]>([]);
  const [daily, setDaily] = useState<DailyListening[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [confirmClear, setConfirmClear] = useState(false);
  const periodStart = useMemo(() => getPeriodStart(period), [period]);

  const refresh = useCallback(async () => {
    try {
      setLoadError("");
      const [
        nextSummary,
        nextTopTracks,
        nextTopArtists,
        nextEvents,
        nextDaily,
      ] = await Promise.all([
        getPlaybackSummary(periodStart),
        getTopPlayedTracks(periodStart),
        getTopArtists(periodStart),
        getPlaybackEvents(periodStart, 1000),
        getDailyListening(periodStart),
      ]);
      setSummary(nextSummary);
      setTopTracks(nextTopTracks);
      setTopArtists(nextTopArtists);
      setEvents(nextEvents);
      setDaily(nextDaily);
    } catch (error) {
      console.error("Failed to load music insights:", error);
      setLoadError(t("music.insights-load-error"));
    } finally {
      setLoading(false);
    }
  }, [periodStart, t]);

  useEffect(() => {
    if (pathname === "/music/insights") void refresh();
  }, [pathname, refresh]);

  useEffect(() => {
    if (!player.isPlaying) return;
    const timer = setInterval(() => void refresh(), 15_000);
    return () => clearInterval(timer);
  }, [player.isPlaying, refresh]);

  const chartData = useMemo(() => getChartData(period, daily), [daily, period]);
  const maxChartSeconds = Math.max(
    1,
    ...chartData.map((item) => item.listenedSeconds),
  );
  const topArtist = topArtists[0]?.artist ?? null;

  const clearHistory = async () => {
    try {
      await clearPlaybackHistory();
      setConfirmClear(false);
      await refresh();
    } catch (error) {
      console.error("Failed to clear music history:", error);
      setLoadError(t("music.history-clear-error"));
    }
  };

  const periodOptions: Period[] = ["week", "month", "year", "all"];

  return (
    <ThemedView style={{ flex: 1 }} useTheme>
      <BackBtnWithTitle title={t("music.insights")} />
      <ThemedView style={{ flex: 1, padding: 12 }}>
        <MusicPageNav />
        <ThemedView
          style={{
            flexDirection: "row",
            gap: 6,
            padding: 4,
            marginBottom: 10,
            borderRadius: 16,
            backgroundColor: theme.surface,
          }}
        >
          {(["overview", "history"] as const).map((nextView) => (
            <PressedButton
              key={nextView}
              accessibilityRole="button"
              accessibilityLabel={t(
                nextView === "overview"
                  ? "music.statistics"
                  : "music.listening-history",
              )}
              accessibilityState={{ selected: view === nextView }}
              onPress={() => {
                triggerHapticFeedback(
                  "selection",
                  hapticsReady && hapticsEnabled,
                );
                setView(nextView);
              }}
              style={{
                flex: 1,
                minHeight: 44,
                alignItems: "center",
                justifyContent: "center",
                paddingHorizontal: 10,
                borderRadius: 12,
                backgroundColor:
                  view === nextView
                    ? theme.primaryContainer
                    : theme.secondaryContainer,
              }}
            >
              <ThemedText
                type={TextType.SM}
                bold
                style={{
                  color:
                    view === nextView
                      ? theme.onPrimaryContainer
                      : theme.onSecondaryContainer,
                }}
              >
                {t(
                  nextView === "overview"
                    ? "music.statistics"
                    : "music.listening-history",
                )}
              </ThemedText>
            </PressedButton>
          ))}
        </ThemedView>
        <ThemedView
          style={{
            flexDirection: "row",
            justifyContent: "space-between",
            gap: 4,
            marginBottom: 12,
          }}
        >
          {periodOptions.map((option) => (
            <CustomButton
              key={option}
              title={t(`music.period-${option}`)}
              variant={period === option ? "primary" : "secondary"}
              selected={period === option}
              onPress={() => {
                triggerHapticFeedback(
                  "selection",
                  hapticsReady && hapticsEnabled,
                );
                setPeriod(option);
              }}
            />
          ))}
        </ThemedView>
        {Boolean(loadError || player.historyError) && (
          <ThemedText type={TextType.ERROR} style={{ marginBottom: 8 }}>
            {loadError || t("music.history-save-error")}
          </ThemedText>
        )}
        {loading ? (
          <ActivityIndicator color={theme.primary} />
        ) : view === "overview" ? (
          <FlatList
            data={topTracks}
            keyExtractor={(track) => track.uri}
            contentContainerStyle={{ gap: 12, paddingBottom: 170 }}
            ListHeaderComponent={
              <>
                <ThemedView
                  style={{
                    flexDirection: "row",
                    flexWrap: "wrap",
                    gap: 10,
                    marginBottom: 14,
                  }}
                >
                  <MetricCard
                    icon="time-outline"
                    label={t("music.listening-time")}
                    value={formatDuration(summary?.listenedSeconds ?? 0)}
                  />
                  <MetricCard
                    icon="play-outline"
                    label={t("music.play-count")}
                    value={String(summary?.playCount ?? 0)}
                    numericValue={summary?.playCount ?? 0}
                  />
                  <MetricCard
                    icon="musical-notes-outline"
                    label={t("music.unique-tracks")}
                    value={String(summary?.trackCount ?? 0)}
                    numericValue={summary?.trackCount ?? 0}
                  />
                  <MetricCard
                    icon="checkmark-circle-outline"
                    label={t("music.completed-plays")}
                    value={String(summary?.completedCount ?? 0)}
                    numericValue={summary?.completedCount ?? 0}
                  />
                </ThemedView>
                {topArtist && (
                  <ThemedView
                    style={{
                      padding: 14,
                      marginBottom: 14,
                      borderRadius: 16,
                      backgroundColor: theme.tertiaryContainer,
                    }}
                  >
                    <ThemedText type={TextType.SM}>
                      {t("music.top-artist")}
                    </ThemedText>
                    <ThemedText bold type={TextType.L}>
                      {topArtist}
                    </ThemedText>
                  </ThemedView>
                )}
                <ThemedText bold style={{ marginBottom: 8 }}>
                  {t("music.listening-activity")}
                </ThemedText>
                <ThemedView
                  style={{
                    flexDirection: "row",
                    alignItems: "flex-end",
                    justifyContent: "space-between",
                    height: 128,
                    padding: 10,
                    marginBottom: 14,
                    borderRadius: 16,
                    backgroundColor: theme.secondaryContainer,
                    gap: 3,
                  }}
                >
                  {chartData.map((item, index) => (
                    <MusicChartColumn
                      key={item.date}
                      index={index}
                      listenedSeconds={item.listenedSeconds}
                      ratio={item.listenedSeconds / maxChartSeconds}
                      label={
                        period === "week" ||
                        (period === "month" &&
                          ["01", "08", "15", "22"].includes(item.date.slice(-2)))
                          ? item.date.slice(-2)
                          : null
                      }
                    />
                  ))}
                </ThemedView>
                <ThemedText bold style={{ marginBottom: 8 }}>
                  {t("music.top-tracks")}
                </ThemedText>
                <CustomButton
                  title={t("music.music-wrapped")}
                  variant="tertiary"
                  onPress={() => router.push("/music/wrapped")}
                />
              </>
            }
            renderItem={({ item, index }) => (
              <Animated.View
                entering={
                  index < 8 && motionSettings.entranceAnimations
                    ? FadeInDown.duration(
                        motion.music.playlistTransitionDuration,
                      ).delay(Math.min(getStaggerDelay(index), 120))
                    : undefined
                }
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 10,
                  padding: 10,
                  borderRadius: 14,
                  backgroundColor: theme.secondaryContainer,
                }}
              >
                <ThemedText bold style={{ width: 24 }}>
                  {index + 1}
                </ThemedText>
                <TrackArtwork uri={item.artwork} />
                <ThemedView style={{ flex: 1 }}>
                  <ThemedText bold numberOfLines={1}>
                    {item.title}
                  </ThemedText>
                  <ThemedText type={TextType.SM} numberOfLines={1}>
                    {item.artist || t("music.unknown-artist")}
                  </ThemedText>
                </ThemedView>
                <ThemedView style={{ alignItems: "flex-end" }}>
                  <ThemedText>{item.playCount}</ThemedText>
                  <ThemedText type={TextType.XSM}>
                    {formatDuration(item.listenedSeconds)}
                  </ThemedText>
                </ThemedView>
              </Animated.View>
            )}
            ListEmptyComponent={
              <EmptyMessage
                title={t("music.no-listening-data-title")}
                description={t("music.no-listening-data-description")}
              />
            }
          />
        ) : (
          <FlatList
            data={events}
            keyExtractor={(event) => event.id}
            contentContainerStyle={{ gap: 8, paddingBottom: 170 }}
            renderItem={({ item }) => (
              <HistoryRow
                event={item}
                locale={i18n.language}
                unknownArtist={t("music.unknown-artist")}
                completedLabel={t("music.completed")}
                skippedLabel={t("music.skipped")}
              />
            )}
            ListEmptyComponent={
              <EmptyMessage
                title={t("music.history-empty-title")}
                description={t("music.history-empty-description")}
              />
            }
            ListFooterComponent={
              events.length > 0 ? (
                <CustomButton
                  title={t("music.clear-history")}
                  variant="secondary"
                  onPress={() => setConfirmClear(true)}
                />
              ) : undefined
            }
          />
        )}
      </ThemedView>
      <CustomModal
        open={confirmClear}
        onClose={() => setConfirmClear(false)}
        centered
        title={t("music.clear-history")}
        description={t("music.clear-history-confirm")}
        buttonTitle={t("music.clear-history")}
        onConfirm={() => void clearHistory()}
      />
    </ThemedView>
  );
}

function MetricCard({
  icon,
  label,
  value,
  numericValue,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  value: string;
  /** Real count to animate from zero; omitted for formatted values. */
  numericValue?: number;
}) {
  const { theme } = useTheme();
  const { motionPreferences, reducedMotion } = useInteractionPreferences();
  const motionSettings = resolveMusicMotionPreferences(
    motionPreferences,
    reducedMotion,
  );
  const previousValue = useRef(value);
  const valueOpacity = useSharedValue(1);
  const valueStyle = useAnimatedStyle(() => ({
    opacity: valueOpacity.value,
  }));
  useEffect(() => {
    if (previousValue.current === value) return;
    previousValue.current = value;
    valueOpacity.value = motionSettings.enabled
      ? withSequence(
          withTiming(0.35, { duration: 100 }),
          withTiming(1, { duration: motion.music.statisticRevealDuration }),
        )
      : 1;
  }, [motionSettings.enabled, value, valueOpacity]);
  return (
    <Animated.View
      style={{
        flexGrow: 1,
        minWidth: "46%",
        padding: 12,
        borderRadius: 16,
        backgroundColor: theme.secondaryContainer,
      }}
    >
      <Ionicons name={icon} size={20} color={theme.primary} />
      <ThemedText type={TextType.SM}>{label}</ThemedText>
      <Animated.View style={valueStyle}>
        {numericValue !== undefined && motionSettings.enabled ? (
          <CountUpText
            value={numericValue}
            color={theme.onSecondaryContainer}
            accessibilityLabel={`${label}: ${value}`}
          />
        ) : (
          <ThemedText bold type={TextType.L}>
            {value}
          </ThemedText>
        )}
      </Animated.View>
    </Animated.View>
  );
}

// Counts up on the UI thread by writing the text prop directly, so no React
// state updates happen per frame. Always ends on the exact stored value.
function CountUpText({
  value,
  color,
  accessibilityLabel,
}: {
  value: number;
  color: string;
  accessibilityLabel: string;
}) {
  const progress = useSharedValue(0);
  const target = useSharedValue(value);
  useEffect(() => {
    target.value = value;
    progress.value = 0;
    progress.value = withTiming(1, {
      duration: 400,
      easing: Easing.out(Easing.cubic),
    });
  }, [progress, target, value]);
  const animatedProps = useAnimatedProps(() => {
    const text = String(Math.round(target.value * progress.value));
    return { text, defaultValue: text } as { text: string; defaultValue: string };
  });
  return (
    <AnimatedTextInput
      editable={false}
      pointerEvents="none"
      accessibilityLabel={accessibilityLabel}
      defaultValue={String(value)}
      animatedProps={animatedProps}
      style={{ color, fontSize: 20, fontWeight: "700", padding: 0 }}
    />
  );
}

function TrackArtwork({ uri }: { uri: string | null }) {
  const { theme } = useTheme();
  return uri ? (
    <Image
      source={{ uri }}
      style={{ width: 44, height: 44, borderRadius: 8 }}
      contentFit="cover"
    />
  ) : (
    <ThemedView
      style={{
        width: 44,
        height: 44,
        borderRadius: 8,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: theme.primaryContainer,
      }}
    >
      <Ionicons
        name="musical-note"
        size={21}
        color={theme.onPrimaryContainer}
      />
    </ThemedView>
  );
}

function HistoryRow({
  event,
  locale,
  unknownArtist,
  completedLabel,
  skippedLabel,
}: {
  event: PlaybackEvent;
  locale: string;
  unknownArtist: string;
  completedLabel: string;
  skippedLabel: string;
}) {
  const { theme } = useTheme();
  const date = new Date(event.startedAt);
  const dateText = Number.isNaN(date.getTime())
    ? ""
    : date.toLocaleString(locale, {
        month: "short",
        day: "numeric",
        hour: "numeric",
        minute: "2-digit",
      });
  return (
    <ThemedView
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: 10,
        padding: 10,
        borderRadius: 14,
        backgroundColor: theme.secondaryContainer,
      }}
    >
      <TrackArtwork uri={event.artwork} />
      <ThemedView style={{ flex: 1 }}>
        <ThemedText bold numberOfLines={1}>
          {event.title}
        </ThemedText>
        <ThemedText type={TextType.SM} numberOfLines={1}>
          {event.artist || unknownArtist}
        </ThemedText>
        <ThemedText type={TextType.XSM}>
          {dateText}
          {event.completed
            ? ` · ${completedLabel}`
            : event.endReason === "skipped"
              ? ` · ${skippedLabel}`
              : ""}
        </ThemedText>
      </ThemedView>
      <ThemedText type={TextType.SM}>
        {formatDuration(event.listenedSeconds)}
      </ThemedText>
    </ThemedView>
  );
}

function EmptyMessage({
  title,
  description,
}: {
  title: string;
  description: string;
}) {
  return (
    <ThemedView style={{ alignItems: "center", gap: 8, padding: 28 }}>
      <ThemedText bold>{title}</ThemedText>
      <ThemedText type={TextType.SM} style={{ textAlign: "center" }}>
        {description}
      </ThemedText>
    </ThemedView>
  );
}
