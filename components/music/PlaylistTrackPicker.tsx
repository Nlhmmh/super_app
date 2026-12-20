import CustomButton from "@/components/CustomButton";
import CustomModal from "@/components/CustomModal";
import { ThemedText } from "@/components/ThemedText";
import { ThemedView } from "@/components/ThemedView";
import type { useMusicLibrary } from "@/components/music/useMusicLibrary";
import MusicLibraryControls from "@/components/music/MusicLibraryControls";
import MusicTrackCard from "@/components/music/MusicTrackCard";
import { useCallback, useMemo } from "react";
import { useTranslation } from "react-i18next";
import { FlatList } from "react-native";
import PlaylistEmptyMessage from "./PlaylistEmptyMessage";

export default function PlaylistTrackPicker({
  open,
  onClose,
  library,
  selectedTrackUris,
  busy,
  onConfirm,
  onToggleTrack,
}: {
  open: boolean;
  onClose: () => void;
  library: ReturnType<typeof useMusicLibrary>;
  selectedTrackUris: string[];
  busy: boolean;
  onConfirm: () => void;
  onToggleTrack: (uri: string) => void;
}) {
  const { t } = useTranslation();
  const selection = useMemo(
    () => new Set(selectedTrackUris),
    [selectedTrackUris],
  );
  const favoriteUris = useMemo(
    () => new Set(library.favoriteTrackUris),
    [library.favoriteTrackUris],
  );
  const toggleFavoriteTrack = library.toggleFavoriteTrack;
  const handleToggleFavorite = useCallback(
    (uri: string) => {
      void toggleFavoriteTrack(uri);
    },
    [toggleFavoriteTrack],
  );
  const handlePressTrack = useCallback(
    (track: { uri: string }) => onToggleTrack(track.uri),
    [onToggleTrack],
  );
  return (
    <CustomModal
      open={open}
      onClose={onClose}
      centered
      flexStart
      title={t("music.add-tracks")}
      buttonTitle={t("music.add-selected-tracks", {
        count: selectedTrackUris.length,
      })}
      buttonLoading={busy}
      onConfirm={onConfirm}
      body={
        <ThemedView style={{ height: 480, gap: 10 }}>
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
            onToggleFavorites={() =>
              library.setShowFavoritesOnly(!library.showFavoritesOnly)
            }
            viewMode={library.viewMode}
            setViewMode={library.setViewMode}
            showViewModeControls={false}
          />
          {library.permissionGranted === false ? (
            <ThemedView style={{ gap: 12, padding: 16 }}>
              <ThemedText>{t("music.permission-description")}</ThemedText>
              <CustomButton
                title={t("music.grant-permission")}
                onPress={() => void library.requestMusicPermission()}
              />
            </ThemedView>
          ) : (
            <FlatList
              data={library.visibleTracks}
              keyExtractor={(track) => track.uri}
              style={{ flex: 1 }}
              contentContainerStyle={{ gap: 8, paddingBottom: 8 }}
              keyboardShouldPersistTaps="handled"
              renderItem={({ item }) => (
                <MusicTrackCard
                  track={item}
                  layout="list"
                  isCurrent={false}
                  isPlaying={false}
                  isLoading={false}
                  isFavorite={favoriteUris.has(item.uri)}
                  favoritesLoaded={library.favoritesLoaded}
                  isVisible
                  animateEntrance={false}
                  entranceDelay={0}
                  isSelected={selection.has(item.uri)}
                  hideMoreActions
                  onPressTrack={handlePressTrack}
                  onToggleFavoriteTrack={handleToggleFavorite}
                  onMoreActions={() => undefined}
                />
              )}
              ListEmptyComponent={
                <PlaylistEmptyMessage
                  title={t("music.library-tracks-empty-title")}
                  description={t("music.library-tracks-empty-description")}
                />
              }
            />
          )}
        </ThemedView>
      }
    />
  );
}
