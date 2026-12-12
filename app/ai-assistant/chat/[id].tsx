import { ChatWelcome } from "@/components/ai-assistant/chat/ChatWelcome";
import IconButton from "@/components/IconButton";
import CustomButton from "@/components/CustomButton";
import { useInteractionPreferences } from "@/contexts/InteractionPreferencesContext";
import { resolveMotionPreferences } from "@/theme/motion";
import { nearChatBottom } from "@/utils/ai-assistant/chatDisplay";
import Animated, {
  FadeInDown,
  LinearTransition,
} from "react-native-reanimated";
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
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Alert,
  FlatList,
  KeyboardAvoidingView,
  Platform,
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
  const { motionPreferences, reducedMotion } = useInteractionPreferences();
  const motion = resolveMotionPreferences(motionPreferences, reducedMotion);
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

  const followLatest = useCallback(() => {
    if (nearBottomRef.current)
      listRef.current?.scrollToEnd({ animated: false });
  }, []);

  const submit = useCallback(async () => {
    const text = input.trim();
    if (!activeModel || !text || generating || status !== "ready") return;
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
      requestAnimationFrame(followLatest);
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
  }, [
    input,
    status,
    activeModel,
    generating,
    currentConversationId,
    setMessages,
    sendMessage,
    refreshMessages,
    refreshConversations,
    followLatest,
    t,
  ]);

  const onCopy = useCallback(async (message: AiStoredMessage) => {
    await Clipboard.setStringAsync(message.content);
    setCopiedId(message.id);
    setTimeout(
      () => setCopiedId((current) => (current === message.id ? null : current)),
      1200,
    );
  }, []);

  const onShare = useCallback(async (message: AiStoredMessage) => {
    if (!message.content.trim()) return;
    await Share.share({ message: message.content });
  }, []);

  const onRegenerate = useCallback(
    async (message: AiStoredMessage) => {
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
    },
    [currentConversationId, generating, regenerateMessage, refreshMessages, t],
  );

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

  const loadingModel = status === "loading" || status === "unloading";
  const modelStatus = generating ? "generating" : status;
  const subtitle =
    activeModel && modelStatus === "ready"
      ? t("aiAssistant.offline") + " · " + activeModel.name
      : !activeModel && status === "idle"
        ? t("aiAssistant.selectModel")
        : [t(`aiAssistant.home.${modelStatus}`), activeModel?.name]
            .filter(Boolean)
            .join(" · ");

  const showWelcome =
    !currentConversationId &&
    displayMessages.length === 0 &&
    !pendingFirstMessage &&
    !streamingForThisChat;

  return (
    <ThemedView style={{ flex: 1, backgroundColor: theme.background }} useTheme>
      <ChatHeader
        empty={showWelcome}
        title={currentConversation?.title || t("aiAssistant.chat")}
        subtitle={subtitle}
        ready={status === "ready" || status === "generating"}
        loading={loadingModel}
        onPressModel={() => setModelPickerOpen(true)}
        onPressNew={() => router.replace("/ai-assistant/chat/new")}
        onPressMenu={() => setMenuOpen(true)}
      />

      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        keyboardVerticalOffset={insets.top}
      >
        {showWelcome ? (
          <ChatWelcome />
        ) : (
          <View style={{ flex: 1 }}>
            <ChatMessageList
              listRef={listRef}
              displayMessages={displayMessages}
              streamingForThisChat={streamingForThisChat}
              streamingState={streamingState}
              settings={settings}
              reasoningByMessageId={reasoningByMessageId}
              lastMetrics={lastMetrics}
              lastMetricsMessageId={lastMetricsMessageId}
              activeModelName={activeModel?.name}
              copiedId={copiedId}
              onCopy={onCopy}
              onShare={onShare}
              onRegenerate={onRegenerate}
              onScroll={(event) => {
                const { contentOffset, contentSize, layoutMeasurement } =
                  event.nativeEvent;
                const nearBottom = nearChatBottom(
                  contentSize.height,
                  contentOffset.y,
                  layoutMeasurement.height,
                );
                nearBottomRef.current = nearBottom;
                setShowScrollToBottom(
                  !nearBottom && displayMessages.length > 0,
                );
              }}
              onLayout={() => {
                if (displayMessages.length) requestAnimationFrame(followLatest);
              }}
              onContentSizeChange={() => {
                if (displayMessages.length) followLatest();
              }}
            />
            {showScrollToBottom && displayMessages.length > 0 && (
              <Animated.View
                entering={
                  motion.entranceAnimations
                    ? FadeInDown.duration(motion.transitionDuration)
                    : undefined
                }
                style={{ position: "absolute", right: 16, bottom: 10 }}
              >
                <IconButton
                  onIcon="arrow-down"
                  offIcon="arrow-down"
                  variant="tertiary"
                  showShadow
                  animatePress
                  accessibilityLabel={t("aiAssistant.scrollToBottom")}
                  onPress={() =>
                    listRef.current?.scrollToEnd({
                      animated: motion.entranceAnimations,
                    })
                  }
                />
              </Animated.View>
            )}
          </View>
        )}

        {error || (!activeModel && status === "error") ? (
          <View style={{ paddingHorizontal: 16, paddingBottom: 8 }}>
            <ThemedText style={{ color: theme.error, fontSize: 13 }}>
              {error || t("aiAssistant.home.loadFailed")}
            </ThemedText>
          </View>
        ) : null}

        <Animated.View
          style={{ alignSelf: "center", width: "100%", maxWidth: 760 }}
          layout={
            motion.entranceAnimations
              ? LinearTransition.duration(motion.transitionDuration)
              : undefined
          }
        >
          <MessageComposer
            value={input}
            onChangeText={setInput}
            onSend={submit}
            onStop={stopGeneration}
            generating={generating}
            canSend={
              status === "ready" &&
              !!activeModel &&
              !!input.trim() &&
              !generating
            }
            followUp={displayMessages.length > 0}
          />
        </Animated.View>
        {showWelcome && <View style={{ flex: 1.04 }} />}
      </KeyboardAvoidingView>

      <CustomModal
        open={menuOpen}
        onClose={() => setMenuOpen(false)}
        title={t("aiAssistant.conversationOptions")}
        centered
        body={
          <View style={{ gap: 8 }}>
            <CustomButton
              stretch
              variant="secondary"
              disabled={!currentConversationId}
              title={t("aiAssistant.renameConversation")}
              onPress={() => {
                setMenuOpen(false);
                setRenameValue(currentConversation?.title ?? "");
                setRenameOpen(true);
              }}
            />
            <CustomButton
              stretch
              variant="secondary"
              title={t("aiAssistant.models")}
              onPress={() => {
                setMenuOpen(false);
                router.push("/ai-assistant/models");
              }}
            />
            <CustomButton
              stretch
              variant="secondary"
              title={t("aiAssistant.settings")}
              onPress={() => {
                setMenuOpen(false);
                router.push("/ai-assistant/settings");
              }}
            />
            <CustomButton
              stretch
              variant="secondary"
              title={t("aiAssistant.history")}
              onPress={() => {
                setMenuOpen(false);
                router.push("/ai-assistant/history");
              }}
            />
            <CustomButton
              stretch
              variant="destructive"
              disabled={!currentConversationId}
              title={t("aiAssistant.deleteConversation")}
              onPress={() => {
                setMenuOpen(false);
                onDeleteConversation();
              }}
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
              setError("");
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
