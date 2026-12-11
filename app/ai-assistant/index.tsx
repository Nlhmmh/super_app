import BackBtnWithTitle from "@/components/BackBtnWithTitle";
import CommonButton from "@/components/CommonButton";
import CustomButton from "@/components/CustomButton";
import CustomScrollView from "@/components/CustomScrollView";
import HeaderActionButton from "@/components/HeaderActionButton";
import { TextType, ThemedText } from "@/components/ThemedText";
import { ThemedView } from "@/components/ThemedView";
import { useAIAssistant } from "@/contexts/AIAssistantContext";
import { useFeatureUsage } from "@/features/useFeatureUsage";
import { router } from "expo-router";
import { useTranslation } from "react-i18next";
import { View } from "react-native";

export default function AIAssistantHome() {
  useFeatureUsage("ai-assistant");
  const { t } = useTranslation();
  const {
    ready,
    status,
    activeModel,
    conversations,
    models,
  } = useAIAssistant();

  const startChat = () => {
    router.push("/ai-assistant/chat/new");
  };

  return (
    <ThemedView style={{ flex: 1 }} useTheme>
      <BackBtnWithTitle
        title={t("aiAssistant.title")}
        rightElement={
          <HeaderActionButton
            icon="help-circle-outline"
            accessibilityLabel={t("aiAssistant.help")}
            onPress={() => router.push("/ai-assistant/help")}
          />
        }
      />
      <CustomScrollView>
        <View style={{ padding: 16, gap: 14 }}>
          <ThemedView
            style={{
              gap: 10,
              padding: 16,
              borderRadius: 20,
              borderWidth: 1,
            }}
          >
            <ThemedText type={TextType.XL} bold>
              {t("aiAssistant.welcome")}
            </ThemedText>
            <ThemedText>{t("aiAssistant.description")}</ThemedText>
            <ThemedText type={TextType.SM}>
              {activeModel
                ? `${t("aiAssistant.activeModel")}: ${activeModel.name}`
                : t("aiAssistant.noActiveModel")}
            </ThemedText>
            <ThemedText type={TextType.XSM}>
              {t("aiAssistant.runtimeStatus")}: {status}
            </ThemedText>
          </ThemedView>

          <CustomButton
            title={t("aiAssistant.newConversation")}
            onPress={startChat}
            disabled={!ready || !activeModel}
            stretch
          />

          <View style={{ flexDirection: "row", gap: 10 }}>
            <CommonButton
              iconName="cube-outline"
              text={t("aiAssistant.models")}
              onPress={() => router.push("/ai-assistant/models")}
              variant="secondary"
              style={{ flex: 1, minHeight: 96 }}
            />
            <CommonButton
              iconName="chatbubbles-outline"
              text={t("aiAssistant.history")}
              onPress={() => router.push("/ai-assistant/history")}
              variant="secondary"
              style={{ flex: 1, minHeight: 96 }}
            />
          </View>

          <CommonButton
            iconName="settings-outline"
            text={t("aiAssistant.settings")}
            onPress={() => router.push("/ai-assistant/settings")}
            variant="secondary"
            style={{ minHeight: 96 }}
          />

          {conversations.length > 0 ? (
            <ThemedView style={{ gap: 8 }}>
              <ThemedText type={TextType.L} bold>
                {t("aiAssistant.recentConversations")}
              </ThemedText>
              {conversations.slice(0, 5).map((conversation) => (
                <CustomButton
                  key={conversation.id}
                  title={conversation.title}
                  onPress={() =>
                    router.push({
                      pathname: "/ai-assistant/chat/[id]",
                      params: { id: conversation.id },
                    })
                  }
                  variant="secondary"
                  stretch
                />
              ))}
            </ThemedView>
          ) : null}

          {models.length === 0 ? (
            <ThemedText type={TextType.SM}>
              {t("aiAssistant.installModelPrompt")}
            </ThemedText>
          ) : null}
        </View>
      </CustomScrollView>
    </ThemedView>
  );
}
