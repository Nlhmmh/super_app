import { SmartPlaylistRuleEditor } from "./SmartPlaylistRuleEditor";
import {
  EMPTY_FORM,
  formFromSmartPlaylist,
  filterSmartPlaylistTracks,
  validateSmartPlaylistForm,
  type SmartForm,
} from "@/services/music/smartPlaylistRules";
import CommonButton from "@/components/CommonButton";
import MusicActionSheet from "@/components/music/MusicActionSheet";
import PressedButton from "@/components/PressedButton";
import CustomButton from "@/components/CustomButton";
import IconButton from "@/components/IconButton";
import { TextType, ThemedText } from "@/components/ThemedText";
import { ThemedView } from "@/components/ThemedView";
import type { AudioTrack } from "@/contexts";
import { useAudioPlayer } from "@/contexts";
import { useTheme } from "@/theme/ThemeContext";
import { motion, resolveMusicMotionPreferences, getStaggerDelay } from "@/theme/motion";
import { useInteractionPreferences } from "@/contexts/InteractionPreferencesContext";
import { triggerHapticFeedback } from "@/utils/haptics";
import { Ionicons } from "@expo/vector-icons";
import { Image } from "expo-image";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, Alert, FlatList, ScrollView, useWindowDimensions } from "react-native";
import Animated, { FadeInRight, LinearTransition } from "react-native-reanimated";
import { useTranslation } from "react-i18next";
import { askNotificationPermission } from "@/utils/permission";
import {
  getPlaybackEvents,
  getTopPlayedTracks,
} from "@/services/music/playbackHistoryStore";
import {
  deleteSmartPlaylist,
  listSmartPlaylists,
  saveSmartPlaylist,
  type SavedSmartPlaylist,
} from "@/services/music/smartPlaylistStore";

type PresetId = "recent" | "most" | "added" | "favorites";
type SmartSelection =
  | { kind: "preset"; id: PresetId; name: string }
  | { kind: "saved"; id: string; name: string };
const PRESETS: { id: PresetId; icon: keyof typeof Ionicons.glyphMap }[] = [
  { id: "recent", icon: "time-outline" },
  { id: "most", icon: "trending-up-outline" },
  { id: "added", icon: "sparkles-outline" },
  { id: "favorites", icon: "heart-outline" },
];

const SMART_PLAYLIST_LOAD_TIMEOUT_MS = 15_000;

export default function SmartPlaylistsPanel({
  tracks,
  favoriteTracks,
}: {
  tracks: AudioTrack[];
  favoriteTracks: AudioTrack[];
}) {
  const { t } = useTranslation();
  const { theme } = useTheme();
  const { hapticsEnabled, hapticsReady, motionPreferences, reducedMotion } =
    useInteractionPreferences();
  const motionSettings = resolveMusicMotionPreferences(
    motionPreferences,
    reducedMotion,
  );
  const { height: windowHeight } = useWindowDimensions();
  const player = useAudioPlayer();
  const [savedPlaylists, setSavedPlaylists] = useState<SavedSmartPlaylist[]>(
    [],
  );
  const [selection, setSelection] = useState<SmartSelection | null>(null);
  const [smartTracks, setSmartTracks] = useState<AudioTrack[]>([]);
  const [loading, setLoading] = useState(false);
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | undefined>();
  const [form, setForm] = useState<SmartForm>(EMPTY_FORM);
  const [error, setError] = useState("");
  const requestId = useRef(0);
  useEffect(
    () => () => {
      requestId.current++;
    },
    [],
  );

  const refreshSaved = useCallback(async () => {
    try {
      setSavedPlaylists(await listSmartPlaylists());
    } catch (loadError) {
      console.error("Failed to load smart playlists:", loadError);
      Alert.alert(t("general.error"), t("music.smart-playlist-error"));
    }
  }, [t]);

  useEffect(() => {
    void refreshSaved();
  }, [refreshSaved]);

  const trackByUri = useMemo(
    () => new Map(tracks.map((track) => [track.uri, track])),
    [tracks],
  );

  const openSmartPlaylist = async (nextSelection: SmartSelection) => {
    const request = ++requestId.current;
    setSelection(nextSelection);
    setLoading(true);
    let timeoutId: ReturnType<typeof setTimeout> | undefined;
    try {
      const selectedTracks = await Promise.race([
        (async () => {
          let result: AudioTrack[] = [];
          if (nextSelection.kind === "preset") {
            if (nextSelection.id === "favorites") {
              result = favoriteTracks;
            } else if (nextSelection.id === "added") {
              result = [...tracks]
                .filter((track) => typeof track.creationTime === "number")
                .sort((a, b) => (b.creationTime ?? 0) - (a.creationTime ?? 0))
                .slice(0, 100);
            } else if (nextSelection.id === "most") {
              const aggregates = await getTopPlayedTracks(0, 100);
              result = aggregates
                .map((item) => trackByUri.get(item.uri))
                .filter((track): track is AudioTrack => Boolean(track));
            } else {
              const history = await getPlaybackEvents(0, 2000);
              const uniqueUris = [
                ...new Set(history.map((event) => event.uri)),
              ];
              result = uniqueUris
                .map((uri) => trackByUri.get(uri))
                .filter((track): track is AudioTrack => Boolean(track));
            }
          } else {
            const saved = savedPlaylists.find(
              (playlist) => playlist.id === nextSelection.id,
            );
            if (saved) {
              const rules = saved.criteria;
              const aggregates =
                rules.minimumPlays === undefined
                  ? []
                  : await getTopPlayedTracks(0, 10000);
              const playCountByUri = new Map(
                aggregates.map((item) => [item.uri, item.playCount]),
              );
              result = filterSmartPlaylistTracks(
                tracks,
                rules,
                playCountByUri,
                Date.now(),
              );
            }
          }
          return result;
        })(),
        new Promise<never>((_, reject) => {
          timeoutId = setTimeout(
            () => reject(new Error("Smart playlist loading timed out")),
            SMART_PLAYLIST_LOAD_TIMEOUT_MS,
          );
        }),
      ]);
      if (requestId.current === request) setSmartTracks(selectedTracks);
    } catch (loadError) {
      if (requestId.current !== request) return;
      console.error("Failed to evaluate smart playlist:", loadError);
      Alert.alert(t("general.error"), t("music.smart-playlist-error"));
      setSmartTracks([]);
    } finally {
      if (timeoutId) clearTimeout(timeoutId);
      if (requestId.current === request) setLoading(false);
    }
  };

  const updateForm = (key: keyof SmartForm, value: string) => {
    setForm((current) => ({ ...current, [key]: value }));
    setError("");
  };

  const saveRule = async () => {
    const draft = validateSmartPlaylistForm(form);
    if ("error" in draft) {
      setError(t(draft.error));
      return;
    }
    const { name, criteria } = draft;
    try {
      await saveSmartPlaylist(name, criteria, editingId);
      triggerHapticFeedback("success", hapticsReady && hapticsEnabled);
      setEditorOpen(false);
      setEditingId(undefined);
      setForm(EMPTY_FORM);
      await refreshSaved();
    } catch (saveError) {
      console.error("Failed to save smart playlist:", saveError);
      setError(t("music.smart-playlist-error"));
    }
  };

  const removeRule = async (id: string) => {
    try {
      await deleteSmartPlaylist(id);
      triggerHapticFeedback("selection", hapticsReady && hapticsEnabled);
      setSavedPlaylists((current) =>
        current.filter((playlist) => playlist.id !== id),
      );
      if (selection?.id === id) {
        setSelection(null);
        setSmartTracks([]);
      }
    } catch (deleteError) {
      console.error("Failed to delete smart playlist:", deleteError);
      Alert.alert(t("general.error"), t("music.smart-playlist-error"));
    }
  };

  const playSelected = async () => {
    if (smartTracks.length === 0) return;
    await player.play(smartTracks[0], smartTracks, () =>
      askNotificationPermission(
        t("music.notification-permission-title"),
        t("music.notification-permission-message"),
      ),
    );
    setSelection(null);
  };

  const addSelected = async (playNext: boolean) => {
    if (smartTracks.length === 0) return;
    if (playNext && !player.currentTrack) {
      await playSelected();
      return;
    }
    const ordered = playNext ? [...smartTracks].reverse() : smartTracks;
    try {
      for (const track of ordered) {
        await player.addToQueue(track, playNext);
      }
      setSelection(null);
    } catch (queueError) {
      console.error(
        "Failed to add smart playlist tracks to queue:",
        queueError,
      );
      Alert.alert(t("general.error"), t("music.playlist-action-error"));
    }
  };

  const editSaved = (saved: SavedSmartPlaylist) => {
    setEditingId(saved.id);
    setForm(formFromSmartPlaylist(saved));
    setError("");
    setEditorOpen(true);
  };

  return (
    <>
      <ThemedView style={{ marginBottom: 14, gap: 8 }}>
        <ThemedView
          style={{
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "space-between",
          }}
        >
          <ThemedText bold>{t("music.smart-playlists")}</ThemedText>
          <CommonButton
            iconName="add"
            iconSize={18}
            text={t("music.create-smart-playlist")}
            textType={TextType.SM}
            variant="primary"
            accessibilityLabel={t("music.create-smart-playlist")}
            animatePress
            hapticFeedback="light"
            onPress={() => {
              setEditingId(undefined);
              setForm(EMPTY_FORM);
              setError("");
              setEditorOpen(true);
            }}
            style={{
              flexDirection: "row",
              alignItems: "center",
              gap: 4,
              minHeight: 44,
              paddingHorizontal: 10,
            }}
          />
        </ThemedView>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ gap: 10, paddingRight: 4 }}
        >
          {PRESETS.map((preset, index) => (
            <SmartPlaylistCard
              key={preset.id}
              index={index}
              icon={preset.icon}
              name={t(`music.smart-${preset.id}`)}
              description={t(`music.smart-${preset.id}-description`)}
              selected={selection?.kind === "preset" && selection.id === preset.id}
              entrance={motionSettings.entranceAnimations}
              onPress={() =>
                void openSmartPlaylist({
                  kind: "preset",
                  id: preset.id,
                  name: t(`music.smart-${preset.id}`),
                })
              }
            />
          ))}
          {savedPlaylists.map((saved, index) => (
            <SmartPlaylistCard
              key={saved.id}
              index={PRESETS.length + index}
              icon="options-outline"
              name={saved.name}
              description={t("music.smart-custom-rule")}
              selected={selection?.kind === "saved" && selection.id === saved.id}
              entrance={motionSettings.entranceAnimations}
              layoutAnimated={motionSettings.enabled}
              onPress={() =>
                void openSmartPlaylist({
                  kind: "saved",
                  id: saved.id,
                  name: saved.name,
                })
              }
              onEdit={() => editSaved(saved)}
              onDelete={() => void removeRule(saved.id)}
              editLabel={t("music.edit-smart-playlist")}
              deleteLabel={t("music.delete-smart-playlist")}
            />
          ))}
        </ScrollView>
      </ThemedView>

      <SmartPlaylistRuleEditor
        open={editorOpen}
        editing={Boolean(editingId)}
        form={form}
        error={error}
        onChange={updateForm}
        onClose={() => setEditorOpen(false)}
        onSave={() => void saveRule()}
      />

      <MusicActionSheet
        open={Boolean(selection)}
        onClose={() => {
          requestId.current++;
          setSelection(null);
        }}
        header={
          <ThemedView style={{ gap: 2 }}>
            <ThemedText type={TextType.L} bold numberOfLines={2}>
              {selection?.name}
            </ThemedText>
            {!loading && (
              <ThemedText type={TextType.SM} style={{ color: theme.textTint }}>
                {t("music.playlist-summary", {
                  count: smartTracks.length,
                  duration: formatSmartDuration(smartTracks),
                })}
              </ThemedText>
            )}
          </ThemedView>
        }
      >
        <ThemedView style={{ gap: 10 }}>
          {loading ? (
            <ActivityIndicator color={theme.primary} style={{ padding: 32 }} />
          ) : (
            <>
              <ThemedView style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                <CustomButton
                  title={t("music.play-all")}
                  onPress={() => void playSelected()}
                  disabled={smartTracks.length === 0}
                />
                <CustomButton
                  title={t("music.add-to-queue")}
                  variant="secondary"
                  onPress={() => void addSelected(false)}
                  disabled={smartTracks.length === 0}
                />
                <CustomButton
                  title={t("music.play-next")}
                  variant="secondary"
                  onPress={() => void addSelected(true)}
                  disabled={smartTracks.length === 0}
                />
              </ThemedView>
              <FlatList
                data={smartTracks}
                keyExtractor={(track) => track.uri}
                style={{ maxHeight: windowHeight * 0.5 }}
                initialNumToRender={12}
                renderItem={({ item, index }) => (
                  <ThemedView
                    style={{
                      flexDirection: "row",
                      alignItems: "center",
                      gap: 10,
                      paddingVertical: 6,
                    }}
                  >
                    <ThemedText
                      type={TextType.XSM}
                      style={{ width: 22, textAlign: "center", color: theme.textTint }}
                    >
                      {index + 1}
                    </ThemedText>
                    {item.artwork ? (
                      <Image
                        source={{ uri: item.artwork }}
                        style={{ width: 44, height: 44, borderRadius: 8 }}
                        transition={motionSettings.enabled ? motion.music.artworkCrossfadeDuration : 0}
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
                        <Ionicons name="musical-note" size={20} color={theme.onPrimaryContainer} />
                      </ThemedView>
                    )}
                    <ThemedView style={{ flex: 1, minWidth: 0 }}>
                      <ThemedText bold numberOfLines={1}>
                        {item.title}
                      </ThemedText>
                      <ThemedText type={TextType.SM} numberOfLines={1} style={{ color: theme.textTint }}>
                        {item.artist || t("music.unknown-artist")}
                      </ThemedText>
                    </ThemedView>
                  </ThemedView>
                )}
                ListEmptyComponent={
                  <ThemedView style={{ alignItems: "center", gap: 8, padding: 28 }}>
                    <Ionicons name="sparkles-outline" size={36} color={theme.textTint} />
                    <ThemedText type={TextType.SM} style={{ textAlign: "center", color: theme.textTint }}>
                      {t("music.smart-no-matches")}
                    </ThemedText>
                  </ThemedView>
                }
              />
            </>
          )}
        </ThemedView>
      </MusicActionSheet>
    </>
  );
}

const formatSmartDuration = (tracks: AudioTrack[]): string => {
  const totalSeconds = tracks.reduce(
    (sum, track) =>
      sum + (typeof track.duration === "number" && track.duration > 0 ? track.duration : 0),
    0,
  );
  const minutes = Math.round(totalSeconds / 60);
  return minutes >= 60
    ? `${Math.floor(minutes / 60)}h ${minutes % 60}m`
    : `${minutes}m`;
};

function SmartPlaylistCard({
  index,
  icon,
  name,
  description,
  selected,
  entrance,
  layoutAnimated = false,
  onPress,
  onEdit,
  onDelete,
  editLabel,
  deleteLabel,
}: {
  index: number;
  icon: keyof typeof Ionicons.glyphMap;
  name: string;
  description: string;
  selected: boolean;
  entrance: boolean;
  layoutAnimated?: boolean;
  onPress: () => void;
  onEdit?: () => void;
  onDelete?: () => void;
  editLabel?: string;
  deleteLabel?: string;
}) {
  const { theme } = useTheme();
  return (
    <Animated.View
      entering={entrance && index < 8 ? FadeInRight.duration(motion.music.playlistTransitionDuration).delay(getStaggerDelay(index)) : undefined}
      layout={layoutAnimated ? LinearTransition.springify().damping(20).stiffness(220) : undefined}
      style={{
        width: 168,
        borderRadius: 16,
        backgroundColor: selected ? theme.primaryContainer : theme.secondaryContainer,
      }}
    >
      <PressedButton
        accessibilityRole="button"
        accessibilityLabel={`${name}. ${description}`}
        accessibilityState={{ selected }}
        animatePress
        showShadow={false}
        hapticFeedback="selection"
        onPress={onPress}
        style={{ padding: 12, gap: 4, minHeight: 96, backgroundColor: "transparent" }}
      >
        <ThemedView
          style={{
            width: 34,
            height: 34,
            borderRadius: 10,
            alignItems: "center",
            justifyContent: "center",
            backgroundColor: selected ? theme.primary : theme.primaryContainer,
          }}
        >
          <Ionicons
            name={icon}
            size={19}
            color={selected ? theme.onPrimary : theme.onPrimaryContainer}
          />
        </ThemedView>
        <ThemedText bold numberOfLines={1}>
          {name}
        </ThemedText>
        <ThemedText type={TextType.XSM} numberOfLines={2} style={{ color: theme.textTint }}>
          {description}
        </ThemedText>
      </PressedButton>
      {onEdit && onDelete && (
        <ThemedView
          style={{ position: "absolute", top: 0, right: 0, flexDirection: "row", backgroundColor: "transparent" }}
        >
          <IconButton
            onIcon="create-outline"
            offIcon="create-outline"
            size={16}
            accessibilityLabel={editLabel}
            onPress={onEdit}
            touchTargetSize={44}
            color={theme.onSecondaryContainer}
          />
          <IconButton
            onIcon="close"
            offIcon="close"
            size={16}
            accessibilityLabel={deleteLabel}
            onPress={onDelete}
            touchTargetSize={44}
            color={theme.onSecondaryContainer}
          />
        </ThemedView>
      )}
    </Animated.View>
  );
}
