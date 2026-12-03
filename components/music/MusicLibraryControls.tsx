import CustomModal from "@/components/CustomModal";
import IconButton from "@/components/IconButton";
import Pad from "@/components/Pad";
import SearchBar from "@/components/SearchBar";
import { TextType, ThemedText } from "@/components/ThemedText";
import { ThemedView } from "@/components/ThemedView";
import { useTheme } from "@/theme/ThemeContext";
import type { labelValuePair } from "@/utils/models";
import { Ionicons } from "@expo/vector-icons";
import { Checkbox } from "expo-checkbox";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import TouchableOpacity from "@/components/PressedButton";
import {
  SHORT_TRACK_FILTER_SECONDS,
  THIRTY_SECOND_TRACK_FILTER_SECONDS,
  type MusicSort,
} from "./musicLibraryUtils";
import SelectBox from "@/components/SelectBox";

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
}: MusicLibraryControlsProps) => {
  const { t } = useTranslation();
  const { theme } = useTheme();
  const [orderModalOpen, setOrderModalOpen] = useState(false);
  const [filterModalOpen, setFilterModalOpen] = useState(false);

  const handleSortChange = (option: labelValuePair) => {
    onSortChange(option);
    setOrderModalOpen(false);
  };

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
            isOn={sortMode !== "newest"}
            onIcon="swap-vertical"
            offIcon="swap-vertical-outline"
            size={22}
            onPress={() => setOrderModalOpen(true)}
            accessibilityLabel={t("music.order")}
            accessibilityState={{ selected: sortMode !== "newest" }}
            style={{ width: 44, height: 44 }}
          />
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel={t(
              showFavoritesOnly
                ? "music.show-all-tracks"
                : "music.show-favorites",
            )}
            accessibilityState={{
              selected: showFavoritesOnly,
              disabled: !favoritesLoaded,
            }}
            disabled={!favoritesLoaded}
            onPress={onToggleFavorites}
            style={{
              width: 44,
              height: 44,
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <Ionicons
              name={showFavoritesOnly ? "heart" : "heart-outline"}
              size={22}
              color={showFavoritesOnly ? theme.error : theme.onBackground}
            />
          </TouchableOpacity>
          <IconButton
            isOn={
              hideShortTracks || hideTracksUnder30Seconds || hideCallRecordings
            }
            onIcon="filter"
            offIcon="filter-outline"
            size={22}
            onPress={() => setFilterModalOpen(true)}
            accessibilityLabel={t("music.filter")}
            accessibilityState={{
              selected:
                hideShortTracks ||
                hideTracksUnder30Seconds ||
                hideCallRecordings,
            }}
            style={{ width: 44, height: 44 }}
          />
        </ThemedView>
        {showViewModeControls && (
          <ThemedView style={{ flexDirection: "row", gap: 8 }}>
            <IconButton
              isOn={viewMode === "grid"}
              onIcon="grid"
              offIcon="grid-outline"
              size={22}
              onPress={() => setViewMode("grid")}
              accessibilityLabel={t("radio.grid-view")}
              accessibilityState={{ selected: viewMode === "grid" }}
              style={{ width: 44, height: 44 }}
            />
            <IconButton
              isOn={viewMode === "list"}
              onIcon="list"
              offIcon="list-outline"
              size={22}
              onPress={() => setViewMode("list")}
              accessibilityLabel={t("radio.list-view")}
              accessibilityState={{ selected: viewMode === "list" }}
              style={{ width: 44, height: 44 }}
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
              style={{ flexDirection: "row", alignItems: "center", gap: 12 }}
            >
              <Checkbox
                value={hideShortTracks}
                onValueChange={setHideShortTracks}
                color={hideShortTracks ? theme.primary : undefined}
              />
              <TouchableOpacity
                style={{ flex: 1 }}
                onPress={() => setHideShortTracks((value) => !value)}
              >
                <ThemedText>
                  {t("music.filter-short-tracks", {
                    seconds: SHORT_TRACK_FILTER_SECONDS,
                  })}
                </ThemedText>
              </TouchableOpacity>
            </ThemedView>
            <ThemedView
              style={{ flexDirection: "row", alignItems: "center", gap: 12 }}
            >
              <Checkbox
                value={hideTracksUnder30Seconds}
                onValueChange={setHideTracksUnder30Seconds}
                color={hideTracksUnder30Seconds ? theme.primary : undefined}
              />
              <TouchableOpacity
                style={{ flex: 1 }}
                onPress={() => setHideTracksUnder30Seconds((value) => !value)}
              >
                <ThemedText>
                  {t("music.filter-short-tracks", {
                    seconds: THIRTY_SECOND_TRACK_FILTER_SECONDS,
                  })}
                </ThemedText>
              </TouchableOpacity>
            </ThemedView>
            <ThemedView
              style={{ flexDirection: "row", alignItems: "center", gap: 12 }}
            >
              <Checkbox
                value={hideCallRecordings}
                onValueChange={setHideCallRecordings}
                color={hideCallRecordings ? theme.primary : undefined}
              />
              <TouchableOpacity
                style={{ flex: 1 }}
                onPress={() => setHideCallRecordings((value) => !value)}
              >
                <ThemedText>{t("music.filter-call-recordings")}</ThemedText>
              </TouchableOpacity>
            </ThemedView>
          </ThemedView>
        }
      />
    </>
  );
};

export default MusicLibraryControls;
