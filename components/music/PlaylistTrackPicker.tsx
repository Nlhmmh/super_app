import CustomButton from "@/components/CustomButton";
import CustomModal from "@/components/CustomModal";
import PressedButton from "@/components/PressedButton";
import { TextType,ThemedText } from "@/components/ThemedText";
import { ThemedView } from "@/components/ThemedView";
import type { useMusicLibrary } from "@/components/music/useMusicLibrary";
import MusicLibraryControls from "@/components/music/MusicLibraryControls";
import { useTheme } from "@/theme/ThemeContext";
import { Ionicons } from "@expo/vector-icons";
import { useMemo } from "react";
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
  const { theme } = useTheme();
  const selection = useMemo(
    () => new Set(selectedTrackUris),
    [selectedTrackUris],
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
              renderItem={({ item }) => {
                const selected = selection.has(item.uri);
                return (
                  <PressedButton
                    accessibilityRole="button"
                    accessibilityLabel={`${item.title}, ${item.artist || t("music.unknown-artist")}`}
                    accessibilityState={{ selected }}
                    onPress={() => onToggleTrack(item.uri)}
                    style={{
                      minHeight: 44,
                      flexDirection: "row",
                      alignItems: "center",
                      gap: 10,
                      padding: 12,
                      borderRadius: 14,
                      borderWidth: 1,
                      borderColor: theme.outline,
                      backgroundColor: theme.primaryContainer,
                    }}
                  >
                    <Ionicons
                      name={selected ? "checkbox" : "square-outline"}
                      size={22}
                      color={
                        selected ? theme.primary : theme.onPrimaryContainer
                      }
                    />
                    <ThemedView style={{ flex: 1 }}>
                      <ThemedText
                        bold
                        numberOfLines={1}
                        style={{ color: theme.onPrimaryContainer }}
                      >
                        {item.title}
                      </ThemedText>
                      <ThemedText
                        type={TextType.SM}
                        numberOfLines={1}
                        style={{ color: theme.onPrimaryContainer }}
                      >
                        {item.artist || t("music.unknown-artist")}
                      </ThemedText>
                    </ThemedView>
                  </PressedButton>
                );
              }}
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
