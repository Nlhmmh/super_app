import Loading from "@/components/Loading";
import CustomButton from "@/components/CustomButton";
import { TextType, ThemedText } from "@/components/ThemedText";
import { ThemedView } from "@/components/ThemedView";
import type { AudioTrack } from "@/contexts";
import { useTheme } from "@/theme/ThemeContext";
import {
  ActivityIndicator,
  AppState,
  FlatList,
  Linking,
  Platform,
  type FlatListProps,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useTranslation } from "react-i18next";
import MusicTrackCard from "./MusicTrackCard";
import MusicTrackActionsSheet from "./MusicTrackActionsSheet";
import MusicTrackDetailsSheet from "./MusicTrackDetailsSheet";
import { EmptyMusicState, PermissionState } from "./MusicLibraryStates";
import type { IndexedMusicTrack } from "./musicLibraryUtils";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useIsFocused } from "expo-router";
import { getStaggerDelay } from "@/theme/motion";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { getMusicLibraryBottomPadding } from "./miniPlayerLayout";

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
  hasMoreTracks?: boolean;
  onPressTrack: (track: AudioTrack) => void;
  onPlayNext: (track: AudioTrack) => void;
  onAddToQueue: (track: AudioTrack) => void;
  onDeleteFromDevice: (track: AudioTrack) => void;
  /** Overrides the "no matches" empty state (e.g. an empty playlist). */
  emptyTitle?: string;
  emptyDescription?: string;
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
  hasMoreTracks,
  onPressTrack,
  onPlayNext,
  onAddToQueue,
  onDeleteFromDevice,
  emptyTitle,
  emptyDescription,
}: MusicLibraryListProps) => {
  const { t } = useTranslation();
  const { theme } = useTheme();
  const insets = useSafeAreaInsets();
  const isFocused = useIsFocused();
  const [selectedTrack, setSelectedTrack] = useState<AudioTrack | null>(null);
  const [actionsOpen, setActionsOpen] = useState(false);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [appActive, setAppActive] = useState(AppState.currentState === "active");
  const [visibleTrackUris, setVisibleTrackUris] = useState<ReadonlySet<string>>(
    new Set(),
  );
  const favoriteTrackUriSet = useMemo(
    () => new Set(favoriteTrackUris),
    [favoriteTrackUris],
  );
  const listRef = useRef<FlatList<IndexedMusicTrack>>(null);
  const scrollOffset = useRef(0);
  const restoreScrollAfterLayout = useRef(false);
  const openTrackActions = useCallback((track: AudioTrack) => {
    setSelectedTrack(track);
    setActionsOpen(true);
  }, []);
  const hasAnimatedInitialRows = useRef(false);
  const animateInitialRows =
    tracks.length > 0 && !loading && !scanning && !hasAnimatedInitialRows.current;
  const viewabilityConfig = useRef({ itemVisiblePercentThreshold: 20 }).current;
  const onViewableItemsChanged = useRef<
    NonNullable<FlatListProps<IndexedMusicTrack>["onViewableItemsChanged"]>
  >(({ viewableItems }) => {
    const nextUris = new Set(
      viewableItems.map(({ item }) => item.uri),
    );
    setVisibleTrackUris((previous) => {
      if (
        previous.size === nextUris.size &&
        [...previous].every((uri) => nextUris.has(uri))
      ) {
        return previous;
      }
      return nextUris;
    });
  }).current;

  const currentTrackUri = currentTrack?.uri;
  const cardsVisible = isFocused && appActive;
  const renderTrack = useCallback<
    NonNullable<FlatListProps<IndexedMusicTrack>["renderItem"]>
  >(
    ({ item: track, index }) => {
      const isCurrent = currentTrackUri === track.uri;
      return (
        <MusicTrackCard
          track={track}
          layout={viewMode}
          isCurrent={isCurrent}
          isPlaying={isPlaying && isCurrent}
          isLoading={playerLoading && isCurrent}
          isFavorite={favoriteTrackUriSet.has(track.uri)}
          favoritesLoaded={favoritesLoaded}
          isVisible={cardsVisible && visibleTrackUris.has(track.uri)}
          animateEntrance={animateInitialRows && index < 8}
          entranceDelay={getStaggerDelay(index)}
          onPressTrack={onPressTrack}
          onToggleFavoriteTrack={onToggleFavoriteTrack}
          onMoreActions={openTrackActions}
        />
      );
    },
    [
      animateInitialRows,
      cardsVisible,
      currentTrackUri,
      favoriteTrackUriSet,
      favoritesLoaded,
      isPlaying,
      onPressTrack,
      onToggleFavoriteTrack,
      openTrackActions,
      playerLoading,
      viewMode,
      visibleTrackUris,
    ],
  );

  useEffect(() => {
    if (animateInitialRows) hasAnimatedInitialRows.current = true;
  }, [animateInitialRows]);

  useLayoutEffect(() => {
    restoreScrollAfterLayout.current = true;
  }, [viewMode]);

  useEffect(() => {
    const subscription = AppState.addEventListener("change", (state) => {
      setAppActive(state === "active");
    });
    return () => subscription.remove();
  }, []);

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
          ref={listRef}
          key={viewMode}
          data={tracks}
          numColumns={viewMode === "grid" ? 2 : 1}
          columnWrapperStyle={
            viewMode === "grid"
              ? { justifyContent: "space-between" }
              : undefined
          }
          keyExtractor={(track) => track.uri}
          renderItem={renderTrack}
          onViewableItemsChanged={onViewableItemsChanged}
          viewabilityConfig={viewabilityConfig}
          onScroll={(event) => {
            scrollOffset.current = event.nativeEvent.contentOffset.y;
          }}
          scrollEventThrottle={100}
          onContentSizeChange={() => {
            if (!restoreScrollAfterLayout.current) return;
            restoreScrollAfterLayout.current = false;
            listRef.current?.scrollToOffset({
              offset: scrollOffset.current,
              animated: false,
            });
          }}
          contentContainerStyle={{
            flexGrow: 1,
            gap: viewMode === "grid" ? 10 : 2,
            paddingBottom: getMusicLibraryBottomPadding(insets.bottom),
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
                <CustomButton
                  title={t("music.try-again")}
                  variant="secondary"
                  size="small"
                  textType={TextType.LINK}
                  showShadow={false}
                  pressedBackgroundColor={theme.primaryContainer}
                  onPress={onRetryEmpty}
                  style={{
                    minHeight: 44,
                  }}
                />
              </ThemedView>
            ) : showFavoritesOnly && favoriteTrackCount === 0 ? (
              <EmptyMusicState
                title={t("music.favorites-empty-title")}
                description={t("music.favorites-empty-description")}
              />
            ) : totalTrackCount > 0 ? (
              <EmptyMusicState
                title={emptyTitle ?? t("music.no-search-results")}
                description={emptyDescription ?? t("music.no-search-description")}
              />
            ) : (
              <EmptyMusicState
                title={t("music.empty-title")}
                description={t("music.empty-description")}
              />
            )
          }
          ListFooterComponent={
            tracks.length === 0 ? undefined : scanning ? (
              <ThemedView
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: 10,
                  padding: 16,
                }}
              >
                <ActivityIndicator color={theme.primary} />
                <ThemedText type={TextType.SM} style={{ color: theme.textTint }}>
                  {t("music.list-loading-more")}
                </ThemedText>
              </ThemedView>
            ) : hasMoreTracks ? (
              <ThemedView
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: 10,
                  padding: 16,
                }}
              >
                <ActivityIndicator size="small" color={theme.primary} />
                <ThemedText type={TextType.SM} style={{ color: theme.textTint }}>
                  {t("music.list-loading-more")}
                </ThemedText>
              </ThemedView>
            ) : (
              <ThemedView
                style={{
                  alignItems: "center",
                  gap: 4,
                  paddingVertical: 20,
                  paddingHorizontal: 16,
                }}
              >
                <Ionicons
                  name="checkmark-circle-outline"
                  size={20}
                  color={theme.textTint}
                />
                <ThemedText type={TextType.SM} style={{ color: theme.textTint }}>
                  {t("music.list-end-count", { count: tracks.length })}
                </ThemedText>
              </ThemedView>
            )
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
                <CustomButton
                  title={t("music.try-again")}
                  variant="secondary"
                  size="small"
                  textType={TextType.LINK}
                  showShadow={false}
                  pressedBackgroundColor={theme.primaryContainer}
                  onPress={onRetryWithTracks}
                  style={{
                    minHeight: 44,
                  }}
                />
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
        onDeleteFromDevice={(track) => onDeleteFromDevice(track)}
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
