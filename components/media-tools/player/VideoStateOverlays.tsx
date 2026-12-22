import TouchableOpacity from "@/components/PressedButton";
import { TextType, ThemedText } from "@/components/ThemedText";
import { cinemaColors as C } from "@/theme/cinemaTokens";
import { motion } from "@/theme/motion";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useEffect, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { View } from "react-native";
import Animated, { FadeIn, FadeOut } from "react-native-reanimated";
import { useDownloadsMotion } from "../downloads/shared";
import { CinemaButton, CinemaIconButton, type CinemaIconName } from "./cinemaUi";

const FILL = { position: "absolute", top: 0, right: 0, bottom: 0, left: 0 } as const;
export const RESUME_TOAST_MS = 5000;
const NOTICE_MS = 2800;

function Fade({ children, style }: { children: ReactNode; style?: object }) {
  const { enabled } = useDownloadsMotion();
  return (
    <Animated.View
      entering={enabled ? FadeIn.duration(motion.duration.fast) : undefined}
      exiting={enabled ? FadeOut.duration(motion.duration.fast) : undefined}
      style={style}
    >
      {children}
    </Animated.View>
  );
}

/** "Resumed from 2:27 · Start over" inside the video; dismisses itself. */
export function ResumeToast({
  label,
  top,
  left,
  onStartOver,
  onDismiss,
}: {
  label: string;
  top: number;
  left: number;
  onStartOver: () => void;
  onDismiss: () => void;
}) {
  const { t } = useTranslation();
  useEffect(() => {
    const timer = setTimeout(onDismiss, RESUME_TOAST_MS);
    return () => clearTimeout(timer);
  }, [onDismiss]);
  return (
    <Fade style={{ position: "absolute", top, left, right: left }}>
      <View
        accessibilityLiveRegion="polite"
        style={{
          alignSelf: "flex-start",
          flexDirection: "row",
          alignItems: "center",
          gap: 4,
          paddingLeft: 14,
          borderRadius: 22,
          backgroundColor: C.scrim,
          maxWidth: "100%",
        }}
      >
        <MaterialCommunityIcons name="history" size={18} color={C.text} />
        <ThemedText
          type={TextType.SM}
          numberOfLines={2}
          style={{ color: C.text, flexShrink: 1, marginLeft: 4 }}
        >
          {label}
        </ThemedText>
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel={t("mediaTools.videoPlayer.startOver")}
          onPress={onStartOver}
          animatePress
          hapticFeedback="selection"
          showShadow={false}
          pressedBackgroundColor={C.pressed}
          style={{
            minHeight: 44,
            paddingHorizontal: 14,
            borderRadius: 22,
            justifyContent: "center",
            backgroundColor: "transparent",
          }}
        >
          <ThemedText type={TextType.SM} bold style={{ color: C.accent }}>
            {t("mediaTools.videoPlayer.startOver")}
          </ThemedText>
        </TouchableOpacity>
      </View>
    </Fade>
  );
}

/** Short centred notice (e.g. sleep timer), announced politely. */
export function VideoNotice({
  message,
  top,
  onDone,
}: {
  message: string;
  top: number;
  onDone: () => void;
}) {
  useEffect(() => {
    const timer = setTimeout(onDone, NOTICE_MS);
    return () => clearTimeout(timer);
  }, [message, onDone]);
  return (
    <Fade
      style={{ position: "absolute", top, left: 16, right: 16, alignItems: "center" }}
    >
      <View
        accessibilityLiveRegion="polite"
        style={{
          paddingHorizontal: 16,
          paddingVertical: 10,
          borderRadius: 20,
          backgroundColor: C.scrim,
        }}
      >
        <ThemedText type={TextType.SM} style={{ color: C.text, textAlign: "center" }}>
          {message}
        </ThemedText>
      </View>
    </Fade>
  );
}

/** End of video: Replay, optional Next video (with auto-next countdown), Back. */
export function CompletionOverlay({
  nextTitle,
  autoNextSeconds,
  compact,
  onReplay,
  onNext,
  onCancelAutoNext,
  onBackToLibrary,
}: {
  nextTitle: string | null;
  /** Seconds until auto-next, or null when not counting down. */
  autoNextSeconds: number | null;
  compact: boolean;
  onReplay: () => void;
  onNext: () => void;
  onCancelAutoNext: () => void;
  onBackToLibrary: () => void;
}) {
  const { t } = useTranslation();
  return (
    <Fade
      style={[
        FILL,
        {
          backgroundColor: "rgba(0,0,0,0.72)",
          alignItems: "center",
          justifyContent: "center",
          padding: 16,
          gap: compact ? 8 : 14,
        },
      ]}
    >
      <ThemedText
        type={compact ? TextType.M : TextType.L}
        bold
        accessibilityLiveRegion="polite"
        style={{ color: C.text, textAlign: "center" }}
      >
        {autoNextSeconds !== null
          ? t("mediaTools.videoPlayer.upNextIn", { seconds: autoNextSeconds })
          : t("mediaTools.videoPlayer.finished")}
      </ThemedText>
      {nextTitle ? (
        <ThemedText
          type={TextType.SM}
          numberOfLines={compact ? 1 : 2}
          style={{ color: C.textSecondary, textAlign: "center", maxWidth: 420 }}
        >
          {t("mediaTools.videoPlayer.nextVideoTitle", { title: nextTitle })}
        </ThemedText>
      ) : null}
      <View
        style={{
          flexDirection: "row",
          flexWrap: "wrap",
          justifyContent: "center",
          gap: 8,
        }}
      >
        <CinemaButton
          label={t("mediaTools.videoPlayer.replay")}
          icon="replay"
          onPress={onReplay}
          variant={nextTitle ? "secondary" : "primary"}
        />
        {nextTitle ? (
          <CinemaButton
            label={t("mediaTools.videoPlayer.nextVideo")}
            icon="skip-next"
            onPress={onNext}
            variant="primary"
          />
        ) : null}
        {autoNextSeconds !== null ? (
          <CinemaButton
            label={t("general.cancel")}
            onPress={onCancelAutoNext}
            variant="ghost"
          />
        ) : (
          <CinemaButton
            label={t("mediaTools.videoPlayer.backToLibrary")}
            icon="view-list-outline"
            onPress={onBackToLibrary}
            variant="ghost"
          />
        )}
      </View>
    </Fade>
  );
}

export type PlaybackProblem = "missing" | "unsupported" | "error";

const PROBLEM_ICONS: Record<PlaybackProblem, CinemaIconName> = {
  missing: "file-question-outline",
  unsupported: "file-video-outline",
  error: "alert-circle-outline",
};

/** Missing file, unsupported format or playback error, inside the video. */
export function PlaybackProblemOverlay({
  problem,
  detail,
  compact,
  onRetry,
  onOpenWith,
  onBack,
}: {
  problem: PlaybackProblem;
  detail?: string | null;
  compact: boolean;
  onRetry?: () => void;
  onOpenWith?: () => void;
  onBack: () => void;
}) {
  const { t } = useTranslation();
  const title =
    problem === "missing"
      ? t("mediaTools.videoPlayer.missingTitle")
      : problem === "unsupported"
        ? t("mediaTools.videoPlayer.unsupportedTitle")
        : t("mediaTools.videoPlayer.errorTitle");
  const body =
    problem === "missing"
      ? t("mediaTools.videoPlayer.missingBody")
      : problem === "unsupported"
        ? t("mediaTools.videoPlayer.unsupportedBody")
        : detail || t("mediaTools.playerError");
  return (
    <View
      style={[
        FILL,
        {
          alignItems: "center",
          justifyContent: "center",
          gap: compact ? 6 : 10,
          padding: 20,
          backgroundColor: C.video,
        },
      ]}
    >
      <MaterialCommunityIcons
        name={PROBLEM_ICONS[problem]}
        size={compact ? 30 : 40}
        color={C.textSecondary}
      />
      <ThemedText
        type={TextType.M}
        bold
        accessibilityLiveRegion="assertive"
        style={{ color: C.text, textAlign: "center" }}
      >
        {title}
      </ThemedText>
      <ThemedText
        type={TextType.SM}
        numberOfLines={compact ? 2 : 4}
        style={{ color: C.textSecondary, textAlign: "center", maxWidth: 420 }}
      >
        {body}
      </ThemedText>
      <View
        style={{
          flexDirection: "row",
          flexWrap: "wrap",
          justifyContent: "center",
          gap: 8,
          marginTop: 4,
        }}
      >
        {onRetry ? (
          <CinemaButton
            label={t("mediaTools.retry")}
            icon="refresh"
            onPress={onRetry}
            variant="primary"
          />
        ) : null}
        {onOpenWith ? (
          <CinemaButton
            label={t("mediaTools.openExternal")}
            icon="open-in-new"
            onPress={onOpenWith}
          />
        ) : null}
        <CinemaButton
          label={t("mediaTools.videoPlayer.backToLibrary")}
          onPress={onBack}
          variant="ghost"
        />
      </View>
    </View>
  );
}

/** Screen lock: everything is blocked; a tap reveals Unlock. */
export function LockOverlay({
  unlockVisible,
  sideInset,
  onUnlock,
}: {
  unlockVisible: boolean;
  sideInset: number;
  onUnlock: () => void;
}) {
  const { t } = useTranslation();
  if (!unlockVisible) return null;
  return (
    <Fade
      style={{
        position: "absolute",
        top: 12,
        left: sideInset + 12,
        flexDirection: "row",
        alignItems: "center",
        gap: 8,
      }}
    >
      <CinemaIconButton
        icon="lock-open-variant-outline"
        label={t("mediaTools.videoPlayer.unlockScreen")}
        onPress={onUnlock}
        filled
        target={52}
        hapticFeedback="medium"
      />
      <ThemedText type={TextType.SM} style={{ color: C.text }}>
        {t("mediaTools.videoPlayer.lockedHint")}
      </ThemedText>
    </Fade>
  );
}
