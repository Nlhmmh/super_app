import CustomButton from "@/components/CustomButton";
import TouchableOpacity from "@/components/PressedButton";
import { TextType, ThemedText } from "@/components/ThemedText";
import AnchoredPopover from "@/components/music/AnchoredPopover";
import { useInteractionPreferences } from "@/contexts/InteractionPreferencesContext";
import type { MediaDownload } from "@/services/media-tools/mediaDatabase";
import { useTheme } from "@/theme/ThemeContext";
import { motion, resolveMotionPreferences } from "@/theme/motion";
import {
  getFileExtension,
  getKnownFileSize,
} from "@/utils/media-tools/downloadsView";
import { Ionicons } from "@expo/vector-icons";
import { useIsFocused } from "expo-router";
import {
  memo,
  useEffect,
  type ComponentRef,
  type ReactNode,
  type RefObject,
} from "react";
import { useTranslation } from "react-i18next";
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import Animated, {
  cancelAnimation,
  Easing,
  interpolateColor,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from "react-native-reanimated";
import { formatBytes } from "../mediaShared";

type IconName = keyof typeof Ionicons.glyphMap;

/** Resolved motion switches for the Downloads screen. */
export function useDownloadsMotion() {
  const { motionPreferences, reducedMotion } = useInteractionPreferences();
  const resolved = resolveMotionPreferences(motionPreferences, reducedMotion);
  return {
    enabled: resolved.pressAnimations,
    decorative: resolved.entranceAnimations,
    duration: resolved.transitionDuration,
  };
}

export function formatDateTime(timestamp: number | null, language: string) {
  if (!timestamp || !Number.isFinite(timestamp)) return null;
  try {
    return new Date(timestamp).toLocaleString(language, {
      dateStyle: "medium",
      timeStyle: "short",
    });
  } catch {
    return new Date(timestamp).toLocaleString();
  }
}

export function sourceHost(url: string): string | null {
  try {
    return new URL(url).host || null;
  } catch {
    return null;
  }
}

/** "MP4 · 124 MB" — only metadata that is actually known. */
export function formatMediaMeta(item: MediaDownload): string {
  const extension = getFileExtension(item.filename);
  const size = getKnownFileSize(item);
  return [extension, size !== null ? formatBytes(size) : null]
    .filter(Boolean)
    .join(" · ");
}

/**
 * Deterministic artwork for downloaded media. No thumbnails are stored for
 * downloads, so artwork is derived from the media type only (no network).
 */
export const MediaThumbnail = memo(function MediaThumbnail({
  mediaType,
  size,
  aspectRatio,
  style,
  children,
}: {
  mediaType: MediaDownload["mediaType"];
  /** Square size for list rows; omit and pass aspectRatio for grid tiles. */
  size?: number;
  aspectRatio?: number;
  style?: StyleProp<ViewStyle>;
  children?: ReactNode;
}) {
  const { theme } = useTheme();
  const isAudio = mediaType === "audio";
  const background = isAudio ? theme.tertiaryContainer : theme.primaryContainer;
  const foreground = isAudio
    ? theme.onTertiaryContainer
    : theme.onPrimaryContainer;
  const large = size === undefined;
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[
        {
          width: size ?? "100%",
          height: size,
          aspectRatio: large ? (aspectRatio ?? 16 / 10) : undefined,
          borderRadius: large ? 14 : 12,
          overflow: "hidden",
          backgroundColor: background,
          alignItems: "center",
          justifyContent: "center",
        },
        style,
      ]}
    >
      {large ? (
        <Ionicons
          name={isAudio ? "musical-notes" : "film"}
          size={96}
          color={foreground}
          style={{
            position: "absolute",
            right: -18,
            bottom: -22,
            opacity: 0.12,
          }}
        />
      ) : null}
      <Ionicons
        name={isAudio ? "musical-notes" : "videocam"}
        size={large ? 30 : Math.round((size ?? 48) * 0.42)}
        color={foreground}
      />
      {children}
    </View>
  );
});

/** Compact pill filter row with an animated selected background. */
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
  const { enabled } = useDownloadsMotion();
  const progress = useSharedValue(selected ? 1 : 0);
  useEffect(() => {
    progress.value = enabled
      ? withTiming(selected ? 1 : 0, { duration: motion.duration.fast })
      : selected
        ? 1
        : 0;
  }, [enabled, progress, selected]);
  const pillStyle = useAnimatedStyle(
    () => ({
      backgroundColor: interpolateColor(
        progress.value,
        [0, 1],
        [theme.secondaryContainer, theme.primaryContainer],
      ),
    }),
    [theme.primaryContainer, theme.secondaryContainer],
  );
  return (
    <Animated.View style={[{ borderRadius: 18 }, pillStyle]}>
      <TouchableOpacity
        accessibilityRole="radio"
        accessibilityLabel={label}
        accessibilityState={{ selected, checked: selected }}
        onPress={onPress}
        animatePress
        hapticFeedback="selection"
        showShadow={false}
        style={{
          minHeight: 44,
          justifyContent: "center",
          paddingHorizontal: 14,
          borderRadius: 18,
          backgroundColor: "transparent",
        }}
      >
        <ThemedText
          type={TextType.SM}
          bold={selected}
          numberOfLines={1}
          style={{
            color: selected
              ? theme.onPrimaryContainer
              : theme.onSecondaryContainer,
          }}
        >
          {label}
        </ThemedText>
      </TouchableOpacity>
    </Animated.View>
  );
}

export function FilterChips<T extends string>({
  options,
  value,
  onChange,
  accessibilityLabel,
}: {
  options: readonly { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
  accessibilityLabel: string;
}) {
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      accessibilityRole="radiogroup"
      accessibilityLabel={accessibilityLabel}
      style={{ flexGrow: 0, flexShrink: 1 }}
      contentContainerStyle={{ gap: 6, alignItems: "center" }}
    >
      {options.map((option) => (
        <FilterChip
          key={option.value}
          label={option.label}
          selected={option.value === value}
          onPress={() => onChange(option.value)}
        />
      ))}
    </ScrollView>
  );
}

/**
 * Indeterminate bar for stages without measurable progress. The sweep only
 * runs while the screen is focused and motion is enabled; otherwise a static
 * track is shown and the status text carries the meaning.
 */
export function IndeterminateProgress({
  color,
  trackColor,
}: {
  color: string;
  trackColor: string;
}) {
  const isFocused = useIsFocused();
  const { enabled } = useDownloadsMotion();
  const sweep = useSharedValue(0);
  const trackWidth = useSharedValue(0);
  useEffect(() => {
    if (!enabled || !isFocused) {
      cancelAnimation(sweep);
      sweep.value = 0;
      return;
    }
    sweep.value = withRepeat(
      withTiming(1, { duration: 1100, easing: Easing.inOut(Easing.quad) }),
      -1,
      false,
    );
    return () => cancelAnimation(sweep);
  }, [enabled, isFocused, sweep]);
  const barStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: (-0.35 + sweep.value * 1.35) * trackWidth.value },
    ],
  }));
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no"
      onLayout={(event) => {
        trackWidth.value = event.nativeEvent.layout.width;
      }}
      style={{
        height: 5,
        borderRadius: 2.5,
        overflow: "hidden",
        backgroundColor: trackColor,
      }}
    >
      <Animated.View
        style={[
          {
            position: "absolute",
            top: 0,
            bottom: 0,
            left: 0,
            width: "35%",
            borderRadius: 2.5,
            backgroundColor: color,
            opacity: enabled && isFocused ? 1 : 0.35,
          },
          barStyle,
        ]}
      />
    </View>
  );
}

export type MenuItem = {
  key: string;
  icon: IconName;
  label: string;
  onPress: () => void;
  destructive?: boolean;
  disabled?: boolean;
};

/** Header overflow menu reusing the Music anchored popover. */
export function OverflowMenu({
  open,
  onClose,
  anchorRef,
  items,
}: {
  open: boolean;
  onClose: () => void;
  anchorRef: RefObject<ComponentRef<typeof View> | null>;
  items: readonly MenuItem[];
}) {
  const { theme } = useTheme();
  return (
    <AnchoredPopover
      open={open}
      onClose={onClose}
      anchorRef={anchorRef}
      preferredWidth={248}
      estimatedContentHeight={items.length * 48 + 12}
    >
      <View style={{ padding: 6 }}>
        {items.map((item) => (
          <TouchableOpacity
            key={item.key}
            accessibilityRole="menuitem"
            accessibilityLabel={item.label}
            accessibilityState={{ disabled: item.disabled }}
            disabled={item.disabled}
            onPress={() => {
              onClose();
              item.onPress();
            }}
            animatePress
            hapticFeedback="selection"
            showShadow={false}
            pressedBackgroundColor={theme.secondaryContainer}
            style={{
              minHeight: 46,
              flexDirection: "row",
              alignItems: "center",
              gap: 12,
              paddingHorizontal: 10,
              borderRadius: 10,
              backgroundColor: "transparent",
              opacity: item.disabled ? 0.45 : 1,
            }}
          >
            <Ionicons
              name={item.icon}
              size={19}
              color={item.destructive ? theme.error : theme.onSurfaceVariant}
            />
            <ThemedText
              type={TextType.SM}
              style={{
                flex: 1,
                color: item.destructive ? theme.error : theme.onSurface,
              }}
            >
              {item.label}
            </ThemedText>
          </TouchableOpacity>
        ))}
      </View>
    </AnchoredPopover>
  );
}

/**
 * Consistent centered dialog: title, concise description, optional body and
 * a Cancel / primary (or destructive) action pair.
 */
export function MediaDialog({
  open,
  onClose,
  icon,
  title,
  description,
  children,
  confirmLabel,
  onConfirm,
  destructive = false,
  busy = false,
  confirmDisabled = false,
  cancelLabel,
}: {
  open: boolean;
  onClose: () => void;
  icon?: IconName;
  title: string;
  description?: string;
  children?: ReactNode;
  confirmLabel?: string;
  onConfirm?: () => void;
  destructive?: boolean;
  busy?: boolean;
  confirmDisabled?: boolean;
  /** Label for the dismiss button; defaults to Cancel (or Close without a confirm). */
  cancelLabel?: string;
}) {
  const { t } = useTranslation();
  const { theme } = useTheme();
  return (
    <Modal
      visible={open}
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={busy ? undefined : onClose}
    >
      <View
        style={{
          flex: 1,
          justifyContent: "center",
          alignItems: "center",
          padding: 20,
        }}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t("general.close")}
          onPress={busy ? undefined : onClose}
          style={[
            StyleSheet.absoluteFill,
            { backgroundColor: "rgba(0,0,0,0.5)" },
          ]}
        />
        <View
          accessibilityViewIsModal
          style={{
            width: "100%",
            maxWidth: 420,
            maxHeight: "88%",
            borderRadius: 24,
            padding: 20,
            gap: 12,
            backgroundColor: theme.background,
          }}
        >
          <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
            {icon ? (
              <View
                style={{
                  width: 36,
                  height: 36,
                  borderRadius: 18,
                  alignItems: "center",
                  justifyContent: "center",
                  backgroundColor: destructive
                    ? theme.errorContainer
                    : theme.primaryContainer,
                }}
              >
                <Ionicons
                  name={icon}
                  size={19}
                  color={
                    destructive
                      ? theme.onErrorContainer
                      : theme.onPrimaryContainer
                  }
                />
              </View>
            ) : null}
            <ThemedText
              type={TextType.L}
              accessibilityRole="header"
              style={{ flex: 1, color: theme.onBackground }}
            >
              {title}
            </ThemedText>
          </View>
          {description ? (
            <ThemedText type={TextType.SM} style={{ color: theme.textTint }}>
              {description}
            </ThemedText>
          ) : null}
          {children ? (
            <ScrollView
              style={{ flexGrow: 0 }}
              keyboardShouldPersistTaps="handled"
            >
              {children}
            </ScrollView>
          ) : null}
          <View
            style={{
              flexDirection: "row",
              flexWrap: "wrap",
              justifyContent: "flex-end",
              gap: 8,
              marginTop: 4,
            }}
          >
            <CustomButton
              title={
                cancelLabel ??
                (onConfirm ? t("general.cancel") : t("general.close"))
              }
              variant={onConfirm ? "tertiary" : "secondary"}
              size="small"
              disabled={busy}
              onPress={onClose}
            />
            {onConfirm && confirmLabel ? (
              <CustomButton
                title={confirmLabel}
                variant={destructive ? "destructive" : "primary"}
                size="small"
                loading={busy}
                disabled={busy || confirmDisabled}
                onPress={onConfirm}
              />
            ) : null}
          </View>
        </View>
      </View>
    </Modal>
  );
}

/** Label/value rows for File details and Download error details. */
export function DetailRows({
  rows,
}: {
  rows: readonly { label: string; value: string | null | undefined }[];
}) {
  const { theme } = useTheme();
  return (
    <View
      style={{
        borderRadius: 14,
        overflow: "hidden",
        backgroundColor: theme.secondaryContainer,
      }}
    >
      {rows
        .filter((row) => row.value)
        .map((row, index) => (
          <View
            key={row.label}
            accessible
            accessibilityLabel={`${row.label}: ${row.value}`}
            style={{
              paddingHorizontal: 14,
              paddingVertical: 8,
              borderTopWidth: index === 0 ? 0 : StyleSheet.hairlineWidth,
              borderTopColor: theme.outlineVariant,
            }}
          >
            <ThemedText type={TextType.XSM} style={{ color: theme.textTint }}>
              {row.label}
            </ThemedText>
            <ThemedText
              type={TextType.SM}
              selectable
              style={{ color: theme.onSecondaryContainer }}
            >
              {row.value}
            </ThemedText>
          </View>
        ))}
    </View>
  );
}

export function DownloadsEmptyState({
  icon,
  title,
  description,
  actionLabel,
  onAction,
}: {
  icon: IconName;
  title: string;
  description?: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  const { theme } = useTheme();
  return (
    <View
      style={{
        alignItems: "center",
        gap: 8,
        paddingVertical: 48,
        paddingHorizontal: 24,
      }}
    >
      <View
        style={{
          width: 64,
          height: 64,
          borderRadius: 32,
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: theme.secondaryContainer,
          marginBottom: 4,
        }}
      >
        <Ionicons name={icon} size={28} color={theme.onSecondaryContainer} />
      </View>
      <ThemedText
        type={TextType.L}
        style={{ color: theme.onBackground, textAlign: "center" }}
      >
        {title}
      </ThemedText>
      {description ? (
        <ThemedText
          type={TextType.SM}
          style={{ color: theme.textTint, textAlign: "center" }}
        >
          {description}
        </ThemedText>
      ) : null}
      {actionLabel && onAction ? (
        <CustomButton
          title={actionLabel}
          iconName="add"
          size="small"
          onPress={onAction}
          style={{ marginTop: 8, flexDirection: "row" }}
        />
      ) : null}
    </View>
  );
}

/** Small uppercase section label used for Queue and History groups. */
export function SectionLabel({ label }: { label: string }) {
  const { theme } = useTheme();
  return (
    <ThemedText
      type={TextType.XSM}
      accessibilityRole="header"
      style={{
        color: theme.textTint,
        textTransform: "uppercase",
        letterSpacing: 0.6,
        paddingTop: 12,
        paddingBottom: 2,
        backgroundColor: theme.background,
      }}
    >
      {label}
    </ThemedText>
  );
}
