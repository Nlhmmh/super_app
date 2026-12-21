import CustomModal from "@/components/CustomModal";
import CustomButton from "@/components/CustomButton";
import { TextType, ThemedText } from "@/components/ThemedText";
import type { AudioTrack } from "@/contexts";
import { Ionicons } from "@expo/vector-icons";
import { useEffect, useState } from "react";
import { ActivityIndicator, Alert, FlatList, View } from "react-native";
import { useTranslation } from "react-i18next";
import TouchableOpacity from "@/components/PressedButton";
import { useTheme } from "@/theme/ThemeContext";
import {
  addTracksToPlaylist,
  createPlaylist,
  listPlaylists,
  type Playlist,
} from "@/services/music/playlistStore";
import MusicActionSheet, {
  type MusicActionSheetItem,
} from "./MusicActionSheet";
import MusicTrackArtwork from "./MusicTrackArtwork";
import { getMusicDisplayTitle } from "./musicLibraryUtils";
import CreatePlaylistEmptyState from "./CreatePlaylistEmptyState";
import { useMusicTaggingContextOptional } from "@/contexts/MusicTaggingContext";

type MusicTrackActionsSheetProps = {
  open: boolean;
  track: AudioTrack | null;
  onClose: () => void;
  onTrackDetails: () => void;
  onPlayNext: () => void;
  onAddToQueue: () => void;
  onDeleteFromDevice: (track: AudioTrack) => void;
};

export default function MusicTrackActionsSheet({
  open,
  track,
  onClose,
  onTrackDetails,
  onPlayNext,
  onAddToQueue,
  onDeleteFromDevice,
}: MusicTrackActionsSheetProps) {
  const { t } = useTranslation();
  const { theme } = useTheme();
  const tagging = useMusicTaggingContextOptional();
  const [playlistOpen, setPlaylistOpen] = useState(false);
  const [playlists, setPlaylists] = useState<Playlist[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [actionError, setActionError] = useState(false);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [addingToPlaylist, setAddingToPlaylist] = useState(false);

  useEffect(() => {
    if (!playlistOpen) return;
    let active = true;
    setLoading(true);
    setLoadError(false);
    void listPlaylists()
      .then((items) => {
        if (active) setPlaylists(items);
      })
      .catch((error: unknown) => {
        console.error("Could not load playlists for track actions:", error);
        if (active) setLoadError(true);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [loadAttempt, playlistOpen]);

  const addTrackToPlaylist = async (playlist: Playlist) => {
    if (!track) return;
    setAddingToPlaylist(true);
    setActionError(false);
    try {
      await addTracksToPlaylist(playlist.id, [track]);
      setPlaylistOpen(false);
      Alert.alert(
        t("music.playlist-add-success-title"),
        t("music.playlist-add-success-message", {
          track: track.title ?? track.uri.split("/").pop() ?? track.uri,
          playlist: playlist.name,
        }),
      );
    } catch (error) {
      console.error("Could not add track from library actions:", error);
      setActionError(true);
    } finally {
      setAddingToPlaylist(false);
    }
  };

  const playbackActions: MusicActionSheetItem[] = [
    {
      key: "play-next",
      icon: "play-skip-forward-outline",
      label: t("music.play-next"),
      onPress: () => {
        onClose();
        onPlayNext();
      },
    },
    {
      key: "add-to-queue",
      icon: "list-outline",
      label: t("music.add-to-queue"),
      onPress: () => {
        onClose();
        onAddToQueue();
      },
    },
  ];
  const libraryActions: MusicActionSheetItem[] = [
    {
      key: "add-to-playlist",
      icon: "albums-outline",
      label: t("music.add-to-playlist"),
      onPress: () => {
        setActionError(false);
        setPlaylistOpen(true);
      },
    },
    {
      key: "details",
      icon: "information-circle-outline",
      label: t("music.track-details"),
      onPress: () => {
        onClose();
        onTrackDetails();
      },
    },
  ];
  const metadataActions: MusicActionSheetItem[] =
    tagging && track
      ? [
          {
            key: "fix-with-ai",
            icon: "sparkles-outline",
            label: t("music.ai-tagger-fix-action"),
            onPress: () => {
              onClose();
              tagging.fixTrackWithAi(track);
            },
          },
          {
            key: "edit-metadata",
            icon: "create-outline",
            label: t("music.ai-tagger-edit-action"),
            onPress: () => {
              onClose();
              tagging.editTrackMetadata(track);
            },
          },
          ...(tagging.hasMetadataOverride(track.uri)
            ? [
                {
                  key: "restore-original",
                  icon: "arrow-undo-outline" as const,
                  label: t("music.ai-tagger-restore-action"),
                  onPress: () => {
                    onClose();
                    tagging.restoreTrackMetadata(track);
                  },
                },
              ]
            : []),
        ]
      : [];
  // Kept in its own group below the metadata actions so a permanent file
  // deletion is never one scroll away from the everyday actions.
  const deleteActions: MusicActionSheetItem[] = track
    ? [
        {
          key: "delete-from-device",
          icon: "trash-outline",
          label: t("music.delete-from-device"),
          destructive: true,
          onPress: () => {
            onClose();
            onDeleteFromDevice(track);
          },
        },
      ]
    : [];
  const groups = [
    playbackActions,
    libraryActions,
    metadataActions,
    deleteActions,
  ].filter((group) => group.length > 0);

  return (
    <>
      <MusicActionSheet
        open={open && !playlistOpen}
        onClose={onClose}
        groups={groups}
        header={
          track ? (
            <View
              style={{ flexDirection: "row", alignItems: "center", gap: 12 }}
            >
              <MusicTrackArtwork
                uri={track.uri}
                artwork={track.artwork}
                size={52}
                borderRadius={10}
                recyclingKey={track.uri}
              />
              <View style={{ flex: 1, minWidth: 0 }}>
                <ThemedText type={TextType.M} bold numberOfLines={2}>
                  {getMusicDisplayTitle(
                    track.title,
                    track.metadataOverridden === true,
                  )}
                </ThemedText>
                <ThemedText
                  type={TextType.SM}
                  oneLineMode
                  style={{ color: theme.textTint }}
                >
                  {track.artist || t("music.unknown-artist")}
                </ThemedText>
              </View>
            </View>
          ) : (
            <ThemedText type={TextType.M} bold>
              {t("music.track-actions")}
            </ThemedText>
          )
        }
      />
      <CustomModal
        open={open && playlistOpen}
        onClose={() => setPlaylistOpen(false)}
        title={t("music.add-to-playlist")}
        centered
        flexStart
        errMsg={
          actionError
            ? t("music.playlist-action-error")
            : loadError
              ? t("music.playlists-load-error")
              : undefined
        }
        body={
          loading ? (
            <ActivityIndicator
              color={theme.primary}
              style={{ paddingVertical: 24 }}
            />
          ) : loadError ? (
            <CustomButton
              title={t("music.retry")}
              variant="secondary"
              size="small"
              textType={TextType.LINK}
              showShadow={false}
              pressedBackgroundColor={theme.primaryContainer}
              onPress={() => setLoadAttempt((attempt) => attempt + 1)}
              style={{
                minHeight: 44,
                alignSelf: "flex-end",
              }}
            />
          ) : playlists.length === 0 ? (
            <CreatePlaylistEmptyState
              onCreate={async (name) => {
                if (!track) throw new Error("No track selected");
                const playlistId = await createPlaylist(name);
                await addTracksToPlaylist(playlistId, [track]);
                setPlaylistOpen(false);
                Alert.alert(
                  t("music.playlist-add-success-title"),
                  t("music.playlist-add-success-message", {
                    track:
                      track.title ?? track.uri.split("/").pop() ?? track.uri,
                    playlist: name,
                  }),
                );
              }}
            />
          ) : (
            <FlatList
              data={playlists}
              keyExtractor={(item) => item.id}
              style={{ maxHeight: 420 }}
              renderItem={({ item }) => (
                <TouchableOpacity
                  accessibilityRole="button"
                  accessibilityLabel={item.name}
                  disabled={addingToPlaylist}
                  accessibilityState={{
                    disabled: addingToPlaylist,
                    busy: addingToPlaylist,
                  }}
                  showShadow={false}
                  pressedBackgroundColor={theme.primaryContainer}
                  onPress={() => void addTrackToPlaylist(item)}
                  style={{
                    minHeight: 48,
                    flexDirection: "row",
                    alignItems: "center",
                    gap: 12,
                    paddingVertical: 8,
                    paddingHorizontal: 12,
                    marginBottom: 6,
                    borderRadius: 12,
                    backgroundColor: theme.secondaryContainer,
                  }}
                >
                  <Ionicons
                    name="musical-notes-outline"
                    size={22}
                    color={theme.primary}
                  />
                  <ThemedText bold style={{ flex: 1 }}>
                    {item.name}
                  </ThemedText>
                  {addingToPlaylist ? (
                    <ActivityIndicator color={theme.primary} />
                  ) : (
                    <Ionicons name="add" size={22} color={theme.onBackground} />
                  )}
                </TouchableOpacity>
              )}
            />
          )
        }
      />
    </>
  );
}
