import BackBtnWithTitle from "@/components/BackBtnWithTitle";
import MusicPageNav from "@/components/music/MusicPageNav";
import MusicLibraryControls from "@/components/music/MusicLibraryControls";
import MusicLibraryList from "@/components/music/MusicLibraryList";
import { useMusicLibrary } from "@/components/music/useMusicLibrary";
import { ThemedView } from "@/components/ThemedView";
import { useAudioPlayer, type AudioTrack } from "@/contexts";
import { askNotificationPermission } from "@/utils/permission";
import { useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import { Alert, Platform } from "react-native";
import { useFeatureUsage } from "@/features/useFeatureUsage";

const MusicPlayerPage = () => {
  useFeatureUsage("music");
  const { t } = useTranslation();
  const library = useMusicLibrary();
  const {
    currentTrack,
    isPlaying,
    isLoading: playerLoading,
    error: playerError,
    play,
    pause,
    replaceQueue,
    addToQueue,
  } = useAudioPlayer();
  const { libraryTracks, scanMusicLibrary } = library;
  const lastPlaybackErrorRef = useRef<string | null>(null);
  const currentMusicTrack =
    currentTrack?.kind === "music" || !currentTrack?.station
      ? currentTrack
      : null;

  const requestNotificationPermission = () =>
    askNotificationPermission(
      t("music.notification-permission-title"),
      t("music.notification-permission-message"),
    );

  const playTrack = async (track: AudioTrack) => {
    if (currentTrack?.uri === track.uri) {
      if (isPlaying) {
        await pause();
      } else {
        const playback = play(track, undefined, requestNotificationPermission);
        library.lookupArtistForTrack(track);
        await playback;
      }
      return;
    }
    const playback = play(
      track,
      library.visibleTracks,
      requestNotificationPermission,
    );
    library.lookupArtistForTrack(track);
    await playback;
  };

  const retryLibraryLoad = () => {
    if (library.permissionGranted) {
      void library.scanMusicLibrary(true);
    } else {
      void library.requestMusicPermission();
    }
  };

  const queueTrack = async (track: AudioTrack, playNext: boolean) => {
    try {
      await addToQueue(track, playNext);
    } catch (error) {
      console.error("Could not update the music queue from library:", error);
      Alert.alert(t("general.error"), t("music.queue-action-error"));
    }
  };

  const toggleFavoritesView = () => {
    const shouldShowFavorites = !library.showFavoritesOnly;
    library.setShowFavoritesOnly(shouldShowFavorites);
    if (shouldShowFavorites) {
      void replaceQueue(library.favoriteTracks);
    }
  };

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
      <BackBtnWithTitle title={t("home.music-player")} />
      <ThemedView style={{ flex: 1, padding: 12 }}>
        <MusicPageNav />
        <MusicLibraryControls
          searchText={library.searchText}
          setSearchText={library.handleSearchChange}
          trackCount={
            library.showFavoritesOnly
              ? library.favoriteTracks.length
              : library.tracks.length
          }
          sortMode={library.sortMode}
          sortOptions={library.sortOptions}
          onSortChange={library.handleSortChange}
          hideShortTracks={library.hideShortTracks}
          setHideShortTracks={library.setHideShortTracks}
          hideTracksUnder30Seconds={library.hideTracksUnder30Seconds}
          setHideTracksUnder30Seconds={library.setHideTracksUnder30Seconds}
          hideCallRecordings={library.hideCallRecordings}
          setHideCallRecordings={library.setHideCallRecordings}
          showFavoritesOnly={library.showFavoritesOnly}
          favoritesLoaded={library.favoritesLoaded}
          onToggleFavorites={toggleFavoritesView}
          viewMode={library.viewMode}
          setViewMode={library.setViewMode}
        />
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
          loading={library.loading}
          refreshing={library.refreshing}
          scanning={library.scanning}
          error={library.error}
          onRequestPermission={() => void library.requestMusicPermission()}
          onToggleFavoriteTrack={(uri) => void library.toggleFavoriteTrack(uri)}
          onRefresh={library.handleRefresh}
          onRetryEmpty={retryLibraryLoad}
          onRetryWithTracks={() => void library.scanMusicLibrary(true)}
          onLoadMore={library.handleLoadMore}
          onPressTrack={(track) => void playTrack(track)}
          onPlayNext={(track) => void queueTrack(track, true)}
          onAddToQueue={(track) => void queueTrack(track, false)}
        />
      </ThemedView>
    </ThemedView>
  );
};

export default MusicPlayerPage;
