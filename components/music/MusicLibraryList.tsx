import Loading from "@/components/Loading";
import { TextType, ThemedText } from "@/components/ThemedText";
import { ThemedView } from "@/components/ThemedView";
import type { AudioTrack } from "@/contexts";
import { useTheme } from "@/theme/ThemeContext";
import { ActivityIndicator, FlatList, Linking, Platform } from "react-native";
import TouchableOpacity from "@/components/PressedButton";
import { useTranslation } from "react-i18next";
import MusicTrackCard from "./MusicTrackCard";
import MusicTrackActionsSheet from "./MusicTrackActionsSheet";
import MusicTrackDetailsSheet from "./MusicTrackDetailsSheet";
import { EmptyMusicState, PermissionState } from "./MusicLibraryStates";
import type { IndexedMusicTrack } from "./musicLibraryUtils";
import { useState } from "react";

type MusicLibraryListProps = {
  tracks: IndexedMusicTrack[];
  totalTrackCount: number;
  libraryTrackCount: number;
  favoriteTrackUris: string[];
  favoriteTrackCount: number;
  favoritesLoaded: boolean;
  showFavoritesOnly: boolean;
  currentTrack: AudioTrack | null;
  isPlaying: boolean;
  playerLoading: boolean;
  viewMode: "grid" | "list";
  permissionGranted: boolean | null;
  canAskPermission: boolean;
  loading: boolean;
  refreshing: boolean;
  scanning: boolean;
  error: boolean;
  onRequestPermission: () => void;
  onToggleFavoriteTrack: (uri: string) => void;
  onRefresh: () => void;
  onRetryEmpty: () => void;
  onRetryWithTracks: () => void;
  onLoadMore: () => void;
  onPressTrack: (track: AudioTrack) => void;
  onPlayNext: (track: AudioTrack) => void;
  onAddToQueue: (track: AudioTrack) => void;
};

const MusicLibraryList = ({
  tracks,
  totalTrackCount,
  libraryTrackCount,
  favoriteTrackUris,
  favoriteTrackCount,
  favoritesLoaded,
  showFavoritesOnly,
  currentTrack,
  isPlaying,
  playerLoading,
  viewMode,
  permissionGranted,
  canAskPermission,
  loading,
  refreshing,
  scanning,
  error,
  onRequestPermission,
  onToggleFavoriteTrack,
  onRefresh,
  onRetryEmpty,
  onRetryWithTracks,
  onLoadMore,
  onPressTrack,
  onPlayNext,
  onAddToQueue,
}: MusicLibraryListProps) => {
  const { t } = useTranslation();
  const { theme } = useTheme();
  const [selectedTrack, setSelectedTrack] = useState<AudioTrack | null>(null);
  const [actionsOpen, setActionsOpen] = useState(false);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const showPermissionLoading =
    Platform.OS === "android" &&
    permissionGranted === null &&
    libraryTrackCount === 0;
  const showPermissionState =
    Platform.OS === "android" && permissionGranted === false && !error;
  const showTrackList =
    permissionGranted === true ||
    Platform.OS !== "android" ||
    libraryTrackCount > 0;

  return (
    <>
      {showPermissionLoading && <Loading />}
      {showPermissionState && (
        <PermissionState
          title={t("music.permission-needed")}
          description={t("music.permission-description")}
          buttonText={
            canAskPermission
              ? t("music.grant-permission")
              : t("music.open-settings")
          }
          onPress={() =>
            canAskPermission
              ? onRequestPermission()
              : void Linking.openSettings()
          }
        />
      )}
      {showTrackList && (
        <FlatList
          key={viewMode}
          data={tracks}
          numColumns={viewMode === "grid" ? 2 : 1}
          columnWrapperStyle={
            viewMode === "grid"
              ? { justifyContent: "space-between" }
              : undefined
          }
          keyExtractor={(track) => track.uri}
          renderItem={({ item: track }) => (
            <MusicTrackCard
              track={track}
              layout={viewMode}
              isCurrent={currentTrack?.uri === track.uri}
              isPlaying={isPlaying && currentTrack?.uri === track.uri}
              isLoading={playerLoading && currentTrack?.uri === track.uri}
              isFavorite={favoriteTrackUris.includes(track.uri)}
              favoritesLoaded={favoritesLoaded}
              onPress={() => onPressTrack(track)}
              onToggleFavorite={() => onToggleFavoriteTrack(track.uri)}
              onMoreActions={() => {
                setSelectedTrack(track);
                setActionsOpen(true);
              }}
            />
          )}
          contentContainerStyle={{
            flexGrow: 1,
            gap: 12,
            paddingBottom: 200,
          }}
          refreshing={refreshing}
          onRefresh={Platform.OS === "android" ? onRefresh : undefined}
          onEndReached={onLoadMore}
          onEndReachedThreshold={0.4}
          initialNumToRender={12}
          maxToRenderPerBatch={12}
          updateCellsBatchingPeriod={50}
          windowSize={7}
          removeClippedSubviews={Platform.OS === "android"}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode={
            Platform.OS === "ios" ? "interactive" : "on-drag"
          }
          ListEmptyComponent={
            loading || scanning ? (
              <Loading size="small" />
            ) : error ? (
              <ThemedView
                style={{ alignItems: "center", gap: 12, padding: 24 }}
              >
                <ThemedText type={TextType.ERROR}>
                  {t("music.load-error")}
                </ThemedText>
                <TouchableOpacity onPress={onRetryEmpty}>
                  <ThemedText type={TextType.LINK}>
                    {t("music.try-again")}
                  </ThemedText>
                </TouchableOpacity>
              </ThemedView>
            ) : showFavoritesOnly && favoriteTrackCount === 0 ? (
              <EmptyMusicState
                title={t("music.favorites-empty-title")}
                description={t("music.favorites-empty-description")}
              />
            ) : totalTrackCount > 0 ? (
              <EmptyMusicState
                title={t("music.no-search-results")}
                description={t("music.no-search-description")}
              />
            ) : (
              <EmptyMusicState
                title={t("music.empty-title")}
                description={t("music.empty-description")}
              />
            )
          }
          ListFooterComponent={
            scanning && tracks.length > 0 ? (
              <ThemedView style={{ padding: 16 }}>
                <ActivityIndicator color={theme.primary} />
              </ThemedView>
            ) : undefined
          }
          ListHeaderComponent={
            error && totalTrackCount > 0 ? (
              <ThemedView
                style={{
                  alignItems: "center",
                  flexDirection: "row",
                  justifyContent: "center",
                  gap: 12,
                  padding: 12,
                }}
              >
                <ThemedText type={TextType.ERROR}>
                  {t("music.load-error")}
                </ThemedText>
                <TouchableOpacity onPress={onRetryWithTracks}>
                  <ThemedText type={TextType.LINK}>
                    {t("music.try-again")}
                  </ThemedText>
                </TouchableOpacity>
              </ThemedView>
            ) : undefined
          }
        />
      )}
      <MusicTrackActionsSheet
        open={actionsOpen}
        track={selectedTrack}
        onClose={() => setActionsOpen(false)}
        onTrackDetails={() => setDetailsOpen(true)}
        onPlayNext={() => {
          if (selectedTrack) onPlayNext(selectedTrack);
        }}
        onAddToQueue={() => {
          if (selectedTrack) onAddToQueue(selectedTrack);
        }}
      />
      <MusicTrackDetailsSheet
        open={detailsOpen}
        track={selectedTrack}
        onClose={() => setDetailsOpen(false)}
      />
    </>
  );
};

export default MusicLibraryList;
