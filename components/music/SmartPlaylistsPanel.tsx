import { SmartPlaylistRuleEditor } from "./SmartPlaylistRuleEditor";
import {
  EMPTY_FORM,
  formFromSmartPlaylist,
  filterSmartPlaylistTracks,
  validateSmartPlaylistForm,
  type SmartForm,
} from "@/services/music/smartPlaylistRules";
import CommonButton from "@/components/CommonButton";
import CustomButton from "@/components/CustomButton";
import CustomModal from "@/components/CustomModal";
import IconButton from "@/components/IconButton";
import { TextType, ThemedText } from "@/components/ThemedText";
import { ThemedView } from "@/components/ThemedView";
import type { AudioTrack } from "@/contexts";
import { useAudioPlayer } from "@/contexts";
import { useTheme } from "@/theme/ThemeContext";
import { useInteractionPreferences } from "@/contexts/InteractionPreferencesContext";
import { triggerHapticFeedback } from "@/utils/haptics";
import { Ionicons } from "@expo/vector-icons";
import { Image } from "expo-image";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, Alert, FlatList, ScrollView } from "react-native";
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
  const { hapticsEnabled, hapticsReady } = useInteractionPreferences();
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
        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          <ThemedView style={{ flexDirection: "row", gap: 8 }}>
            {PRESETS.map((preset) => (
              <SmartPlaylistChip
                key={preset.id}
                icon={preset.icon}
                name={t(`music.smart-${preset.id}`)}
                description={t(`music.smart-${preset.id}-description`)}
                onPress={() =>
                  void openSmartPlaylist({
                    kind: "preset",
                    id: preset.id,
                    name: t(`music.smart-${preset.id}`),
                  })
                }
              />
            ))}
            {savedPlaylists.map((saved) => (
              <ThemedView
                key={saved.id}
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  borderRadius: 18,
                  backgroundColor: theme.secondaryContainer,
                }}
              >
                <CommonButton
                  iconName="options-outline"
                  iconSize={17}
                  text={saved.name}
                  textType={TextType.SM}
                  variant="secondary"
                  accessibilityLabel={saved.name}
                  onPress={() =>
                    void openSmartPlaylist({
                      kind: "saved",
                      id: saved.id,
                      name: saved.name,
                    })
                  }
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    gap: 6,
                    paddingHorizontal: 10,
                    minHeight: 44,
                  }}
                  iconColor={theme.onSecondaryContainer}
                />
                <IconButton
                  onIcon="create-outline"
                  offIcon="create-outline"
                  size={16}
                  accessibilityLabel={t("music.edit-smart-playlist")}
                  onPress={() => editSaved(saved)}
                  touchTargetSize={44}
                  color={theme.onSecondaryContainer}
                />
                <IconButton
                  onIcon="close"
                  offIcon="close"
                  size={16}
                  accessibilityLabel={t("music.delete-smart-playlist")}
                  onPress={() => void removeRule(saved.id)}
                  touchTargetSize={44}
                  color={theme.onSecondaryContainer}
                />
              </ThemedView>
            ))}
          </ThemedView>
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

      <CustomModal
        open={Boolean(selection)}
        onClose={() => {
          requestId.current++;
          setSelection(null);
        }}
        centered
        flexStart
        title={selection?.name}
        body={
          <ThemedView style={{ height: 480, gap: 10 }}>
            {loading ? (
              <ActivityIndicator color={theme.primary} />
            ) : (
              <>
                <ThemedView style={{ flexDirection: "row", gap: 8 }}>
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
                  renderItem={({ item, index }) => (
                    <ThemedView
                      style={{
                        flexDirection: "row",
                        alignItems: "center",
                        gap: 10,
                        paddingVertical: 9,
                        borderBottomWidth: 0.5,
                        borderBottomColor: theme.outline,
                      }}
                    >
                      {item.artwork ? (
                        <Image
                          source={{ uri: item.artwork }}
                          style={{ width: 42, height: 42, borderRadius: 8 }}
                        />
                      ) : (
                        <Ionicons
                          name="musical-note"
                          size={24}
                          color={theme.onSecondaryContainer}
                        />
                      )}
                      <ThemedView style={{ flex: 1 }}>
                        <ThemedText bold numberOfLines={1}>
                          {index + 1}. {item.title}
                        </ThemedText>
                        <ThemedText type={TextType.SM} numberOfLines={1}>
                          {item.artist || t("music.unknown-artist")}
                        </ThemedText>
                      </ThemedView>
                    </ThemedView>
                  )}
                  ListEmptyComponent={
                    <ThemedText style={{ textAlign: "center", padding: 24 }}>
                      {t("music.smart-no-matches")}
                    </ThemedText>
                  }
                />
              </>
            )}
          </ThemedView>
        }
      />
    </>
  );
}

function SmartPlaylistChip({
  icon,
  name,
  description,
  onPress,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  name: string;
  description: string;
  onPress: () => void;
}) {
  const { theme } = useTheme();
  return (
    <CommonButton
      iconName={icon}
      iconSize={17}
      text={name}
      textType={TextType.SM}
      variant="secondary"
      accessibilityLabel={`${name}. ${description}`}
      animatePress
      hapticFeedback="selection"
      onPress={onPress}
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: 6,
        paddingHorizontal: 11,
        minHeight: 44,
      }}
      iconColor={theme.onSecondaryContainer}
    />
  );
}
