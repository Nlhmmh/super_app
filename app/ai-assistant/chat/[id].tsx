import { ChatMessageList } from "@/components/ai-assistant/chat/ChatMessageList";
import { ChatModelPicker } from "@/components/ai-assistant/chat/ChatModelPicker";
import { useChatMessages } from "@/hooks/ai-assistant/useChatMessages";
import { ChatHeader } from "@/components/ai-assistant/chat/ChatHeader";
import { MessageComposer } from "@/components/ai-assistant/chat/MessageComposer";
import CustomModal from "@/components/CustomModal";
import { ThemedText } from "@/components/ThemedText";
import { ThemedView } from "@/components/ThemedView";
import { useAIAssistant } from "@/contexts/AIAssistantContext";
import {
  removeConversation,
  renameConversation,
  startConversation,
} from "@/services/ai-assistant/conversation/ConversationService";
import { useTheme } from "@/theme/ThemeContext";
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
          <ChatMessageList
            listRef={listRef}
            displayMessages={displayMessages}
            generating={generating}
            streamingForThisChat={streamingForThisChat}
            streamingState={streamingState}
            settings={settings}
            reasoningByMessageId={reasoningByMessageId}
            lastMetrics={lastMetrics}
            lastMetricsMessageId={lastMetricsMessageId}
            activeModelName={activeModel?.name}
            copiedId={copiedId}
            showWelcome={showWelcome}
            modelLabel={modelLabel}
            onCopy={onCopy}
            onShare={onShare}
            onRegenerate={onRegenerate}
            onSelectPrompt={setInput}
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

      <ChatModelPicker
        open={modelPickerOpen}
        models={models}
        activeModelId={activeModel?.id}
        onClose={() => setModelPickerOpen(false)}
        onManage={() => {
          setModelPickerOpen(false);
          router.push("/ai-assistant/models");
        }}
        onChoose={(model) => {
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
      />
    </ThemedView>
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
