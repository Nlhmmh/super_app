import BackBtnWithTitle from "@/components/BackBtnWithTitle";
import IconButton from "@/components/IconButton";
import SearchBar from "@/components/SearchBar";
import { TextType, ThemedText } from "@/components/ThemedText";
import { ThemedView } from "@/components/ThemedView";
import { useDownloadManager } from "@/contexts/DownloadManagerContext";
import type { MediaDownload } from "@/services/media-tools/mediaDatabase";
import {
  loadLibraryPreferences,
  saveLibraryPreferences,
} from "@/services/media-tools/libraryPreferencesStore";
import { useTheme } from "@/theme/ThemeContext";
import { motion } from "@/theme/motion";
import { getDownloadedMediaStats } from "@/utils/media-tools/dashboardStats";
import {
  DEFAULT_LIBRARY_PREFERENCES,
  getHistorySections,
  getKnownFileSize,
  getLibraryItems,
  getOutstandingCount,
  getQueueControls,
  getQueueSections,
  isHistoryItem,
  isLibraryItem,
  parseDownloadsTab,
  parseLibraryFilterParam,
  pruneSelection,
  type DownloadsTab,
  type HistoryFilter,
  type LibraryPreferences,
} from "@/utils/media-tools/downloadsView";
import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ComponentRef,
  type ReactNode,
} from "react";
import { useTranslation } from "react-i18next";
import { Alert, BackHandler, Keyboard, Platform, View } from "react-native";
import Animated, {
  FadeIn,
  FadeOut,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";
import { formatBytes, reportMediaAction } from "../mediaShared";
import DownloadsStorageCard from "./DownloadsStorageCard";
import DownloadsTabs from "./DownloadsTabs";
import { HistoryTab } from "./HistoryTab";
import { LibraryTab } from "./LibraryTab";
import { QueueTab } from "./QueueTab";
import {
  MediaDialog,
  OverflowMenu,
  useDownloadsMotion,
  type MenuItem,
} from "./shared";
import { useMediaFileActions } from "./useMediaFileActions";

const EMPTY_QUERIES: Record<DownloadsTab, string> = {
  library: "",
  queue: "",
  history: "",
};

/**
 * Keeps a visited tab mounted (scroll position and local state survive tab
 * switches) and crossfades content in when it becomes active.
 */
function TabPane({ active, children }: { active: boolean; children: ReactNode }) {
  const { enabled, duration } = useDownloadsMotion();
  const opacity = useSharedValue(active ? 1 : 0);
  useEffect(() => {
    if (!active) {
      opacity.value = 0;
      return;
    }
    opacity.value = enabled ? withTiming(1, { duration }) : 1;
  }, [active, duration, enabled, opacity]);
  const style = useAnimatedStyle(() => ({ opacity: opacity.value }));
  return (
    <Animated.View
      style={[{ flex: 1, display: active ? "flex" : "none" }, style]}
      accessibilityElementsHidden={!active}
      importantForAccessibility={active ? "auto" : "no-hide-descendants"}
    >
      {children}
    </Animated.View>
  );
}

/** Animated expandable search row; closing it is handled by the parent. */
function ExpandableSearch({
  open,
  value,
  onChange,
  onClose,
  placeholder,
}: {
  open: boolean;
  value: string;
  onChange: (value: string) => void;
  onClose: () => void;
  placeholder: string;
}) {
  const { t } = useTranslation();
  const { theme } = useTheme();
  const { enabled } = useDownloadsMotion();
  const [mounted, setMounted] = useState(open);
  const [contentHeight, setContentHeight] = useState(0);
  const progress = useSharedValue(open ? 1 : 0);
  useEffect(() => {
    if (open) {
      setMounted(true);
      progress.value = enabled
        ? withTiming(1, { duration: motion.duration.normal })
        : 1;
      return;
    }
    if (enabled) {
      progress.value = withTiming(
        0,
        { duration: motion.duration.fast },
        (finished) => {
          "worklet";
          if (finished) scheduleOnRN(setMounted, false);
        },
      );
    } else {
      progress.value = 0;
      setMounted(false);
    }
  }, [enabled, open, progress]);
  const containerStyle = useAnimatedStyle(
    () => ({
      height: (contentHeight || 56) * progress.value,
      opacity: progress.value,
    }),
    [contentHeight],
  );
  // SearchBar uses a state setter type; adapt the plain callback.
  const setSearchText = useCallback(
    (next: string | ((previous: string) => string)) =>
      onChange(typeof next === "function" ? next(value) : next),
    [onChange, value],
  );
  if (!mounted) return null;
  return (
    <Animated.View style={[{ overflow: "hidden" }, containerStyle]}>
      <View
        onLayout={(event) => setContentHeight(event.nativeEvent.layout.height)}
        style={{
          flexDirection: "row",
          alignItems: "center",
          gap: 2,
          paddingLeft: 16,
          paddingRight: 8,
          paddingBottom: 8,
        }}
      >
        <View style={{ flex: 1, minWidth: 0 }}>
          <SearchBar
            variant="filled"
            autoFocus
            placeholder={placeholder}
            searchText={value}
            setSearchText={setSearchText}
            clearAccessibilityLabel={t("mediaTools.downloadsUi.clearSearch")}
          />
        </View>
        <IconButton
          onIcon="close"
          offIcon="close"
          size={22}
          touchTargetSize={44}
          accessibilityLabel={t("mediaTools.downloadsUi.closeSearch")}
          onPress={onClose}
          animatePress
          showShadow={false}
          color={theme.onBackground}
        />
      </View>
    </Animated.View>
  );
}

export function DownloadsScreen({ onOpenHelp }: { onOpenHelp: () => void }) {
  const { t } = useTranslation();
  const { theme } = useTheme();
  const manager = useDownloadManager();
  const { shareItem } = useMediaFileActions();
  const params = useLocalSearchParams<{
    tab?: string | string[];
    filter?: string | string[];
  }>();
  const [tab, setTab] = useState<DownloadsTab>(() =>
    parseDownloadsTab(params.tab),
  );
  const [visited, setVisited] = useState<ReadonlySet<DownloadsTab>>(
    () => new Set([parseDownloadsTab(params.tab)]),
  );
  const [searchOpen, setSearchOpen] = useState(false);
  const [queries, setQueries] =
    useState<Record<DownloadsTab, string>>(EMPTY_QUERIES);
  const [libraryPreferences, setLibraryPreferences] =
    useState<LibraryPreferences>(DEFAULT_LIBRARY_PREFERENCES);
  const preferencesHydratedRef = useRef(false);
  const [preferencesHydrated, setPreferencesHydrated] = useState(false);
  const [historyFilter, setHistoryFilter] = useState<HistoryFilter>("all");
  const [selectedIds, setSelectedIds] = useState<Set<string> | null>(null);
  const [deleteTargets, setDeleteTargets] = useState<MediaDownload[] | null>(
    null,
  );
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [clearHistoryOpen, setClearHistoryOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuAnchorRef = useRef<ComponentRef<typeof View>>(null);

  const changeTab = useCallback((next: DownloadsTab) => {
    setTab(next);
    setVisited((current) =>
      current.has(next) ? current : new Set([...current, next]),
    );
    setSelectedIds(null);
  }, []);

  // A later navigation (e.g. notification deep link) can request a tab.
  const requestedTab = Array.isArray(params.tab) ? params.tab[0] : params.tab;
  useEffect(() => {
    if (requestedTab) changeTab(parseDownloadsTab(requestedTab));
  }, [changeTab, requestedTab]);

  // Hydrate persisted Library preferences before any write.
  useEffect(() => {
    let active = true;
    void loadLibraryPreferences().then(
      (stored) => {
        if (!active) return;
        preferencesHydratedRef.current = true;
        setLibraryPreferences(stored);
        setPreferencesHydrated(true);
      },
      (error: unknown) => {
        console.error("Could not load media library preferences:", error);
        preferencesHydratedRef.current = true;
        if (active) setPreferencesHydrated(true);
      },
    );
    return () => {
      active = false;
    };
  }, []);
  const changeLibraryPreferences = useCallback(
    (patch: Partial<LibraryPreferences>) => {
      setLibraryPreferences((current) => {
        const next = { ...current, ...patch };
        if (preferencesHydratedRef.current) {
          void saveLibraryPreferences(next).catch((error: unknown) => {
            console.error("Could not save media library preferences:", error);
          });
        }
        return next;
      });
    },
    [],
  );

  // `?filter=video|audio|all` (e.g. Video Player "View all") applies once
  // stored preferences are loaded, then the parameter is cleared.
  const requestedFilter = parseLibraryFilterParam(params.filter);
  useEffect(() => {
    if (!preferencesHydrated || !requestedFilter) return;
    changeLibraryPreferences({ filter: requestedFilter });
    router.setParams({ filter: undefined });
  }, [changeLibraryPreferences, preferencesHydrated, requestedFilter]);

  const { downloads, speeds } = manager;
  const libraryAll = useMemo(() => downloads.filter(isLibraryItem), [downloads]);
  const libraryItems = useMemo(
    () =>
      getLibraryItems(downloads, {
        filter: libraryPreferences.filter,
        sort: libraryPreferences.sort,
        query: queries.library,
      }),
    [downloads, libraryPreferences.filter, libraryPreferences.sort, queries.library],
  );
  const mediaStats = useMemo(
    () => getDownloadedMediaStats(downloads),
    [downloads],
  );
  const queueCount = useMemo(() => getOutstandingCount(downloads), [downloads]);
  const queueSections = useMemo(
    () => getQueueSections(downloads, queries.queue),
    [downloads, queries.queue],
  );
  const hasAnyHistory = useMemo(
    () => downloads.some(isHistoryItem),
    [downloads],
  );
  // Reference time for Today/Yesterday grouping; refreshed when records
  // change or the tab changes rather than on a timer.
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    setNow(Date.now());
  }, [downloads, tab]);
  const historySections = useMemo(
    () =>
      getHistorySections(downloads, {
        filter: historyFilter,
        query: queries.history,
        now,
      }),
    [downloads, historyFilter, now, queries.history],
  );

  // Drop selected ids whose files no longer exist (stable ids, not indexes).
  useEffect(() => {
    setSelectedIds((current) => {
      if (!current) return current;
      const pruned = pruneSelection(
        current,
        libraryAll.map((item) => item.id),
      );
      return pruned.size === current.size ? current : pruned;
    });
  }, [libraryAll]);

  const closeSearch = useCallback(() => {
    Keyboard.dismiss();
    setSearchOpen(false);
    setQueries(EMPTY_QUERIES);
  }, []);
  const exitSelection = useCallback(() => setSelectedIds(null), []);

  // Android Back: leave selection mode, then close search, then navigate.
  useFocusEffect(
    useCallback(() => {
      const subscription = BackHandler.addEventListener(
        "hardwareBackPress",
        () => {
          if (selectedIds) {
            exitSelection();
            return true;
          }
          if (searchOpen) {
            closeSearch();
            return true;
          }
          return false;
        },
      );
      return () => subscription.remove();
    }, [closeSearch, exitSelection, searchOpen, selectedIds]),
  );

  const openDownloader = useCallback(
    () => router.push("/media-tools/downloader"),
    [],
  );
  const openSettings = useCallback(
    () => router.push("/media-tools/settings"),
    [],
  );

  // Selection (Library only).
  const onItemPress = useCallback(
    (item: MediaDownload) => {
      if (!selectedIds) return false;
      setSelectedIds((current) => {
        if (!current) return current;
        const next = new Set(current);
        if (next.has(item.id)) next.delete(item.id);
        else next.add(item.id);
        return next;
      });
      return true;
    },
    [selectedIds],
  );
  const onItemLongPress = useCallback((item: MediaDownload) => {
    setSelectedIds((current) => {
      const next = new Set(current ?? []);
      next.add(item.id);
      return next;
    });
  }, []);
  const selectedItems = useMemo(
    () =>
      selectedIds ? libraryAll.filter((item) => selectedIds.has(item.id)) : [],
    [libraryAll, selectedIds],
  );
  const allVisibleSelected =
    !!selectedIds &&
    libraryItems.length > 0 &&
    libraryItems.every((item) => selectedIds.has(item.id));
  const toggleSelectAll = () => {
    setSelectedIds((current) => {
      const next = new Set(current ?? []);
      if (allVisibleSelected) {
        for (const item of libraryItems) next.delete(item.id);
      } else {
        for (const item of libraryItems) next.add(item.id);
      }
      return next;
    });
  };

  // Deletion (single from the sheet, or batch from selection).
  const requestDelete = useCallback((items: MediaDownload[]) => {
    if (items.length) setDeleteTargets(items);
  }, []);
  const runDelete = async () => {
    if (!deleteTargets) return;
    setDeleteBusy(true);
    const failed: MediaDownload[] = [];
    for (const item of deleteTargets) {
      try {
        await manager.delete(item.id, true);
      } catch (error) {
        console.error("Could not delete downloaded media:", error);
        failed.push(item);
      }
    }
    setDeleteBusy(false);
    const total = deleteTargets.length;
    setDeleteTargets(null);
    if (selectedIds) {
      // Unsuccessful items stay selected so they can be retried.
      setSelectedIds(failed.length ? new Set(failed.map((item) => item.id)) : null);
    }
    if (failed.length) {
      Alert.alert(
        t("mediaTools.downloadsUi.deletePartialTitle"),
        total === 1
          ? t("mediaTools.downloadsUi.deleteFailedOne")
          : t("mediaTools.downloadsUi.deletePartialMessage", {
              failed: failed.length,
              total,
            }),
      );
    }
  };
  const deleteSizes = deleteTargets?.map(getKnownFileSize) ?? [];
  const deleteFreedBytes = deleteSizes.every(
    (size): size is number => size !== null,
  )
    ? deleteSizes.reduce((sum, size) => sum + size, 0)
    : null;

  // Queue bulk actions use the existing per-job commands only.
  const pausable = useMemo(
    () =>
      downloads.filter(
        (item) => getQueueControls(item, manager.nativeManaged).pause,
      ),
    [downloads, manager.nativeManaged],
  );
  const resumable = useMemo(
    () => downloads.filter((item) => item.status === "paused"),
    [downloads],
  );
  const runForAll = (
    items: MediaDownload[],
    command: (id: string) => Promise<void>,
  ) => {
    reportMediaAction(
      (async () => {
        const results = await Promise.allSettled(
          items.map((item) => command(item.id)),
        );
        const failures = results.filter((result) => result.status === "rejected");
        if (failures.length) {
          throw new Error(
            t("mediaTools.downloadsUi.bulkPartialFailure", {
              failed: failures.length,
              total: items.length,
            }),
          );
        }
      })(),
      t,
    );
  };

  const menuItems: MenuItem[] = [
    ...(tab === "library"
      ? [
          {
            key: "select",
            icon: "checkmark-circle-outline" as const,
            label: t("mediaTools.downloadsUi.selectItems"),
            disabled: libraryItems.length === 0,
            onPress: () => setSelectedIds(new Set()),
          },
        ]
      : []),
    ...(tab === "queue" && pausable.length > 1
      ? [
          {
            key: "pause-all",
            icon: "pause-circle-outline" as const,
            label: t("mediaTools.downloadsUi.pauseAll"),
            onPress: () => runForAll(pausable, manager.pause),
          },
        ]
      : []),
    ...(tab === "queue" && resumable.length > 1
      ? [
          {
            key: "resume-all",
            icon: "play-circle-outline" as const,
            label: t("mediaTools.downloadsUi.resumeAll"),
            onPress: () => runForAll(resumable, manager.resume),
          },
        ]
      : []),
    ...(tab === "history"
      ? [
          {
            key: "clear-history",
            icon: "trash-outline" as const,
            label: t("mediaTools.clearHistory"),
            destructive: true,
            disabled: !hasAnyHistory,
            onPress: () => setClearHistoryOpen(true),
          },
        ]
      : []),
    {
      key: "settings",
      icon: "settings-outline",
      label: t("mediaTools.settings"),
      onPress: openSettings,
    },
    {
      key: "help",
      icon: "help-circle-outline",
      label: t("mediaTools.help"),
      onPress: onOpenHelp,
    },
  ];

  const header = selectedIds ? (
    <Animated.View
      key="selection"
      entering={FadeIn.duration(motion.duration.fast)}
      exiting={FadeOut.duration(motion.duration.press)}
      style={{
        flexDirection: "row",
        alignItems: "center",
        minHeight: 52,
        marginHorizontal: 12,
        marginTop: 8,
        marginBottom: 4,
        gap: 2,
      }}
    >
      <IconButton
        onIcon="close"
        offIcon="close"
        size={22}
        touchTargetSize={44}
        accessibilityLabel={t("mediaTools.downloadsUi.exitSelection")}
        onPress={exitSelection}
        animatePress
        showShadow={false}
        color={theme.onBackground}
        style={{ marginLeft: -11 }}
      />
      <ThemedText
        type={TextType.L}
        numberOfLines={1}
        accessibilityLiveRegion="polite"
        style={{ flex: 1, minWidth: 0, color: theme.onBackground }}
      >
        {t("mediaTools.downloadsUi.selectedCount", {
          count: selectedItems.length,
        })}
      </ThemedText>
      <IconButton
        onIcon={allVisibleSelected ? "remove-circle-outline" : "checkmark-done"}
        offIcon={allVisibleSelected ? "remove-circle-outline" : "checkmark-done"}
        size={22}
        touchTargetSize={44}
        accessibilityLabel={
          allVisibleSelected
            ? t("mediaTools.downloadsUi.deselectAll")
            : t("mediaTools.downloadsUi.selectAll")
        }
        onPress={toggleSelectAll}
        disabled={libraryItems.length === 0}
        animatePress
        hapticFeedback="selection"
        showShadow={false}
        color={theme.onBackground}
      />
      {/* The system share sheet accepts one file at a time. */}
      <IconButton
        onIcon="share-social-outline"
        offIcon="share-social-outline"
        size={21}
        touchTargetSize={44}
        accessibilityLabel={
          selectedItems.length === 1
            ? Platform.OS === "ios"
              ? t("mediaTools.saveToFiles")
              : t("mediaTools.downloadsUi.shareFile")
            : t("mediaTools.downloadsUi.shareOneOnly")
        }
        disabled={selectedItems.length !== 1}
        onPress={() => {
          const [item] = selectedItems;
          if (item) void shareItem(item);
        }}
        animatePress
        showShadow={false}
        color={theme.onBackground}
      />
      <IconButton
        onIcon="trash-outline"
        offIcon="trash-outline"
        size={21}
        touchTargetSize={44}
        accessibilityLabel={t("mediaTools.downloadsUi.deleteSelected")}
        disabled={selectedItems.length === 0}
        onPress={() => requestDelete(selectedItems)}
        animatePress
        hapticFeedback="light"
        showShadow={false}
        color={theme.error}
      />
    </Animated.View>
  ) : (
    <BackBtnWithTitle
      title={t("mediaTools.downloads")}
      rightElement={
        <View style={{ flexDirection: "row", alignItems: "center" }}>
          <IconButton
            onIcon="search"
            offIcon="search-outline"
            isOn={searchOpen}
            size={22}
            touchTargetSize={44}
            accessibilityLabel={t("mediaTools.downloadsUi.search")}
            expanded={searchOpen}
            onPress={() => (searchOpen ? closeSearch() : setSearchOpen(true))}
            animatePress
            hapticFeedback="selection"
            showShadow={false}
            color={theme.onBackground}
          />
          <View ref={menuAnchorRef} collapsable={false}>
            <IconButton
              onIcon="ellipsis-vertical"
              offIcon="ellipsis-vertical"
              size={20}
              touchTargetSize={44}
              accessibilityLabel={t("mediaTools.downloadsUi.moreOptions")}
              expanded={menuOpen}
              onPress={() => setMenuOpen(true)}
              animatePress
              hapticFeedback="selection"
              showShadow={false}
              color={theme.onBackground}
            />
          </View>
        </View>
      }
    />
  );

  return (
    <ThemedView style={{ flex: 1 }} useTheme>
      {header}
      <ExpandableSearch
        open={searchOpen && !selectedIds}
        value={queries[tab]}
        onChange={(value) =>
          setQueries((current) => ({ ...current, [tab]: value }))
        }
        onClose={closeSearch}
        placeholder={t(`mediaTools.downloadsUi.searchPlaceholder.${tab}`)}
      />
      <View style={{ paddingHorizontal: 16, gap: 12, paddingBottom: 8 }}>
        <DownloadsStorageCard
          stats={mediaStats}
          onNewDownload={openDownloader}
        />
        <DownloadsTabs
          value={tab}
          onChange={changeTab}
          queueCount={queueCount}
        />
      </View>
      {visited.has("library") ? (
        <TabPane active={tab === "library"}>
          <LibraryTab
            items={libraryItems}
            totalCount={libraryAll.length}
            query={queries.library}
            preferences={libraryPreferences}
            onChangePreferences={changeLibraryPreferences}
            selectedIds={selectedIds}
            onItemPress={onItemPress}
            onItemLongPress={onItemLongPress}
            onRequestDelete={requestDelete}
            onNewDownload={openDownloader}
          />
        </TabPane>
      ) : null}
      {visited.has("queue") ? (
        <TabPane active={tab === "queue"}>
          <QueueTab
            sections={queueSections}
            downloads={downloads}
            speeds={speeds}
            query={queries.queue}
            onNewDownload={openDownloader}
          />
        </TabPane>
      ) : null}
      {visited.has("history") ? (
        <TabPane active={tab === "history"}>
          <HistoryTab
            sections={historySections}
            filter={historyFilter}
            onChangeFilter={setHistoryFilter}
            query={queries.history}
            now={now}
            hasAnyHistory={hasAnyHistory}
            onShowInLibrary={() => changeTab("library")}
          />
        </TabPane>
      ) : null}

      <OverflowMenu
        open={menuOpen}
        onClose={() => setMenuOpen(false)}
        anchorRef={menuAnchorRef}
        items={menuItems}
      />

      <MediaDialog
        open={deleteTargets !== null}
        onClose={() => setDeleteTargets(null)}
        icon="trash-outline"
        destructive
        busy={deleteBusy}
        title={
          deleteTargets && deleteTargets.length > 1
            ? t("mediaTools.downloadsUi.deleteSelectedTitle", {
                count: deleteTargets.length,
              })
            : t("mediaTools.downloadsUi.deleteFileTitle")
        }
        description={
          deleteTargets
            ? [
                deleteTargets.length === 1
                  ? t("mediaTools.downloadsUi.deleteFileConfirm", {
                      name: deleteTargets[0].filename,
                    })
                  : t("mediaTools.downloadsUi.deleteSelectedConfirm", {
                      count: deleteTargets.length,
                    }),
                deleteFreedBytes !== null && deleteFreedBytes > 0
                  ? t("mediaTools.downloadsUi.freesStorage", {
                      size: formatBytes(deleteFreedBytes),
                    })
                  : null,
              ]
                .filter(Boolean)
                .join(" ")
            : undefined
        }
        confirmLabel={t("mediaTools.downloadsUi.deleteFromDevice")}
        onConfirm={() => void runDelete()}
      />

      <MediaDialog
        open={clearHistoryOpen}
        onClose={() => setClearHistoryOpen(false)}
        icon="time-outline"
        destructive
        title={t("mediaTools.clearHistory")}
        description={t("mediaTools.downloadsUi.clearHistoryConfirm")}
        confirmLabel={t("mediaTools.clearHistory")}
        onConfirm={() => {
          setClearHistoryOpen(false);
          reportMediaAction(manager.clearHistory(), t);
        }}
      />
    </ThemedView>
  );
}
