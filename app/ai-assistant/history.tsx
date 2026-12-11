import BackBtnWithTitle from "@/components/BackBtnWithTitle";
import CustomButton from "@/components/CustomButton";
import CustomScrollView from "@/components/CustomScrollView";
import { TextType, ThemedText } from "@/components/ThemedText";
import { ThemedView } from "@/components/ThemedView";
import { useAIAssistant } from "@/contexts/AIAssistantContext";
import { pinConversation, renameConversation } from "@/services/ai-assistant/conversation/ConversationService";
import { router } from "expo-router";
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Alert, TextInput, View } from "react-native";

export default function AIHistoryScreen() {
  const { t } = useTranslation();
  const {
    conversations,
    refreshConversations,
    deleteConversation,
    clearHistory,
  } = useAIAssistant();
  const [query, setQuery] = useState("");
  const [renameId, setRenameId] = useState<string | null>(null);
  const [renameTitle, setRenameTitle] = useState("");

  const filtered = useMemo(
    () =>
      conversations.filter((conversation) =>
        conversation.title.toLowerCase().includes(query.toLowerCase()),
      ),
    [conversations, query],
  );

  const confirmClear = () => {
    Alert.alert(
      t("aiAssistant.clearHistory"),
      t("aiAssistant.clearHistoryConfirm"),
      [
        { text: t("general.cancel"), style: "cancel" },
        {
          text: t("general.ok"),
          onPress: () => void clearHistory(),
        },
      ],
    );
  };

  return (
    <ThemedView style={{ flex: 1 }} useTheme>
      <BackBtnWithTitle title={t("aiAssistant.history")} />
      <CustomScrollView>
        <View style={{ padding: 16, gap: 12 }}>
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder={t("aiAssistant.searchConversations")}
            style={{
              minHeight: 48,
              borderWidth: 1,
              borderRadius: 14,
              paddingHorizontal: 12,
            }}
          />
          {filtered.map((conversation) => (
            <ThemedView
              key={conversation.id}
              style={{ gap: 8, padding: 14, borderRadius: 16, borderWidth: 1 }}
            >
              <ThemedText bold>{conversation.title}</ThemedText>
              <ThemedText type={TextType.XSM}>
                {new Date(conversation.updatedAt).toLocaleString()}
              </ThemedText>
              {renameId === conversation.id ? (
                <View style={{ gap: 8 }}>
                  <TextInput
                    value={renameTitle}
                    onChangeText={setRenameTitle}
                    style={{
                      minHeight: 48,
                      borderWidth: 1,
                      borderRadius: 12,
                      paddingHorizontal: 12,
                    }}
                  />
                  <CustomButton
                    title={t("aiAssistant.save")}
                    onPress={() =>
                      void renameConversation(conversation, renameTitle)
                        .then(refreshConversations)
                        .then(() => setRenameId(null))
                    }
                    stretch
                  />
                </View>
              ) : null}
              <View style={{ flexDirection: "row", gap: 8 }}>
                <CustomButton
                  title={t("aiAssistant.open")}
                  onPress={() =>
                    router.push({
                      pathname: "/ai-assistant/chat/[id]",
                      params: { id: conversation.id },
                    })
                  }
                  variant="primary"
                  style={{ flex: 1 }}
                />
                <CustomButton
                  title={
                    conversation.isPinned
                      ? t("aiAssistant.unpin")
                      : t("aiAssistant.pin")
                  }
                  onPress={() =>
                    void pinConversation(
                      conversation,
                      !conversation.isPinned,
                    ).then(refreshConversations)
                  }
                  variant="secondary"
                  style={{ flex: 1 }}
                />
              </View>
              <View style={{ flexDirection: "row", gap: 8 }}>
                <CustomButton
                  title={t("aiAssistant.rename")}
                  onPress={() => {
                    setRenameId(conversation.id);
                    setRenameTitle(conversation.title);
                  }}
                  variant="secondary"
                  style={{ flex: 1 }}
                />
                <CustomButton
                  title={t("aiAssistant.delete")}
                  onPress={() => void deleteConversation(conversation.id)}
                  variant="tertiary"
                  style={{ flex: 1 }}
                />
              </View>
            </ThemedView>
          ))}
          {filtered.length === 0 ? (
            <ThemedText>{t("aiAssistant.noConversations")}</ThemedText>
          ) : null}
          {conversations.length > 0 ? (
            <CustomButton
              title={t("aiAssistant.clearHistory")}
              onPress={confirmClear}
              variant="tertiary"
              stretch
            />
          ) : null}
        </View>
      </CustomScrollView>
    </ThemedView>
  );
}
