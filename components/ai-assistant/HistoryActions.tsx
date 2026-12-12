import CustomButton from "@/components/CustomButton";
import CustomModal from "@/components/CustomModal";
import { ThemedText, TextType } from "@/components/ThemedText";
import { useAIAssistant } from "@/contexts/AIAssistantContext";
import {
  pinConversation,
  renameConversation,
} from "@/services/ai-assistant/conversation/ConversationService";
import { useTheme } from "@/theme/ThemeContext";
import type { AiConversation } from "@/utils/ai-assistant/types";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { ScrollView, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

type Action = "menu" | "rename" | "delete" | "clear";

export default function HistoryActions({
  conversation,
  onClose,
  animate,
}: {
  conversation: AiConversation | null;
  onClose: () => void;
  animate: boolean;
}) {
  const { theme } = useTheme();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const { refreshConversations, deleteConversation, clearHistory } =
    useAIAssistant();
  const [action, setAction] = useState<Action>("menu");
  const [title, setTitle] = useState(conversation?.title ?? "");
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const close = () => {
    if (!busy) onClose();
  };
  const run = async () => {
    if (busy) return;
    setBusy(true);
    setFailed(false);
    try {
      if (action === "clear") await clearHistory();
      else if (conversation) {
        if (action === "delete") await deleteConversation(conversation.id);
        else {
          if (action === "rename")
            await renameConversation(conversation, title.trim());
          else await pinConversation(conversation, !conversation.isPinned);
          await refreshConversations();
        }
      }
      onClose();
    } catch {
      setFailed(true);
      setBusy(false);
    }
  };
  const editing = action === "rename";
  const menu = action === "menu";
  const heading = menu
    ? (conversation?.title ?? t("aiAssistant.history"))
    : t(
        editing
          ? "aiAssistant.renameConversation"
          : action === "delete"
            ? "aiAssistant.deleteConversation"
            : "aiAssistant.clearHistory",
      );
  return (
    <CustomModal
      open
      atBottom={menu}
      centered={!menu}
      onClose={close}
      animationType={animate ? "fade" : "none"}
      body={
        <ScrollView
          keyboardShouldPersistTaps="handled"
          automaticallyAdjustKeyboardInsets
          contentContainerStyle={{
            gap: 12,
            paddingBottom: menu ? insets.bottom : 0,
          }}
        >
          <ThemedText
            type={TextType.L}
            bold
            numberOfLines={2}
            style={{ paddingRight: 48, minHeight: 44 }}
          >
            {heading}
          </ThemedText>
          {menu ? (
            <>
              {conversation && (
                <>
                  <CustomButton
                    stretch
                    variant="secondary"
                    iconName="pin-outline"
                    title={t(
                      conversation.isPinned
                        ? "aiAssistant.unpin"
                        : "aiAssistant.pin",
                    )}
                    loading={busy}
                    onPress={run}
                  />
                  <CustomButton
                    stretch
                    variant="secondary"
                    disabled={busy}
                    iconName="pencil-outline"
                    title={t("aiAssistant.rename")}
                    onPress={() => {
                      setFailed(false);
                      setAction("rename");
                    }}
                  />
                </>
              )}
              <CustomButton
                stretch
                variant="destructive"
                disabled={busy}
                iconName="trash-outline"
                title={t(
                  conversation
                    ? "aiAssistant.delete"
                    : "aiAssistant.clearHistory",
                )}
                onPress={() => {
                  setFailed(false);
                  setAction(conversation ? "delete" : "clear");
                }}
              />
            </>
          ) : (
            <>
              {editing ? (
                <TextInput
                  autoFocus
                  selectTextOnFocus
                  value={title}
                  editable={!busy}
                  onChangeText={setTitle}
                  accessibilityLabel={t("aiAssistant.renameConversation")}
                  returnKeyType="done"
                  onSubmitEditing={() => {
                    if (title.trim()) void run();
                  }}
                  style={{
                    borderWidth: 1,
                    borderRadius: 14,
                    paddingHorizontal: 14,
                    minHeight: 50,
                    borderColor: theme.outline,
                    color: theme.onSurface,
                    backgroundColor: theme.surface,
                  }}
                />
              ) : (
                <>
                  <ThemedText>
                    {t(
                      action === "delete"
                        ? "aiAssistant.deleteConversationConfirm"
                        : "aiAssistant.clearHistoryConfirm",
                    )}
                  </ThemedText>
                  {conversation && (
                    <ThemedText bold numberOfLines={2}>
                      {conversation.title}
                    </ThemedText>
                  )}
                </>
              )}
              <View style={{ flexDirection: "row", gap: 8 }}>
                <CustomButton
                  style={{ flex: 1 }}
                  variant="secondary"
                  disabled={busy}
                  title={t("general.cancel")}
                  onPress={close}
                />
                <CustomButton
                  style={{ flex: 1 }}
                  variant={editing ? "primary" : "destructive"}
                  title={t(editing ? "aiAssistant.save" : "aiAssistant.delete")}
                  loading={busy}
                  disabled={editing && !title.trim()}
                  onPress={run}
                />
              </View>
            </>
          )}
          {failed && (
            <ThemedText
              accessibilityLiveRegion="polite"
              style={{ color: theme.error }}
            >
              {t("aiAssistant.historyList.failure")}
            </ThemedText>
          )}
        </ScrollView>
      }
    />
  );
}
