import IconButton from "@/components/IconButton";
import { TextType, ThemedText } from "@/components/ThemedText";
import MusicActionSheet, {
  type MusicActionSheetItem,
} from "@/components/music/MusicActionSheet";
import MusicSortMenu from "@/components/music/MusicSortMenu";
import type { MediaDownload } from "@/services/media-tools/mediaDatabase";
import { useTheme } from "@/theme/ThemeContext";
import { motion } from "@/theme/motion";
import {
  LIBRARY_SORTS,
  type LibraryMediaFilter,
  type LibraryPreferences,
  type LibrarySort,
} from "@/utils/media-tools/downloadsView";
import { useIsFocused } from "expo-router";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ComponentRef,
} from "react";
import { useTranslation } from "react-i18next";
import {
  Platform,
  useWindowDimensions,
  View,
  type ListRenderItem,
} from "react-native";
import Animated, { LinearTransition } from "react-native-reanimated";
import { MediaGridItem, MediaListItem } from "./LibraryItems";
import { MediaDetailsDialog, RenameMediaDialog } from "./MediaFileDialogs";
import {
  DownloadsEmptyState,
  FilterChips,
  formatMediaMeta,
  MediaThumbnail,
  useDownloadsMotion,
} from "./shared";
import { useMediaFileActions } from "./useMediaFileActions";

const GRID_GAP = 12;
const HORIZONTAL_PADDING = 16;

export function LibraryTab({
  items,
  totalCount,
  query,
  preferences,
  onChangePreferences,
  selectedIds,
  onItemPress,
  onItemLongPress,
  onRequestDelete,
  onNewDownload,
}: {
  items: MediaDownload[];
  /** All available library files before search/filter (empty-state wording). */
  totalCount: number;
  query: string;
  preferences: LibraryPreferences;
  onChangePreferences: (patch: Partial<LibraryPreferences>) => void;
  /** Null when not in selection mode. */
  selectedIds: ReadonlySet<string> | null;
  onItemPress: (item: MediaDownload) => boolean;
  onItemLongPress: (item: MediaDownload) => void;
  onRequestDelete: (items: MediaDownload[]) => void;
  onNewDownload: () => void;
}) {
  const { t } = useTranslation();
  const { theme } = useTheme();
  const { width: windowWidth } = useWindowDimensions();
  const { enabled } = useDownloadsMotion();
  const isFocused = useIsFocused();
  const { playItem, shareItem, openExternal } = useMediaFileActions();
  const [sheetItem, setSheetItem] = useState<MediaDownload | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [renameItem, setRenameItem] = useState<MediaDownload | null>(null);
  const [detailsItem, setDetailsItem] = useState<MediaDownload | null>(null);
  const [sortOpen, setSortOpen] = useState(false);
  const sortAnchorRef = useRef<ComponentRef<typeof View>>(null);
  const selectionMode = selectedIds !== null;

  // Modals would otherwise survive navigation away from the screen.
  useEffect(() => {
    if (!isFocused) {
      setSheetOpen(false);
      setSortOpen(false);
    }
  }, [isFocused]);

  const sortOptions = useMemo(
    () =>
      LIBRARY_SORTS.map((value) => ({
        value,
        label: t(`mediaTools.downloadsUi.sort.${value}`),
      })),
    [t],
  );
  const filterOptions = useMemo(
    () =>
      (["all", "video", "audio"] as const).map((value) => ({
        value,
        label: t(`mediaTools.filter.${value}`),
      })),
    [t],
  );

  const openSheet = useCallback((item: MediaDownload) => {
    setSheetItem(item);
    setSheetOpen(true);
  }, []);
  const closeSheet = useCallback(() => setSheetOpen(false), []);

  const handlePress = useCallback(
    (item: MediaDownload) => {
      if (onItemPress(item)) return;
      void playItem(item);
    },
    [onItemPress, playItem],
  );
  const handlePlay = useCallback(
    (item: MediaDownload) => void playItem(item),
    [playItem],
  );

  const startRename = useCallback((item: MediaDownload) => {
    setRenameItem(item);
  }, []);

  // Each action closes the sheet first so dialogs never stack on top of it.
  const sheetGroups = useMemo<MusicActionSheetItem[][]>(() => {
    if (!sheetItem) return [];
    const run = (action: (item: MediaDownload) => void) => () => {
      setSheetOpen(false);
      action(sheetItem);
    };
    return [
      [
        {
          key: "play",
          icon: "play-outline",
          label: t("mediaTools.play"),
          onPress: run((item) => void playItem(item)),
        },
        {
          key: "open-with",
          icon: "open-outline",
          label: t("mediaTools.openExternal"),
          onPress: run((item) => void openExternal(item)),
        },
        {
          key: "share",
          icon: "share-social-outline",
          label:
            Platform.OS === "ios"
              ? t("mediaTools.saveToFiles")
              : t("mediaTools.downloadsUi.shareFile"),
          onPress: run((item) => void shareItem(item)),
        },
        {
          key: "rename",
          icon: "create-outline",
          label: t("mediaTools.rename"),
          onPress: run(startRename),
        },
        {
          key: "details",
          icon: "information-circle-outline",
          label: t("mediaTools.downloadsUi.fileDetails"),
          onPress: run(setDetailsItem),
        },
      ],
      [
        {
          key: "delete",
          icon: "trash-outline",
          label: t("mediaTools.downloadsUi.deleteFromDevice"),
          destructive: true,
          onPress: run((item) => onRequestDelete([item])),
        },
      ],
    ];
  }, [
    onRequestDelete,
    openExternal,
    playItem,
    shareItem,
    sheetItem,
    startRename,
    t,
  ]);

  const isGrid = preferences.layout === "grid";
  const gridItemWidth = Math.floor(
    (windowWidth - HORIZONTAL_PADDING * 2 - GRID_GAP) / 2,
  );

  const renderItem: ListRenderItem<MediaDownload> = ({ item }) => {
    const selected = selectedIds?.has(item.id) ?? false;
    return isGrid ? (
      <MediaGridItem
        item={item}
        width={gridItemWidth}
        selectionMode={selectionMode}
        selected={selected}
        onPress={handlePress}
        onLongPress={onItemLongPress}
        onPlay={handlePlay}
        onMore={openSheet}
      />
    ) : (
      <MediaListItem
        item={item}
        selectionMode={selectionMode}
        selected={selected}
        onPress={handlePress}
        onLongPress={onItemLongPress}
        onPlay={handlePlay}
        onMore={openSheet}
      />
    );
  };

  const sortLabel =
    sortOptions.find((option) => option.value === preferences.sort)?.label ??
    "";

  return (
    <View style={{ flex: 1 }}>
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          gap: 4,
          paddingHorizontal: HORIZONTAL_PADDING,
          paddingTop: 4,
          paddingBottom: 4,
        }}
      >
        <View style={{ flex: 1, minWidth: 0 }}>
          <FilterChips<LibraryMediaFilter>
            options={filterOptions}
            value={preferences.filter}
            onChange={(filter) => onChangePreferences({ filter })}
            accessibilityLabel={t("mediaTools.downloadsUi.mediaTypeFilter")}
          />
        </View>
        <View ref={sortAnchorRef} collapsable={false}>
          <IconButton
            onIcon="swap-vertical"
            offIcon="swap-vertical"
            size={21}
            touchTargetSize={44}
            accessibilityLabel={t("mediaTools.downloadsUi.sortBy", {
              sort: sortLabel,
            })}
            expanded={sortOpen}
            onPress={() => setSortOpen(true)}
            animatePress
            hapticFeedback="selection"
            showShadow={false}
            color={theme.onBackground}
          />
        </View>
        <IconButton
          onIcon={isGrid ? "list" : "grid"}
          offIcon={isGrid ? "list" : "grid"}
          size={20}
          touchTargetSize={44}
          accessibilityLabel={
            isGrid ? t("radio.list-view") : t("radio.grid-view")
          }
          onPress={() =>
            onChangePreferences({ layout: isGrid ? "list" : "grid" })
          }
          animatePress
          hapticFeedback="selection"
          showShadow={false}
          color={theme.onBackground}
        />
      </View>
      {items.length > 0 ? (
        <ThemedText
          type={TextType.XSM}
          accessibilityLiveRegion="polite"
          style={{
            color: theme.textTint,
            paddingHorizontal: HORIZONTAL_PADDING,
          }}
        >
          {t("mediaTools.downloadsUi.resultCount", { count: items.length })}
          {" · "}
          {sortLabel}
        </ThemedText>
      ) : null}
      <Animated.FlatList
        key={preferences.layout}
        data={items}
        keyExtractor={(item) => item.id}
        renderItem={renderItem}
        numColumns={isGrid ? 2 : 1}
        columnWrapperStyle={
          isGrid ? { gap: GRID_GAP, marginBottom: 14 } : undefined
        }
        itemLayoutAnimation={
          enabled ? LinearTransition.duration(motion.layout.transition) : undefined
        }
        initialNumToRender={12}
        windowSize={7}
        removeClippedSubviews={Platform.OS === "android"}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{
          paddingHorizontal: isGrid ? HORIZONTAL_PADDING : HORIZONTAL_PADDING - 4,
          paddingTop: 6,
          paddingBottom: 40,
          flexGrow: 1,
        }}
        ListEmptyComponent={
          totalCount === 0 ? (
            <DownloadsEmptyState
              icon="folder-open-outline"
              title={t("mediaTools.emptyLibrary")}
              description={t("mediaTools.downloadsUi.emptyLibraryHint")}
              actionLabel={t("mediaTools.newDownload")}
              onAction={onNewDownload}
            />
          ) : (
            <DownloadsEmptyState
              icon="search-outline"
              title={t("mediaTools.downloadsUi.noResults")}
              description={
                query.trim()
                  ? t("mediaTools.downloadsUi.noResultsQuery", {
                      query: query.trim(),
                    })
                  : t("mediaTools.downloadsUi.noResultsFilter")
              }
            />
          )
        }
      />

      <MusicSortMenu
        open={sortOpen}
        onClose={() => setSortOpen(false)}
        anchorRef={sortAnchorRef}
        options={sortOptions}
        selectedValue={preferences.sort}
        onSelect={(value) => {
          setSortOpen(false);
          onChangePreferences({ sort: value as LibrarySort });
        }}
      />

      <MusicActionSheet
        open={sheetOpen}
        onClose={closeSheet}
        groups={sheetGroups}
        header={
          sheetItem ? (
            <View
              style={{ flexDirection: "row", alignItems: "center", gap: 12 }}
            >
              <MediaThumbnail mediaType={sheetItem.mediaType} size={48} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <ThemedText
                  type={TextType.M}
                  bold
                  numberOfLines={2}
                  style={{ color: theme.onBackground, lineHeight: 20 }}
                >
                  {sheetItem.filename}
                </ThemedText>
                <ThemedText
                  type={TextType.XSM}
                  style={{ color: theme.textTint }}
                >
                  {formatMediaMeta(sheetItem)}
                </ThemedText>
              </View>
            </View>
          ) : null
        }
      />

      <RenameMediaDialog item={renameItem} onClose={() => setRenameItem(null)} />
      <MediaDetailsDialog
        item={detailsItem}
        onClose={() => setDetailsItem(null)}
      />
    </View>
  );
}
