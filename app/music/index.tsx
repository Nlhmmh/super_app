import BackBtnWithTitle from "@/components/BackBtnWithTitle";
import MusicPageNav from "@/components/music/MusicPageNav";
import MusicLibraryControls from "@/components/music/MusicLibraryControls";
import MusicLibraryList from "@/components/music/MusicLibraryList";
import { useMusicLibrary } from "@/components/music/useMusicLibrary";
import { ThemedView } from "@/components/ThemedView";
import { useAudioPlayer, type AudioTrack } from "@/contexts";
import { askNotificationPermission } from "@/utils/permission";
import { useCallback, useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import { Alert, Platform } from "react-native";
import { getMusicDatabase } from "@/services/music/musicDatabase";
import { useFeatureUsage } from "@/features/useFeatureUsage";
import { useMusicTaggingContextOptional } from "@/contexts/MusicTaggingContext";
import { useInteractionPreferences } from "@/contexts/InteractionPreferencesContext";
import { motion, resolveMusicMotionPreferences } from "@/theme/motion";
import Animated, { FadeInDown } from "react-native-reanimated";

const MusicPlayerPage = () => {
  useFeatureUsage("music");
  const { t } = useTranslation();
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

  useEffect(() => {
    tagging?.registerLibraryTracks(library.tracks, library.favoriteTrackUris);
  }, [library.tracks, library.favoriteTrackUris, tagging]);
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
  const {
    favoriteTracks,
    libraryTracks,
    lookupArtistForTrack,
    permissionGranted,
    requestMusicPermission,
    scanMusicLibrary,
    setShowFavoritesOnly,
    showFavoritesOnly,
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

  const toggleFavoritesView = useCallback(() => {
    const shouldShowFavorites = !showFavoritesOnly;
    setShowFavoritesOnly(shouldShowFavorites);
    if (shouldShowFavorites) {
      void replaceQueue(favoriteTracks);
    }
  }, [
    favoriteTracks,
    setShowFavoritesOnly,
    showFavoritesOnly,
    replaceQueue,
  ]);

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
        <BackBtnWithTitle title={t("home.music-player")} />
      </Animated.View>
      <ThemedView style={{ flex: 1, padding: 12 }}>
        <Animated.View
          entering={
            motionSettings.entranceAnimations
              ? FadeInDown.duration(motion.music.playlistTransitionDuration)
                  .delay(motion.music.staggerDelay)
              : undefined
          }
        >
          <MusicPageNav />
          <MusicLibraryControls
            searchText={library.searchText}
            setSearchText={library.handleSearchChange}
            trackCount={library.visibleTracks.length}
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
            onOpenSmartTagger={
              tagging ? () => tagging.openOrganize() : undefined
            }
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
          loading={library.loading}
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
        />
      </ThemedView>
    </ThemedView>
  );
};

export default MusicPlayerPage;
