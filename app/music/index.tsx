import BackBtnWithTitle from "@/components/BackBtnWithTitle";
import IconButton from "@/components/IconButton";
import MusicLibraryControls from "@/components/music/MusicLibraryControls";
import MusicLibraryList from "@/components/music/MusicLibraryList";
import { useMusicLibrary } from "@/components/music/useMusicLibrary";
import { ThemedView } from "@/components/ThemedView";
import { useAudioPlayer, type AudioTrack } from "@/contexts";
import { useDownloadManager } from "@/contexts/DownloadManagerContext";
import { getMusicDisplayTitle } from "@/components/music/musicDisplayUtils";
import {
  deleteTrackAudioFile,
  findCompletedMediaDownloadForTrack,
  isTrackFileDeleted,
} from "@/services/music/trackDeletion";
import {
  createPlaylist,
  removeTrackFromAllPlaylists,
} from "@/services/music/playlistStore";
import { deleteMetadataOverride } from "@/services/music/ai-tagging/metadataOverrideStore";
import { deleteTaggingRecordsForTrack } from "@/services/music/ai-tagging/musicTaggingStore";
import {
  deleteCachedArtist,
  saveCache,
} from "@/services/music/artist/artistCache";
import { removeMediaDownloadsByFileUri } from "@/services/media-tools/mediaDatabase";
import { getMediaStoreAssetId } from "@/utils/trackDeletion";
import { askNotificationPermission } from "@/utils/permission";
import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Alert, Keyboard, Platform } from "react-native";
import PlaylistNameDialog from "@/components/music/PlaylistNameDialog";
import { getMusicDatabase } from "@/services/music/musicDatabase";
import { useFeatureUsage } from "@/features/useFeatureUsage";
import { useMusicTaggingContextOptional } from "@/contexts/MusicTaggingContext";
import { useInteractionPreferences } from "@/contexts/InteractionPreferencesContext";
import { motion, resolveMusicMotionPreferences } from "@/theme/motion";
import { useTheme } from "@/theme/ThemeContext";
import { router, useFocusEffect, usePathname } from "expo-router";
import Animated, { FadeInDown } from "react-native-reanimated";

const MusicPlayerPage = () => {
  useFeatureUsage("music");
  const { t } = useTranslation();
  const { theme } = useTheme();
  const pathname = usePathname();
  const { motionPreferences, reducedMotion } = useInteractionPreferences();
  const motionSettings = resolveMusicMotionPreferences(
    motionPreferences,
    reducedMotion,
  );
  const library = useMusicLibrary();

  // Warm the SQLite connection so Playlists and Insights open without the
  // first-use database setup delay.
  useEffect(() => {
    void getMusicDatabase().catch(() => undefined);
  }, []);
  const tagging = useMusicTaggingContextOptional();

  // Library-level Smart Tagger operations follow the selected library or
  // playlist scope.
  useEffect(() => {
    tagging?.registerLibraryTracks(
      library.collectionTracks,
      library.favoriteTrackUris,
    );
  }, [library.collectionTracks, library.favoriteTrackUris, tagging]);
  const {
    currentTrack,
    isPlaying,
    isLoading: playerLoading,
    error: playerError,
    play,
    pause,
    addToQueue,
    removeTrackForDeletion,
  } = useAudioPlayer();
  const downloads = useDownloadManager();
  const {
    libraryTracks,
    lookupArtistForTrack,
    permissionGranted,
    refreshPlaylists,
    removeTrackFromLibrary,
    requestMusicPermission,
    scanMusicLibrary,
    toggleFavoriteTrack: toggleLibraryFavoriteTrack,
    visibleTracks,
  } = library;
  const lastPlaybackErrorRef = useRef<string | null>(null);
  const currentMusicTrack =
    currentTrack?.kind === "music" || !currentTrack?.station
      ? currentTrack
      : null;

  const requestNotificationPermission = useCallback(() =>
    askNotificationPermission(
      t("music.notification-permission-title"),
      t("music.notification-permission-message"),
    ), [t]);

  const playTrack = useCallback(async (track: AudioTrack) => {
    if (currentTrack?.uri === track.uri) {
      if (isPlaying) {
        await pause();
      } else {
        const playback = play(track, undefined, requestNotificationPermission);
        lookupArtistForTrack(track);
        await playback;
      }
      return;
    }
    const playback = play(
      track,
      visibleTracks,
      requestNotificationPermission,
    );
    lookupArtistForTrack(track);
    await playback;
  }, [
    currentTrack?.uri,
    isPlaying,
    lookupArtistForTrack,
    visibleTracks,
    pause,
    play,
    requestNotificationPermission,
  ]);

  const retryLibraryLoad = useCallback(() => {
    if (permissionGranted) {
      void scanMusicLibrary(true);
    } else {
      void requestMusicPermission();
    }
  }, [permissionGranted, requestMusicPermission, scanMusicLibrary]);

  const queueTrack = useCallback(async (track: AudioTrack, playNext: boolean) => {
    try {
      await addToQueue(track, playNext);
    } catch (error) {
      console.error("Could not update the music queue from library:", error);
      Alert.alert(t("general.error"), t("music.queue-action-error"));
    }
  }, [addToQueue, t]);

  const requestLibraryPermission = useCallback(
    () => void requestMusicPermission(),
    [requestMusicPermission],
  );
  const retryLibraryWithTracks = useCallback(
    () => void scanMusicLibrary(true),
    [scanMusicLibrary],
  );
  const pressTrack = useCallback(
    (track: AudioTrack) => void playTrack(track),
    [playTrack],
  );
  const playTrackNext = useCallback(
    (track: AudioTrack) => void queueTrack(track, true),
    [queueTrack],
  );
  const addTrackToQueue = useCallback(
    (track: AudioTrack) => void queueTrack(track, false),
    [queueTrack],
  );

  const toggleFavoriteTrack = useCallback(
    (uri: string) => void toggleLibraryFavoriteTrack(uri),
    [toggleLibraryFavoriteTrack],
  );

  // Expandable header search. Closing clears only the query; the other
  // library filters stay as they are, and the library is never remounted.
  const [searchOpen, setSearchOpen] = useState(false);
  const openSearch = useCallback(() => setSearchOpen(true), []);
  const closeSearch = useCallback(() => {
    setSearchOpen(false);
    library.handleSearchChange("");
    Keyboard.dismiss();
  }, [library]);

  // Playlists may change on the management screen while this page stays in
  // the stack; refresh the selector catalog whenever the page is focused.
  useFocusEffect(
    useCallback(() => {
      void refreshPlaylists();
    }, [refreshPlaylists]),
  );

  const [createPlaylistOpen, setCreatePlaylistOpen] = useState(false);
  const [createPlaylistBusy, setCreatePlaylistBusy] = useState(false);
  const [createPlaylistError, setCreatePlaylistError] = useState("");
  const createNewPlaylist = useCallback(
    async (name: string) => {
      setCreatePlaylistBusy(true);
      setCreatePlaylistError("");
      try {
        await createPlaylist(name);
        setCreatePlaylistOpen(false);
        await refreshPlaylists();
      } catch (error) {
        console.error("Could not create playlist from the music player:", error);
        setCreatePlaylistError(t("music.playlist-action-error"));
      } finally {
        setCreatePlaylistBusy(false);
      }
    },
    [refreshPlaylists, t],
  );

  const headerActions = (
    <>
      {[
        {
          key: "search",
          onIcon: "search" as const,
          offIcon: "search-outline" as const,
          selected: searchOpen,
          label: t("music.search-songs"),
          onPress: () => (searchOpen ? closeSearch() : openSearch()),
        },
        {
          key: "insights",
          onIcon: "stats-chart-outline" as const,
          offIcon: "stats-chart-outline" as const,
          selected: pathname === "/music/insights",
          label: t("music.insights"),
          onPress: () => router.push("/music/insights"),
        },
      ].map((action) => (
        <IconButton
          key={action.key}
          isOn={action.selected}
          onIcon={action.onIcon}
          offIcon={action.offIcon}
          size={22}
          touchTargetSize={44}
          accessibilityLabel={action.label}
          accessibilityState={{ selected: action.selected }}
          onPress={action.onPress}
          animatePress
          hapticFeedback="selection"
          showShadow={false}
          color={action.selected ? theme.primary : theme.onBackground}
        />
      ))}
    </>
  );

  const deletingTrackRef = useRef(false);
  const performTrackDeletion = useCallback(
    async (track: AudioTrack) => {
      if (deletingTrackRef.current) return;
      deletingTrackRef.current = true;
      try {
        // Files published by Media Tools are deleted through the download
        // manager so its database row, native job and in-memory list stay
        // in sync; every other file goes through MediaStore, where Android
        // shows its own deletion confirmation for files the app does not
        // own. Either way the deletion is verified before any application
        // record is touched.
        const mediaDownload = await findCompletedMediaDownloadForTrack(
          track,
        ).catch(() => null);
        if (mediaDownload) {
          await downloads.delete(mediaDownload.id, true);
          if (!(await isTrackFileDeleted(track))) {
            throw new Error(
              "The audio file still exists after the deletion request.",
            );
          }
        } else {
          const outcome = await deleteTrackAudioFile(track);
          if (outcome === "cancelled") return;
        }

        try {
          await removeTrackForDeletion(track.uri);
        } catch (playbackError) {
          console.error(
            "Failed to sync playback after track deletion:",
            playbackError,
          );
        }
        removeTrackFromLibrary(track.uri);

        const cleanups: [string, Promise<void>][] = [
          ["playlists", removeTrackFromAllPlaylists(track.uri)],
          ["metadata override", deleteMetadataOverride(track.uri)],
          ["tagging records", deleteTaggingRecordsForTrack(track.uri)],
          [
            "media tools records",
            removeMediaDownloadsByFileUri(
              track.uri,
              getMediaStoreAssetId(track) ?? undefined,
            ),
          ],
          [
            "artist cache",
            (async () => {
              deleteCachedArtist(track.uri);
              await saveCache();
            })(),
          ],
        ];
        const results = await Promise.allSettled(
          cleanups.map(([, cleanup]) => cleanup),
        );
        results.forEach((result, index) => {
          if (result.status === "rejected") {
            console.error(
              `Track deletion cleanup failed (${cleanups[index]?.[0] ?? "unknown"}):`,
              result.reason,
            );
          }
        });
        // Playlist track counts changed; keep the library selector in sync.
        void refreshPlaylists();

        Alert.alert(t("music.delete-from-device-success"));
      } catch (error) {
        console.error("Failed to delete track from device:", error);
        Alert.alert(t("general.error"), t("music.delete-from-device-error"));
      } finally {
        deletingTrackRef.current = false;
      }
    },
    [
      downloads,
      refreshPlaylists,
      removeTrackForDeletion,
      removeTrackFromLibrary,
      t,
    ],
  );

  const deleteTrackFromDevice = useCallback(
    (track: AudioTrack) => {
      const title =
        getMusicDisplayTitle(track.title, track.metadataOverridden === true) ||
        track.filename ||
        track.uri.split("/").pop() ||
        track.uri;
      Alert.alert(
        t("music.delete-from-device-title"),
        t("music.delete-from-device-message", { title }),
        [
          { text: t("general.cancel"), style: "cancel" },
          {
            text: t("music.delete"),
            style: "destructive",
            onPress: () => void performTrackDeletion(track),
          },
        ],
      );
    },
    [performTrackDeletion, t],
  );

  useEffect(() => {
    if (!playerError) {
      lastPlaybackErrorRef.current = null;
      return;
    }
    if (!currentMusicTrack || lastPlaybackErrorRef.current === playerError) {
      return;
    }
    lastPlaybackErrorRef.current = playerError;
    Alert.alert(t("general.error"), t("music.playback-error"));
    if (
      Platform.OS === "android" &&
      libraryTracks.some((track) => track.uri === currentMusicTrack.uri)
    ) {
      void scanMusicLibrary();
    }
  }, [currentMusicTrack, libraryTracks, scanMusicLibrary, playerError, t]);

  return (
    <ThemedView style={{ flex: 1 }} useTheme>
      <Animated.View
        entering={
          motionSettings.entranceAnimations
            ? FadeInDown.duration(motion.music.playlistTransitionDuration)
            : undefined
        }
      >
        <BackBtnWithTitle
          title={t("home.music-player")}
          rightElement={headerActions}
        />
      </Animated.View>
      <ThemedView
        style={{ flex: 1, paddingHorizontal: 12, paddingBottom: 12 }}
      >
        <Animated.View
          entering={
            motionSettings.entranceAnimations
              ? FadeInDown.duration(motion.music.playlistTransitionDuration)
                  .delay(motion.music.staggerDelay)
              : undefined
          }
        >
          <MusicLibraryControls
            searchText={library.searchText}
            setSearchText={library.handleSearchChange}
            trackCount={library.visibleTracks.length}
            sortMode={library.sortMode}
            sortOptions={library.sortOptions}
            onSortChange={library.handleSortChange}
            minimumDurationSeconds={library.minimumDurationSeconds}
            setMinimumDurationSeconds={library.setMinimumDurationSeconds}
            hideCallRecordings={library.hideCallRecordings}
            setHideCallRecordings={library.setHideCallRecordings}
            activeFilterCount={library.activeFilterCount}
            onResetFilters={library.resetMusicFilters}
            showFavoritesOnly={library.showFavoritesOnly}
            favoritesLoaded={library.favoritesLoaded}
            librarySelector={{
              selection: library.librarySelection,
              label: library.selectedLibraryLabel,
              playlists: library.playlists,
              playlistsLoading: library.playlistsLoading,
              allSongsCount: library.allSongsCount,
              favoritesCount: library.favoritesCount,
              onSelect: library.selectLibrary,
              onRefresh: () => void refreshPlaylists(),
              onCreatePlaylist: () => {
                setCreatePlaylistError("");
                setCreatePlaylistOpen(true);
              },
              onManagePlaylists: () => router.push("/music/playlists"),
            }}
            viewMode={library.viewMode}
            setViewMode={library.setViewMode}
            onOpenSmartTagger={
              tagging ? () => tagging.openOrganize() : undefined
            }
            searchOpen={searchOpen}
            onCloseSearch={closeSearch}
          />
        </Animated.View>
        <MusicLibraryList
          tracks={library.displayedTracks}
          totalTrackCount={library.tracks.length}
          libraryTrackCount={library.libraryTracks.length}
          favoriteTrackUris={library.favoriteTrackUris}
          favoriteTrackCount={library.favoriteTracks.length}
          favoritesLoaded={library.favoritesLoaded}
          showFavoritesOnly={library.showFavoritesOnly}
          currentTrack={currentMusicTrack}
          isPlaying={isPlaying}
          playerLoading={playerLoading}
          viewMode={library.viewMode}
          permissionGranted={library.permissionGranted}
          canAskPermission={library.canAskPermission}
          loading={library.loading || library.playlistTracksLoading}
          refreshing={library.refreshing}
          scanning={library.scanning}
          error={library.error}
          onRequestPermission={requestLibraryPermission}
          onToggleFavoriteTrack={toggleFavoriteTrack}
          onRefresh={library.handleRefresh}
          onRetryEmpty={retryLibraryLoad}
          onRetryWithTracks={retryLibraryWithTracks}
          onLoadMore={library.handleLoadMore}
          hasMoreTracks={library.displayLimit < library.visibleTracks.length}
          onPressTrack={pressTrack}
          onPlayNext={playTrackNext}
          onAddToQueue={addTrackToQueue}
          onDeleteFromDevice={deleteTrackFromDevice}
          emptyTitle={
            library.librarySelection.type === "playlist" &&
            library.collectionTracks.length === 0
              ? t("music.playlist-empty-title")
              : undefined
          }
          emptyDescription={
            library.librarySelection.type === "playlist" &&
            library.collectionTracks.length === 0
              ? t("music.playlist-empty-description")
              : undefined
          }
        />
      </ThemedView>
      <PlaylistNameDialog
        open={createPlaylistOpen}
        mode="create"
        busy={createPlaylistBusy}
        externalError={createPlaylistError || undefined}
        onClose={() => {
          setCreatePlaylistOpen(false);
          setCreatePlaylistError("");
        }}
        onSubmit={(name) => void createNewPlaylist(name)}
      />
    </ThemedView>
  );
};

export default MusicPlayerPage;
