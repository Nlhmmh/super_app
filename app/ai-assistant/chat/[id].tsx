import { useChatMessages } from "@/hooks/ai-assistant/useChatMessages";
import { ChatHeader } from "@/components/ai-assistant/chat/ChatHeader";
import { ChatWelcome } from "@/components/ai-assistant/chat/ChatWelcome";
import { MessageComposer } from "@/components/ai-assistant/chat/MessageComposer";
import { ReasoningPanel } from "@/components/ai-assistant/chat/ReasoningPanel";
import { MarkdownRenderer } from "@/components/ai-assistant/markdown/MarkdownRenderer";
import CustomModal from "@/components/CustomModal";
import { ThemedText } from "@/components/ThemedText";
import { ThemedView } from "@/components/ThemedView";
import { useAIAssistant } from "@/contexts/AIAssistantContext";
import {
  removeConversation,
  renameConversation,
  startConversation,
} from "@/services/ai-assistant/conversation/ConversationService";
import {
  hasPlainTextReasoningHeader,
  parseReasoningContent,
} from "@/services/ai-assistant/inference/ReasoningParser";
import { useTheme } from "@/theme/ThemeContext";
import { formatFileSize } from "@/utils/ai-assistant/formatFileSize";
import type { AiStoredMessage } from "@/utils/ai-assistant/types";
import * as Clipboard from "expo-clipboard";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Alert,
  FlatList,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  Share,
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

export default function AIChatScreen() {
  const { t } = useTranslation();
  const { theme } = useTheme();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ id: string }>();
  const conversationId = params.id === "new" ? null : params.id;

  const {
    activeModel,
    status,
    streamingState,
    lastSavedAssistantMessage,
    reasoningByMessageId,
    lastMetrics,
    lastMetricsMessageId,
    lastGenerationError,
    settings,
    models,
    conversations,
    sendMessage,
    regenerateMessage,
    stopGeneration,
    loadModel,
    refreshConversations,
  } = useAIAssistant();

  const [input, setInput] = useState("");
  const [error, setError] = useState("");
  const [currentConversationId, setCurrentConversationId] = useState<
    string | null
  >(conversationId);
  const [menuOpen, setMenuOpen] = useState(false);
  const [modelPickerOpen, setModelPickerOpen] = useState(false);
  const [renameOpen, setRenameOpen] = useState(false);
  const [renameValue, setRenameValue] = useState("");
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [showScrollToBottom, setShowScrollToBottom] = useState(false);
  const [pendingFirstMessage, setPendingFirstMessage] = useState(false);
  const [keyboardVisible, setKeyboardVisible] = useState(false);
  const listRef = useRef<FlatList<AiStoredMessage>>(null);
  const nearBottomRef = useRef(true);
  const generating =
    status === "generating" || streamingState.messageId !== null;

  const {
    setMessages,
    refreshMessages,
    displayMessages,
    streamingForThisChat,
  } = useChatMessages(
    currentConversationId,
    lastSavedAssistantMessage,
    streamingState,
    generating,
  );

  const currentConversation = useMemo(
    () => conversations.find((c) => c.id === currentConversationId) ?? null,
    [conversations, currentConversationId],
  );

  useEffect(() => {
    if (conversationId) {
      setCurrentConversationId((prev) =>
        prev === conversationId ? prev : conversationId,
      );
      setPendingFirstMessage(false);
      return;
    }
    // /chat/new: if a local send is in progress, don't wipe optimistic messages.
    if (pendingFirstMessage || generating) return;
    setCurrentConversationId((prev) => {
      if (prev === null) return prev;
      setMessages([]);
      setError("");
      return null;
    });
  }, [conversationId, pendingFirstMessage, generating, setMessages]);

  useEffect(() => {
    if (lastGenerationError) setError(lastGenerationError);
  }, [lastGenerationError]);

  useEffect(() => {
    const showEvent =
      Platform.OS === "ios" ? "keyboardWillShow" : "keyboardDidShow";
    const hideEvent =
      Platform.OS === "ios" ? "keyboardWillHide" : "keyboardDidHide";
    const showSub = Keyboard.addListener(showEvent, () => {
      setKeyboardVisible(true);
      requestAnimationFrame(() =>
        listRef.current?.scrollToEnd({ animated: false }),
      );
    });
    const hideSub = Keyboard.addListener(hideEvent, () => {
      setKeyboardVisible(false);
    });
    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, []);

  const submit = async (textOverride?: string) => {
    const text = (textOverride ?? input).trim();
    if (!text || generating) return;
    setError("");
    setInput("");
    const wasNewChat = !currentConversationId;
    if (wasNewChat) setPendingFirstMessage(true);

    const now = Date.now();
    const optimisticUser: AiStoredMessage = {
      id: `local-user-${now}`,
      conversationId: currentConversationId ?? "pending",
      modelId: activeModel?.id ?? null,
      role: "user",
      content: text,
      tokenCount: Math.max(1, Math.ceil(text.length / 4)),
      status: "complete",
      error: null,
      createdAt: now,
    };
    const optimisticAssistant: AiStoredMessage = {
      id: `local-assistant-${now}`,
      conversationId: currentConversationId ?? "pending",
      modelId: activeModel?.id ?? null,
      role: "assistant",
      content: "",
      tokenCount: 0,
      status: "streaming",
      error: null,
      createdAt: now + 1,
    };
    setMessages((current) =>
      wasNewChat
        ? [optimisticUser, optimisticAssistant]
        : [...current, optimisticUser, optimisticAssistant],
    );

    try {
      const id = currentConversationId ?? (await startConversation(text)).id;
      // keep local messages visible; URL sync is handled after state settles
      if (wasNewChat) {
        setCurrentConversationId(id);
      }
      await sendMessage(id, text);
      await refreshMessages(id);
      await refreshConversations();
      requestAnimationFrame(() =>
        listRef.current?.scrollToEnd({ animated: true }),
      );
      if (wasNewChat) {
        router.setParams({ id } as never);
      }
      setPendingFirstMessage(false);
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : t("aiAssistant.failed"),
      );
      setInput(text);
      if (wasNewChat) {
        setPendingFirstMessage(false);
        setCurrentConversationId(null);
        setMessages([]);
        router.setParams({ id: "new" } as never);
      } else {
        await refreshMessages(currentConversationId);
      }
    }
  };

  const onCopy = async (message: AiStoredMessage) => {
    await Clipboard.setStringAsync(message.content);
    setCopiedId(message.id);
    setTimeout(
      () => setCopiedId((current) => (current === message.id ? null : current)),
      1200,
    );
  };

  const onShare = async (message: AiStoredMessage) => {
    if (!message.content.trim()) return;
    await Share.share({ message: message.content });
  };

  const onRegenerate = async (message: AiStoredMessage) => {
    if (!currentConversationId || generating) return;
    setError("");
    try {
      await regenerateMessage(currentConversationId, message.id);
      await refreshMessages();
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : t("aiAssistant.failed"),
      );
    }
  };

  const onDeleteConversation = () => {
    if (!currentConversationId) return;
    Alert.alert(
      t("aiAssistant.deleteConversation"),
      t("aiAssistant.deleteConversationConfirm"),
      [
        { text: t("general.cancel"), style: "cancel" },
        {
          text: t("aiAssistant.delete"),
          style: "destructive",
          onPress: async () => {
            await removeConversation(currentConversationId);
            await refreshConversations();
            router.replace("/ai-assistant");
          },
        },
      ],
    );
  };

  const modelLabel = activeModel
    ? t("aiAssistant.activeModelReady", { model: activeModel.name })
    : t("aiAssistant.noModelLoaded");

  const showWelcome =
    displayMessages.length === 0 && !pendingFirstMessage && !generating;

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
    <ThemedView style={{ flex: 1, backgroundColor: theme.background }} useTheme>
      <ChatHeader
        title={currentConversation?.title || t("aiAssistant.chat")}
        subtitle={`${t("aiAssistant.offline")} · ${activeModel?.name ?? t("aiAssistant.noModelLoaded")}`}
        ready={status === "ready" || status === "generating"}
        onPressModel={() => setModelPickerOpen(true)}
        onPressNew={() => router.replace("/ai-assistant/chat/new")}
        onPressMenu={() => setMenuOpen(true)}
      />

      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        keyboardVerticalOffset={insets.top}
      >
        {!activeModel ? (
          <View
            style={{
              paddingHorizontal: 16,
              paddingVertical: 12,
              borderBottomWidth: 1,
              borderBottomColor: theme.outlineVariant,
            }}
          >
            <ThemedText
              style={{ color: theme.onSurfaceVariant, marginBottom: 10 }}
            >
              {t("aiAssistant.loadModelFirst")}
            </ThemedText>
            <Pressable
              accessibilityRole="button"
              onPress={() => router.push("/ai-assistant/models")}
              style={{
                minHeight: 44,
                borderRadius: 12,
                alignItems: "center",
                justifyContent: "center",
                backgroundColor: theme.primaryContainer,
              }}
            >
              <ThemedText bold style={{ color: theme.onPrimaryContainer }}>
                {t("aiAssistant.models")}
              </ThemedText>
            </Pressable>
          </View>
        ) : null}

        <View style={{ flex: 1 }}>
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
            onScroll={(event) => {
              const { contentOffset, contentSize, layoutMeasurement } =
                event.nativeEvent;
              const distanceFromBottom =
                contentSize.height -
                (contentOffset.y + layoutMeasurement.height);
              const nearBottom = distanceFromBottom < 120;
              nearBottomRef.current = nearBottom;
              if (showScrollToBottom === nearBottom)
                setShowScrollToBottom(!nearBottom);
            }}
            onLayout={() => {
              if (keyboardVisible) {
                requestAnimationFrame(() =>
                  listRef.current?.scrollToEnd({ animated: false }),
                );
              }
            }}
            scrollEventThrottle={80}
            ListEmptyComponent={
              showWelcome ? (
                <ChatWelcome
                  modelLabel={modelLabel}
                  onSelectPrompt={(p) => setInput(p)}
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
                        (storedHasReasoning
                          ? storedParse?.reasoning
                          : undefined))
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
                        {activeModel?.name ?? t("aiAssistant.model")} ·{" "}
                        {lastMetrics.promptTokens}{" "}
                        {t("aiAssistant.promptTokens")} ·{" "}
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
            onContentSizeChange={() => {
              if (generating && nearBottomRef.current) {
                listRef.current?.scrollToEnd({ animated: false });
              }
            }}
          />
          {showScrollToBottom ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t("aiAssistant.scrollToBottom")}
              onPress={() => listRef.current?.scrollToEnd({ animated: true })}
              style={{
                position: "absolute",
                right: 16,
                bottom: 96,
                minWidth: 44,
                minHeight: 44,
                borderRadius: 22,
                alignItems: "center",
                justifyContent: "center",
                backgroundColor: theme.surfaceVariant,
                borderWidth: 1,
                borderColor: theme.outlineVariant,
              }}
            >
              <ThemedText style={{ color: theme.onSurface }}>↓</ThemedText>
            </Pressable>
          ) : null}
        </View>

        {error ? (
          <View style={{ paddingHorizontal: 16, paddingBottom: 8 }}>
            <ThemedText style={{ color: theme.error, fontSize: 13 }}>
              {error}
            </ThemedText>
          </View>
        ) : null}

        <MessageComposer
          value={input}
          onChangeText={setInput}
          onSend={() => void submit()}
          onStop={() => void stopGeneration()}
          generating={generating}
          canSend={!!activeModel && !!input.trim() && !generating}
          modelLabel={activeModel?.name}
        />
      </KeyboardAvoidingView>

      <CustomModal
        open={menuOpen}
        onClose={() => setMenuOpen(false)}
        title={t("aiAssistant.conversationOptions")}
        centered
        body={
          <View style={{ gap: 8 }}>
            <ModalAction
              label={t("aiAssistant.renameConversation")}
              onPress={() => {
                setMenuOpen(false);
                setRenameValue(currentConversation?.title ?? "");
                setRenameOpen(true);
              }}
              theme={theme}
            />
            <ModalAction
              label={t("aiAssistant.models")}
              onPress={() => {
                setMenuOpen(false);
                router.push("/ai-assistant/models");
              }}
              theme={theme}
            />
            <ModalAction
              label={t("aiAssistant.settings")}
              onPress={() => {
                setMenuOpen(false);
                router.push("/ai-assistant/settings");
              }}
              theme={theme}
            />
            <ModalAction
              label={t("aiAssistant.history")}
              onPress={() => {
                setMenuOpen(false);
                router.push("/ai-assistant/history");
              }}
              theme={theme}
            />
            <ModalAction
              label={t("aiAssistant.deleteConversation")}
              onPress={() => {
                setMenuOpen(false);
                onDeleteConversation();
              }}
              theme={theme}
              destructive
            />
          </View>
        }
      />

      <CustomModal
        open={renameOpen}
        onClose={() => setRenameOpen(false)}
        title={t("aiAssistant.renameConversation")}
        centered
        buttonTitle={t("aiAssistant.save")}
        onConfirm={async () => {
          if (!currentConversation) {
            setRenameOpen(false);
            return;
          }
          await renameConversation(currentConversation, renameValue);
          await refreshConversations();
          setRenameOpen(false);
        }}
        body={
          <TextInput
            value={renameValue}
            onChangeText={setRenameValue}
            placeholder={t("aiAssistant.renameConversation")}
            placeholderTextColor={theme.onSurfaceVariant}
            style={{
              minHeight: 48,
              borderWidth: 1,
              borderColor: theme.outlineVariant,
              borderRadius: 12,
              paddingHorizontal: 12,
              color: theme.onSurface,
              backgroundColor: theme.surface,
            }}
          />
        }
      />

      <CustomModal
        open={modelPickerOpen}
        onClose={() => setModelPickerOpen(false)}
        title={t("aiAssistant.selectModel")}
        centered
        body={
          <View style={{ gap: 8 }}>
            {models.filter(
              (m) => m.status === "installed" || m.status === "ready",
            ).length === 0 ? (
              <ThemedText style={{ color: theme.onSurfaceVariant }}>
                {t("aiAssistant.installModelPrompt")}
              </ThemedText>
            ) : (
              models
                .filter((m) => m.status === "installed" || m.status === "ready")
                .map((model) => (
                  <Pressable
                    key={model.id}
                    accessibilityRole="button"
                    onPress={() => {
                      const activate = async () => {
                        try {
                          await loadModel(model);
                          setModelPickerOpen(false);
                        } catch (cause) {
                          setError(
                            cause instanceof Error
                              ? cause.message
                              : t("aiAssistant.failed"),
                          );
                        }
                      };
                      if (generating) {
                        Alert.alert(
                          t("aiAssistant.switchModel"),
                          t("aiAssistant.stopToSwitch"),
                          [
                            { text: t("general.cancel"), style: "cancel" },
                            {
                              text: t("aiAssistant.switchModel"),
                              onPress: () => {
                                void stopGeneration()
                                  .then(activate)
                                  .catch((cause: unknown) =>
                                    setError(
                                      cause instanceof Error
                                        ? cause.message
                                        : t("aiAssistant.failed"),
                                    ),
                                  );
                              },
                            },
                          ],
                        );
                        return;
                      }
                      void activate();
                    }}
                    style={{
                      minHeight: 52,
                      borderRadius: 14,
                      borderWidth: 1,
                      borderColor:
                        activeModel?.id === model.id
                          ? theme.primary
                          : theme.outlineVariant,
                      backgroundColor:
                        activeModel?.id === model.id
                          ? theme.primaryContainer
                          : theme.surface,
                      paddingHorizontal: 14,
                      justifyContent: "center",
                      gap: 2,
                    }}
                  >
                    <ThemedText
                      bold
                      style={{
                        color:
                          activeModel?.id === model.id
                            ? theme.onPrimaryContainer
                            : theme.onSurface,
                      }}
                    >
                      {model.name}
                    </ThemedText>
                    <ThemedText
                      style={{
                        fontSize: 12,
                        color:
                          activeModel?.id === model.id
                            ? theme.onPrimaryContainer
                            : theme.onSurfaceVariant,
                      }}
                    >
                      {model.quantization} · {formatFileSize(model.fileSize)}
                    </ThemedText>
                  </Pressable>
                ))
            )}
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                setModelPickerOpen(false);
                router.push("/ai-assistant/models");
              }}
              style={{
                minHeight: 44,
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <ThemedText style={{ color: theme.primary }}>
                {t("aiAssistant.manageModels")}
              </ThemedText>
            </Pressable>
          </View>
        }
      />
    </ThemedView>
  );
}

function UserBubble({ text, theme }: { text: string; theme: any }) {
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
  theme: any;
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
  theme: any;
  t: (key: string, opts?: any) => string;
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

function ModalAction({
  label,
  onPress,
  theme,
  destructive,
}: {
  label: string;
  onPress: () => void;
  theme: any;
  destructive?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={{
        minHeight: 48,
        borderRadius: 12,
        paddingHorizontal: 12,
        justifyContent: "center",
        backgroundColor: theme.surface,
        borderWidth: 1,
        borderColor: theme.outlineVariant,
      }}
    >
      <ThemedText
        style={{ color: destructive ? theme.error : theme.onSurface }}
      >
        {label}
      </ThemedText>
    </Pressable>
  );
}
