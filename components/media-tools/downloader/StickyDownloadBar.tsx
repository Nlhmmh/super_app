import TouchableOpacity from "@/components/PressedButton";
import { TextType, ThemedText } from "@/components/ThemedText";
import { motion } from "@/theme/motion";
import { useTheme } from "@/theme/ThemeContext";
import { Ionicons } from "@expo/vector-icons";
import { useTranslation } from "react-i18next";
import { ActivityIndicator, View } from "react-native";
import Animated, { FadeInDown } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useDownloaderMotion } from "./useDownloaderMotion";

export type DownloadBarState = "idle" | "submitting" | "queued" | "error";

/**
 * Persistent action bar pinned above the bottom inset. Shows the selected
 * quality/container, secondary details and the Download action; after a
 * successful submission it switches to queued feedback (never "completed").
 */
export default function StickyDownloadBar({
  primary,
  secondary,
  state,
  canDownload,
  message,
  warning,
  onDownload,
  onViewDownloads,
  onAnalyzeAnother,
}: {
  primary: string;
  secondary: string;
  state: DownloadBarState;
  canDownload: boolean;
  /** Error text for the error state. */
  message?: string | null;
  /** Non-blocking notice, e.g. low free storage. */
  warning?: string | null;
  onDownload: () => void;
  onViewDownloads: () => void;
  onAnalyzeAnother: () => void;
}) {
  const { t } = useTranslation();
  const { theme } = useTheme();
  const insets = useSafeAreaInsets();
  const { animate, fadeIn } = useDownloaderMotion();
  const queued = state === "queued";
  const submitting = state === "submitting";
  const disabled = !canDownload || submitting;

  return (
    <Animated.View
      pointerEvents="box-none"
      entering={
        animate
          ? FadeInDown.duration(motion.layout.miniPlayerEntrance)
          : undefined
      }
      style={{
        position: "absolute",
        left: 12,
        right: 12,
        bottom: Math.max(insets.bottom, 8) + 4,
      }}
    >
      <View
        style={{
          borderRadius: 22,
          padding: 14,
          gap: 10,
          backgroundColor: theme.miniPlayerBackground,
          shadowColor: theme.shadow,
          shadowOffset: { width: 0, height: 4 },
          shadowOpacity: 0.22,
          shadowRadius: 10,
          elevation: 8,
        }}
      >
        {queued ? (
          <>
            <View
              style={{ flexDirection: "row", alignItems: "center", gap: 10 }}
            >
              <Ionicons
                name="checkmark-circle"
                size={24}
                color={theme.miniPlayerAccent}
              />
              <View style={{ flex: 1, minWidth: 0 }}>
                <ThemedText
                  bold
                  accessibilityLiveRegion="polite"
                  style={{ color: theme.miniPlayerForeground }}
                >
                  {t("mediaTools.queuedTitle")}
                </ThemedText>
                <ThemedText
                  type={TextType.SM}
                  style={{ color: theme.miniPlayerSecondaryText }}
                >
                  {t("mediaTools.queuedDescription")}
                </ThemedText>
              </View>
            </View>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
              <BarButton
                label={t("mediaTools.viewDownloads")}
                icon="arrow-down-circle-outline"
                filled
                onPress={onViewDownloads}
              />
              <BarButton
                label={t("mediaTools.analyzeAnother")}
                icon="add-circle-outline"
                onPress={onAnalyzeAnother}
              />
            </View>
          </>
        ) : (
          <>
            {state === "error" && message ? (
              <View style={{ flexDirection: "row", gap: 6 }}>
                <Ionicons
                  name="alert-circle"
                  size={16}
                  color={theme.miniPlayerAccent}
                />
                <ThemedText
                  type={TextType.SM}
                  accessibilityLiveRegion="polite"
                  style={{ flex: 1, color: theme.miniPlayerForeground }}
                >
                  {message}
                </ThemedText>
              </View>
            ) : null}
            {warning && state !== "error" ? (
              <View style={{ flexDirection: "row", gap: 6 }}>
                <Ionicons
                  name="warning-outline"
                  size={16}
                  color={theme.miniPlayerAccent}
                />
                <ThemedText
                  type={TextType.SM}
                  style={{ flex: 1, color: theme.miniPlayerSecondaryText }}
                >
                  {warning}
                </ThemedText>
              </View>
            ) : null}
            <View
              style={{ flexDirection: "row", alignItems: "center", gap: 12 }}
            >
              <View style={{ flex: 1, minWidth: 0 }}>
                <ThemedText
                  bold
                  numberOfLines={1}
                  style={{ color: theme.miniPlayerForeground }}
                >
                  {primary}
                </ThemedText>
                <Animated.View key={secondary} entering={fadeIn}>
                  <ThemedText
                    type={TextType.SM}
                    numberOfLines={2}
                    style={{ color: theme.miniPlayerSecondaryText }}
                  >
                    {secondary}
                  </ThemedText>
                </Animated.View>
              </View>
              <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel={
                  state === "error"
                    ? t("mediaTools.retry")
                    : t("mediaTools.startDownload")
                }
                accessibilityState={{ disabled, busy: submitting }}
                disabled={disabled}
                onPress={onDownload}
                animatePress
                hapticFeedback="light"
                showShadow={false}
                pressedBackgroundColor={theme.miniPlayerAccent}
                style={{
                  minHeight: 48,
                  minWidth: 124,
                  flexDirection: "row",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: 6,
                  paddingHorizontal: 16,
                  borderRadius: 16,
                  backgroundColor: theme.miniPlayerAccent,
                  opacity: disabled && !submitting ? 0.5 : 1,
                }}
              >
                {submitting ? (
                  <ActivityIndicator
                    size="small"
                    color={theme.miniPlayerOnAccent}
                  />
                ) : (
                  <Ionicons
                    name={state === "error" ? "refresh" : "download-outline"}
                    size={18}
                    color={theme.miniPlayerOnAccent}
                  />
                )}
                <ThemedText
                  type={TextType.M}
                  bold
                  style={{ color: theme.miniPlayerOnAccent }}
                >
                  {submitting
                    ? t("mediaTools.submitting")
                    : state === "error"
                      ? t("mediaTools.retry")
                      : t("mediaTools.startDownload")}
                </ThemedText>
              </TouchableOpacity>
            </View>
          </>
        )}
      </View>
    </Animated.View>
  );
}

function BarButton({
  label,
  icon,
  filled,
  onPress,
}: {
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
  filled?: boolean;
  onPress: () => void;
}) {
  const { theme } = useTheme();
  const foreground = filled
    ? theme.miniPlayerOnAccent
    : theme.miniPlayerForeground;
  return (
    <TouchableOpacity
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      animatePress
      hapticFeedback="light"
      showShadow={false}
      pressedBackgroundColor={
        filled ? theme.miniPlayerAccent : theme.miniPlayerHandle
      }
      style={{
        minHeight: 44,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        gap: 6,
        paddingHorizontal: 14,
        borderRadius: 14,
        backgroundColor: filled
          ? theme.miniPlayerAccent
          : theme.miniPlayerProgressTrack,
      }}
    >
      <Ionicons name={icon} size={18} color={foreground} />
      <ThemedText type={TextType.M} bold style={{ color: foreground }}>
        {label}
      </ThemedText>
    </TouchableOpacity>
  );
}
