import PlaylistTrackPicker from "./PlaylistTrackPicker";
import PlaylistEmptyMessage from "./PlaylistEmptyMessage";
import { parseM3U } from "@/services/music/m3u";
import BackBtnWithTitle from "@/components/BackBtnWithTitle";
import CommonButton from "@/components/CommonButton";
import CustomButton from "@/components/CustomButton";
import CustomModal from "@/components/CustomModal";
import HeaderActionButton from "@/components/HeaderActionButton";
import IconButton from "@/components/IconButton";
import MusicPageNav from "@/components/music/MusicPageNav";
import SmartPlaylistsPanel from "@/components/music/SmartPlaylistsPanel";
import PressedButton from "@/components/PressedButton";
import { TextType,ThemedText } from "@/components/ThemedText";
import { ThemedView } from "@/components/ThemedView";
import { useMusicLibrary } from "@/components/music/useMusicLibrary";
import type { AudioTrack } from "@/contexts";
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
import { File,Paths } from "expo-file-system";
import {
launchImageLibraryAsync,
PermissionStatus,
requestMediaLibraryPermissionsAsync,
} from "expo-image-picker";
import * as DocumentPicker from "expo-document-picker";
import DraggableFlatList,{
ScaleDecorator,
type RenderItemParams,
} from "react-native-draggable-flatlist";
import * as Sharing from "expo-sharing";
import { useCallback,useEffect,useMemo,useState } from "react";
import { ActivityIndicator,Alert,FlatList,TextInput } from "react-native";
import { useTranslation } from "react-i18next";
import Animated,{ FadeInDown, FadeOut, LinearTransition } from "react-native-reanimated";
import { askNotificationPermission } from "@/utils/permission";
import {
addTracksToPlaylist,
createPlaylist,
createPlaylistWithTracks,
deletePlaylist,
duplicatePlaylist,
exportPlaylistM3U,
getPlaylist,
getPlaylistTracks,
listPlaylists,
removeTrackFromPlaylist,
reorderPlaylistTracks,
renamePlaylist,
updatePlaylistCover,
type Playlist,
type PlaylistTrack,
} from "@/services/music/playlistStore";

type NameDialog = {
  mode: "create" | "rename";
  playlistId?: string;
} | null;

const PLAYLIST_LOAD_TIMEOUT_MS = 15_000;

const formatDuration = (seconds: number) => {
  const totalSeconds = Math.max(0, Math.floor(seconds));
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const remainder = totalSeconds % 60;
  return hours > 0
    ? `${hours}:${String(minutes).padStart(2, "0")}:${String(remainder).padStart(2, "0")}`
    : `${minutes}:${String(remainder).padStart(2, "0")}`;
};

const asAudioTrack = (track: PlaylistTrack): AudioTrack => ({
  uri: track.uri,
  title: track.title,
  artist: track.artist,
  album: track.album,
  artwork: track.artwork,
  duration: track.duration,
  kind: "music",
});

export default function PlaylistManagerScreen() {
  const { t } = useTranslation();
  const { theme } = useTheme();
  const { hapticsEnabled, hapticsReady, motionPreferences, reducedMotion } =
    useInteractionPreferences();
  const motionSettings = resolveMusicMotionPreferences(
    motionPreferences,
    reducedMotion,
  );
  const library = useMusicLibrary({ passive: true });
  const player = useAudioPlayer();
  const [playlists, setPlaylists] = useState<Playlist[]>([]);
  const [selectedPlaylistId, setSelectedPlaylistId] = useState<string | null>(
    null,
  );
  const [playlistTracks, setPlaylistTracks] = useState<PlaylistTrack[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [operationError, setOperationError] = useState("");
  const [playlistLoadFailed, setPlaylistLoadFailed] = useState(false);
  const [nameDialog, setNameDialog] = useState<NameDialog>(null);
  const [nameInput, setNameInput] = useState("");
  const [nameError, setNameError] = useState("");
  const [menuPlaylistId, setMenuPlaylistId] = useState<string | null>(null);
  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);
  const [addTracksOpen, setAddTracksOpen] = useState(false);
  const [selectedTrackUris, setSelectedTrackUris] = useState<string[]>([]);
  const [layout, setLayout] = useState<"list" | "grid">("list");
  const [sortMode, setSortMode] = useState<"recent" | "name" | "tracks">(
    "recent",
  );
  const [trackSortMode, setTrackSortMode] = useState<
    "manual" | "title" | "artist"
  >("manual");

  const selectedPlaylist = playlists.find(
    (playlist) => playlist.id === selectedPlaylistId,
  );
  const displayedPlaylistTracks = useMemo(() => {
    if (trackSortMode === "manual") return playlistTracks;
    return [...playlistTracks].sort((a, b) =>
      String(
        trackSortMode === "title" ? (a.title ?? "") : (a.artist ?? ""),
      ).localeCompare(
        String(trackSortMode === "title" ? (b.title ?? "") : (b.artist ?? "")),
        undefined,
        { numeric: true, sensitivity: "base" },
      ),
    );
  }, [playlistTracks, trackSortMode]);

  const refreshPlaylists = useCallback(async () => {
    let timeoutId: ReturnType<typeof setTimeout> | undefined;
    try {
      setOperationError("");
      setPlaylistLoadFailed(false);
      const saved = await Promise.race([
        listPlaylists(),
        new Promise<never>((_, reject) => {
          timeoutId = setTimeout(
            () => reject(new Error("Playlist loading timed out")),
            PLAYLIST_LOAD_TIMEOUT_MS,
          );
        }),
      ]);
      setPlaylists(saved);
      setSelectedPlaylistId((selectedId) =>
        saved.some((playlist) => playlist.id === selectedId)
          ? selectedId
          : null,
      );
    } catch (error) {
      console.error("Failed to load music playlists:", error);
      setOperationError(t("music.playlists-load-error"));
      setPlaylistLoadFailed(true);
    } finally {
      if (timeoutId) clearTimeout(timeoutId);
      setLoading(false);
    }
  }, [t]);

  const setActionError = useCallback((message: string) => {
    setPlaylistLoadFailed(false);
    setOperationError(message);
  }, []);

  useEffect(() => {
    void refreshPlaylists();
  }, [refreshPlaylists]);

  const refreshSelectedPlaylist = useCallback(async () => {
    if (!selectedPlaylistId) {
      setPlaylistTracks([]);
      return;
    }
    try {
      setOperationError("");
      setPlaylistLoadFailed(false);
      const [savedPlaylist, tracks] = await Promise.all([
        getPlaylist(selectedPlaylistId),
        getPlaylistTracks(selectedPlaylistId),
      ]);
      if (!savedPlaylist) {
        setSelectedPlaylistId(null);
        setPlaylistTracks([]);
        await refreshPlaylists();
        return;
      }
      setPlaylistTracks(tracks);
      await refreshPlaylists();
    } catch (error) {
      console.error("Failed to load playlist tracks:", error);
      setActionError(t("music.playlist-load-error"));
    }
  }, [refreshPlaylists, selectedPlaylistId, setActionError, t]);

  useEffect(() => {
    void refreshSelectedPlaylist();
  }, [refreshSelectedPlaylist]);

  const perform = async (action: () => Promise<void>) => {
    setBusy(true);
    setOperationError("");
    setPlaylistLoadFailed(false);
    try {
      await action();
    } catch (error) {
      console.error("Music playlist operation failed:", error);
      setActionError(t("music.playlist-action-error"));
    } finally {
      setBusy(false);
    }
  };

  const savePlaylistName = async () => {
    const name = nameInput.trim();
    if (!name) {
      setNameError(t("music.playlist-name-required"));
      return;
    }
    if (name.length > 60) {
      setNameError(t("music.playlist-name-too-long"));
      return;
    }
    await perform(async () => {
      if (nameDialog?.mode === "rename" && nameDialog.playlistId) {
        await renamePlaylist(nameDialog.playlistId, name);
      } else {
        await createPlaylist(name);
        triggerHapticFeedback("success", hapticsReady && hapticsEnabled);
      }
      setNameDialog(null);
      setNameInput("");
      setNameError("");
      await refreshPlaylists();
    });
  };

  const openNameDialog = (mode: "create" | "rename", playlist?: Playlist) => {
    setNameInput(playlist?.name ?? "");
    setNameError("");
    setNameDialog({ mode, playlistId: playlist?.id });
  };

  const playPlaylist = async (tracks = displayedPlaylistTracks) => {
    if (tracks.length === 0) return;
    const availableTracks = tracks.filter((track) =>
      library.tracks.some((libraryTrack) => libraryTrack.uri === track.uri),
    );
    if (availableTracks.length === 0) {
      setActionError(t("music.playlist-no-available-tracks"));
      return;
    }
    if (availableTracks.length < tracks.length) {
      Alert.alert(
        t("music.playlist-missing-tracks-title"),
        t("music.playlist-missing-tracks-message", {
          count: tracks.length - availableTracks.length,
        }),
      );
    }
    const playable = availableTracks.map(asAudioTrack);
    try {
      await player.play(playable[0], playable, () =>
        askNotificationPermission(
          t("music.notification-permission-title"),
          t("music.notification-permission-message"),
        ),
      );
    } catch (error) {
      console.error("Failed to start playlist playback:", error);
      setActionError(t("music.playlist-play-error"));
    }
  };

  const playTrack = async (track: PlaylistTrack) => {
    if (!library.tracks.some((item) => item.uri === track.uri)) {
      Alert.alert(t("music.track-unavailable-title"), track.title);
      return;
    }
    const queue = displayedPlaylistTracks
      .filter((playlistTrack) =>
        library.tracks.some((item) => item.uri === playlistTrack.uri),
      )
      .map(asAudioTrack);
    await player.play(asAudioTrack(track), queue, () =>
      askNotificationPermission(
        t("music.notification-permission-title"),
        t("music.notification-permission-message"),
      ),
    );
  };

  const handleDragEnd = ({ data }: { data: PlaylistTrack[] }) => {
    setPlaylistTracks(data);
    setTrackSortMode("manual");
    void perform(async () => {
      if (!selectedPlaylistId) return;
      await reorderPlaylistTracks(selectedPlaylistId, data);
      await refreshPlaylists();
    });
  };

  const handleAddSelectedTracks = async () => {
    if (!selectedPlaylistId) return;
    const selected = library.tracks.filter((track) =>
      selectedTrackUris.includes(track.uri),
    );
    await perform(async () => {
      await addTracksToPlaylist(selectedPlaylistId, selected);
      triggerHapticFeedback("success", hapticsReady && hapticsEnabled);
      setAddTracksOpen(false);
      setSelectedTrackUris([]);
      library.handleSearchChange("");
      await refreshSelectedPlaylist();
    });
  };

  const chooseCover = async () => {
    if (!selectedPlaylistId) return;
    try {
      const permission = await requestMediaLibraryPermissionsAsync();
      if (permission.status !== PermissionStatus.GRANTED) {
        Alert.alert(
          t("music.cover-permission-title"),
          t("music.cover-permission"),
        );
        return;
      }
      const result = await launchImageLibraryAsync({
        mediaTypes: ["images"],
        allowsMultipleSelection: false,
        quality: 0.85,
      });
      if (result.canceled || !result.assets[0]) return;
      const destination = new File(
        Paths.document,
        `playlist-cover-${selectedPlaylistId}.jpg`,
      );
      new File(result.assets[0].uri).copy(destination);
      await perform(async () => {
        await updatePlaylistCover(selectedPlaylistId, destination.uri);
        await refreshPlaylists();
      });
    } catch (error) {
      console.error("Failed to select playlist cover:", error);
      setActionError(t("music.cover-save-error"));
    }
  };

  const importPlaylist = async () => {
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: [
          "audio/x-mpegurl",
          "application/vnd.apple.mpegurl",
          "text/plain",
        ],
        copyToCacheDirectory: true,
      });
      if (result.canceled) return;
      const document = result.assets[0];
      if (!document) return;
      if (typeof document.size === "number" && document.size > 2_000_000) {
        setActionError(t("music.playlist-import-too-large"));
        return;
      }
      const content = await new File(document.uri).text();
      const importedTracks = parseM3U(content, library.tracks);
      if (importedTracks.length === 0) {
        setActionError(t("music.playlist-import-no-tracks"));
        return;
      }
      const declaredName = content
        .split(/\r?\n/)
        .find((line) => line.trim().startsWith("#PLAYLIST:"))
        ?.trim()
        .slice("#PLAYLIST:".length);
      const fallbackName = document.name.replace(/\.(m3u8?|txt)$/i, "");
      const id = await createPlaylistWithTracks(
        declaredName?.trim() || fallbackName || t("music.imported-playlist"),
        importedTracks,
      );
      await refreshPlaylists();
      setSelectedPlaylistId(id);
    } catch (error) {
      console.error("Failed to import M3U playlist:", error);
      setActionError(t("music.playlist-import-error"));
    }
  };

  const exportSelectedPlaylist = async () => {
    if (!selectedPlaylist) return;
    await perform(async () => {
      const content = await exportPlaylistM3U(
        selectedPlaylist,
        displayedPlaylistTracks,
      );
      const safeName =
        selectedPlaylist.name.replace(/[^\p{L}\p{N}-]+/gu, "-") || "playlist";
      const file = new File(Paths.cache, `${safeName}.m3u`);
      await file.write(content);
      const available = await Sharing.isAvailableAsync();
      if (!available) throw new Error("File sharing is not available");
      await Sharing.shareAsync(file.uri, {
        mimeType: "audio/x-mpegurl",
        dialogTitle: t("music.export-playlist"),
        UTI: "public.m3u-playlist",
      });
    });
  };

  const addPlaylistToQueue = async (playNext: boolean) => {
    const tracks = displayedPlaylistTracks.map(asAudioTrack);
    if (tracks.length === 0) return;
    if (playNext && !player.currentTrack) {
      await playPlaylist();
      return;
    }
    const ordered = playNext ? [...tracks].reverse() : tracks;
    await perform(async () => {
      for (const track of ordered) {
        await player.addToQueue(track, playNext);
      }
    });
  };

  const toggleTrackSelection = (uri: string) => {
    setSelectedTrackUris((selected) =>
      selected.includes(uri)
        ? selected.filter((selectedUri) => selectedUri !== uri)
        : [...selected, uri],
    );
  };

  const sortedPlaylists = useMemo(() => {
    const sorted = [...playlists];
    if (sortMode === "name") {
      sorted.sort((a, b) =>
        a.name.localeCompare(b.name, undefined, { sensitivity: "base" }),
      );
    } else if (sortMode === "tracks") {
      sorted.sort((a, b) => b.trackCount - a.trackCount);
    } else {
      sorted.sort((a, b) => b.updatedAt - a.updatedAt);
    }
    return sorted;
  }, [playlists, sortMode]);

  const sharePlaylist = async () => {
    await exportSelectedPlaylist();
  };

  const renderPlaylist = ({
    item,
    index,
  }: {
    item: Playlist;
    index: number;
  }) => (
    <Animated.View
      entering={
        motionSettings.entranceAnimations
          ? FadeInDown.duration(motion.music.playlistTransitionDuration).delay(
              index < 8 ? Math.min(getStaggerDelay(index), 120) : 0,
            )
          : undefined
      }
      exiting={
        motionSettings.enabled
          ? FadeOut.duration(motion.duration.fast)
          : undefined
      }
      layout={
        motionSettings.enabled
          ? LinearTransition.springify().damping(20).stiffness(220)
          : undefined
      }
      style={{
        width: layout === "grid" ? "48%" : "100%",
        flexDirection: layout === "grid" ? "column" : "row",
        alignItems: layout === "grid" ? "stretch" : "center",
        padding: 8,
        gap: layout === "grid" ? 6 : 4,
        borderRadius: 14,
        backgroundColor: theme.secondaryContainer,
      }}
    >
      <PressedButton
        accessibilityRole="button"
        accessibilityLabel={`${item.name}, ${t("music.playlist-summary", {
          count: item.trackCount,
          duration: formatDuration(item.duration),
        })}`}
        accessibilityState={{ selected: item.id === selectedPlaylistId }}
        animatePress
        showShadow={false}
        hapticFeedback="light"
        onPress={() => setSelectedPlaylistId(item.id)}
        style={{
          flex: layout === "list" ? 1 : undefined,
          minWidth: 0,
          minHeight: 44,
          flexDirection: layout === "grid" ? "column" : "row",
          alignItems: layout === "grid" ? "stretch" : "center",
          gap: layout === "grid" ? 8 : 12,
          backgroundColor: "transparent",
        }}
      >
        <ThemedView
          style={{
            width: layout === "grid" ? "100%" : 60,
            aspectRatio: 1,
            borderRadius: 10,
            alignItems: "center",
            justifyContent: "center",
            backgroundColor: theme.primaryContainer,
            overflow: "hidden",
          }}
        >
          {item.coverUri ? (
            <PlaylistCover uri={item.coverUri} />
          ) : (
            <Ionicons
              name="musical-notes"
              size={layout === "grid" ? 38 : 26}
              color={theme.onPrimaryContainer}
            />
          )}
        </ThemedView>
        <ThemedView
          style={{ flex: layout === "list" ? 1 : undefined, minWidth: 0, backgroundColor: "transparent" }}
        >
          <ThemedText bold numberOfLines={1}>
            {item.name}
          </ThemedText>
          <ThemedText type={TextType.SM} numberOfLines={1} style={{ color: theme.textTint }}>
            {t("music.playlist-summary", {
              count: item.trackCount,
              duration: formatDuration(item.duration),
            })}
          </ThemedText>
        </ThemedView>
      </PressedButton>
      <ThemedView
        style={{
          flexDirection: "row",
          justifyContent: "flex-end",
          backgroundColor: "transparent",
          marginTop: layout === "grid" ? -4 : 0,
        }}
      >
        <PlaylistIconAction
          label={t("music.playlist-actions")}
          icon="ellipsis-horizontal"
          onPress={() => setMenuPlaylistId(item.id)}
        />
      </ThemedView>
    </Animated.View>
  );

  const renderPlaylistTrack = ({
    item,
    drag,
    isActive,
  }: RenderItemParams<PlaylistTrack>) => {
    const isAvailable = library.tracks.some((track) => track.uri === item.uri);
    return (
      <ScaleDecorator activeScale={1.02}>
        <ThemedView
          style={{
            flexDirection: "row",
            alignItems: "center",
            gap: 8,
            marginBottom: 6,
            padding: 6,
            borderRadius: 12,
            borderWidth: isActive ? 1.5 : 0,
            borderColor: theme.primary,
            backgroundColor: isActive ? theme.primaryContainer : theme.secondaryContainer,
          }}
        >
          <PressedButton
            accessibilityRole="button"
            accessibilityLabel={t("music.reorder-track")}
            hapticFeedback="medium"
            onLongPress={drag}
            style={{
              minWidth: 44,
              minHeight: 44,
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <Ionicons
              name="reorder-three-outline"
              size={24}
              color={theme.onSecondaryContainer}
            />
          </PressedButton>
          <ThemedView
            style={{
              width: 44,
              height: 44,
              borderRadius: 8,
              alignItems: "center",
              justifyContent: "center",
              overflow: "hidden",
              backgroundColor: theme.primaryContainer,
            }}
          >
            {item.artwork ? (
              <PlaylistCover uri={item.artwork} />
            ) : (
              <Ionicons
                name="musical-note"
                size={22}
                color={theme.onPrimaryContainer}
              />
            )}
          </ThemedView>
          <PressedButton
            accessibilityRole="button"
            accessibilityLabel={`${item.title}, ${item.artist || t("music.unknown-artist")}`}
            animatePress
            hapticFeedback="light"
            onPress={() => void playTrack(item)}
            style={{ flex: 1, minWidth: 0, minHeight: 44, gap: 3 }}
          >
            <ThemedText bold numberOfLines={1}>
              {item.title}
            </ThemedText>
            <ThemedText type={TextType.SM} numberOfLines={1} style={{ color: isAvailable ? theme.textTint : theme.error }}>
              {item.artist || t("music.unknown-artist")}
              {!isAvailable ? ` · ${t("music.track-unavailable")}` : ""}
            </ThemedText>
          </PressedButton>
          <PlaylistIconAction
            label={t("music.play-next")}
            icon="play-skip-forward-outline"
            onPress={() =>
              void perform(() => player.addToQueue(asAudioTrack(item), true))
            }
          />
          <PlaylistIconAction
            label={t("music.add-to-queue")}
            icon="list-outline"
            onPress={() =>
              void perform(() => player.addToQueue(asAudioTrack(item)))
            }
          />
          <PlaylistIconAction
            label={t("music.remove-from-playlist")}
            icon="trash-outline"
            onPress={() =>
              void perform(async () => {
                if (!selectedPlaylistId) return;
                await removeTrackFromPlaylist(selectedPlaylistId, item.uri);
                await refreshSelectedPlaylist();
              })
            }
          />
        </ThemedView>
      </ScaleDecorator>
    );
  };

  const selectedMenuPlaylist = playlists.find(
    (playlist) => playlist.id === menuPlaylistId,
  );
  const selectedDeletePlaylist = playlists.find(
    (playlist) => playlist.id === deleteConfirmId,
  );

  return (
    <ThemedView style={{ flex: 1 }} useTheme>
      <BackBtnWithTitle
        title={selectedPlaylist?.name || t("music.playlists")}
        rightElement={
          selectedPlaylistId ? (
            <HeaderActionButton
              accessibilityLabel={t("music.playlist-actions")}
              icon="ellipsis-horizontal"
              onPress={() => setMenuPlaylistId(selectedPlaylistId)}
            />
          ) : (
            <HeaderActionButton
              accessibilityLabel={t("music.create-playlist")}
              icon="add"
              onPress={() => openNameDialog("create")}
            />
          )
        }
      />
      <ThemedView style={{ flex: 1, padding: 12 }}>
        <MusicPageNav />
        {!!operationError && (
          <ThemedView
            style={{
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 8,
              marginBottom: 8,
            }}
          >
            <ThemedText
              type={TextType.ERROR}
              style={{ flex: 1, flexShrink: 1 }}
            >
              {operationError}
            </ThemedText>
            {playlistLoadFailed && (
              <CustomButton
                title={t("music.retry")}
                variant="secondary"
                onPress={() => {
                  setLoading(true);
                  void refreshPlaylists();
                }}
              />
            )}
          </ThemedView>
        )}
        {selectedPlaylistId ? (
          <>
            <ThemedView
              style={{
                flexDirection: "row",
                alignItems: "center",
                gap: 8,
                marginBottom: 12,
              }}
            >
              <CustomButton
                title={t("music.back-to-playlists")}
                variant="secondary"
                onPress={() => setSelectedPlaylistId(null)}
              />
              <PlaylistIconAction
                label={t("music.playlist-cover")}
                icon="image-outline"
                onPress={() => void chooseCover()}
              />
              <PlaylistIconAction
                label={t("music.export-playlist")}
                icon="share-outline"
                onPress={() => void sharePlaylist()}
              />
              <PlaylistIconAction
                label={t(`music.sort-tracks-${trackSortMode}`)}
                icon="swap-vertical-outline"
                onPress={() =>
                  setTrackSortMode((mode) =>
                    mode === "manual"
                      ? "title"
                      : mode === "title"
                        ? "artist"
                        : "manual",
                  )
                }
              />
            </ThemedView>
            {selectedPlaylist && (
              <Animated.View
                entering={
                  motionSettings.entranceAnimations
                    ? FadeInDown.duration(motion.music.playlistTransitionDuration)
                    : undefined
                }
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 14,
                  marginBottom: 12,
                }}
              >
                <ThemedView
                  style={{
                    width: 88,
                    height: 88,
                    borderRadius: 14,
                    alignItems: "center",
                    justifyContent: "center",
                    overflow: "hidden",
                    backgroundColor: theme.primaryContainer,
                  }}
                >
                  {selectedPlaylist.coverUri ? (
                    <PlaylistCover uri={selectedPlaylist.coverUri} />
                  ) : (
                    <Ionicons name="musical-notes" size={36} color={theme.onPrimaryContainer} />
                  )}
                </ThemedView>
                <ThemedView style={{ flex: 1, minWidth: 0 }}>
                  <ThemedText type={TextType.L} bold numberOfLines={2}>
                    {selectedPlaylist.name}
                  </ThemedText>
                  <ThemedText type={TextType.SM} style={{ color: theme.textTint }}>
                    {t("music.playlist-summary", {
                      count: playlistTracks.length,
                      duration: formatDuration(
                        playlistTracks.reduce(
                          (sum, track) => sum + (track.duration ?? 0),
                          0,
                        ),
                      ),
                    })}
                  </ThemedText>
                </ThemedView>
              </Animated.View>
            )}
            <ThemedView
              style={{
                flexDirection: "row",
                gap: 8,
                marginBottom: 12,
                flexWrap: "wrap",
              }}
            >
              <CustomButton
                title={t("music.play-all")}
                onPress={() => void playPlaylist()}
                disabled={playlistTracks.length === 0}
              />
              <CustomButton
                title={t("music.add-playlist-to-queue")}
                variant="secondary"
                onPress={() => void addPlaylistToQueue(false)}
                disabled={playlistTracks.length === 0}
              />
              <CustomButton
                title={t("music.play-next")}
                variant="secondary"
                onPress={() => void addPlaylistToQueue(true)}
                disabled={playlistTracks.length === 0}
              />
              <CustomButton
                title={t("music.add-tracks")}
                variant="tertiary"
                onPress={() => {
                  setSelectedTrackUris([]);
                  setAddTracksOpen(true);
                }}
              />
            </ThemedView>
            {busy && <ActivityIndicator color={theme.primary} />}
            <DraggableFlatList
              data={displayedPlaylistTracks}
              keyExtractor={(track) => track.uri}
              renderItem={renderPlaylistTrack}
              onDragEnd={handleDragEnd}
              onDragBegin={() =>
                triggerHapticFeedback(
                  "selection",
                  hapticsReady && hapticsEnabled,
                )
              }
              activationDistance={8}
              contentContainerStyle={{ paddingBottom: 160, flexGrow: 1 }}
              ListEmptyComponent={
                loading ? (
                  <ActivityIndicator color={theme.primary} />
                ) : (
                  <PlaylistEmptyMessage
                    title={t("music.playlist-empty-title")}
                    description={t("music.playlist-empty-description")}
                  />
                )
              }
            />
          </>
        ) : (
          <>
            {loading ? (
              <ActivityIndicator color={theme.primary} />
            ) : (
              <FlatList
                key={layout}
                data={sortedPlaylists}
                keyExtractor={(playlist) => playlist.id}
                renderItem={renderPlaylist}
                numColumns={layout === "grid" ? 2 : 1}
                columnWrapperStyle={
                  layout === "grid"
                    ? { justifyContent: "space-between" }
                    : undefined
                }
                contentContainerStyle={{ gap: layout === "grid" ? 10 : 8, paddingBottom: 160 }}
                ListHeaderComponent={
                  <ThemedView>
                    <SmartPlaylistsPanel
                      tracks={library.tracks}
                      favoriteTracks={library.favoriteTracks}
                    />
                    <ThemedView
                      style={{
                        flexDirection: "row",
                        alignItems: "center",
                        justifyContent: "space-between",
                        gap: 8,
                        marginBottom: 12,
                      }}
                    >
                      <ThemedText type={TextType.SM}>
                        {t("music.playlists-count", {
                          count: playlists.length,
                        })}
                      </ThemedText>
                      <ThemedView style={{ flexDirection: "row", gap: 6 }}>
                        <PlaylistIconAction
                          label={t("music.sort-playlists")}
                          icon={
                            sortMode === "recent"
                              ? "time-outline"
                              : sortMode === "name"
                                ? "text-outline"
                                : "list-outline"
                          }
                          onPress={() =>
                            setSortMode((mode) =>
                              mode === "recent"
                                ? "name"
                                : mode === "name"
                                  ? "tracks"
                                  : "recent",
                            )
                          }
                        />
                        <PlaylistIconAction
                          label={t("music.toggle-playlist-layout")}
                          icon={
                            layout === "list" ? "grid-outline" : "list-outline"
                          }
                          onPress={() =>
                            setLayout((mode) =>
                              mode === "list" ? "grid" : "list",
                            )
                          }
                        />
                      </ThemedView>
                    </ThemedView>
                  </ThemedView>
                }
                ListEmptyComponent={
                  <PlaylistEmptyMessage
                    title={t("music.playlists-empty-title")}
                    description={t("music.playlists-empty-description")}
                    actionLabel={t("music.create-playlist")}
                    onActionPress={() => openNameDialog("create")}
                  />
                }
              />
            )}
            <ThemedView style={{ flexDirection: "row", gap: 8 }}>
              <CustomButton
                title={t("music.create-playlist")}
                onPress={() => openNameDialog("create")}
                stretch
              />
              <CustomButton
                title={t("music.import-playlist")}
                variant="secondary"
                onPress={() => void importPlaylist()}
                stretch
              />
            </ThemedView>
          </>
        )}
      </ThemedView>

      <CustomModal
        open={Boolean(nameDialog)}
        onClose={() => {
          setNameDialog(null);
          setNameError("");
        }}
        centered
        flexStart
        title={
          nameDialog?.mode === "rename"
            ? t("music.rename-playlist")
            : t("music.create-playlist")
        }
        buttonTitle={
          nameDialog?.mode === "rename"
            ? t("music.save-playlist-name")
            : t("music.create")
        }
        buttonLoading={busy}
        errMsg={nameError}
        onConfirm={() => void savePlaylistName()}
        body={
          <TextInput
            value={nameInput}
            onChangeText={(value) => {
              setNameInput(value);
              setNameError("");
            }}
            placeholder={t("music.playlist-name-placeholder")}
            placeholderTextColor={theme.outline}
            maxLength={60}
            autoFocus
            returnKeyType="done"
            onSubmitEditing={() => void savePlaylistName()}
            style={{
              color: theme.text,
              borderColor: theme.outline,
              borderWidth: 1,
              borderRadius: 14,
              paddingHorizontal: 14,
              paddingVertical: 12,
            }}
          />
        }
      />

      <PlaylistTrackPicker
        open={addTracksOpen}
        onClose={() => setAddTracksOpen(false)}
        library={library}
        selectedTrackUris={selectedTrackUris}
        busy={busy}
        onConfirm={() => void handleAddSelectedTracks()}
        onToggleTrack={toggleTrackSelection}
      />

      <CustomModal
        open={Boolean(menuPlaylistId)}
        onClose={() => setMenuPlaylistId(null)}
        centered
        flexStart
        title={t("music.playlist-actions")}
        body={
          <ThemedView style={{ gap: 8 }}>
            <ActionMenuItem
              icon="copy-outline"
              label={t("music.duplicate-playlist")}
              onPress={() => {
                if (selectedMenuPlaylist) {
                  void perform(async () => {
                    await duplicatePlaylist(
                      selectedMenuPlaylist.id,
                      t("music.playlist-copy-name", {
                        name: selectedMenuPlaylist.name,
                      }),
                    );
                    setMenuPlaylistId(null);
                    await refreshPlaylists();
                  });
                }
              }}
            />
            <ActionMenuItem
              icon="create-outline"
              label={t("music.rename-playlist")}
              onPress={() => {
                if (selectedMenuPlaylist) {
                  openNameDialog("rename", selectedMenuPlaylist);
                  setMenuPlaylistId(null);
                }
              }}
            />
            <ActionMenuItem
              icon="trash-outline"
              label={t("music.delete-playlist")}
              color={theme.error}
              onPress={() => {
                setDeleteConfirmId(menuPlaylistId);
                setMenuPlaylistId(null);
              }}
            />
          </ThemedView>
        }
      />

      <CustomModal
        open={Boolean(deleteConfirmId)}
        onClose={() => setDeleteConfirmId(null)}
        centered
        title={t("music.delete-playlist")}
        description={t("music.delete-playlist-confirm", {
          name: selectedDeletePlaylist?.name ?? "",
        })}
        buttonTitle={t("music.delete")}
        onConfirm={() =>
          void perform(async () => {
            if (!deleteConfirmId) return;
            await deletePlaylist(deleteConfirmId);
            setDeleteConfirmId(null);
            if (selectedPlaylistId === deleteConfirmId) {
              setSelectedPlaylistId(null);
            }
            await refreshPlaylists();
          })
        }
      />
    </ThemedView>
  );
}

function PlaylistCover({ uri }: { uri: string }) {
  const { motionPreferences, reducedMotion } = useInteractionPreferences();
  const motionSettings = resolveMusicMotionPreferences(
    motionPreferences,
    reducedMotion,
  );
  return (
    <Image
      source={{ uri }}
      style={{ width: "100%", height: "100%" }}
      contentFit="cover"
      transition={
        motionSettings.enabled ? motion.music.artworkCrossfadeDuration : 0
      }
    />
  );
}

function PlaylistIconAction({
  icon,
  label,
  onPress,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  onPress: () => void;
}) {
  const { theme } = useTheme();
  return (
    <IconButton
      onIcon={icon}
      offIcon={icon}
      size={19}
      color={theme.onPrimaryContainer}
      accessibilityLabel={label}
      onPress={onPress}
      animatePress
      hapticFeedback="selection"
      showShadow={false}
      variant="primary"
      touchTargetSize={44}
    />
  );
}

function ActionMenuItem({
  icon,
  label,
  onPress,
  color,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  onPress: () => void;
  color?: string;
}) {
  const { theme } = useTheme();
  return (
    <CommonButton
      iconName={icon}
      iconSize={20}
      text={label}
      variant="secondary"
      accessibilityLabel={label}
      onPress={onPress}
      animatePress
      hapticFeedback="selection"
      style={{
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "flex-start",
        gap: 12,
        padding: 12,
      }}
      iconColor={color ?? theme.onSecondaryContainer}
      textColor={color ?? theme.onSecondaryContainer}
    />
  );
}
