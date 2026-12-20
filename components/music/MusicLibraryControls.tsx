import CustomModal from "@/components/CustomModal";
import IconButton from "@/components/IconButton";
import Pad from "@/components/Pad";
import SearchBar from "@/components/SearchBar";
import { TextType, ThemedText } from "@/components/ThemedText";
import { ThemedView } from "@/components/ThemedView";
import CustomButton from "@/components/CustomButton";
import { useTheme } from "@/theme/ThemeContext";
import type { labelValuePair } from "@/utils/models";
import { Checkbox } from "expo-checkbox";
import { useState } from "react";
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
        placeholder={t("music.search-songs")}
        searchText={searchText}
        setSearchText={setSearchText}
        clearAccessibilityLabel={t("music.clear-search")}
      />
      <Pad height={12} />
      <ThemedView
        style={{
          flexDirection: "row",
          justifyContent: showViewModeControls ? "space-between" : "flex-start",
          alignItems: "center",
          gap: 8,
          marginBottom: 8,
        }}
      >
        <ThemedView
          style={{ flexDirection: "row", alignItems: "center", gap: 4 }}
        >
          <ThemedText type={TextType.SM}>
            {t("music.song-count", { count: trackCount })}
          </ThemedText>
          <IconButton
            accessibilityRole="button"
            isOn={sortMode !== "newest"}
            onIcon="swap-vertical"
            offIcon="swap-vertical-outline"
            size={22}
            onPress={() => setOrderModalOpen(true)}
            animatePress
            hapticFeedback="selection"
            color={
              sortMode !== "newest"
                ? theme.onPrimaryContainer
                : theme.onSecondaryContainer
            }
            showShadow={false}
            pressedBackgroundColor={theme.primaryContainer}
            accessibilityLabel={t("music.order")}
            accessibilityState={{ selected: sortMode !== "newest" }}
            style={{
              width: 44,
              height: 44,
              borderRadius: 22,
            }}
          />
          <IconButton
            isOn={showFavoritesOnly}
            onIcon="heart"
            offIcon="heart-outline"
            size={22}
            color={showFavoritesOnly ? theme.error : theme.onSecondaryContainer}
            accessibilityLabel={t(
              showFavoritesOnly ? "music.show-all-tracks" : "music.show-favorites",
            )}
            disabled={!favoritesLoaded}
            onPress={onToggleFavorites}
            animatePress
            hapticFeedback="light"
            showShadow={false}
            pressedBackgroundColor={theme.primaryContainer}
            style={{
              width: 44,
              height: 44,
            }}
          />
          {onOpenSmartTagger && (
            <IconButton
              accessibilityRole="button"
              onIcon="sparkles-outline"
              offIcon="sparkles-outline"
              size={22}
              variant="subtle"
              onPress={onOpenSmartTagger}
              animatePress
              hapticFeedback="selection"
              color={theme.onSecondaryContainer}
              showShadow={false}
              pressedBackgroundColor={theme.primaryContainer}
              accessibilityLabel={t("music.ai-tagger-organize-action")}
              style={{
                width: 44,
                height: 44,
                borderRadius: 22,
              }}
            />
          )}
          <IconButton
            accessibilityRole="button"
            isOn={filtersActive}
            onIcon="filter"
            offIcon="filter"
            size={22}
            variant="subtle"
            onPress={() => setFilterModalOpen(true)}
            animatePress
            hapticFeedback="selection"
            color={
              filtersActive
                ? theme.onPrimaryContainer
                : theme.onSecondaryContainer
            }
            showShadow={false}
            pressedBackgroundColor={theme.primaryContainer}
            accessibilityLabel={t("music.filter")}
            accessibilityState={{
              selected: filtersActive,
            }}
            style={{
              width: 44,
              height: 44,
              borderRadius: 22,
            }}
          />
        </ThemedView>
        {showViewModeControls && (
          <ThemedView style={{ flexDirection: "row", gap: 8 }}>
            <IconButton
              accessibilityRole="button"
              isOn={viewMode === "grid"}
              onIcon="grid"
              offIcon="grid-outline"
              size={22}
              onPress={() => setViewMode("grid")}
              animatePress
              hapticFeedback="selection"
              color={
                viewMode === "grid"
                  ? theme.onPrimaryContainer
                  : theme.onSecondaryContainer
              }
              showShadow={false}
              pressedBackgroundColor={theme.primaryContainer}
              accessibilityLabel={t("radio.grid-view")}
              accessibilityState={{ selected: viewMode === "grid" }}
              style={{
                width: 44,
                height: 44,
                borderRadius: 14,
              }}
            />
            <IconButton
              accessibilityRole="button"
              isOn={viewMode === "list"}
              onIcon="list"
              offIcon="list-outline"
              size={22}
              onPress={() => setViewMode("list")}
              animatePress
              hapticFeedback="selection"
              color={
                viewMode === "list"
                  ? theme.onPrimaryContainer
                  : theme.onSecondaryContainer
              }
              showShadow={false}
              pressedBackgroundColor={theme.primaryContainer}
              accessibilityLabel={t("radio.list-view")}
              accessibilityState={{ selected: viewMode === "list" }}
              style={{
                width: 44,
                height: 44,
                borderRadius: 14,
              }}
            />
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
