import TouchableOpacity from "@/components/PressedButton";
import { TextType, ThemedText } from "@/components/ThemedText";
import { useTheme } from "@/theme/ThemeContext";
import {
  getFormatCodecLabel,
  type AdvancedFilters,
  type AdvancedOptions,
  type DownloadFormatLike,
  type MediaKind,
} from "@/utils/media-tools/formatGroups";
import { needsAudioMerge } from "@/utils/media-tools/downloadSelection";
import { Ionicons } from "@expo/vector-icons";
import { memo, useState } from "react";
import { useTranslation } from "react-i18next";
import { View } from "react-native";
import Animated from "react-native-reanimated";
import { formatBytes } from "../mediaShared";
import { useDownloaderMotion } from "./useDownloaderMotion";

function FilterChip({
  label,
  selected,
  onPress,
}: {
  label: string;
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
      hitSlop={{ top: 2, bottom: 2 }}
      style={{
        minHeight: 40,
        flexDirection: "row",
        alignItems: "center",
        gap: 4,
        paddingHorizontal: 12,
        borderRadius: 12,
        borderWidth: 1.5,
        borderColor: selected ? theme.primary : "transparent",
        backgroundColor: selected
          ? theme.primaryContainer
          : theme.secondaryContainer,
      }}
    >
      {selected ? (
        <Ionicons name="checkmark" size={14} color={theme.primary} />
      ) : null}
      <ThemedText
        type={TextType.SM}
        bold={selected}
        style={{
          color: selected
            ? theme.onPrimaryContainer
            : theme.onSecondaryContainer,
        }}
      >
        {label}
      </ThemedText>
    </TouchableOpacity>
  );
}

function ChipRow<T extends string | number>({
  heading,
  value,
  options,
  onChange,
  formatOption,
}: {
  heading: string;
  value: T | null;
  options: readonly T[];
  onChange: (value: T | null) => void;
  formatOption: (option: T) => string;
}) {
  const { t } = useTranslation();
  const { theme } = useTheme();
  // A single choice is not a choice; it is shown in the technical line.
  if (options.length <= 1) return null;
  return (
    <View style={{ gap: 6 }}>
      <ThemedText type={TextType.SM} style={{ color: theme.textTint }}>
        {heading}
      </ThemedText>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
        <FilterChip
          label={t("mediaTools.formatAuto")}
          selected={value === null}
          onPress={() => onChange(null)}
        />
        {options.map((option) => (
          <FilterChip
            key={String(option)}
            label={formatOption(option)}
            selected={value === option}
            onPress={() => onChange(option)}
          />
        ))}
      </View>
    </View>
  );
}

/**
 * Format row (opens the variant sheet) plus a collapsible Advanced section.
 * Choices come from `options`, which the resolver derives from formats that
 * actually exist, so an invalid combination cannot be selected.
 */
function AdvancedFormatOptions({
  mediaType,
  filters,
  options,
  onFiltersChange,
  selectedFormat,
  explicitVariant,
  sizeBytes,
  onOpenVariants,
  variantCount,
}: {
  mediaType: MediaKind;
  filters: AdvancedFilters;
  options: AdvancedOptions;
  onFiltersChange: (filters: AdvancedFilters) => void;
  selectedFormat: DownloadFormatLike | null;
  explicitVariant: boolean;
  sizeBytes: number | null;
  onOpenVariants: () => void;
  variantCount: number;
}) {
  const { t } = useTranslation();
  const { theme } = useTheme();
  const { fadeIn, fadeOut, layout } = useDownloaderMotion();
  const [open, setOpen] = useState(false);
  const codec = selectedFormat
    ? getFormatCodecLabel(selectedFormat, mediaType)
    : null;
  const technical = selectedFormat
    ? [
        selectedFormat.ext?.toUpperCase() ?? null,
        codec,
        mediaType === "video" && selectedFormat.fps
          ? t("mediaTools.fpsValue", { value: Math.round(selectedFormat.fps) })
          : null,
        mediaType === "audio" && selectedFormat.audioBitrate
          ? t("mediaTools.kbpsValue", {
              value: Math.round(selectedFormat.audioBitrate),
            })
          : null,
        sizeBytes !== null ? `~${formatBytes(sizeBytes)}` : null,
      ]
        .filter(Boolean)
        .join(" · ")
    : null;
  const formatValue = explicitVariant
    ? (selectedFormat?.ext?.toUpperCase() ?? "")
    : t("mediaTools.formatAuto");

  // Only offer a control when it presents a real choice.
  const hasVariantChoice = variantCount > 1;
  const hasAdvancedChoice =
    options.containers.length > 1 ||
    (mediaType === "video" && options.fps.length > 1) ||
    options.codecs.length > 1;

  const details = selectedFormat ? (
    <View style={{ gap: 2 }}>
      {technical ? (
        <ThemedText
          type={TextType.SM}
          style={{ color: theme.onSurfaceVariant }}
        >
          {technical}
        </ThemedText>
      ) : null}
      {needsAudioMerge(selectedFormat) ? (
        <ThemedText type={TextType.SM} style={{ color: theme.textTint }}>
          {t("mediaTools.mergeNote")}
        </ThemedText>
      ) : null}
      <ThemedText type={TextType.SM} style={{ color: theme.textTint }}>
        {t("mediaTools.sizeEstimateNote")}
      </ThemedText>
    </View>
  ) : (
    <ThemedText type={TextType.M} style={{ color: theme.error }}>
      {t("mediaTools.noCompatibleFormat")}
    </ThemedText>
  );

  if (!hasVariantChoice && !hasAdvancedChoice) {
    return <View style={{ paddingHorizontal: 4 }}>{details}</View>;
  }

  return (
    <Animated.View layout={layout} style={{ gap: 2 }}>
      {hasVariantChoice ? (
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel={`${t("mediaTools.format")}, ${formatValue}`}
          accessibilityHint={t("mediaTools.chooseFormat")}
          onPress={onOpenVariants}
          animatePress
          hapticFeedback="selection"
          showShadow={false}
          pressedBackgroundColor={theme.surfaceVariant}
          style={{
            minHeight: 48,
            flexDirection: "row",
            alignItems: "center",
            gap: 8,
            paddingHorizontal: 4,
            borderRadius: 12,
          }}
        >
          <ThemedText bold style={{ flex: 1, color: theme.onBackground }}>
            {t("mediaTools.format")}
          </ThemedText>
          <ThemedText type={TextType.M} style={{ color: theme.textTint }}>
            {formatValue}
          </ThemedText>
          <Ionicons name="chevron-forward" size={16} color={theme.textTint} />
        </TouchableOpacity>
      ) : null}
      {hasAdvancedChoice ? (
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel={t("mediaTools.advancedOptions")}
          accessibilityState={{ expanded: open }}
          onPress={() => setOpen((value) => !value)}
          animatePress
          hapticFeedback="selection"
          showShadow={false}
          pressedBackgroundColor={theme.surfaceVariant}
          style={{
            minHeight: 48,
            flexDirection: "row",
            alignItems: "center",
            gap: 8,
            paddingHorizontal: 4,
            borderRadius: 12,
          }}
        >
          <ThemedText bold style={{ flex: 1, color: theme.onBackground }}>
            {t("mediaTools.advancedOptions")}
          </ThemedText>
          <Ionicons
            name={open ? "chevron-up" : "chevron-down"}
            size={18}
            color={theme.textTint}
          />
        </TouchableOpacity>
      ) : null}
      {!hasAdvancedChoice || open ? (
        <Animated.View
          entering={fadeIn}
          exiting={fadeOut}
          style={{
            gap: 12,
            padding: 12,
            borderRadius: 16,
            backgroundColor: theme.surfaceVariant,
          }}
        >
          <ChipRow
            heading={t("mediaTools.container")}
            value={filters.container}
            options={options.containers}
            onChange={(container) => onFiltersChange({ ...filters, container })}
            formatOption={(option) => option.toUpperCase()}
          />
          {mediaType === "video" ? (
            <ChipRow
              heading={t("mediaTools.frameRate")}
              value={filters.fps}
              options={options.fps}
              onChange={(fps) => onFiltersChange({ ...filters, fps })}
              formatOption={(option) =>
                t("mediaTools.fpsValue", { value: option })
              }
            />
          ) : null}
          <ChipRow
            heading={t("mediaTools.codec")}
            value={filters.codec}
            options={options.codecs}
            onChange={(next) => onFiltersChange({ ...filters, codec: next })}
            formatOption={(option) => option}
          />
          {details}
        </Animated.View>
      ) : null}
    </Animated.View>
  );
}

export default memo(AdvancedFormatOptions);
