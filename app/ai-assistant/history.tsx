import BackBtnWithTitle from "@/components/BackBtnWithTitle";
import HeaderActionButton from "@/components/HeaderActionButton";
import IconButton from "@/components/IconButton";
import PressedButton from "@/components/PressedButton";
import AssistantMascot from "@/components/ai-assistant/AssistantMascot";
import HistoryActions from "@/components/ai-assistant/HistoryActions";
import { TextType, ThemedText } from "@/components/ThemedText";
import { ThemedView } from "@/components/ThemedView";
import { useAIAssistant } from "@/contexts/AIAssistantContext";
import { useInteractionPreferences } from "@/contexts/InteractionPreferencesContext";
import { useHistorySections } from "@/hooks/ai-assistant/useHistorySections";
import { resolveMotionPreferences } from "@/theme/motion";
import { useTheme } from "@/theme/ThemeContext";
import type { AiConversation } from "@/utils/ai-assistant/types";
import type { HistorySection } from "@/utils/ai-assistant/history";
import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  ActivityIndicator,
  SectionList,
  StyleSheet,
  TextInput,
  View,
} from "react-native";
import Animated, { FadeInDown, ZoomIn } from "react-native-reanimated";

export default function AIHistoryScreen() {
  const { t, i18n } = useTranslation();
  const { theme } = useTheme();
  const { motionPreferences, reducedMotion } = useInteractionPreferences();
  const motion = resolveMotionPreferences(motionPreferences, reducedMotion);
  const { conversations } = useAIAssistant();
  const [query, setQuery] = useState("");
  const [menu, setMenu] = useState<AiConversation | null | undefined>();
  const { sections, loading } = useHistorySections(conversations, query);
  const hasHistory = conversations.length > 0;
  useEffect(() => {
    if (!hasHistory) setQuery("");
  }, [hasHistory]);
  const format = useMemo(() => {
    const time = { hour: "numeric", minute: "2-digit" } as const;
    return {
      time: new Intl.DateTimeFormat(i18n.language, time),
      full: new Intl.DateTimeFormat(i18n.language, {
        ...time,
        day: "numeric",
        month: "short",
        year: "numeric",
      }),
    };
  }, [i18n.language]);
  return (
    <ThemedView useTheme style={{ flex: 1 }}>
      <BackBtnWithTitle
        title={t("aiAssistant.history")}
        rightElement={
          hasHistory && (
            <HeaderActionButton
              icon="ellipsis-horizontal"
              accessibilityLabel={t("aiAssistant.historyList.options")}
              onPress={() => setMenu(null)}
            />
          )
        }
      />
      <Animated.View
        entering={
          motion.entranceAnimations
            ? FadeInDown.duration(motion.transitionDuration)
            : undefined
        }
        style={styles.page}
      >
        {hasHistory && (
          <View
            style={[styles.search, { backgroundColor: theme.surfaceVariant }]}
          >
            <Ionicons
              name="search-outline"
              size={21}
              color={theme.onSurfaceVariant}
            />
            <TextInput
              value={query}
              onChangeText={setQuery}
              placeholder={t("aiAssistant.searchConversations")}
              accessibilityLabel={t("aiAssistant.searchConversations")}
              placeholderTextColor={theme.onSurfaceVariant}
              returnKeyType="search"
              autoCorrect={false}
              style={{
                flex: 1,
                minHeight: 50,
                color: theme.onSurfaceVariant,
                fontSize: 15,
              }}
            />
            {!!query && (
              <IconButton
                onIcon="close"
                offIcon="close"
                size={18}
                variant="secondary"
                accessibilityLabel={t("aiAssistant.historyList.reset")}
                onPress={() => setQuery("")}
                animatePress
              />
            )}
          </View>
        )}
        <SectionList<AiConversation, HistorySection>
          sections={sections}
          keyExtractor={(item) => item.id}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          stickySectionHeadersEnabled={false}
          contentContainerStyle={{ flexGrow: 1, paddingBottom: 32 }}
          showsVerticalScrollIndicator={false}
          ListHeaderComponent={
            loading ? (
              <ActivityIndicator
                style={{ marginTop: 16 }}
                color={theme.primary}
              />
            ) : undefined
          }
          ListEmptyComponent={
            loading ? undefined : (
              <View
                style={[
                  styles.empty,
                  { backgroundColor: theme.secondaryContainer },
                ]}
              >
                {hasHistory ? (
                  <Ionicons
                    name="search-outline"
                    size={46}
                    color={theme.onSecondaryContainer}
                  />
                ) : (
                  <AssistantMascot animate={motion.featureIconAnimations} />
                )}
                <ThemedText
                  type={TextType.XL}
                  bold
                  style={[styles.center, { color: theme.onSecondaryContainer }]}
                >
                  {t(
                    hasHistory
                      ? "aiAssistant.historyList.noResults"
                      : "aiAssistant.home.empty",
                  )}
                </ThemedText>
                <ThemedText
                  style={[styles.center, { color: theme.onSecondaryContainer }]}
                >
                  {t(
                    hasHistory
                      ? "aiAssistant.historyList.tryAgain"
                      : "aiAssistant.home.emptyHint",
                  )}
                </ThemedText>
              </View>
            )
          }
          renderSectionHeader={({ section }) => (
            <View style={styles.heading}>
              <ThemedText accessibilityRole="header" bold type={TextType.L}>
                {t(`aiAssistant.historyList.${section.key}`)}
              </ThemedText>
              <ThemedText
                type={TextType.SM}
                style={{ color: theme.onSurfaceVariant }}
              >
                {section.data.length}
              </ThemedText>
            </View>
          )}
          renderItem={({ item, section }) => {
            const pinned = item.isPinned;
            const timestamp = (
              section.key === "today" || section.key === "yesterday"
                ? format.time
                : format.full
            ).format(item.updatedAt);
            const backgroundColor = pinned
              ? theme.secondaryContainer
              : theme.surfaceVariant;
            const color = pinned
              ? theme.onSecondaryContainer
              : theme.onSurfaceVariant;
            return (
              <View style={[styles.row, { backgroundColor }]}>
                <PressedButton
                  accessibilityRole="button"
                  accessibilityLabel={item.title + ", " + timestamp}
                  animatePress
                  showShadow={false}
                  style={[styles.open, { backgroundColor }]}
                  onPress={() =>
                    router.push({
                      pathname: "/ai-assistant/chat/[id]",
                      params: { id: item.id },
                    })
                  }
                >
                  <Animated.View
                    key={String(pinned)}
                    entering={
                      pinned && motion.featureIconAnimations
                        ? ZoomIn.duration(motion.transitionDuration)
                        : undefined
                    }
                    style={[
                      styles.icon,
                      {
                        backgroundColor: pinned
                          ? theme.primaryContainer
                          : theme.tertiaryContainer,
                      },
                    ]}
                  >
                    <Ionicons
                      name={pinned ? "pin" : "chatbubble-ellipses-outline"}
                      size={20}
                      color={
                        pinned
                          ? theme.onPrimaryContainer
                          : theme.onTertiaryContainer
                      }
                    />
                  </Animated.View>
                  <View style={{ flex: 1 }}>
                    <ThemedText bold numberOfLines={2} style={{ color }}>
                      {item.title}
                    </ThemedText>
                    <ThemedText type={TextType.SM} style={{ color }}>
                      {timestamp}
                    </ThemedText>
                  </View>
                </PressedButton>
                <IconButton
                  onIcon="ellipsis-horizontal"
                  offIcon="ellipsis-horizontal"
                  size={21}
                  variant={pinned ? "primary" : "secondary"}
                  accessibilityLabel={
                    t("aiAssistant.conversationOptions") + ", " + item.title
                  }
                  animatePress
                  onPress={() => setMenu(item)}
                />
              </View>
            );
          }}
        />
      </Animated.View>
      {menu !== undefined && (
        <HistoryActions
          conversation={menu}
          animate={motion.entranceAnimations}
          onClose={() => setMenu(undefined)}
        />
      )}
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  page: {
    flex: 1,
    width: "100%",
    maxWidth: 680,
    alignSelf: "center",
    paddingHorizontal: 16,
    paddingTop: 14,
  },
  search: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    borderRadius: 18,
    paddingLeft: 16,
    paddingRight: 4,
  },
  heading: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginTop: 18,
    marginBottom: 8,
    paddingHorizontal: 4,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    borderRadius: 20,
    paddingRight: 10,
    marginBottom: 8,
  },
  open: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    padding: 12,
    gap: 12,
    borderRadius: 20,
    minHeight: 70,
  },
  icon: {
    width: 40,
    height: 40,
    borderRadius: 15,
    alignItems: "center",
    justifyContent: "center",
  },
  center: { textAlign: "center" },
  empty: {
    marginTop: 14,
    alignItems: "center",
    paddingVertical: 26,
    paddingHorizontal: 12,
    borderRadius: 28,
    gap: 8,
  },
});
