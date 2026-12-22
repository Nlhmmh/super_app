import IconButton from "@/components/IconButton";
import SearchBar from "@/components/SearchBar";
import { TextType, ThemedText } from "@/components/ThemedText";
import { ThemedView } from "@/components/ThemedView";
import { useTheme } from "@/theme/ThemeContext";
import { motion, resolveMusicMotionPreferences } from "@/theme/motion";
import { Ionicons } from "@expo/vector-icons";
import Animated, {
  FadeIn,
  interpolateColor,
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";
import type { labelValuePair } from "@/utils/models";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ComponentRef,
} from "react";
import TouchableOpacity from "@/components/PressedButton";
import { useTranslation } from "react-i18next";
import { type MusicSort } from "./musicLibraryUtils";
import type { MinimumTrackDuration } from "@/utils/musicFilters";
import { useInteractionPreferences } from "@/contexts/InteractionPreferencesContext";
import {
  AccessibilityInfo,
  findNodeHandle,
  View,
} from "react-native";
import MusicSortMenu from "./MusicSortMenu";
import MusicFilterPopover from "./MusicFilterPopover";
import MusicLibrarySelectorPopover from "./MusicLibrarySelectorPopover";
import { useIsFocused } from "expo-router";
import type { Playlist } from "@/services/music/playlistStore";
import type { MusicLibrarySelection } from "@/utils/musicLibrarySelection";

export type LibrarySelectorOptions = {
  selection: MusicLibrarySelection;
  label: string;
  playlists: Playlist[];
  playlistsLoading: boolean;
  allSongsCount: number;
  favoritesCount: number;
  onSelect: (selection: MusicLibrarySelection) => void;
  /** Called before opening so the popover always lists fresh playlists. */
  onRefresh: () => void;
  onCreatePlaylist: () => void;
  onManagePlaylists: () => void;
};

type MusicLibraryControlsProps = {
  searchText: string;
  setSearchText: React.Dispatch<React.SetStateAction<string>>;
  trackCount: number;
  sortMode: MusicSort;
  sortOptions: labelValuePair[];
  onSortChange: (option: labelValuePair) => void;
  minimumDurationSeconds: MinimumTrackDuration;
  setMinimumDurationSeconds: (value: MinimumTrackDuration) => void;
  hideCallRecordings: boolean;
  setHideCallRecordings: (value: boolean) => void;
  activeFilterCount: number;
  onResetFilters: () => void;
  showFavoritesOnly: boolean;
  favoritesLoaded: boolean;
  onToggleFavorites?: () => void;
  /**
   * When provided, the toolbar's count area becomes the library selector
   * (All songs / Favourites / playlists) and the standalone favourites
   * action is removed.
   */
  librarySelector?: LibrarySelectorOptions;
  viewMode: "grid" | "list";
  setViewMode: (viewMode: "grid" | "list") => void;
  showViewModeControls?: boolean;
  onOpenSmartTagger?: () => void;
  /**
   * When provided, the search field is expandable/collapsible (library
   * screen). When omitted, search stays permanently visible (pickers).
   */
  searchOpen?: boolean;
  onCloseSearch?: () => void;
};

type IconName = keyof typeof Ionicons.glyphMap;

// Return accessibility focus to a toolbar control once its modal overlay is
// gone.
const restoreAnchorFocus = (
  anchorRef: React.RefObject<ComponentRef<typeof View> | null>,
  timeoutRef: React.RefObject<ReturnType<typeof setTimeout> | null>,
) => {
  if (timeoutRef.current) clearTimeout(timeoutRef.current);
  timeoutRef.current = setTimeout(() => {
    timeoutRef.current = null;
    const handle = anchorRef.current
      ? findNodeHandle(anchorRef.current)
      : null;
    if (handle) AccessibilityInfo.setAccessibilityFocus(handle);
  }, 250);
};

// Compact toolbar toggle. The selected pill fades in so the active state is
// obvious without relying on icon colour alone.
function ToolbarAction({
  selected,
  selectedColor,
  onIcon,
  offIcon,
  label,
  disabled,
  badge,
  expanded,
  showBackground = true,
  onPress,
}: {
  selected: boolean;
  selectedColor?: string;
  onIcon: IconName;
  offIcon: IconName;
  label: string;
  disabled?: boolean;
  badge?: number;
  expanded?: boolean;
  /** When false the selected pill stays transparent (icon color only). */
  showBackground?: boolean;
  onPress: () => void;
}) {
  const { theme } = useTheme();
  const { motionPreferences, reducedMotion } = useInteractionPreferences();
  const { enabled } = resolveMusicMotionPreferences(
    motionPreferences,
    reducedMotion,
  );
  const progress = useSharedValue(selected ? 1 : 0);
  useEffect(() => {
    progress.value = enabled
      ? withTiming(selected ? 1 : 0, { duration: motion.music.trackHighlightDuration })
      : selected
        ? 1
        : 0;
  }, [enabled, progress, selected]);
  const pillStyle = useAnimatedStyle(
    () => ({
      backgroundColor: showBackground
        ? interpolateColor(
            progress.value,
            [0, 1],
            ["transparent", theme.primaryContainer],
          )
        : "transparent",
    }),
    [showBackground, theme.primaryContainer],
  );
  return (
    <Animated.View style={[{ borderRadius: 22, marginHorizontal: -3 }, pillStyle]}>
      <IconButton
        accessibilityRole="button"
        isOn={selected}
        onIcon={onIcon}
        offIcon={offIcon}
        size={21}
        onPress={onPress}
        disabled={disabled}
        animatePress
        hapticFeedback="selection"
        color={
          selected
            ? (selectedColor ?? theme.onPrimaryContainer)
            : theme.onSecondaryContainer
        }
        showShadow={false}
        pressedBackgroundColor={theme.primaryContainer}
        accessibilityLabel={label}
        accessibilityState={{ selected, disabled }}
        expanded={expanded}
        style={{ width: 44, height: 44, borderRadius: 22 }}
      />
      {badge !== undefined && badge > 0 ? (
        <ThemedView
          pointerEvents="none"
          accessibilityElementsHidden
          style={{
            position: "absolute",
            top: 1,
            right: 1,
            minWidth: 17,
            height: 17,
            borderRadius: 9,
            backgroundColor: theme.primary,
            alignItems: "center",
            justifyContent: "center",
            paddingHorizontal: 4,
          }}
        >
          <ThemedText
            type={TextType.XSM}
            style={{
              color: theme.onPrimary,
              fontSize: 10,
              lineHeight: 12,
              fontWeight: "700",
            }}
          >
            {badge}
          </ThemedText>
        </ThemedView>
      ) : null}
    </Animated.View>
  );
}

// Grid/list switch: one sliding indicator instead of two independent buttons.
function ViewModeSegment({
  viewMode,
  setViewMode,
}: {
  viewMode: "grid" | "list";
  setViewMode: (viewMode: "grid" | "list") => void;
}) {
  const { t } = useTranslation();
  const { theme } = useTheme();
  const { motionPreferences, reducedMotion } = useInteractionPreferences();
  const { enabled } = resolveMusicMotionPreferences(
    motionPreferences,
    reducedMotion,
  );
  const position = useSharedValue(viewMode === "grid" ? 0 : 1);
  useEffect(() => {
    const target = viewMode === "grid" ? 0 : 1;
    position.value = enabled
      ? withSpring(target, motion.spring.responsive)
      : target;
  }, [enabled, position, viewMode]);
  const indicatorStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: position.value * 44 }],
  }));
  return (
    <ThemedView
      accessibilityRole="radiogroup"
      style={{
        flexDirection: "row",
        padding: 2,
        borderRadius: 14,
        backgroundColor: theme.secondaryContainer,
      }}
    >
      <Animated.View
        pointerEvents="none"
        style={[
          {
            position: "absolute",
            top: 2,
            left: 2,
            width: 44,
            height: 44,
            borderRadius: 12,
            backgroundColor: theme.primaryContainer,
          },
          indicatorStyle,
        ]}
      />
      {(
        [
          ["grid", "grid", "grid-outline", "radio.grid-view"],
          ["list", "list", "list-outline", "radio.list-view"],
        ] as const
      ).map(([mode, onIcon, offIcon, label]) => (
        <IconButton
          key={mode}
          accessibilityRole="radio"
          isOn={viewMode === mode}
          onIcon={onIcon}
          offIcon={offIcon}
          size={20}
          touchTargetSize={44}
          onPress={() => setViewMode(mode)}
          animatePress
          hapticFeedback="selection"
          color={
            viewMode === mode
              ? theme.onPrimaryContainer
              : theme.onSecondaryContainer
          }
          showShadow={false}
          pressedBackgroundColor={theme.primaryContainer}
          accessibilityLabel={t(label)}
          accessibilityState={{ selected: viewMode === mode, checked: viewMode === mode }}
          style={{ width: 44, height: 44, borderRadius: 12 }}
        />
      ))}
    </ThemedView>
  );
}

const MusicLibraryControls = ({
  searchText,
  setSearchText,
  trackCount,
  sortMode,
  sortOptions,
  onSortChange,
  minimumDurationSeconds,
  setMinimumDurationSeconds,
  hideCallRecordings,
  setHideCallRecordings,
  activeFilterCount,
  onResetFilters,
  showFavoritesOnly,
  favoritesLoaded,
  onToggleFavorites,
  librarySelector,
  viewMode,
  setViewMode,
  showViewModeControls = true,
  onOpenSmartTagger,
  searchOpen,
  onCloseSearch,
}: MusicLibraryControlsProps) => {
  const { t } = useTranslation();
  const { theme } = useTheme();
  const { motionPreferences, reducedMotion } = useInteractionPreferences();
  const { enabled: motionEnabled } = resolveMusicMotionPreferences(
    motionPreferences,
    reducedMotion,
  );
  const [orderModalOpen, setOrderModalOpen] = useState(false);
  const [filterModalOpen, setFilterModalOpen] = useState(false);
  const [libraryModalOpen, setLibraryModalOpen] = useState(false);
  const isFocused = useIsFocused();
  const sortAnchorRef = useRef<ComponentRef<typeof View>>(null);
  const filterAnchorRef = useRef<ComponentRef<typeof View>>(null);
  const libraryAnchorRef = useRef<ComponentRef<typeof View>>(null);
  const sortFocusTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(
    null,
  );
  const filterFocusTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(
    null,
  );
  const libraryFocusTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(
    null,
  );

  // The popovers are Modals, so they would survive navigation otherwise;
  // close them when the screen loses focus and never leave an orphaned
  // overlay behind.
  useEffect(() => {
    if (!isFocused) {
      setOrderModalOpen(false);
      setFilterModalOpen(false);
      setLibraryModalOpen(false);
    }
  }, [isFocused]);
  useEffect(
    () => () => {
      if (sortFocusTimeoutRef.current) {
        clearTimeout(sortFocusTimeoutRef.current);
      }
      if (filterFocusTimeoutRef.current) {
        clearTimeout(filterFocusTimeoutRef.current);
      }
      if (libraryFocusTimeoutRef.current) {
        clearTimeout(libraryFocusTimeoutRef.current);
      }
    },
    [],
  );

  const closeSortMenu = useCallback(() => {
    setOrderModalOpen(false);
    restoreAnchorFocus(sortAnchorRef, sortFocusTimeoutRef);
  }, []);

  const closeFilterMenu = useCallback(() => {
    setFilterModalOpen(false);
    restoreAnchorFocus(filterAnchorRef, filterFocusTimeoutRef);
  }, []);

  const closeLibraryMenu = useCallback(() => {
    setLibraryModalOpen(false);
    restoreAnchorFocus(libraryAnchorRef, libraryFocusTimeoutRef);
  }, []);

  const handleSortChange = (option: labelValuePair) => {
    onSortChange(option);
    closeSortMenu();
  };

  const chevronTurn = useSharedValue(0);
  useEffect(() => {
    const target = orderModalOpen ? 1 : 0;
    chevronTurn.value = motionEnabled
      ? withTiming(target, { duration: motion.duration.fast })
      : target;
  }, [chevronTurn, motionEnabled, orderModalOpen]);
  const chevronStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${chevronTurn.value * 180}deg` }],
  }));
  const libraryChevronTurn = useSharedValue(0);
  useEffect(() => {
    const target = libraryModalOpen ? 1 : 0;
    libraryChevronTurn.value = motionEnabled
      ? withTiming(target, { duration: motion.duration.fast })
      : target;
  }, [libraryChevronTurn, libraryModalOpen, motionEnabled]);
  const libraryChevronStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${libraryChevronTurn.value * 180}deg` }],
  }));
  const filtersActive = activeFilterCount > 0;
  const sortLabel =
    sortOptions.find((option) => option.value === sortMode)?.label ??
    sortOptions[0]?.label ??
    "";

  // Expandable search (controlled by the library header). Uncontrolled
  // usages (pickers) keep the field permanently mounted and visible.
  const isSearchControlled = searchOpen !== undefined;
  const [searchMounted, setSearchMounted] = useState(searchOpen ?? true);
  const [searchContentHeight, setSearchContentHeight] = useState(0);
  const searchProgress = useSharedValue(searchOpen ? 1 : 0);
  useEffect(() => {
    if (!isSearchControlled) return;
    if (searchOpen) {
      setSearchMounted(true);
      searchProgress.value = motionEnabled
        ? withTiming(1, { duration: motion.music.trackHighlightDuration })
        : 1;
      return;
    }
    if (motionEnabled) {
      searchProgress.value = withTiming(
        0,
        { duration: motion.music.trackHighlightDuration },
        (finished) => {
          "worklet";
          if (finished) scheduleOnRN(setSearchMounted, false);
        },
      );
    } else {
      searchProgress.value = 0;
      setSearchMounted(false);
    }
  }, [isSearchControlled, motionEnabled, searchOpen, searchProgress]);
  const searchContainerStyle = useAnimatedStyle(
    () => ({
      height: (searchContentHeight || 60) * searchProgress.value,
      opacity: searchProgress.value,
    }),
    [searchContentHeight],
  );

  // Brief heart bounce when favourites turns on; sparkles pulse on AI press.
  const heartScale = useSharedValue(1);
  const previousFavoritesRef = useRef(showFavoritesOnly);
  useEffect(() => {
    const wasShowing = previousFavoritesRef.current;
    previousFavoritesRef.current = showFavoritesOnly;
    if (showFavoritesOnly && !wasShowing && motionEnabled) {
      heartScale.value = withSequence(
        withTiming(1.22, { duration: 110 }),
        withSpring(1, motion.spring.responsive),
      );
    }
  }, [heartScale, motionEnabled, showFavoritesOnly]);
  const heartAnimatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: heartScale.value }],
  }));

  const sparkleScale = useSharedValue(1);
  const sparkleAnimatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: sparkleScale.value }],
  }));
  const handleAiPress = () => {
    if (motionEnabled) {
      sparkleScale.value = withSequence(
        withTiming(1.18, { duration: 110 }),
        withSpring(1, motion.spring.responsive),
      );
    }
    onOpenSmartTagger?.();
  };

  return (
    <>
      {isSearchControlled ? (
        searchMounted ? (
          <Animated.View style={[{ overflow: "hidden" }, searchContainerStyle]}>
            <View
              onLayout={(event) =>
                setSearchContentHeight(event.nativeEvent.layout.height)
              }
              style={{
                flexDirection: "row",
                alignItems: "center",
                gap: 2,
                paddingBottom: 4,
              }}
            >
              <View style={{ flex: 1, minWidth: 0 }}>
                <SearchBar
                  variant="filled"
                  autoFocus
                  placeholder={t("music.search-songs")}
                  searchText={searchText}
                  setSearchText={setSearchText}
                  clearAccessibilityLabel={t("music.clear-search")}
                />
              </View>
              <IconButton
                onIcon="close"
                offIcon="close"
                size={22}
                touchTargetSize={44}
                accessibilityLabel={t("general.close")}
                onPress={() => onCloseSearch?.()}
                animatePress
                hapticFeedback="light"
                showShadow={false}
                color={theme.onBackground}
              />
            </View>
          </Animated.View>
        ) : null
      ) : (
        <SearchBar
          variant="filled"
          placeholder={t("music.search-songs")}
          searchText={searchText}
          setSearchText={setSearchText}
          clearAccessibilityLabel={t("music.clear-search")}
        />
      )}
      <ThemedView
        style={{
          flexDirection: "row",
          alignItems: "center",
          gap: 6,
          marginTop: 4,
          marginBottom: 4,
        }}
      >
        <ThemedView style={{ flexShrink: 1, minWidth: 0 }}>
          {librarySelector ? (
            <View
              ref={libraryAnchorRef}
              collapsable={false}
              style={{ alignSelf: "flex-start" }}
            >
              <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel={t("music.library-selector")}
                accessibilityState={{ expanded: libraryModalOpen }}
                onPress={() => {
                  setOrderModalOpen(false);
                  setFilterModalOpen(false);
                  if (libraryModalOpen) {
                    closeLibraryMenu();
                  } else {
                    librarySelector.onRefresh();
                    setLibraryModalOpen(true);
                  }
                }}
                animatePress
                hapticFeedback="selection"
                showShadow={false}
                pressedBackgroundColor={theme.primaryContainer}
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 3,
                  maxWidth: "100%",
                  minHeight: 30,
                  paddingRight: 4,
                  borderRadius: 8,
                }}
              >
                <Animated.View
                  key={librarySelector.label}
                  entering={
                    motionEnabled
                      ? FadeIn.duration(motion.duration.fast)
                      : undefined
                  }
                  style={{ flexShrink: 1, minWidth: 0 }}
                >
                  <ThemedText
                    type={TextType.M}
                    bold
                    oneLineMode
                    style={{ color: theme.onBackground }}
                  >
                    {librarySelector.label}
                  </ThemedText>
                </Animated.View>
                <Animated.View style={libraryChevronStyle}>
                  <Ionicons
                    name="chevron-down"
                    size={14}
                    color={theme.textTint}
                  />
                </Animated.View>
              </TouchableOpacity>
            </View>
          ) : null}
          <ThemedView
            style={{
              flexDirection: "row",
              alignItems: "center",
              gap: 3,
              minWidth: 0,
            }}
          >
            <Animated.View
              key={trackCount}
              entering={
                motionEnabled
                  ? FadeIn.duration(motion.duration.fast)
                  : undefined
              }
            >
              <ThemedText
                type={librarySelector ? TextType.XSM : TextType.SM}
                oneLineMode
                accessibilityLiveRegion="polite"
                style={{
                  color: librarySelector
                    ? theme.textTint
                    : theme.onBackground,
                }}
              >
                {t("music.song-count", { count: trackCount })}
              </ThemedText>
            </Animated.View>
            {librarySelector ? (
              <ThemedText type={TextType.XSM} style={{ color: theme.textTint }}>
                ·
              </ThemedText>
            ) : null}
            <View
              ref={sortAnchorRef}
              collapsable={false}
              style={{ flexShrink: 1, minWidth: 0 }}
            >
              <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel={t("music.order")}
                accessibilityState={{ expanded: orderModalOpen }}
                onPress={() => {
                  setFilterModalOpen(false);
                  setLibraryModalOpen(false);
                  if (orderModalOpen) closeSortMenu();
                  else setOrderModalOpen(true);
                }}
                animatePress
                hapticFeedback="selection"
                showShadow={false}
                pressedBackgroundColor={theme.primaryContainer}
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 2,
                  minHeight: 28,
                  paddingRight: 4,
                  borderRadius: 8,
                }}
              >
                <ThemedText
                  type={TextType.XSM}
                  oneLineMode
                  style={{ color: theme.textTint, flexShrink: 1 }}
                >
                  {sortLabel}
                </ThemedText>
                <Animated.View style={chevronStyle}>
                  <Ionicons
                    name="chevron-down"
                    size={12}
                    color={theme.textTint}
                  />
                </Animated.View>
              </TouchableOpacity>
            </View>
          </ThemedView>
        </ThemedView>
        <ThemedView
          style={{
            flexDirection: "row",
            alignItems: "center",
            marginLeft: "auto",
            flexShrink: 0,
          }}
        >
          {!librarySelector && onToggleFavorites ? (
            <Animated.View style={heartAnimatedStyle}>
              <ToolbarAction
                selected={showFavoritesOnly}
                selectedColor={theme.error}
                onIcon="heart"
                offIcon="heart-outline"
                label={t(
                  showFavoritesOnly
                    ? "music.show-all-tracks"
                    : "music.show-favorites",
                )}
                disabled={!favoritesLoaded}
                onPress={onToggleFavorites}
              />
            </Animated.View>
          ) : null}
          {onOpenSmartTagger && (
            <Animated.View style={sparkleAnimatedStyle}>
              <ToolbarAction
                selected={false}
                onIcon="sparkles-outline"
                offIcon="sparkles-outline"
                label={t("music.ai-tagger-organize-action")}
                onPress={handleAiPress}
              />
            </Animated.View>
          )}
          <View ref={filterAnchorRef} collapsable={false}>
            <ToolbarAction
              selected={filtersActive}
              selectedColor={theme.primary}
              onIcon="options"
              offIcon="options-outline"
              label={t("music.filter")}
              badge={filtersActive ? activeFilterCount : undefined}
              showBackground={false}
              expanded={filterModalOpen}
              onPress={() => {
                setOrderModalOpen(false);
                setLibraryModalOpen(false);
                if (filterModalOpen) closeFilterMenu();
                else setFilterModalOpen(true);
              }}
            />
          </View>
          {showViewModeControls && (
            <ThemedView style={{ marginLeft: 10 }}>
              <ViewModeSegment viewMode={viewMode} setViewMode={setViewMode} />
            </ThemedView>
          )}
        </ThemedView>
      </ThemedView>
      <MusicSortMenu
        open={orderModalOpen}
        onClose={closeSortMenu}
        anchorRef={sortAnchorRef}
        options={sortOptions}
        selectedValue={sortMode}
        onSelect={(value) => {
          const option = sortOptions.find((item) => item.value === value);
          if (option) handleSortChange(option);
        }}
      />
      <MusicFilterPopover
        open={filterModalOpen}
        onClose={closeFilterMenu}
        anchorRef={filterAnchorRef}
        minimumDurationSeconds={minimumDurationSeconds}
        onMinimumDurationChange={setMinimumDurationSeconds}
        hideRecordings={hideCallRecordings}
        onHideRecordingsChange={setHideCallRecordings}
        activeFilterCount={activeFilterCount}
        onReset={onResetFilters}
      />
      {librarySelector && (
        <MusicLibrarySelectorPopover
          open={libraryModalOpen}
          onClose={closeLibraryMenu}
          anchorRef={libraryAnchorRef}
          selection={librarySelector.selection}
          playlists={librarySelector.playlists}
          playlistsLoading={librarySelector.playlistsLoading}
          allSongsCount={librarySelector.allSongsCount}
          favoritesCount={librarySelector.favoritesCount}
          onSelect={(selection) => {
            librarySelector.onSelect(selection);
            closeLibraryMenu();
          }}
          onCreatePlaylist={() => {
            closeLibraryMenu();
            librarySelector.onCreatePlaylist();
          }}
          onManagePlaylists={() => {
            closeLibraryMenu();
            librarySelector.onManagePlaylists();
          }}
        />
      )}
    </>
  );
};

export default MusicLibraryControls;
