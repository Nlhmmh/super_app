import { ChatWelcome } from "@/components/ai-assistant/chat/ChatWelcome";
import { ReasoningPanel } from "@/components/ai-assistant/chat/ReasoningPanel";
import { MarkdownRenderer } from "@/components/ai-assistant/markdown/MarkdownRenderer";
import { ThemedText } from "@/components/ThemedText";
import {
  hasPlainTextReasoningHeader,
  parseReasoningContent,
} from "@/services/ai-assistant/inference/ReasoningParser";
import { useTheme } from "@/theme/ThemeContext";
import { useTranslation } from "react-i18next";
import { FlatList, Pressable, View } from "react-native";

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
  generating,
  streamingForThisChat,
  streamingState,
  settings,
  reasoningByMessageId,
  lastMetrics,
  lastMetricsMessageId,
  activeModelName,
  copiedId,
  showWelcome,
  modelLabel,
  onCopy,
  onShare,
  onRegenerate,
  onSelectPrompt,
  onScroll,
  onLayout,
  onContentSizeChange,
}: ListEvents & {
  listRef: RefObject<FlatList<AiStoredMessage> | null>;
  displayMessages: AiStoredMessage[];
  generating: boolean;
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
  showWelcome: boolean;
  modelLabel: string;
  onCopy: (message: AiStoredMessage) => Promise<void>;
  onShare: (message: AiStoredMessage) => Promise<void>;
  onRegenerate: (message: AiStoredMessage) => Promise<void>;
  onSelectPrompt: (prompt: string) => void;
}) {
  const { t } = useTranslation();
  const { theme } = useTheme();
  const footer = () => {
    if (!generating || !streamingForThisChat)
      return <View style={{ height: 8 }} />;
    // Streaming message is already merged into the list item by id.
    if (displayMessages.some((m) => m.id === streamingState.messageId))
      return <View style={{ height: 8 }} />;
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
        gap: 18,
        flexGrow: 1,
      }}
      keyboardShouldPersistTaps="handled"
      // keyboardDismissMode={Platform.OS === "ios" ? "interactive" : "on-drag"}
      maintainVisibleContentPosition={
        displayMessages.length > 0 ? { minIndexForVisible: 0 } : undefined
      }
      onScroll={onScroll}
      onLayout={onLayout}
      scrollEventThrottle={80}
      ListEmptyComponent={
        showWelcome ? (
          <ChatWelcome
            modelLabel={modelLabel}
            onSelectPrompt={onSelectPrompt}
          />
        ) : undefined
      }
      renderItem={({ item }) => {
        if (item.role === "user") {
          return <UserBubble text={item.content} theme={theme} />;
        }
        const isStreamingItem =
          generating && streamingState.messageId === item.id;
        const completedReasoning = reasoningByMessageId[item.id];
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
          isStreamingItem &&
          hasPlainTextReasoningHeader(streamingState.rawText);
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
                : item.content
            }
            reasoning={
              isStreamingItem
                ? streamingState.reasoning
                : (completedReasoning?.content ??
                  (storedHasReasoning ? storedParse?.reasoning : undefined))
            }
            isReasoningOpen={
              isStreamingItem ? streamingState.isReasoningOpen : false
            }
            reasoningDurationMs={
              isStreamingItem
                ? streamingState.reasoningDurationMs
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
              !isStreamingItem &&
              (item.content || item.status === "incomplete") ? (
                <MessageActions
                  theme={theme}
                  t={t}
                  showContentActions={Boolean(item.content)}
                  copied={copiedId === item.id}
                  onCopy={() => void onCopy(item)}
                  onRegenerate={() => void onRegenerate(item)}
                  onShare={() => void onShare(item)}
                />
              ) : undefined
            }
            diagnostics={
              !isStreamingItem &&
              settings.showDiagnostics &&
              item.id === lastMetricsMessageId &&
              lastMetrics ? (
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
                  {lastMetrics.outputTokens ?? "—"}{" "}
                  {t("aiAssistant.outputTokens")} ·{" "}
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
      }}
      ListFooterComponent={footer}
      onContentSizeChange={onContentSizeChange}
    />
  );
}

function UserBubble({ text, theme }: { text: string; theme: Theme }) {
  return (
    <View style={{ alignItems: "flex-end" }}>
      <View
        style={{
          maxWidth: "85%",
          paddingHorizontal: 14,
          paddingVertical: 10,
          borderRadius: 18,
          borderBottomRightRadius: 6,
          backgroundColor: theme.primaryContainer,
        }}
      >
        <ThemedText
          selectable
          style={{ color: theme.onPrimaryContainer, lineHeight: 22 }}
        >
          {text}
        </ThemedText>
      </View>
    </View>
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
  const hasReasoning = !!reasoning || isReasoningOpen;
  return (
    <View style={{ alignItems: "flex-start", gap: 10, paddingRight: 8 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
        <View
          style={{
            width: 22,
            height: 22,
            borderRadius: 11,
            alignItems: "center",
            justifyContent: "center",
            backgroundColor: theme.surfaceVariant,
          }}
        >
          <ThemedText style={{ fontSize: 12, color: theme.primary }}>
            ✦
          </ThemedText>
        </View>
        <ThemedText style={{ fontSize: 13, color: theme.onSurfaceVariant }}>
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
        <ThemedText style={{ color: theme.onSurfaceVariant }}>
          {t("aiAssistant.thinking")}
        </ThemedText>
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
        <ThemedText style={{ color: theme.primary }}>▍</ThemedText>
      ) : null}
      {actions}
      {diagnostics}
    </View>
  );
}

function MessageActions({
  theme,
  t,
  copied,
  showContentActions,
  onCopy,
  onRegenerate,
  onShare,
}: {
  theme: Theme;
  t: TFunction;
  copied: boolean;
  showContentActions: boolean;
  onCopy: () => void;
  onRegenerate: () => void;
  onShare: () => void;
}) {
  const Action = ({
    label,
    onPress,
  }: {
    label: string;
    onPress: () => void;
  }) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={{ minHeight: 44, paddingHorizontal: 8, justifyContent: "center" }}
    >
      <ThemedText style={{ fontSize: 12, color: theme.onSurfaceVariant }}>
        {label}
      </ThemedText>
    </Pressable>
  );
  return (
    <View
      style={{
        flexDirection: "row",
        flexWrap: "wrap",
        alignItems: "center",
        gap: 4,
        marginLeft: -8,
      }}
    >
      {showContentActions ? (
        <>
          <Action
            label={copied ? t("aiAssistant.copied") : t("aiAssistant.copy")}
            onPress={onCopy}
          />
          <Action label={t("aiAssistant.share")} onPress={onShare} />
        </>
      ) : null}
      <Action label={t("aiAssistant.regenerate")} onPress={onRegenerate} />
    </View>
  );
}
