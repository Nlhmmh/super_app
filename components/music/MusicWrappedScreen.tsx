import BackBtnWithTitle from "@/components/BackBtnWithTitle";
import CustomButton from "@/components/CustomButton";
import IconButton from "@/components/IconButton";
import MusicPageNav from "@/components/music/MusicPageNav";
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
import { Ionicons } from "@expo/vector-icons";
import { Image } from "expo-image";
import { File, Paths } from "expo-file-system";
import * as Sharing from "expo-sharing";
import { usePathname } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, FlatList } from "react-native";
import Animated, {
  FadeInDown,
  FadeInUp,
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withTiming,
} from "react-native-reanimated";
import { useTranslation } from "react-i18next";
import {
  getDailyListening,
  getPlaybackEvents,
  getPlaybackSummary,
  getTopArtists,
  getTopPlayedTracks,
  type ArtistAggregate,
  type DailyListening,
  type PlaybackAggregate,
  type PlaybackSummary,
} from "./playbackHistoryStore";

const getYearStart = (year: number) => new Date(year, 0, 1).getTime();
const getNextYearStart = (year: number) => new Date(year + 1, 0, 1).getTime();
const formatDuration = (seconds: number) => {
  const totalHours = Math.floor(Math.max(0, seconds) / 3600);
  const minutes = Math.floor((Math.max(0, seconds) % 3600) / 60);
  return `${totalHours}h ${minutes}m`;
};
const xmlEscape = (value: string) =>
  value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");

const getLongestStreak = (days: DailyListening[]) => {
  const active = days
    .filter((day) => day.listenedSeconds > 0)
    .map((day) => day.date)
    .sort();
  let longest = 0;
  let current = 0;
  let previousDate: Date | null = null;
  for (const dateText of active) {
    const date = new Date(`${dateText}T00:00:00`);
    const gap = previousDate
      ? Math.round((date.getTime() - previousDate.getTime()) / 86_400_000)
      : 1;
    current = gap === 1 ? current + 1 : 1;
    longest = Math.max(longest, current);
    previousDate = date;
  }
  return { activeDays: active.length, longest };
};

const monthLabels = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

export default function MusicWrappedScreen() {
  const { t, i18n } = useTranslation();
  const { theme } = useTheme();
  const { motionPreferences, reducedMotion } = useInteractionPreferences();
  const motionSettings = resolveMusicMotionPreferences(
    motionPreferences,
    reducedMotion,
  );
  const player = useAudioPlayer();
  const pathname = usePathname();
  const [year, setYear] = useState(new Date().getFullYear());
  const [summary, setSummary] = useState<PlaybackSummary | null>(null);
  const [topTracks, setTopTracks] = useState<PlaybackAggregate[]>([]);
  const [topArtists, setTopArtists] = useState<ArtistAggregate[]>([]);
  const [daily, setDaily] = useState<DailyListening[]>([]);
  const [events, setEvents] = useState<
    Awaited<ReturnType<typeof getPlaybackEvents>>
  >([]);
  const [loading, setLoading] = useState(true);
  const [sharing, setSharing] = useState(false);
  const [error, setError] = useState("");

  const refresh = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const since = getYearStart(year);
      const until = getNextYearStart(year);
      const [nextSummary, tracks, artists, listening, history] =
        await Promise.all([
          getPlaybackSummary(since, until),
          getTopPlayedTracks(since, 10, until),
          getTopArtists(since, 10, until),
          getDailyListening(since, until),
          getPlaybackEvents(since, 10000, until),
        ]);
      setSummary(nextSummary);
      setTopTracks(tracks);
      setTopArtists(artists);
      setDaily(listening);
      setEvents(history);
    } catch (loadError) {
      console.error("Failed to load Music Wrapped:", loadError);
      setError(t("music.wrapped-load-error"));
    } finally {
      setLoading(false);
    }
  }, [t, year]);

  useEffect(() => {
    if (pathname === "/music/wrapped") void refresh();
  }, [pathname, refresh]);

  const months = useMemo(() => {
    const values = new Map(
      daily.map((day) => [day.date.slice(0, 7), day.listenedSeconds]),
    );
    return monthLabels.map((_, index) => {
      const key = `${year}-${String(index + 1).padStart(2, "0")}`;
      return values.get(key) ?? 0;
    });
  }, [daily, year]);
  const maxMonthSeconds = Math.max(1, ...months);
  const streak = useMemo(() => getLongestStreak(daily), [daily]);
  const bestHour = useMemo(() => {
    const hours = new Map<number, number>();
    for (const event of events) {
      const hour = new Date(event.startedAt).getHours();
      hours.set(hour, (hours.get(hour) ?? 0) + event.listenedSeconds);
    }
    return [...hours.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
  }, [events]);
  const bestDay = useMemo(() => {
    return [...daily].sort((a, b) => b.listenedSeconds - a.listenedSeconds)[0];
  }, [daily]);

  const shareWrapped = async () => {
    if (!summary) return;
    setSharing(true);
    setError("");
    try {
      const title = xmlEscape(t("music.music-wrapped"));
      const topTrack = xmlEscape(
        topTracks[0]?.title || t("music.no-listening-data-title"),
      );
      const topArtist = xmlEscape(
        topArtists[0]?.artist || t("music.unknown-artist"),
      );
      const duration = xmlEscape(formatDuration(summary.listenedSeconds));
      const card = `<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="1350" viewBox="0 0 1080 1350">
        <defs><linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#18142b"/><stop offset="1" stop-color="#5538a8"/></linearGradient></defs>
        <rect width="1080" height="1350" rx="72" fill="url(#bg)"/>
        <circle cx="890" cy="210" r="220" fill="#f3cf46" opacity=".17"/>
        <circle cx="140" cy="1120" r="270" fill="#67d6ce" opacity=".14"/>
        <text x="84" y="160" fill="#f3cf46" font-family="sans-serif" font-size="54" font-weight="700">${title}</text>
        <text x="84" y="270" fill="#ffffff" font-family="sans-serif" font-size="116" font-weight="800">${year}</text>
        <text x="84" y="390" fill="#ded8f3" font-family="sans-serif" font-size="42">${xmlEscape(t("music.listening-time"))}</text>
        <text x="84" y="500" fill="#ffffff" font-family="sans-serif" font-size="94" font-weight="800">${duration}</text>
        <text x="84" y="640" fill="#ded8f3" font-family="sans-serif" font-size="42">${xmlEscape(t("music.top-artist"))}</text>
        <text x="84" y="710" fill="#ffffff" font-family="sans-serif" font-size="58" font-weight="700">${topArtist}</text>
        <text x="84" y="850" fill="#ded8f3" font-family="sans-serif" font-size="42">${xmlEscape(t("music.top-tracks"))}</text>
        <text x="84" y="920" fill="#ffffff" font-family="sans-serif" font-size="52" font-weight="700">${topTrack}</text>
        <text x="84" y="1080" fill="#ded8f3" font-family="sans-serif" font-size="40">${xmlEscape(t("music.play-count"))}: ${summary.playCount}</text>
        <text x="84" y="1240" fill="#ffffff" font-family="sans-serif" font-size="32">Super App · ${year}</text>
      </svg>`;
      const file = new File(Paths.cache, `music-wrapped-${year}.svg`);
      await file.write(card);
      if (!(await Sharing.isAvailableAsync())) {
        throw new Error("File sharing is not available on this device");
      }
      await Sharing.shareAsync(file.uri, {
        mimeType: "image/svg+xml",
        dialogTitle: t("music.share-wrapped"),
        UTI: "public.svg-image",
      });
    } catch (shareError) {
      console.error("Failed to share Music Wrapped:", shareError);
      setError(t("music.wrapped-share-error"));
    } finally {
      setSharing(false);
    }
  };

  return (
    <ThemedView style={{ flex: 1 }} useTheme>
      <BackBtnWithTitle title={t("music.music-wrapped")} />
      <ThemedView style={{ flex: 1, padding: 12 }}>
        <MusicPageNav />
        <Animated.View
          key={`summary-${year}`}
          entering={
            motionSettings.entranceAnimations
              ? FadeInDown.duration(
                  motion.music.statisticRevealDuration,
                )
              : undefined
          }
          style={{
            flexDirection: "row",
            justifyContent: "space-between",
            alignItems: "center",
            padding: 10,
            marginBottom: 10,
            borderRadius: 16,
            backgroundColor: theme.secondaryContainer,
          }}
        >
          <YearButton
            icon="chevron-back"
            label={t("music.previous-year")}
            onPress={() => setYear((value) => value - 1)}
          />
          <ThemedText bold type={TextType.XL}>
            {year}
          </ThemedText>
          <YearButton
            icon="chevron-forward"
            label={t("music.next-year")}
            disabled={year >= new Date().getFullYear()}
            onPress={() =>
              setYear((value) => Math.min(new Date().getFullYear(), value + 1))
            }
          />
        </Animated.View>
        {Boolean(error || player.historyError) && (
          <ThemedText type={TextType.ERROR} style={{ marginBottom: 8 }}>
            {error || t("music.history-save-error")}
          </ThemedText>
        )}
        {loading ? (
          <ActivityIndicator color={theme.primary} />
        ) : (
          <FlatList
            data={topTracks}
            keyExtractor={(track) => track.uri}
            contentContainerStyle={{ gap: 12, paddingBottom: 170 }}
            ListHeaderComponent={
              <>
                <ThemedView
                  style={{
                    padding: 18,
                    borderRadius: 24,
                    backgroundColor: theme.primaryContainer,
                  }}
                >
                  <ThemedText
                    type={TextType.SM}
                    style={{ color: theme.onPrimaryContainer }}
                  >
                    {t("music.wrapped-title", { year })}
                  </ThemedText>
                  <ThemedText
                    bold
                    type={TextType.XXL}
                    style={{ color: theme.onPrimaryContainer }}
                  >
                    {formatDuration(summary?.listenedSeconds ?? 0)}
                  </ThemedText>
                  <ThemedText style={{ color: theme.onPrimaryContainer }}>
                    {t("music.wrapped-total", {
                      plays: summary?.playCount ?? 0,
                      tracks: summary?.trackCount ?? 0,
                    })}
                  </ThemedText>
                </ThemedView>
                <ThemedView
                  style={{
                    flexDirection: "row",
                    flexWrap: "wrap",
                    gap: 10,
                    marginTop: 12,
                  }}
                >
                  <WrappedMetric
                    label={t("music.wrapped-active-days")}
                    value={String(streak.activeDays)}
                    icon="calendar-outline"
                  />
                  <WrappedMetric
                    label={t("music.wrapped-longest-streak")}
                    value={String(streak.longest)}
                    icon="flame-outline"
                  />
                  <WrappedMetric
                    label={t("music.wrapped-best-hour")}
                    value={
                      bestHour === null
                        ? t("music.not-enough-data")
                        : `${String(bestHour).padStart(2, "0")}:00`
                    }
                    icon="time-outline"
                  />
                  <WrappedMetric
                    label={t("music.wrapped-best-day")}
                    value={
                      bestDay?.listenedSeconds
                        ? new Date(
                            `${bestDay.date}T00:00:00`,
                          ).toLocaleDateString(i18n.language, {
                            month: "short",
                            day: "numeric",
                          })
                        : t("music.not-enough-data")
                    }
                    icon="star-outline"
                  />
                </ThemedView>
                <ThemedText bold style={{ marginTop: 16 }}>
                  {t("music.wrapped-monthly")}
                </ThemedText>
                <ThemedView
                  style={{
                    height: 128,
                    flexDirection: "row",
                    alignItems: "flex-end",
                    gap: 5,
                    padding: 10,
                    borderRadius: 16,
                    backgroundColor: theme.secondaryContainer,
                  }}
                >
                  {months.map((seconds, index) => (
                    <Animated.View
                      key={`${year}-${index}`}
                      entering={
                        motionSettings.entranceAnimations
                          ? FadeInUp.duration(
                              motion.music.statisticRevealDuration,
                            )
                          : undefined
                      }
                      style={{
                        flex: 1,
                        alignItems: "center",
                        justifyContent: "flex-end",
                        height: "100%",
                        gap: 4,
                      }}
                    >
                      <Animated.View
                        entering={
                          motionSettings.entranceAnimations
                            ? FadeInUp.duration(
                                motion.music.statisticRevealDuration,
                              )
                            : undefined
                        }
                        style={{
                          width: "74%",
                          minHeight: seconds > 0 ? 5 : 2,
                          height: `${Math.max(2, (seconds / maxMonthSeconds) * 100)}%`,
                          borderTopLeftRadius: 5,
                          borderTopRightRadius: 5,
                          backgroundColor: theme.primary,
                        }}
                      />
                      <ThemedText type={TextType.XSM}>
                        {monthLabels[index]}
                      </ThemedText>
                    </Animated.View>
                  ))}
                </ThemedView>
                <ThemedText bold style={{ marginTop: 16 }}>
                  {t("music.top-artist")}
                </ThemedText>
                <ThemedView
                  style={{
                    padding: 14,
                    borderRadius: 16,
                    backgroundColor: theme.tertiaryContainer,
                  }}
                >
                  <ThemedText bold type={TextType.L}>
                    {topArtists[0]?.artist || t("music.not-enough-data")}
                  </ThemedText>
                  {topArtists[0] && (
                    <ThemedText type={TextType.SM}>
                      {t("music.wrapped-artist-plays", {
                        count: topArtists[0].playCount,
                      })}
                    </ThemedText>
                  )}
                </ThemedView>
                <ThemedText bold style={{ marginTop: 16 }}>
                  {t("music.top-tracks")}
                </ThemedText>
                <CustomButton
                  title={t("music.share-wrapped")}
                  onPress={() => void shareWrapped()}
                  loading={sharing}
                  disabled={sharing || !summary?.playCount}
                />
              </>
            }
            renderItem={({ item, index }) => (
              <Animated.View
                entering={
                  index < 8 && motionSettings.entranceAnimations
                    ? FadeInDown.duration(
                        motion.music.playlistTransitionDuration,
                      ).delay(getStaggerDelay(index))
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
                {item.artwork ? (
                  <ImageArtwork uri={item.artwork} />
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
                      size={22}
                      color={theme.onPrimaryContainer}
                    />
                  </ThemedView>
                )}
                <ThemedView style={{ flex: 1 }}>
                  <ThemedText bold numberOfLines={1}>
                    {item.title}
                  </ThemedText>
                  <ThemedText type={TextType.SM} numberOfLines={1}>
                    {item.artist || t("music.unknown-artist")}
                  </ThemedText>
                </ThemedView>
                <ThemedText>{item.playCount}</ThemedText>
              </Animated.View>
            )}
            ListEmptyComponent={
              <ThemedView style={{ alignItems: "center", padding: 30 }}>
                <ThemedText bold>
                  {t("music.no-listening-data-title")}
                </ThemedText>
                <ThemedText type={TextType.SM} style={{ textAlign: "center" }}>
                  {t("music.no-listening-data-description")}
                </ThemedText>
              </ThemedView>
            }
          />
        )}
      </ThemedView>
    </ThemedView>
  );
}

function YearButton({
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
    <IconButton
      onIcon={icon}
      offIcon={icon}
      size={25}
      color={theme.onSecondaryContainer}
      accessibilityLabel={label}
      disabled={disabled}
      animatePress
      hapticFeedback="selection"
      onPress={onPress}
      touchTargetSize={44}
      showShadow={false}
    />
  );
}

function WrappedMetric({
  label,
  value,
  icon,
}: {
  label: string;
  value: string;
  icon: keyof typeof Ionicons.glyphMap;
}) {
  const { theme } = useTheme();
  const { motionPreferences, reducedMotion } = useInteractionPreferences();
  const motionSettings = resolveMusicMotionPreferences(
    motionPreferences,
    reducedMotion,
  );
  const previousValue = useRef(value);
  const opacity = useSharedValue(1);
  const animatedStyle = useAnimatedStyle(() => ({ opacity: opacity.value }));
  useEffect(() => {
    if (previousValue.current === value) return;
    previousValue.current = value;
    opacity.value = motionSettings.enabled
      ? withSequence(
          withTiming(0.35, { duration: 100 }),
          withTiming(1, { duration: motion.music.statisticRevealDuration }),
        )
      : 1;
  }, [motionSettings.enabled, opacity, value]);
  return (
    <Animated.View
      style={{
        flexGrow: 1,
        minWidth: "46%",
        padding: 12,
        borderRadius: 15,
        backgroundColor: theme.secondaryContainer,
      }}
    >
      <Ionicons name={icon} size={19} color={theme.primary} />
      <ThemedText type={TextType.XSM}>{label}</ThemedText>
      <Animated.View style={animatedStyle}>
        <ThemedText bold>{value}</ThemedText>
      </Animated.View>
    </Animated.View>
  );
}

function ImageArtwork({ uri }: { uri: string }) {
  return (
    <Image
      source={{ uri }}
      style={{ width: 44, height: 44, borderRadius: 8 }}
      contentFit="cover"
    />
  );
}
