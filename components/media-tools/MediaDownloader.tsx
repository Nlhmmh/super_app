import BackBtnWithTitle from "@/components/BackBtnWithTitle";
import IconButton from "@/components/IconButton";
import { TextType, ThemedText } from "@/components/ThemedText";
import { ThemedView } from "@/components/ThemedView";
import { useDownloadManager } from "@/contexts/DownloadManagerContext";
import {
  analyzeYoutubeVideo,
  type YoutubeFormat,
  type YoutubeVideoInfo,
} from "@/modules/media-downloader/src";
import {
  inspectDirectMediaUrl,
  type DirectMediaMetadata,
} from "@/services/media-tools/providers/DirectDownloadProvider";
import { useTheme } from "@/theme/ThemeContext";
import {
  EMPTY_SELECTION,
  buildDownloadSummary,
  buildQualityGroups,
  buildYoutubeEnqueueRequest,
  createRequestGuard,
  resolveSelection,
  type TypeSelection,
} from "@/utils/media-tools/downloadSelection";
import {
  filenameFromUrl,
  splitMediaFilename,
} from "@/utils/media-tools/filenameSanitizer";
import {
  EMPTY_FILTERS,
  type AdvancedFilters,
  type MediaKind,
} from "@/utils/media-tools/formatGroups";
import { normalizeMediaUrl } from "@/utils/media-tools/urlValidator";
import { getYoutubeFormats } from "@/utils/media-tools/youtubeFormats";
import { Ionicons } from "@expo/vector-icons";
import * as Clipboard from "expo-clipboard";
import { Paths } from "expo-file-system";
import { router, useLocalSearchParams } from "expo-router";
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
  Alert,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  View,
} from "react-native";
import Animated from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import AdvancedFormatOptions from "./downloader/AdvancedFormatOptions";
import AnalysisSkeleton from "./downloader/AnalysisSkeleton";
import AnalyzedSourceSummary from "./downloader/AnalyzedSourceSummary";
import DownloaderLinkInput from "./downloader/DownloaderLinkInput";
import DownloadFilenameEditor from "./downloader/DownloadFilenameEditor";
import FormatVariantSelector from "./downloader/FormatVariantSelector";
import MediaPreviewCard from "./downloader/MediaPreviewCard";
import MediaTypeSegment from "./downloader/MediaTypeSegment";
import QualityGrid from "./downloader/QualityGrid";
import StickyDownloadBar, {
  type DownloadBarState,
} from "./downloader/StickyDownloadBar";
import { useDownloaderMotion } from "./downloader/useDownloaderMotion";
import { ActionButton, formatBytes } from "./mediaShared";

type Analysis =
  | {
      kind: "youtube";
      /** Trimmed text of the input at analysis time (stale detection). */
      inputUrl: string;
      sourceUrl: string;
      info: YoutubeVideoInfo;
    }
  | {
      kind: "direct";
      inputUrl: string;
      sourceUrl: string;
      metadata: DirectMediaMetadata;
    };

type SubmitState = { state: DownloadBarState; message: string | null };

const IDLE_SUBMIT: SubmitState = { state: "idle", message: null };
const NO_FORMATS: YoutubeFormat[] = [];
const INITIAL_SELECTIONS: Record<MediaKind, TypeSelection> = {
  video: EMPTY_SELECTION,
  audio: EMPTY_SELECTION,
};
// Bottom padding that keeps the last control clear of the sticky bar.
const BAR_CLEARANCE = 150;

const hostOf = (url: string): string => {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
};

const getFreeDiskBytes = (): number | null => {
  try {
    const free = Paths.availableDiskSpace;
    return Number.isFinite(free) && free > 0 ? free : null;
  } catch {
    return null;
  }
};

function useKeyboardVisible(): boolean {
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const show = Keyboard.addListener("keyboardDidShow", () =>
      setVisible(true),
    );
    const hide = Keyboard.addListener("keyboardDidHide", () =>
      setVisible(false),
    );
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);
  return visible;
}

export function Downloader({ onOpenHelp }: { onOpenHelp: () => void }) {
  const { t } = useTranslation();
  const { theme } = useTheme();
  const insets = useSafeAreaInsets();
  const { enqueue, enqueueYoutube } = useDownloadManager();
  const params = useLocalSearchParams<{ url?: string | string[] }>();
  const motionConfig = useDownloaderMotion();
  const keyboardVisible = useKeyboardVisible();
  const isAndroid = Platform.OS === "android";

  const [url, setUrl] = useState("");
  const [analysis, setAnalysis] = useState<Analysis | null>(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [inputExpanded, setInputExpanded] = useState(true);
  const [mediaType, setMediaType] = useState<MediaKind>("video");
  const [selections, setSelections] =
    useState<Record<MediaKind, TypeSelection>>(INITIAL_SELECTIONS);
  const [customName, setCustomName] = useState<string | null>(null);
  const [submit, setSubmit] = useState<SubmitState>(IDLE_SUBMIT);
  const [variantSheetOpen, setVariantSheetOpen] = useState(false);

  const [analysisGuard] = useState(createRequestGuard);
  const [submitGuard] = useState(createRequestGuard);
  const submittingRef = useRef(false);
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const [editingName, setEditingName] = useState(false);

  useEffect(() => {
    const sharedUrl = Array.isArray(params.url) ? params.url[0] : params.url;
    if (sharedUrl) setUrl(sharedUrl);
  }, [params.url]);

  // Ignore any in-flight analysis/submission result after unmount.
  useEffect(
    () => () => {
      analysisGuard.invalidate();
      submitGuard.invalidate();
    },
    [analysisGuard, submitGuard],
  );

  // Bring the file-name field (last item) above the keyboard.
  useEffect(() => {
    if (keyboardVisible && editingName) {
      scrollRef.current?.scrollToEnd({ animated: true });
    }
  }, [keyboardVisible, editingName]);

  const resetResults = useCallback(() => {
    setEditingName(false);
    analysisGuard.invalidate();
    submitGuard.invalidate();
    submittingRef.current = false;
    setAnalysis(null);
    setAnalyzing(false);
    setError(null);
    setSelections(INITIAL_SELECTIONS);
    setCustomName(null);
    setSubmit(IDLE_SUBMIT);
    setVariantSheetOpen(false);
  }, [analysisGuard, submitGuard]);

  const validation = useMemo(() => normalizeMediaUrl(url), [url]);
  const trimmedUrl = url.trim();
  const youtubeUnavailable = !isAndroid && validation.kind === "youtube";
  const invalidHint = youtubeUnavailable
    ? t("mediaTools.youtubeAndroidOnly")
    : trimmedUrl && validation.kind === "invalid"
      ? t("mediaTools.invalidUrlHint")
      : null;
  const analyzeDisabled =
    !trimmedUrl ||
    validation.kind === "invalid" ||
    youtubeUnavailable ||
    analyzing;

  const onChangeUrl = useCallback(
    (value: string) => {
      setUrl(value);
      // Any edit that no longer matches the analyzed text invalidates the
      // results (and rejects an in-flight analysis) immediately.
      if (analysis ? value.trim() !== analysis.inputUrl : analyzing || error) {
        resetResults();
      }
    },
    [analysis, analyzing, error, resetResults],
  );

  const analyze = useCallback(
    async (force = false) => {
      if (!force && analysis && trimmedUrl === analysis.inputUrl) {
        // Unchanged link: keep the analyzed results, just collapse the card.
        setInputExpanded(false);
        return;
      }
      const checked = normalizeMediaUrl(url);
      if (checked.kind === "invalid") {
        setError(t("mediaTools.invalidUrl"));
        return;
      }
      if (checked.kind === "youtube" && !isAndroid) {
        setError(t("mediaTools.youtubeAndroidOnly"));
        return;
      }
      resetResults();
      Keyboard.dismiss();
      const requestId = analysisGuard.next();
      setUrl(checked.url);
      setAnalyzing(true);
      try {
        if (checked.kind === "youtube") {
          const info = await analyzeYoutubeVideo(checked.url);
          if (!analysisGuard.isCurrent(requestId)) return;
          setMediaType(
            getYoutubeFormats(info.formats, "video").length > 0
              ? "video"
              : "audio",
          );
          setAnalysis({
            kind: "youtube",
            inputUrl: checked.url,
            sourceUrl: info.webpageUrl || checked.url,
            info,
          });
        } else {
          const metadata = await inspectDirectMediaUrl(checked.url);
          if (!analysisGuard.isCurrent(requestId)) return;
          setMediaType(
            metadata.mimeType.startsWith("audio/") ? "audio" : "video",
          );
          setAnalysis({
            kind: "direct",
            inputUrl: checked.url,
            sourceUrl: checked.url,
            metadata,
          });
        }
        setInputExpanded(false);
      } catch (inspectionError) {
        if (!analysisGuard.isCurrent(requestId)) return;
        setError(
          inspectionError instanceof Error && inspectionError.message
            ? inspectionError.message
            : t("mediaTools.inspectFailed"),
        );
      } finally {
        if (analysisGuard.isCurrent(requestId)) setAnalyzing(false);
      }
    },
    [analysis, analysisGuard, isAndroid, resetResults, t, trimmedUrl, url],
  );

  const paste = useCallback(async () => {
    try {
      const value = await Clipboard.getStringAsync();
      if (value.trim()) onChangeUrl(value.trim());
      else Alert.alert(t("mediaTools.title"), t("mediaTools.clipboardEmpty"));
    } catch (clipboardError) {
      console.error(
        "Could not read the clipboard for a media URL:",
        clipboardError,
      );
      Alert.alert(t("general.error"), t("mediaTools.clipboardFailed"));
    }
  }, [onChangeUrl, t]);

  const analyzeAnother = useCallback(() => {
    resetResults();
    setUrl("");
    setInputExpanded(true);
  }, [resetResults]);

  // ---- Derived presentation data (memoized; only recomputed on change) ----
  const youtubeInfo = analysis?.kind === "youtube" ? analysis.info : null;
  const allFormats = youtubeInfo?.formats ?? NO_FORMATS;
  const videoFormats = useMemo(
    () => getYoutubeFormats(allFormats, "video"),
    [allFormats],
  );
  const audioFormats = useMemo(
    () => getYoutubeFormats(allFormats, "audio"),
    [allFormats],
  );
  const videoGroups = useMemo(
    () => buildQualityGroups(videoFormats, "video"),
    [videoFormats],
  );
  const audioGroups = useMemo(
    () => buildQualityGroups(audioFormats, "audio"),
    [audioFormats],
  );
  const groups = mediaType === "video" ? videoGroups : audioGroups;
  const selection = selections[mediaType];
  const resolved = useMemo(
    () => resolveSelection(groups, mediaType, selection),
    [groups, mediaType, selection],
  );
  // What "Auto" would pick for the active tile, shown in the variant sheet.
  const autoFormatId = useMemo(
    () =>
      resolveSelection(groups, mediaType, { ...selection, variantId: null })
        .selected?.formatId ?? null,
    [groups, mediaType, selection],
  );
  const summary = useMemo(
    () => buildDownloadSummary(resolved.selected, mediaType, allFormats),
    [resolved.selected, mediaType, allFormats],
  );

  const directMetadata = analysis?.kind === "direct" ? analysis.metadata : null;
  const directMediaType: MediaKind | null = directMetadata
    ? directMetadata.mimeType.startsWith("audio/")
      ? "audio"
      : "video"
    : null;
  const directName = useMemo(
    () =>
      directMetadata
        ? splitMediaFilename(
            directMetadata.filename || filenameFromUrl(directMetadata.url),
          )
        : null,
    [directMetadata],
  );

  const typeOptions = useMemo(
    () => [
      {
        key: "video" as const,
        label: t("mediaTools.video"),
        icon: "videocam-outline" as const,
        disabled: youtubeInfo
          ? videoFormats.length === 0
          : directMediaType !== "video",
      },
      {
        key: "audio" as const,
        label: t("mediaTools.audio"),
        icon: "musical-notes-outline" as const,
        disabled: youtubeInfo
          ? audioFormats.length === 0
          : directMediaType !== "audio",
      },
    ],
    [audioFormats.length, directMediaType, t, videoFormats.length, youtubeInfo],
  );

  const defaultName = youtubeInfo
    ? youtubeInfo.title || youtubeInfo.id
    : (directName?.base ?? "");
  const fileExtension = youtubeInfo
    ? (summary?.extension ?? null)
    : (directName?.extension ?? null);

  // ---- Selection handlers ----
  const patchSelection = useCallback(
    (patch: (current: TypeSelection) => TypeSelection) => {
      setSelections((previous) => ({
        ...previous,
        [mediaType]: patch(previous[mediaType]),
      }));
      setSubmit((current) =>
        current.state === "error" ? IDLE_SUBMIT : current,
      );
    },
    [mediaType],
  );
  const selectGroup = useCallback(
    (groupKey: string) =>
      patchSelection((current) => ({ ...current, groupKey, variantId: null })),
    [patchSelection],
  );
  const changeFilters = useCallback(
    (filters: AdvancedFilters) =>
      patchSelection((current) => ({ ...current, filters, variantId: null })),
    [patchSelection],
  );
  const selectVariant = useCallback(
    (variantId: string | null) =>
      patchSelection((current) => ({
        ...current,
        groupKey: resolved.activeGroup?.key ?? current.groupKey,
        filters: variantId === null ? current.filters : EMPTY_FILTERS,
        variantId,
      })),
    [patchSelection, resolved.activeGroup],
  );

  // ---- Sticky bar content ----
  const barContent = useMemo(() => {
    if (directMetadata) {
      const extension =
        directName?.extension?.toUpperCase() ??
        directMetadata.mimeType.split("/")[1]?.split(";")[0]?.toUpperCase() ??
        null;
      return {
        primary: [t("mediaTools.originalFile"), extension]
          .filter(Boolean)
          .join(" · "),
        secondary: [
          directMetadata.mimeType.split(";")[0],
          directMetadata.sizeBytes !== null
            ? formatBytes(directMetadata.sizeBytes)
            : t("mediaTools.sizeUnavailable"),
        ].join(" · "),
        sizeBytes: directMetadata.sizeBytes,
      };
    }
    const selected = resolved.selected;
    const quality = !selected
      ? ""
      : mediaType === "video"
        ? selected.height
          ? `${selected.height}p`
          : t("mediaTools.unknownQuality")
        : selected.audioBitrate
          ? t("mediaTools.kbpsValue", {
              value: Math.round(selected.audioBitrate),
            })
          : t("mediaTools.unknownQuality");
    return {
      primary: selected
        ? [quality, summary?.extension?.toUpperCase()]
            .filter(Boolean)
            .join(" · ")
        : t("mediaTools.noCompatibleFormat"),
      secondary: selected
        ? [
            summary?.fps
              ? t("mediaTools.fpsValue", { value: summary.fps })
              : null,
            summary?.codec ?? null,
            summary?.sizeBytes != null
              ? `~${formatBytes(summary.sizeBytes)}`
              : t("mediaTools.sizeUnavailable"),
          ]
            .filter(Boolean)
            .join(" · ")
        : "",
      sizeBytes: summary?.sizeBytes ?? null,
    };
  }, [directMetadata, directName, mediaType, resolved.selected, summary, t]);

  const freeDiskBytes = useMemo(
    () => (barContent.sizeBytes !== null ? getFreeDiskBytes() : null),
    [barContent.sizeBytes],
  );
  const lowStorage =
    barContent.sizeBytes !== null &&
    freeDiskBytes !== null &&
    barContent.sizeBytes > freeDiskBytes;

  // ---- Download submission ----
  const startDownload = useCallback(async () => {
    if (!analysis || submittingRef.current) return;
    if (submit.state === "queued") return;
    if (analysis.kind === "youtube") {
      if (!isAndroid) {
        setSubmit({
          state: "error",
          message: t("mediaTools.youtubeAndroidOnly"),
        });
        return;
      }
      if (!resolved.selected) {
        setSubmit({
          state: "error",
          message: t("mediaTools.noCompatibleFormat"),
        });
        return;
      }
    }
    submittingRef.current = true;
    const requestId = submitGuard.next();
    setSubmit({ state: "submitting", message: null });
    try {
      if (analysis.kind === "youtube" && resolved.selected) {
        await enqueueYoutube(
          buildYoutubeEnqueueRequest({
            analyzedUrl: analysis.sourceUrl,
            info: analysis.info,
            selected: resolved.selected,
            mediaType,
            customName,
          }),
        );
      } else if (analysis.kind === "direct") {
        // Direct files keep their server extension; a custom base name gets
        // it re-appended so the saved file type never changes.
        const filename = customName
          ? `${customName}${directName?.extension ? `.${directName.extension}` : ""}`
          : undefined;
        await enqueue({ url: analysis.sourceUrl, filename });
      }
      if (submitGuard.isCurrent(requestId)) {
        setSubmit({ state: "queued", message: null });
      }
    } catch (downloadError) {
      if (submitGuard.isCurrent(requestId)) {
        setSubmit({
          state: "error",
          message:
            downloadError instanceof Error && downloadError.message
              ? downloadError.message
              : t("mediaTools.enqueueFailed"),
        });
      }
    } finally {
      submittingRef.current = false;
    }
  }, [
    analysis,
    customName,
    directName,
    enqueue,
    enqueueYoutube,
    isAndroid,
    mediaType,
    resolved.selected,
    submit.state,
    submitGuard,
    t,
  ]);

  const hasFormats = youtubeInfo
    ? videoFormats.length > 0 || audioFormats.length > 0
    : Boolean(directMetadata);
  const showResults = analysis !== null && hasFormats;
  const showBar = showResults && !keyboardVisible;
  const showCard = analysis === null || inputExpanded;
  const { entrance, layout, fadeIn } = motionConfig;
  const qualityLabel =
    mediaType === "video"
      ? t("mediaTools.videoQuality")
      : t("mediaTools.audioQuality");

  const openDownloads = useCallback(
    () =>
      router.push({
        pathname: "/media-tools/downloads",
        params: { tab: "queue" },
      }),
    [],
  );

  return (
    <ThemedView style={{ flex: 1 }} useTheme>
      <BackBtnWithTitle
        title={t("mediaTools.downloader")}
        rightElement={
          <View style={{ flexDirection: "row", alignItems: "center" }}>
            <IconButton
              onIcon="download-outline"
              offIcon="download-outline"
              size={22}
              touchTargetSize={44}
              accessibilityLabel={t("mediaTools.downloads")}
              onPress={openDownloads}
              animatePress
              hapticFeedback="selection"
              showShadow={false}
              color={theme.onBackground}
            />
            <IconButton
              onIcon="help-circle-outline"
              offIcon="help-circle-outline"
              size={22}
              touchTargetSize={44}
              accessibilityLabel={t("mediaTools.help")}
              onPress={onOpenHelp}
              animatePress
              hapticFeedback="selection"
              showShadow={false}
              color={theme.onBackground}
            />
          </View>
        }
      />
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        keyboardVerticalOffset={insets.top}
      >
        <ScrollView
          ref={scrollRef}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{
            padding: 16,
            gap: 16,
            paddingBottom: showResults
              ? BAR_CLEARANCE + insets.bottom
              : 32 + insets.bottom,
          }}
        >
          <Animated.View layout={layout} entering={entrance(0)}>
            {showCard ? (
              <Animated.View key="input" entering={fadeIn}>
                <DownloaderLinkInput
                  url={url}
                  onChangeUrl={onChangeUrl}
                  onPaste={() => void paste()}
                  onClear={() => onChangeUrl("")}
                  onAnalyze={() => void analyze()}
                  analyzing={analyzing}
                  analyzeDisabled={analyzeDisabled}
                  hint={invalidHint}
                />
              </Animated.View>
            ) : analysis ? (
              <Animated.View key="summary" entering={fadeIn}>
                <AnalyzedSourceSummary
                  isYoutube={analysis.kind === "youtube"}
                  source={hostOf(analysis.sourceUrl)}
                  onChange={() => setInputExpanded(true)}
                />
              </Animated.View>
            ) : null}
          </Animated.View>

          {analyzing ? (
            <Animated.View entering={fadeIn}>
              <AnalysisSkeleton />
            </Animated.View>
          ) : null}

          {error && !analyzing ? (
            <Animated.View
              entering={fadeIn}
              accessibilityLiveRegion="polite"
              style={{
                gap: 10,
                padding: 14,
                borderRadius: 16,
                backgroundColor: theme.surfaceVariant,
              }}
            >
              <View style={{ flexDirection: "row", gap: 8 }}>
                <Ionicons name="alert-circle" size={20} color={theme.error} />
                <ThemedText
                  type={TextType.M}
                  style={{ flex: 1, color: theme.error }}
                >
                  {error}
                </ThemedText>
              </View>
              <ActionButton
                label={t("mediaTools.retry")}
                icon="refresh"
                tone="secondary"
                disabled={analyzeDisabled}
                onPress={() => void analyze(true)}
              />
            </Animated.View>
          ) : null}

          {analysis && !hasFormats ? (
            <Animated.View
              entering={fadeIn}
              style={{
                gap: 8,
                padding: 16,
                borderRadius: 16,
                alignItems: "center",
                backgroundColor: theme.surfaceVariant,
              }}
            >
              <Ionicons
                name="alert-circle-outline"
                size={28}
                color={theme.textTint}
              />
              <ThemedText
                style={{ textAlign: "center", color: theme.textTint }}
              >
                {t("mediaTools.noFormats")}
              </ThemedText>
            </Animated.View>
          ) : null}

          {showResults && analysis ? (
            <>
              <Animated.View entering={entrance(1)}>
                {youtubeInfo ? (
                  <MediaPreviewCard
                    thumbnailUrl={youtubeInfo.thumbnailUrl}
                    title={youtubeInfo.title || t("mediaTools.youtubeLabel")}
                    creator={youtubeInfo.channel}
                    uploadDate={youtubeInfo.uploadDate}
                    durationSeconds={youtubeInfo.durationSeconds}
                    description={youtubeInfo.description}
                  />
                ) : directMetadata ? (
                  <MediaPreviewCard
                    title={
                      directName?.base
                        ? `${directName.base}${directName.extension ? `.${directName.extension}` : ""}`
                        : t("mediaTools.unknownTitle")
                    }
                    mimeType={directMetadata.mimeType}
                    sizeBytes={directMetadata.sizeBytes}
                  />
                ) : null}
              </Animated.View>

              <Animated.View entering={entrance(2)} style={{ gap: 12 }}>
                <ThemedText
                  type={TextType.L}
                  bold
                  style={{ color: theme.onBackground }}
                >
                  {t("mediaTools.downloadOptions")}
                </ThemedText>
                <MediaTypeSegment
                  label={t("mediaTools.downloadOptions")}
                  value={mediaType}
                  options={typeOptions}
                  onChange={(next) => {
                    setMediaType(next);
                    setSubmit((current) =>
                      current.state === "error" ? IDLE_SUBMIT : current,
                    );
                  }}
                />
              </Animated.View>

              {youtubeInfo ? (
                <Animated.View entering={fadeIn} style={{ gap: 12 }}>
                  <ThemedText
                    type={TextType.L}
                    bold
                    style={{ color: theme.onBackground }}
                  >
                    {qualityLabel}
                  </ThemedText>
                  <QualityGrid
                    label={qualityLabel}
                    groups={groups}
                    selectedKey={resolved.activeGroup?.key ?? null}
                    onSelect={selectGroup}
                  />
                  <AdvancedFormatOptions
                    mediaType={mediaType}
                    filters={resolved.filters}
                    options={resolved.options}
                    onFiltersChange={changeFilters}
                    selectedFormat={resolved.selected}
                    explicitVariant={resolved.explicitVariant}
                    sizeBytes={summary?.sizeBytes ?? null}
                    onOpenVariants={() => setVariantSheetOpen(true)}
                    variantCount={resolved.activeGroup?.formats.length ?? 0}
                  />
                </Animated.View>
              ) : (
                <Animated.View entering={fadeIn}>
                  <ThemedText
                    type={TextType.M}
                    style={{ color: theme.textTint }}
                  >
                    {t("mediaTools.originalQualityOnly")}
                  </ThemedText>
                </Animated.View>
              )}

              <Animated.View entering={entrance(3)}>
                <DownloadFilenameEditor
                  defaultName={defaultName}
                  customName={customName}
                  extension={fileExtension}
                  disabled={
                    submit.state === "submitting" || submit.state === "queued"
                  }
                  onChange={setCustomName}
                  onEditingChange={setEditingName}
                />
              </Animated.View>
            </>
          ) : null}

          {!analysis && !analyzing && !error ? (
            <Animated.View entering={entrance(1)} style={{ gap: 12 }}>
              <ThemedText
                type={TextType.L}
                bold
                style={{ color: theme.onBackground }}
              >
                {t("mediaTools.supportedSources")}
              </ThemedText>
              <View style={{ flexDirection: "row", gap: 10 }}>
                <SourceTile
                  icon="logo-youtube"
                  title={t("mediaTools.sourceYoutube")}
                  description={t("mediaTools.sourceYoutubeDesc")}
                />
                <SourceTile
                  icon="link-outline"
                  title={t("mediaTools.sourceDirect")}
                  description={t("mediaTools.sourceDirectDesc")}
                />
              </View>
              <View
                style={{ flexDirection: "row", gap: 8, paddingHorizontal: 2 }}
              >
                <Ionicons
                  name="shield-checkmark-outline"
                  size={16}
                  color={theme.textTint}
                />
                <ThemedText
                  type={TextType.SM}
                  style={{ flex: 1, color: theme.textTint }}
                >
                  {t("mediaTools.onDeviceNotice")}
                </ThemedText>
              </View>
            </Animated.View>
          ) : null}
        </ScrollView>
      </KeyboardAvoidingView>

      {showBar ? (
        <StickyDownloadBar
          primary={barContent.primary}
          secondary={barContent.secondary}
          state={submit.state}
          message={submit.message}
          warning={lowStorage ? t("mediaTools.lowStorageWarning") : null}
          canDownload={directMetadata ? true : resolved.selected !== null}
          onDownload={() => void startDownload()}
          onViewDownloads={openDownloads}
          onAnalyzeAnother={analyzeAnother}
        />
      ) : null}

      {youtubeInfo ? (
        <FormatVariantSelector
          visible={variantSheetOpen}
          onClose={() => setVariantSheetOpen(false)}
          mediaType={mediaType}
          heading={[
            resolved.activeGroup?.primary ?? t("mediaTools.unknownQuality"),
            resolved.activeGroup?.secondary ?? null,
          ]
            .filter(Boolean)
            .join(" · ")}
          formats={resolved.activeGroup?.formats ?? NO_FORMATS}
          allFormats={allFormats}
          selectedId={
            resolved.explicitVariant
              ? (resolved.selected?.formatId ?? null)
              : null
          }
          autoId={autoFormatId}
          onSelect={selectVariant}
        />
      ) : null}
    </ThemedView>
  );
}

function SourceTile({
  icon,
  title,
  description,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  description: string;
}) {
  const { theme } = useTheme();
  return (
    <View
      style={{
        flex: 1,
        gap: 6,
        padding: 14,
        borderRadius: 16,
        backgroundColor: theme.secondaryContainer,
      }}
    >
      <Ionicons name={icon} size={22} color={theme.primary} />
      <ThemedText bold style={{ color: theme.onSecondaryContainer }}>
        {title}
      </ThemedText>
      <ThemedText type={TextType.SM} style={{ color: theme.textTint }}>
        {description}
      </ThemedText>
    </View>
  );
}
