import { memo, useMemo, useEffect } from "react";
import Animated, {
  FadeInDown,
  cancelAnimation,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from "react-native-reanimated";
import { Ionicons } from "@expo/vector-icons";
import IconButton from "@/components/IconButton";
import { useInteractionPreferences } from "@/contexts/InteractionPreferencesContext";
import { resolveMotionPreferences } from "@/theme/motion";
import { streamingRowId } from "@/utils/ai-assistant/chatDisplay";
import {
  ReasoningPanel,
  ThinkingIndicator,
} from "@/components/ai-assistant/chat/ReasoningPanel";
import { MarkdownRenderer } from "@/components/ai-assistant/markdown/MarkdownRenderer";
import { ThemedText } from "@/components/ThemedText";
import {
  hasPlainTextReasoningHeader,
  parseReasoningContent,
} from "@/services/ai-assistant/inference/ReasoningParser";
import { useTheme } from "@/theme/ThemeContext";
import { useTranslation } from "react-i18next";
import { FlatList, View } from "react-native";

import type { TFunction } from "i18next";
import type { RefObject } from "react";
import type { FlatListProps } from "react-native";
import type { Theme } from "@/theme/types";
import type {
  AiAssistantSettings,
  AiGenerationMetrics,
  AiReasoningRecord,
  AiStoredMessage,
  AiStreamingState,
} from "@/utils/ai-assistant/types";

type ListEvents = Pick<
  FlatListProps<AiStoredMessage>,
  "onScroll" | "onLayout" | "onContentSizeChange"
>;

export function ChatMessageList({
  listRef,
  displayMessages,
  streamingForThisChat,
  streamingState,
  settings,
  reasoningByMessageId,
  lastMetrics,
  lastMetricsMessageId,
  activeModelName,
  copiedId,
  onCopy,
  onShare,
  onRegenerate,
  onScroll,
  onLayout,
  onContentSizeChange,
}: ListEvents & {
  listRef: RefObject<FlatList<AiStoredMessage> | null>;
  displayMessages: AiStoredMessage[];
  streamingForThisChat: boolean;
  streamingState: AiStreamingState;
  settings: Pick<
    AiAssistantSettings,
    "showReasoning" | "autoExpandReasoning" | "showDiagnostics"
  >;
  reasoningByMessageId: Readonly<Record<string, AiReasoningRecord>>;
  lastMetrics: AiGenerationMetrics | null;
  lastMetricsMessageId: string | null;
  activeModelName?: string;
  copiedId: string | null;
  onCopy: (message: AiStoredMessage) => Promise<void>;
  onShare: (message: AiStoredMessage) => Promise<void>;
  onRegenerate: (message: AiStoredMessage) => Promise<void>;
}) {
  const { t } = useTranslation();
  const { theme } = useTheme();
  const streamId = streamingForThisChat ? streamingState.messageId : null;
  const rowId = useMemo(
    () => streamingRowId(displayMessages, streamId),
    [displayMessages, streamId],
  );
  const footer = () => {
    if (!streamId || rowId) return undefined;
    return (
      <View style={{ paddingHorizontal: 16, paddingVertical: 8 }}>
        <AssistantBubble
          content={streamingState.text}
          reasoning={streamingState.reasoning}
          isReasoningOpen={streamingState.isReasoningOpen}
          reasoningDurationMs={streamingState.reasoningDurationMs}
          streaming
          showReasoning={
            settings.showReasoning ||
            hasPlainTextReasoningHeader(streamingState.rawText)
          }
          autoExpandReasoning={settings.autoExpandReasoning}
          theme={theme}
          t={t}
        />
      </View>
    );
  };

  return (
    <FlatList
      ref={listRef}
      data={displayMessages}
      keyExtractor={(message) => message.id}
      contentContainerStyle={{
        paddingHorizontal: 16,
        paddingTop: 16,
        paddingBottom: 16,
        gap: 22,
        flexGrow: 1,
      }}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
      maintainVisibleContentPosition={
        displayMessages.length > 0 ? { minIndexForVisible: 0 } : undefined
      }
      onScroll={onScroll}
      onLayout={onLayout}
      scrollEventThrottle={80}
      renderItem={({ item }) => (
        <MessageRow
          item={item}
          stream={item.id === rowId ? streamingState : undefined}
          settings={settings}
          completedReasoning={reasoningByMessageId[item.id]}
          copied={copiedId === item.id}
          activeModelName={activeModelName}
          lastMetrics={item.id === lastMetricsMessageId ? lastMetrics : null}
          onCopy={onCopy}
          onShare={onShare}
          onRegenerate={onRegenerate}
        />
      )}
      ListFooterComponent={footer()}
      onContentSizeChange={onContentSizeChange}
    />
  );
}

const MessageRow = memo(function MessageRow({
  item,
  stream,
  settings,
  completedReasoning,
  copied,
  activeModelName,
  lastMetrics,
  onCopy,
  onShare,
  onRegenerate,
}: Pick<
  React.ComponentProps<typeof ChatMessageList>,
  | "settings"
  | "activeModelName"
  | "lastMetrics"
  | "onCopy"
  | "onShare"
  | "onRegenerate"
> & {
  item: AiStoredMessage;
  stream?: AiStreamingState;
  completedReasoning?: AiReasoningRecord;
  copied: boolean;
}) {
  const { theme } = useTheme();
  const { t } = useTranslation();
  if (item.role === "user")
    return (
      <UserBubble
        text={item.content}
        theme={theme}
        entering={item.id.startsWith("local-user-")}
      />
    );
  const isStreamingItem =
    !!stream ||
    (item.status === "streaming" && item.id.startsWith("local-assistant-"));
  const storedParse =
    !isStreamingItem &&
    !completedReasoning &&
    hasPlainTextReasoningHeader(item.content)
      ? parseReasoningContent(item.content, { streaming: false })
      : null;
  const storedHasReasoning = Boolean(
    storedParse?.hasReasoning && storedParse.answer.trim(),
  );
  const hasStreamingThinkingHeader =
    isStreamingItem && hasPlainTextReasoningHeader(stream?.rawText ?? "");
  const stopStatus =
    item.status === "incomplete"
      ? t(
          item.terminationReason === "context-full"
            ? "aiAssistant.contextLimitReached"
            : item.terminationReason === "output-limit"
              ? "aiAssistant.outputLimitReached"
              : item.content.trim()
                ? "aiAssistant.responseEndedEarly"
                : "aiAssistant.responseEndedWithoutAnswer",
        )
      : item.status === "cancelled" && item.content
        ? t("aiAssistant.cancelled")
        : undefined;
  return (
    <AssistantBubble
      content={
        storedHasReasoning
          ? (storedParse?.answer ?? item.content)
          : (stream?.text ?? item.content)
      }
      reasoning={
        isStreamingItem
          ? stream?.reasoning
          : (completedReasoning?.content ??
            (storedHasReasoning ? storedParse?.reasoning : undefined))
      }
      isReasoningOpen={isStreamingItem ? !!stream?.isReasoningOpen : false}
      reasoningDurationMs={
        isStreamingItem
          ? (stream?.reasoningDurationMs ?? null)
          : (completedReasoning?.durationMs ?? null)
      }
      streaming={isStreamingItem}
      showReasoning={
        settings.showReasoning ||
        storedHasReasoning ||
        hasStreamingThinkingHeader
      }
      autoExpandReasoning={settings.autoExpandReasoning}
      theme={theme}
      t={t}
      stopStatus={stopStatus}
      actions={
        !isStreamingItem && (item.content || item.status === "incomplete") ? (
          <MessageActions
            t={t}
            showContentActions={Boolean(item.content)}
            copied={copied}
            onCopy={() => void onCopy(item)}
            onRegenerate={() => void onRegenerate(item)}
            onShare={() => void onShare(item)}
          />
        ) : undefined
      }
      diagnostics={
        !isStreamingItem && settings.showDiagnostics && lastMetrics ? (
          <ThemedText
            style={{
              fontSize: 11,
              color: theme.onSurfaceVariant,
              marginTop: 8,
            }}
          >
            {activeModelName ?? t("aiAssistant.model")} ·{" "}
            {lastMetrics.promptTokens} {t("aiAssistant.promptTokens")} ·{" "}
            {lastMetrics.reasoningTokens ?? "—"}{" "}
            {t("aiAssistant.reasoningTokens")} ·{" "}
            {lastMetrics.outputTokens ?? "—"} {t("aiAssistant.outputTokens")} ·{" "}
            {lastMetrics.contextUsagePercent?.toFixed(0) ?? "—"}%{" "}
            {t("aiAssistant.contextUsage")} ·{" "}
            {t("aiAssistant.terminationReason")}:{" "}
            {t(
              `aiAssistant.stopReason.${item.terminationReason ?? lastMetrics.terminationReason ?? "unknown"}`,
            )}
            {lastMetrics.promptTruncated
              ? ` · ${t("aiAssistant.contextShortened")}`
              : ""}{" "}
            · {lastMetrics.generatedTokensPerSecond.toFixed(1)}{" "}
            {t("aiAssistant.tokensPerSecond")} ·{" "}
            {(lastMetrics.totalMilliseconds / 1000).toFixed(1)}s
          </ThemedText>
        ) : undefined
      }
    />
  );
});

function UserBubble({
  text,
  theme,
  entering,
}: {
  text: string;
  theme: Theme;
  entering: boolean;
}) {
  const { motionPreferences, reducedMotion } = useInteractionPreferences();
  const motion = resolveMotionPreferences(motionPreferences, reducedMotion);
  return (
    <Animated.View
      entering={
        entering && motion.entranceAnimations
          ? FadeInDown.duration(motion.transitionDuration)
          : undefined
      }
      style={{ alignItems: "flex-end" }}
    >
      <View
        style={{
          maxWidth: "86%",
          paddingHorizontal: 14,
          paddingVertical: 10,
          borderRadius: 21,
          borderBottomRightRadius: 6,
          backgroundColor: theme.primaryContainer,
        }}
      >
        <ThemedText
          selectable
          style={{
            color: theme.onPrimaryContainer,
            fontSize: 16,
            lineHeight: 26,
          }}
        >
          {text}
        </ThemedText>
      </View>
    </Animated.View>
  );
}

function AssistantBubble({
  content,
  reasoning,
  isReasoningOpen,
  reasoningDurationMs,
  streaming,
  showReasoning,
  autoExpandReasoning,
  theme,
  t,
  actions,
  diagnostics,
  stopStatus,
}: {
  content: string;
  reasoning?: string;
  isReasoningOpen: boolean;
  reasoningDurationMs: number | null;
  streaming: boolean;
  showReasoning: boolean;
  autoExpandReasoning: boolean;
  theme: Theme;
  t: (key: string) => string;
  actions?: React.ReactNode;
  diagnostics?: React.ReactNode;
  stopStatus?: string;
}) {
  const { motionPreferences, reducedMotion } = useInteractionPreferences();
  const motion = resolveMotionPreferences(motionPreferences, reducedMotion);
  const hasReasoning = !!reasoning || isReasoningOpen;
  return (
    <View style={{ alignItems: "flex-start", gap: 10 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
        <View
          style={{
            width: 30,
            height: 30,
            borderRadius: 12,
            alignItems: "center",
            justifyContent: "center",
            backgroundColor: theme.tertiaryContainer,
          }}
        >
          <Ionicons
            name="sparkles"
            size={16}
            color={theme.onTertiaryContainer}
          />
        </View>
        <ThemedText
          bold
          style={{ fontSize: 14, color: theme.onSurfaceVariant }}
        >
          {t("aiAssistant.assistantLabel")}
        </ThemedText>
      </View>
      {showReasoning && hasReasoning ? (
        <View style={{ width: "100%" }}>
          <ReasoningPanel
            reasoning={reasoning ?? ""}
            isOpenByModel={isReasoningOpen}
            reasoningDurationMs={reasoningDurationMs}
            defaultExpanded={autoExpandReasoning}
          />
        </View>
      ) : null}
      {content ? (
        <View style={{ width: "100%" }}>
          <MarkdownRenderer content={content} />
        </View>
      ) : streaming && (!showReasoning || !hasReasoning) ? (
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <ThinkingIndicator
            active={motion.featureIconAnimations}
            color={theme.primary}
            animationDuration={motion.transitionDuration}
          />
          <ThemedText style={{ color: theme.onSurfaceVariant }}>
            {t("aiAssistant.thinking")}
          </ThemedText>
        </View>
      ) : null}
      {stopStatus ? (
        <ThemedText
          style={{
            color: theme.onSurfaceVariant,
            fontSize: 12,
            backgroundColor: theme.surfaceVariant,
            paddingHorizontal: 10,
            paddingVertical: 6,
            borderRadius: 10,
          }}
        >
          {stopStatus}
        </ThemedText>
      ) : null}
      {streaming && content ? (
        <StreamingCursor
          animate={motion.featureIconAnimations}
          color={theme.primary}
        />
      ) : null}
      {actions}
      {diagnostics}
    </View>
  );
}

function MessageActions({
  t,
  copied,
  showContentActions,
  onCopy,
  onRegenerate,
  onShare,
}: {
  t: TFunction;
  copied: boolean;
  showContentActions: boolean;
  onCopy: () => void;
  onRegenerate: () => void;
  onShare: () => void;
}) {
  const copyIcon = copied ? "checkmark" : "copy-outline";
  return (
    <View style={{ flexDirection: "row", gap: 8 }}>
      {showContentActions && (
        <>
          <IconButton
            onIcon={copyIcon}
            offIcon={copyIcon}
            size={18}
            variant={copied ? "tertiary" : "secondary"}
            animatePress
            accessibilityLabel={t(
              copied ? "aiAssistant.copied" : "aiAssistant.copy",
            )}
            onPress={onCopy}
          />
          <IconButton
            onIcon="share-outline"
            offIcon="share-outline"
            size={18}
            variant="secondary"
            animatePress
            accessibilityLabel={t("aiAssistant.share")}
            onPress={onShare}
          />
        </>
      )}
      <IconButton
        onIcon="refresh-outline"
        offIcon="refresh-outline"
        size={19}
        variant="secondary"
        animatePress
        accessibilityLabel={t("aiAssistant.regenerate")}
        onPress={onRegenerate}
      />
    </View>
  );
}

function StreamingCursor({
  animate,
  color,
}: {
  animate: boolean;
  color: string;
}) {
  const opacity = useSharedValue(1);
  useEffect(() => {
    opacity.value = animate
      ? withRepeat(withTiming(0.3, { duration: 510 }), -1, true)
      : 1;
    return () => cancelAnimation(opacity);
  }, [animate, opacity]);
  const blink = useAnimatedStyle(() => ({ opacity: opacity.value }));
  return (
    <Animated.View
      accessible={false}
      style={[
        { height: 12, width: 5, borderRadius: 3, backgroundColor: color },
        blink,
      ]}
    />
  );
}
