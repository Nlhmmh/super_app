import CustomButton from "@/components/CustomButton";
import CustomModal from "@/components/CustomModal";
import { TextType, ThemedText } from "@/components/ThemedText";
import { ThemedView } from "@/components/ThemedView";
import { useTheme } from "@/theme/ThemeContext";
import type { MusicTaggingController } from "@/hooks/music/useMusicTagging";
import { analyzeTrackMetadata } from "@/services/music/ai-tagging/filenameNormalizer";
import { listRecordsByStatus } from "@/services/music/ai-tagging/musicTaggingStore";
import type { AudioTrack } from "@/contexts/AudioPlayerContext";
import { Ionicons } from "@expo/vector-icons";
import { Checkbox } from "expo-checkbox";
import PressedButton from "@/components/PressedButton";
import MusicLibraryControls from "@/components/music/MusicLibraryControls";
import MusicTrackArtwork from "@/components/music/MusicTrackArtwork";
import {
  createMusicSortOptions,
  filterMusicTracks,
  getMusicDisplayTitle,
  sortMusicTracks,
  type MusicSort,
} from "@/components/music/musicLibraryUtils";
import { formatMillisecondsToTime } from "@/utils/utils";
import {
  countActiveMusicFilters,
  type MinimumTrackDuration,
} from "@/utils/musicFilters";
import { router } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { ActivityIndicator, ScrollView, View } from "react-native";
import MetadataReviewCard from "./MetadataReviewCard";
import TaggingProgress from "./TaggingProgress";

export type SmartTaggerMode = "ai" | "edit" | "organize";
export type SmartTaggerScope =
  | "unknown-artist"
  | "missing-title"
  | "messy"
  | "selected"
  | "all"
  | "failed";

const SCOPE_ICONS: Record<SmartTaggerScope, keyof typeof Ionicons.glyphMap> = {
  "unknown-artist": "person-outline",
  "missing-title": "text-outline",
  messy: "construct-outline",
  selected: "list-outline",
  all: "albums-outline",
  failed: "alert-circle-outline",
};

const SCOPE_KEYS: SmartTaggerScope[] = [
  "unknown-artist",
  "missing-title",
  "messy",
  "selected",
  "all",
  "failed",
];

type Props = {
  open: boolean;
  mode: SmartTaggerMode;
  controller: MusicTaggingController;
  hasOverride: (uri: string) => boolean;
  onClose: () => void;
};

export default function SmartTaggerSheet({
  open,
  mode,
  controller,
  hasOverride,
  onClose,
}: Props) {
  const { t } = useTranslation();
  const { theme } = useTheme();
  const [scope, setScope] = useState<SmartTaggerScope>("unknown-artist");
  const [picked, setPicked] = useState<ReadonlySet<string>>(new Set());
  const [failedUris, setFailedUris] = useState<ReadonlySet<string>>(new Set());
  // Results render in a plain ScrollView, so cap mounted cards and page
  // them in — "All tracks" on a large library must not mount thousands.
  const [renderLimit, setRenderLimit] = useState(50);
  const [pickerLimit, setPickerLimit] = useState(50);

  useEffect(() => {
    if (open) setRenderLimit(50);
  }, [mode, open]);

  useEffect(() => {
    if (open) setPickerLimit(50);
  }, [open, scope]);

  // Selected-tracks picker reuses the library screen's own controls and
  // sort/filter rules (shared pure utilities), with local picker state.
  const [pickerSearch, setPickerSearch] = useState("");
  const [pickerSort, setPickerSort] = useState<MusicSort>("newest");
  const [pickerFavoritesOnly, setPickerFavoritesOnly] = useState(false);
  const [pickerMinDuration, setPickerMinDuration] =
    useState<MinimumTrackDuration>(30);
  const [pickerHideCall, setPickerHideCall] = useState(true);
  const pickerSortOptions = useMemo(() => createMusicSortOptions(t), [t]);
  const pickerFavoriteSet = useMemo(
    () => new Set(controller.favoriteUris),
    [controller.favoriteUris],
  );
  const pickerTracks = useMemo(
    () =>
      filterMusicTracks(sortMusicTracks(controller.libraryTracks, pickerSort), {
        query: pickerSearch,
        showFavoritesOnly: pickerFavoritesOnly,
        favoriteUris: pickerFavoriteSet,
        minimumDurationSeconds: pickerMinDuration,
        hideCallRecordings: pickerHideCall,
      }),
    [
      controller.libraryTracks,
      pickerFavoriteSet,
      pickerFavoritesOnly,
      pickerHideCall,
      pickerMinDuration,
      pickerSearch,
      pickerSort,
    ],
  );
  const handlePickerSearch: React.Dispatch<React.SetStateAction<string>> = (
    value,
  ) => {
    setPickerSearch(value);
    setPickerLimit(50);
  };

  useEffect(() => {
    if (!open || mode === "edit") return;
    // Re-check the installed model list every time the sheet opens so the
    // model status is correct immediately, not only after a failed run.
    void controller.refreshModels();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, open]);

  useEffect(() => {
    if (!open || mode !== "organize" || controller.running) return;
    let active = true;
    void listRecordsByStatus("failed")
      .then((records) => {
        if (active) setFailedUris(new Set(records.map((record) => record.trackUri)));
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [controller.running, mode, open]);

  const organizeTracks = useMemo<AudioTrack[]>(() => {
    const all = controller.libraryTracks;
    const known = controller.knownArtists;
    switch (scope) {
      case "unknown-artist":
        return all.filter(
          (track) => analyzeTrackMetadata(track, known).unknownArtist,
        );
      case "missing-title":
        return all.filter(
          (track) => analyzeTrackMetadata(track, known).missingTitle,
        );
      case "messy":
        return all.filter(
          (track) => analyzeTrackMetadata(track, known).messyFilename,
        );
      case "selected":
        return all.filter((track) => picked.has(track.uri));
      case "failed":
        return all.filter((track) => failedUris.has(track.uri));
      case "all":
        return all;
    }
  }, [controller.knownArtists, controller.libraryTracks, failedUris, picked, scope]);

  const modelBusy =
    !controller.running &&
    (controller.status === "generating" || controller.status === "loading");
  const hasInstalledModel = controller.modelState === "ready";

  const startOrganize = () => {
    void controller.runForTracks(organizeTracks);
  };

  const togglePicked = (uri: string) => {
    setPicked((previous) => {
      const next = new Set(previous);
      if (next.has(uri)) next.delete(uri);
      else next.add(uri);
      return next;
    });
  };

  const title =
    mode === "organize"
      ? t("music.ai-tagger-organize")
      : mode === "edit"
        ? t("music.ai-tagger-edit")
        : t("music.ai-tagger-fix");

  return (
    <CustomModal
      open={open}
      onClose={onClose}
      title={title}
      centered
      flexStart
      body={
        <ScrollView style={{ maxHeight: 560 }} showsVerticalScrollIndicator={false}>
          <ThemedView style={{ gap: 12 }}>
            {mode !== "edit" && controller.modelState !== "none" && (
              <ThemedView
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 10,
                  minHeight: 52,
                  paddingHorizontal: 14,
                  paddingVertical: 10,
                  borderRadius: 14,
                  backgroundColor: theme.secondaryContainer,
                }}
              >
                {controller.modelState === "ready" ? (
                  <Ionicons
                    name="checkmark-circle"
                    size={22}
                    color={theme.primary}
                  />
                ) : (
                  <ActivityIndicator size="small" color={theme.primary} />
                )}
                <ThemedText style={{ flex: 1 }} bold={controller.modelState === "ready"}>
                  {controller.modelState === "checking"
                    ? t("music.ai-tagger-model-checking")
                    : controller.modelState === "loading"
                      ? controller.taggerModelName
                        ? t("music.ai-tagger-model-loading-named", {
                            name: controller.taggerModelName,
                          })
                        : t("music.ai-tagger-model-loading")
                      : controller.taggerModelName
                        ? t("music.ai-tagger-model-ready", {
                            name: controller.taggerModelName,
                          })
                        : t("music.ai-tagger-model-checking")}
                </ThemedText>
              </ThemedView>
            )}
            {mode !== "edit" &&
              (controller.modelState === "none" || (!hasInstalledModel && controller.runError === "no-model")) && (
              <ThemedView style={{ gap: 8 }}>
                <ThemedText>{t("music.ai-tagger-no-model")}</ThemedText>
                <CustomButton
                  title={t("music.ai-tagger-open-models")}
                  variant="secondary"
                  size="small"
                  onPress={() => {
                    onClose();
                    router.push("/ai-assistant/models");
                  }}
                  style={{ minHeight: 44, alignSelf: "flex-start" }}
                />
              </ThemedView>
            )}
            {controller.runError === "model-busy" && (
              <ThemedText type={TextType.ERROR}>
                {t("music.ai-tagger-busy")}
              </ThemedText>
            )}
            {modelBusy && (
              <ThemedText style={{ color: theme.textTint }}>
                {t("music.ai-tagger-busy")}
              </ThemedText>
            )}
            {controller.runError === "disabled" && (
              <ThemedText>{t("music.ai-tagger-disabled")}</ThemedText>
            )}

            {mode === "organize" && (
              <ThemedView style={{ gap: 14 }}>
                <ThemedText style={{ color: theme.textTint }}>
                  {t("music.ai-tagger-organize-description")}
                </ThemedText>
                <ThemedText bold>{t("music.ai-tagger-scope-title")}</ThemedText>
                {SCOPE_KEYS.map((key) => {
                  const selectedScope = scope === key;
                  return (
                    <PressedButton
                      key={key}
                      accessibilityRole="radio"
                      accessibilityState={{ checked: selectedScope }}
                      accessibilityLabel={t(`music.ai-tagger-scope-${key}`)}
                      onPress={() => setScope(key)}
                      animatePress
                      hapticFeedback="selection"
                      showShadow={false}
                      pressedBackgroundColor={theme.primaryContainer}
                      style={{
                        flexDirection: "row",
                        alignItems: "center",
                        gap: 12,
                        minHeight: 60,
                        paddingHorizontal: 12,
                        paddingVertical: 10,
                        borderRadius: 14,
                        borderWidth: 1,
                        borderColor: selectedScope
                          ? theme.primary
                          : theme.outlineVariant,
                        backgroundColor: selectedScope
                          ? theme.primaryContainer
                          : theme.surface,
                      }}
                    >
                      <View
                        style={{
                          width: 40,
                          height: 40,
                          borderRadius: 20,
                          alignItems: "center",
                          justifyContent: "center",
                          backgroundColor: selectedScope
                            ? theme.primary
                            : theme.secondaryContainer,
                        }}
                      >
                        <Ionicons
                          name={SCOPE_ICONS[key]}
                          size={20}
                          color={
                            selectedScope
                              ? theme.onPrimary
                              : theme.onSecondaryContainer
                          }
                        />
                      </View>
                      <ThemedView style={{ flex: 1, minWidth: 0, gap: 1 }}>
                        <ThemedText bold type={TextType.SM}>
                          {t(`music.ai-tagger-scope-${key}`)}
                        </ThemedText>
                        <ThemedText
                          type={TextType.XSM}
                          style={{ color: theme.textTint }}
                        >
                          {t(`music.ai-tagger-scope-desc-${key}`)}
                        </ThemedText>
                      </ThemedView>
                      <Ionicons
                        name={
                          selectedScope
                            ? "checkmark-circle"
                            : "ellipse-outline"
                        }
                        size={22}
                        color={
                          selectedScope ? theme.primary : theme.textTint
                        }
                      />
                    </PressedButton>
                  );
                })}

                {scope === "selected" && (
                  <ThemedView
                    style={{
                      gap: 8,
                      padding: 12,
                      borderRadius: 16,
                      borderWidth: 1,
                      borderColor: theme.outlineVariant,
                      backgroundColor: theme.surface,
                    }}
                  >
                    <MusicLibraryControls
                      searchText={pickerSearch}
                      setSearchText={handlePickerSearch}
                      trackCount={pickerTracks.length}
                      sortMode={pickerSort}
                      sortOptions={pickerSortOptions}
                      onSortChange={(option) => {
                        setPickerSort(option.value as MusicSort);
                        setPickerLimit(50);
                      }}
                      minimumDurationSeconds={pickerMinDuration}
                      setMinimumDurationSeconds={setPickerMinDuration}
                      hideCallRecordings={pickerHideCall}
                      setHideCallRecordings={setPickerHideCall}
                      activeFilterCount={countActiveMusicFilters({
                        minimumDurationSeconds: pickerMinDuration,
                        hideRecordings: pickerHideCall,
                      })}
                      onResetFilters={() => {
                        setPickerMinDuration(0);
                        setPickerHideCall(false);
                      }}
                      showFavoritesOnly={pickerFavoritesOnly}
                      favoritesLoaded
                      onToggleFavorites={() =>
                        setPickerFavoritesOnly((value) => !value)
                      }
                      viewMode="list"
                      setViewMode={() => undefined}
                      showViewModeControls={false}
                    />
                    {/* Plain nested ScrollView (never a VirtualizedList
                        inside the sheet's ScrollView), capped + paged. */}
                    <ScrollView
                      nestedScrollEnabled
                      style={{ maxHeight: 260 }}
                      showsVerticalScrollIndicator={false}
                    >
                      {pickerTracks.slice(0, pickerLimit).map((track) => {
                        const isPicked = picked.has(track.uri);
                        return (
                          <PressedButton
                            key={track.uri}
                            accessibilityRole="checkbox"
                            accessibilityState={{ checked: isPicked }}
                            accessibilityLabel={`${getMusicDisplayTitle(track.title, track.metadataOverridden === true)}, ${track.artist ?? ""}`}
                            onPress={() => togglePicked(track.uri)}
                            animatePress
                            hapticFeedback="selection"
                            showShadow={false}
                            pressedBackgroundColor={theme.primaryContainer}
                            style={{
                              flexDirection: "row",
                              alignItems: "center",
                              gap: 10,
                              minHeight: 52,
                              paddingHorizontal: 8,
                              paddingVertical: 4,
                              borderRadius: 12,
                              borderWidth: isPicked ? 1 : 0,
                              borderColor: theme.primary,
                              backgroundColor: isPicked
                                ? theme.primaryContainer
                                : "transparent",
                            }}
                          >
                            <MusicTrackArtwork
                              uri={track.uri}
                              artwork={track.artwork}
                              size={44}
                              borderRadius={8}
                              recyclingKey={track.uri}
                            />
                            <ThemedView style={{ flex: 1, minWidth: 0 }}>
                              <ThemedText bold={isPicked} oneLineMode>
                                {getMusicDisplayTitle(
                                  track.title,
                                  track.metadataOverridden === true,
                                )}
                              </ThemedText>
                              <ThemedText
                                type={TextType.XSM}
                                oneLineMode
                                style={{ color: theme.textTint }}
                              >
                                {track.artist?.trim()
                                  ? track.artist
                                  : t("music.unknown-artist")}
                                {typeof track.duration === "number" &&
                                track.duration > 0
                                  ? ` · ${formatMillisecondsToTime(
                                      track.duration * 1000,
                                      (unit, value) =>
                                        t(`music.duration-${unit}`, { value }),
                                    )}`
                                  : ""}
                              </ThemedText>
                            </ThemedView>
                            <View pointerEvents="none">
                              <Checkbox
                                value={isPicked}
                                color={isPicked ? theme.primary : undefined}
                                style={{ width: 24, height: 24 }}
                              />
                            </View>
                          </PressedButton>
                        );
                      })}
                      {pickerTracks.length > pickerLimit && (
                        <CustomButton
                          title={t("music.ai-tagger-show-more", {
                            count: pickerTracks.length - pickerLimit,
                          })}
                          variant="secondary"
                          size="small"
                          onPress={() => setPickerLimit((limit) => limit + 50)}
                          style={{ minHeight: 44 }}
                        />
                      )}
                    </ScrollView>
                  </ThemedView>
                )}

                <ThemedText type={TextType.SM} style={{ color: theme.textTint }}>
                  {t("music.ai-tagger-scope-count", {
                    count: organizeTracks.length,
                  })}
                </ThemedText>
                <CustomButton
                  title={t("music.ai-tagger-start")}
                  iconName="sparkles-outline"
                  large
                  disabled={
                    controller.running ||
                    modelBusy ||
                    organizeTracks.length === 0 ||
                    !hasInstalledModel
                  }
                  loading={controller.running}
                  onPress={startOrganize}
                  style={{ minHeight: 52 }}
                />
              </ThemedView>
            )}

            {controller.verifying && (
              <ThemedView
                style={{ flexDirection: "row", alignItems: "center", gap: 10 }}
              >
                <ActivityIndicator size="small" color={theme.primary} />
                <ThemedText style={{ color: theme.textTint }}>
                  {t("music.ai-tagger-verifying", {
                    done: controller.verifying.done,
                    total: controller.verifying.total,
                  })}
                </ThemedText>
              </ThemedView>
            )}

            {controller.running && controller.progress && (
              <ThemedView style={{ gap: 8 }}>
                <TaggingProgress progress={controller.progress} />
                <CustomButton
                  title={t("music.ai-tagger-cancel-run")}
                  variant="secondary"
                  size="small"
                  onPress={() => controller.cancelRun()}
                  style={{ minHeight: 44, alignSelf: "flex-start" }}
                />
              </ThemedView>
            )}

            {controller.items.length > 0 &&
              (() => {
                const visibleItems = controller.items.filter(
                  (item) => item.status !== "skipped",
                );
                const skippedCount =
                  controller.items.length - visibleItems.length;
                return (
              <ThemedView style={{ gap: 10 }}>
                <ThemedText bold>
                  {t("music.ai-tagger-results-title")} ({visibleItems.length})
                </ThemedText>
                {skippedCount > 0 && (
                  <ThemedText type={TextType.SM} style={{ color: theme.textTint }}>
                    {t("music.ai-tagger-skipped-count", {
                      count: skippedCount,
                    })}
                  </ThemedText>
                )}
                {visibleItems.slice(0, renderLimit).map((item) => (
                  <MetadataReviewCard
                    key={item.key}
                    item={item}
                    hasOverride={hasOverride(item.track.uri)}
                    disabled={controller.running}
                    onDraftChange={controller.updateDraft}
                    onApply={async (entry) => {
                      const ok = await controller.applyItem(entry);
                      if (ok && mode === "edit") onClose();
                    }}
                    onReject={(entry) => void controller.rejectItem(entry)}
                    onRegenerate={async (entry) => {
                      await controller.regenerateItem(entry);
                    }}
                    onRestore={(entry) => void controller.restoreTrack(entry.track)}
                  />
                ))}
                {visibleItems.length > renderLimit && (
                  <CustomButton
                    title={t("music.ai-tagger-show-more", {
                      count: visibleItems.length - renderLimit,
                    })}
                    variant="secondary"
                    size="small"
                    onPress={() =>
                      setRenderLimit((limit) => limit + 50)
                    }
                    style={{ minHeight: 44 }}
                  />
                )}
              </ThemedView>
                );
              })()}

            {mode === "organize" &&
              !controller.running &&
              controller.items.length === 0 && (
                <ThemedText style={{ color: theme.textTint }}>
                  {t("music.ai-tagger-organize-empty")}
                </ThemedText>
              )}
          </ThemedView>
        </ScrollView>
      }
    />
  );
}
