import TouchableOpacity from "@/components/PressedButton";
import { TextType, ThemedText } from "@/components/ThemedText";
import type { Playlist } from "@/services/music/playlistStore";
import { motion } from "@/theme/motion";
import { useTheme } from "@/theme/ThemeContext";
import type { MusicLibrarySelection } from "@/utils/musicLibrarySelection";
import { Ionicons } from "@expo/vector-icons";
import { Image } from "expo-image";
import type { ComponentRef, RefObject } from "react";
import { ActivityIndicator, ScrollView, StyleSheet, View } from "react-native";
import { useTranslation } from "react-i18next";
import Animated, { FadeIn } from "react-native-reanimated";
import AnchoredPopover from "./AnchoredPopover";

const PLAYLIST_LIST_MAX_HEIGHT = 232;

const Divider = () => {
  const { theme } = useTheme();
  return (
    <View
      style={{
        height: StyleSheet.hairlineWidth,
        backgroundColor: theme.outlineVariant,
        marginHorizontal: 14,
        marginVertical: 6,
      }}
    />
  );
};

const SectionHeading = ({
  children,
  trailing,
}: {
  children: string;
  trailing?: string;
}) => {
  const { theme } = useTheme();
  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        paddingHorizontal: 14,
        paddingTop: 8,
        paddingBottom: 4,
      }}
    >
      <ThemedText
        type={TextType.XSM}
        style={{
          color: theme.textTint,
          textTransform: "uppercase",
          letterSpacing: 0.6,
        }}
      >
        {children}
      </ThemedText>
      {trailing ? (
        <ThemedText type={TextType.XSM} style={{ color: theme.textTint }}>
          {trailing}
        </ThemedText>
      ) : null}
    </View>
  );
};

function SelectorRow({
  icon,
  coverUri,
  label,
  count,
  selected,
  onPress,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  coverUri?: string | null;
  label: string;
  count?: number;
  selected: boolean;
  onPress: () => void;
}) {
  const { theme } = useTheme();
  return (
    <TouchableOpacity
      accessibilityRole="radio"
      accessibilityLabel={label}
      accessibilityState={{ selected, checked: selected }}
      onPress={onPress}
      animatePress
      hapticFeedback="selection"
      showShadow={false}
      pressedBackgroundColor={theme.primaryContainer}
      style={{
        minHeight: 44,
        flexDirection: "row",
        alignItems: "center",
        gap: 12,
        paddingHorizontal: 10,
        borderRadius: 10,
        backgroundColor: selected ? theme.primaryContainer : "transparent",
      }}
    >
      {coverUri ? (
        <Image
          source={{ uri: coverUri }}
          recyclingKey={coverUri}
          style={{ width: 30, height: 30, borderRadius: 8 }}
          accessibilityElementsHidden
        />
      ) : (
        <View
          style={{
            width: 30,
            height: 30,
            borderRadius: 8,
            alignItems: "center",
            justifyContent: "center",
            backgroundColor: selected
              ? theme.surface
              : theme.secondaryContainer,
          }}
        >
          <Ionicons
            name={icon}
            size={17}
            color={selected ? theme.primary : theme.textTint}
          />
        </View>
      )}
      <ThemedText
        type={TextType.SM}
        oneLineMode
        style={{
          flex: 1,
          minWidth: 0,
          color: selected ? theme.onPrimaryContainer : theme.onSurface,
        }}
      >
        {label}
      </ThemedText>
      {typeof count === "number" ? (
        <ThemedText
          type={TextType.XSM}
          style={{
            color: selected ? theme.onPrimaryContainer : theme.textTint,
            fontVariant: ["tabular-nums"],
          }}
        >
          {count}
        </ThemedText>
      ) : null}
      {selected && (
        <Animated.View entering={FadeIn.duration(motion.duration.fast)}>
          <Ionicons name="checkmark" size={18} color={theme.primary} />
        </Animated.View>
      )}
    </TouchableOpacity>
  );
}

/**
 * Anchored library selector: All songs, Favourites, every user playlist, and
 * the playlist management actions. Counts are each collection's total before
 * temporary search/duration filters.
 */
export default function MusicLibrarySelectorPopover({
  open,
  onClose,
  anchorRef,
  selection,
  playlists,
  playlistsLoading,
  allSongsCount,
  favoritesCount,
  onSelect,
  onCreatePlaylist,
  onManagePlaylists,
}: {
  open: boolean;
  onClose: () => void;
  anchorRef: RefObject<ComponentRef<typeof View> | null>;
  selection: MusicLibrarySelection;
  playlists: Playlist[];
  playlistsLoading: boolean;
  allSongsCount: number;
  favoritesCount: number;
  onSelect: (selection: MusicLibrarySelection) => void;
  onCreatePlaylist: () => void;
  onManagePlaylists: () => void;
}) {
  const { t } = useTranslation();
  const { theme } = useTheme();

  return (
    <AnchoredPopover
      open={open}
      onClose={onClose}
      anchorRef={anchorRef}
      preferredWidth={300}
      estimatedContentHeight={460}
    >
      <View style={{ paddingBottom: 8 }}>
        <SectionHeading>{t("music.library-section")}</SectionHeading>
        <View style={{ paddingHorizontal: 6 }}>
          <SelectorRow
            icon="musical-notes-outline"
            label={t("music.library-all-songs")}
            count={allSongsCount}
            selected={selection.type === "all"}
            onPress={() => onSelect({ type: "all" })}
          />
          <SelectorRow
            icon="heart-outline"
            label={t("music.library-favourites")}
            count={favoritesCount}
            selected={selection.type === "favourites"}
            onPress={() => onSelect({ type: "favourites" })}
          />
        </View>
        <Divider />
        <SectionHeading trailing={String(playlists.length)}>
          {t("music.my-playlists")}
        </SectionHeading>
        {playlistsLoading && playlists.length === 0 ? (
          <ActivityIndicator
            color={theme.primary}
            style={{ paddingVertical: 18 }}
          />
        ) : playlists.length === 0 ? (
          <ThemedText
            type={TextType.XSM}
            style={{
              color: theme.textTint,
              paddingHorizontal: 14,
              paddingVertical: 10,
            }}
          >
            {t("music.library-no-playlists")}
          </ThemedText>
        ) : (
          <ScrollView
            nestedScrollEnabled
            showsVerticalScrollIndicator={false}
            style={{ maxHeight: PLAYLIST_LIST_MAX_HEIGHT }}
            contentContainerStyle={{ paddingHorizontal: 6 }}
          >
            {playlists.map((playlist) => (
              <SelectorRow
                key={playlist.id}
                icon="list-outline"
                coverUri={playlist.coverUri}
                label={playlist.name}
                count={playlist.trackCount}
                selected={
                  selection.type === "playlist" &&
                  selection.playlistId === playlist.id
                }
                onPress={() =>
                  onSelect({ type: "playlist", playlistId: playlist.id })
                }
              />
            ))}
          </ScrollView>
        )}
        <Divider />
        <View style={{ paddingHorizontal: 6 }}>
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel={t("music.create-playlist")}
            onPress={onCreatePlaylist}
            animatePress
            hapticFeedback="selection"
            showShadow={false}
            pressedBackgroundColor={theme.primaryContainer}
            style={{
              minHeight: 44,
              flexDirection: "row",
              alignItems: "center",
              gap: 12,
              paddingHorizontal: 10,
              borderRadius: 10,
            }}
          >
            <Ionicons name="add" size={20} color={theme.primary} />
            <ThemedText
              type={TextType.SM}
              style={{ flex: 1, color: theme.onSurface }}
            >
              {t("music.create-playlist")}
            </ThemedText>
          </TouchableOpacity>
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel={t("music.manage-playlists")}
            onPress={onManagePlaylists}
            animatePress
            hapticFeedback="selection"
            showShadow={false}
            pressedBackgroundColor={theme.primaryContainer}
            style={{
              minHeight: 44,
              flexDirection: "row",
              alignItems: "center",
              gap: 12,
              paddingHorizontal: 10,
              borderRadius: 10,
            }}
          >
            <Ionicons
              name="settings-outline"
              size={19}
              color={theme.textTint}
            />
            <ThemedText
              type={TextType.SM}
              style={{ flex: 1, color: theme.onSurface }}
            >
              {t("music.manage-playlists")}
            </ThemedText>
            <Ionicons name="chevron-forward" size={16} color={theme.textTint} />
          </TouchableOpacity>
        </View>
      </View>
    </AnchoredPopover>
  );
}
