import CustomModal from "@/components/CustomModal";
import IconButton from "@/components/IconButton";
import SearchBar from "@/components/SearchBar";
import { TextType, ThemedText } from "@/components/ThemedText";
import { ThemedView } from "@/components/ThemedView";
import CustomButton from "@/components/CustomButton";
import { useTheme } from "@/theme/ThemeContext";
import { motion, resolveMusicMotionPreferences } from "@/theme/motion";
import type { Ionicons } from "@expo/vector-icons";
import Animated, {
  interpolateColor,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import type { labelValuePair } from "@/utils/models";
import { Checkbox } from "expo-checkbox";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  SHORT_TRACK_FILTER_SECONDS,
  THIRTY_SECOND_TRACK_FILTER_SECONDS,
  type MusicSort,
} from "./musicLibraryUtils";
import SelectBox from "@/components/SelectBox";
import { useInteractionPreferences } from "@/contexts/InteractionPreferencesContext";
import { triggerHapticFeedback } from "@/utils/haptics";

type MusicLibraryControlsProps = {
  searchText: string;
  setSearchText: React.Dispatch<React.SetStateAction<string>>;
  trackCount: number;
  sortMode: MusicSort;
  sortOptions: labelValuePair[];
  onSortChange: (option: labelValuePair) => void;
  hideShortTracks: boolean;
  setHideShortTracks: (value: React.SetStateAction<boolean>) => void;
  hideTracksUnder30Seconds: boolean;
  setHideTracksUnder30Seconds: (value: React.SetStateAction<boolean>) => void;
  hideCallRecordings: boolean;
  setHideCallRecordings: (value: React.SetStateAction<boolean>) => void;
  showFavoritesOnly: boolean;
  favoritesLoaded: boolean;
  onToggleFavorites: () => void;
  viewMode: "grid" | "list";
  setViewMode: (viewMode: "grid" | "list") => void;
  showViewModeControls?: boolean;
  onOpenSmartTagger?: () => void;
};

type IconName = keyof typeof Ionicons.glyphMap;

// Compact toolbar toggle. The selected pill fades in so the active state is
// obvious without relying on icon colour alone.
function ToolbarAction({
  selected,
  selectedColor,
  onIcon,
  offIcon,
  label,
  disabled,
  onPress,
}: {
  selected: boolean;
  selectedColor?: string;
  onIcon: IconName;
  offIcon: IconName;
  label: string;
  disabled?: boolean;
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
      backgroundColor: interpolateColor(
        progress.value,
        [0, 1],
        ["transparent", theme.primaryContainer],
      ),
    }),
    [theme.primaryContainer],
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
        style={{ width: 44, height: 44, borderRadius: 22 }}
      />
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
  hideShortTracks,
  setHideShortTracks,
  hideTracksUnder30Seconds,
  setHideTracksUnder30Seconds,
  hideCallRecordings,
  setHideCallRecordings,
  showFavoritesOnly,
  favoritesLoaded,
  onToggleFavorites,
  viewMode,
  setViewMode,
  showViewModeControls = true,
  onOpenSmartTagger,
}: MusicLibraryControlsProps) => {
  const { t } = useTranslation();
  const { theme } = useTheme();
  const { hapticsEnabled, hapticsReady } = useInteractionPreferences();
  const [orderModalOpen, setOrderModalOpen] = useState(false);
  const [filterModalOpen, setFilterModalOpen] = useState(false);

  const handleSortChange = (option: labelValuePair) => {
    onSortChange(option);
    setOrderModalOpen(false);
  };
  const filtersActive =
    hideShortTracks || hideTracksUnder30Seconds || hideCallRecordings;

  return (
    <>
      <SearchBar
        variant="filled"
        placeholder={t("music.search-songs")}
        searchText={searchText}
        setSearchText={setSearchText}
        clearAccessibilityLabel={t("music.clear-search")}
      />
      <ThemedView
        style={{
          flexDirection: "row",
          justifyContent: "flex-start",
          alignItems: "center",
          gap: 10,
          marginTop: 8,
          marginBottom: 4,
        }}
      >
        <ThemedText
          type={TextType.SM}
          oneLineMode
          accessibilityLiveRegion="polite"
          style={{ color: theme.textTint, flexShrink: 1 }}
        >
          {t("music.song-count", { count: trackCount })}
        </ThemedText>
        <ThemedView
          style={{ flexDirection: "row", alignItems: "center", flexShrink: 0 }}
        >
          <ToolbarAction
            selected={sortMode !== "newest"}
            onIcon="swap-vertical"
            offIcon="swap-vertical-outline"
            label={t("music.order")}
            onPress={() => setOrderModalOpen(true)}
          />
          <ToolbarAction
            selected={showFavoritesOnly}
            selectedColor={theme.error}
            onIcon="heart"
            offIcon="heart-outline"
            label={t(
              showFavoritesOnly ? "music.show-all-tracks" : "music.show-favorites",
            )}
            disabled={!favoritesLoaded}
            onPress={onToggleFavorites}
          />
          {onOpenSmartTagger && (
            <ToolbarAction
              selected={false}
              onIcon="sparkles-outline"
              offIcon="sparkles-outline"
              label={t("music.ai-tagger-organize-action")}
              onPress={onOpenSmartTagger}
            />
          )}
          <ToolbarAction
            selected={filtersActive}
            onIcon="filter"
            offIcon="filter-outline"
            label={t("music.filter")}
            onPress={() => setFilterModalOpen(true)}
          />
        </ThemedView>
        {showViewModeControls && (
          <ThemedView style={{ marginLeft: "auto" }}>
            <ViewModeSegment viewMode={viewMode} setViewMode={setViewMode} />
          </ThemedView>
        )}
      </ThemedView>
      <CustomModal
        open={orderModalOpen}
        onClose={() => setOrderModalOpen(false)}
        title={t("music.order-by")}
        centered
        flexStart
        body={
          <SelectBox
            options={sortOptions}
            sel={sortOptions.find((option) => option.value === sortMode)}
            setSel={handleSortChange}
            isWrap
          />
        }
      />
      <CustomModal
        open={filterModalOpen}
        onClose={() => setFilterModalOpen(false)}
        title={t("music.filter-title")}
        centered
        flexStart
        body={
          <ThemedView style={{ gap: 16 }}>
            <ThemedView
              style={{
                flexDirection: "row",
                alignItems: "center",
                gap: 12,
                paddingHorizontal: 10,
                paddingVertical: 6,
                borderRadius: 12,
                backgroundColor: theme.secondaryContainer,
              }}
            >
              <Checkbox
                value={hideShortTracks}
                onValueChange={(value) => {
                  triggerHapticFeedback(
                    "selection",
                    hapticsReady && hapticsEnabled,
                  );
                  setHideShortTracks(value);
                }}
                color={hideShortTracks ? theme.primary : undefined}
              />
              <CustomButton
                title={t("music.filter-short-tracks", {
                  seconds: SHORT_TRACK_FILTER_SECONDS,
                })}
                textType={TextType.SM}
                variant="subtle"
                showShadow={false}
                pressedBackgroundColor={theme.primaryContainer}
                accessibilityLabel={t("music.filter-short-tracks", {
                  seconds: SHORT_TRACK_FILTER_SECONDS,
                })}
                style={{
                  flex: 1,
                  minHeight: 44,
                  justifyContent: "center",
                  alignItems: "flex-start",
                  paddingHorizontal: 0,
                  backgroundColor: "transparent",
                }}
                hapticFeedback="selection"
                onPress={() => setHideShortTracks((value) => !value)}
              />
            </ThemedView>
            <ThemedView
              style={{
                flexDirection: "row",
                alignItems: "center",
                gap: 12,
                paddingHorizontal: 10,
                paddingVertical: 6,
                borderRadius: 12,
                backgroundColor: theme.secondaryContainer,
              }}
            >
              <Checkbox
                value={hideTracksUnder30Seconds}
                onValueChange={(value) => {
                  triggerHapticFeedback(
                    "selection",
                    hapticsReady && hapticsEnabled,
                  );
                  setHideTracksUnder30Seconds(value);
                }}
                color={hideTracksUnder30Seconds ? theme.primary : undefined}
              />
              <CustomButton
                title={t("music.filter-short-tracks", {
                  seconds: THIRTY_SECOND_TRACK_FILTER_SECONDS,
                })}
                textType={TextType.SM}
                variant="subtle"
                showShadow={false}
                pressedBackgroundColor={theme.primaryContainer}
                accessibilityLabel={t("music.filter-short-tracks", {
                  seconds: THIRTY_SECOND_TRACK_FILTER_SECONDS,
                })}
                style={{
                  flex: 1,
                  minHeight: 44,
                  justifyContent: "center",
                  alignItems: "flex-start",
                  paddingHorizontal: 0,
                  backgroundColor: "transparent",
                }}
                hapticFeedback="selection"
                onPress={() => setHideTracksUnder30Seconds((value) => !value)}
              />
            </ThemedView>
            <ThemedView
              style={{
                flexDirection: "row",
                alignItems: "center",
                gap: 12,
                paddingHorizontal: 10,
                paddingVertical: 6,
                borderRadius: 12,
                backgroundColor: theme.secondaryContainer,
              }}
            >
              <Checkbox
                value={hideCallRecordings}
                onValueChange={(value) => {
                  triggerHapticFeedback(
                    "selection",
                    hapticsReady && hapticsEnabled,
                  );
                  setHideCallRecordings(value);
                }}
                color={hideCallRecordings ? theme.primary : undefined}
              />
              <CustomButton
                title={t("music.filter-call-recordings")}
                textType={TextType.SM}
                variant="subtle"
                showShadow={false}
                pressedBackgroundColor={theme.primaryContainer}
                accessibilityLabel={t("music.filter-call-recordings")}
                style={{
                  flex: 1,
                  minHeight: 44,
                  justifyContent: "center",
                  alignItems: "flex-start",
                  paddingHorizontal: 0,
                  backgroundColor: "transparent",
                }}
                hapticFeedback="selection"
                onPress={() => setHideCallRecordings((value) => !value)}
              />
            </ThemedView>
          </ThemedView>
        }
      />
    </>
  );
};

export default MusicLibraryControls;
