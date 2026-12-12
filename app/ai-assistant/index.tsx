import AssistantMascot from "@/components/ai-assistant/AssistantMascot";
import BackBtnWithTitle from "@/components/BackBtnWithTitle";
import CommonButton from "@/components/CommonButton";
import CustomButton from "@/components/CustomButton";
import CustomScrollView from "@/components/CustomScrollView";
import HeaderActionButton from "@/components/HeaderActionButton";
import PressedButton from "@/components/PressedButton";
import { TextType, ThemedText } from "@/components/ThemedText";
import { ThemedView } from "@/components/ThemedView";
import { useAIAssistant } from "@/contexts/AIAssistantContext";
import { useInteractionPreferences } from "@/contexts/InteractionPreferencesContext";
import { useFeatureUsage } from "@/features/useFeatureUsage";
import { resolveMotionPreferences } from "@/theme/motion";
import { useTheme } from "@/theme/ThemeContext";
import { getAssistantHomeAction } from "@/utils/ai-assistant/home";
import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import {
  ActivityIndicator,
  StyleSheet,
  View,
  useWindowDimensions,
} from "react-native";
import Animated, { FadeInDown } from "react-native-reanimated";
import Svg, { Defs, LinearGradient, Rect, Stop } from "react-native-svg";

const shortcuts = [
  ["models", "cube-outline", "models"],
  ["history", "chatbubbles-outline", "home.history"],
  ["settings", "settings-outline", "home.settings"],
] as const;

export default function AIAssistantHome() {
  useFeatureUsage("ai-assistant");
  const { t } = useTranslation();
  const { theme } = useTheme();
  const { width, fontScale } = useWindowDimensions();
  const { motionPreferences, reducedMotion } = useInteractionPreferences();
  const motion = resolveMotionPreferences(motionPreferences, reducedMotion);
  const { ready, status, activeModel, conversations, models } =
    useAIAssistant();
  const action = useMemo(
    () => getAssistantHomeAction(ready, status, !!activeModel, models),
    [ready, status, activeModel, models],
  );
  const entrance = (delay: number) =>
    motion.entranceAnimations
      ? FadeInDown.duration(motion.transitionDuration).delay(delay)
      : undefined;
  const stacked = width / fontScale < 320;
  const showStatus = activeModel || action === "wait" || status === "error";
  const statusLabel = !ready ? "loading" : status;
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
        <View style={styles.page}>
          <Animated.View
            entering={entrance(0)}
            style={[styles.hero, { backgroundColor: theme.surface }]}
          >
            <View style={StyleSheet.absoluteFill} pointerEvents="none">
              <Svg width="100%" height="100%">
                <Defs>
                  <LinearGradient
                    id="sunrise"
                    x1="0%"
                    y1="0%"
                    x2="35%"
                    y2="100%"
                  >
                    <Stop offset="0" stopColor={theme.primaryContainer} />
                    <Stop
                      offset=".64"
                      stopColor={theme.secondaryContainer}
                      stopOpacity={0.65}
                    />
                    <Stop
                      offset="1"
                      stopColor={theme.secondaryContainer}
                      stopOpacity={0.36}
                    />
                  </LinearGradient>
                </Defs>
                <Rect width="100%" height="100%" fill="url(#sunrise)" />
              </Svg>
            </View>
            <AssistantMascot animate={motion.featureIconAnimations} />
            <ThemedText type={TextType.XL} bold style={styles.center}>
              {t("aiAssistant.home.greeting")}
            </ThemedText>
            <View style={styles.line}>
              <Ionicons
                name="lock-closed-outline"
                size={15}
                color={theme.onSurfaceVariant}
              />
              <ThemedText
                style={[styles.center, { color: theme.onSurfaceVariant }]}
              >
                {t("aiAssistant.home.privacy")}
              </ThemedText>
            </View>
            {showStatus && (
              <View style={[styles.badge, { backgroundColor: theme.surface }]}>
                {action === "wait" ? (
                  <ActivityIndicator size="small" color={theme.primary} />
                ) : (
                  <Ionicons
                    name={
                      status === "error"
                        ? "alert-circle-outline"
                        : "hardware-chip-outline"
                    }
                    size={16}
                    color={status === "error" ? theme.error : theme.tertiary}
                  />
                )}
                <ThemedText
                  accessibilityLiveRegion="polite"
                  type={TextType.SM}
                  style={styles.center}
                >
                  {activeModel ? activeModel.name + " · " : ""}
                  {t(`aiAssistant.home.${statusLabel}`)}
                </ThemedText>
              </View>
            )}
            {(action === "install" || action === "select") && (
              <ThemedText style={styles.center} type={TextType.SM}>
                {t(
                  status === "error"
                    ? "aiAssistant.home.loadFailed"
                    : action === "install"
                      ? "aiAssistant.installModelPrompt"
                      : "aiAssistant.home.selectHint",
                )}
              </ThemedText>
            )}
            <CustomButton
              title={t(`aiAssistant.home.${action}`)}
              variant="primary"
              large
              stretch
              iconName={
                action === "chat"
                  ? "sparkles"
                  : action === "install"
                    ? "download-outline"
                    : "cube-outline"
              }
              disabled={action === "wait"}
              onPress={() =>
                router.push(
                  action === "chat"
                    ? "/ai-assistant/chat/new"
                    : "/ai-assistant/models",
                )
              }
            />
          </Animated.View>
          <View style={{ flexDirection: stacked ? "column" : "row", gap: 10 }}>
            {shortcuts.map(([route, icon, label], index) => (
              <Animated.View
                key={route}
                entering={entrance(55 + index * 45)}
                style={stacked ? undefined : { flex: 1 }}
              >
                <CommonButton
                  text={t(`aiAssistant.${label}`)}
                  iconName={icon}
                  variant={index === 1 ? "tertiary" : "secondary"}
                  bold
                  animatePress
                  animateIcon
                  showShadow={false}
                  style={{
                    minHeight: stacked ? 64 : 88,
                    paddingHorizontal: 4,
                    flexGrow: 1,
                  }}
                  onPress={() => router.push(`/ai-assistant/${route}`)}
                />
              </Animated.View>
            ))}
          </View>
          <View style={{ gap: 8 }}>
            <ThemedText type={TextType.L} bold accessibilityRole="header">
              {t("aiAssistant.recentConversations")}
            </ThemedText>
            {ready && conversations.length === 0 && (
              <View
                style={[styles.empty, { borderColor: theme.outlineVariant }]}
              >
                <Ionicons
                  name="chatbubbles-outline"
                  size={28}
                  color={theme.tertiary}
                />
                <View style={{ flex: 1 }}>
                  <ThemedText bold>{t("aiAssistant.home.empty")}</ThemedText>
                  <ThemedText type={TextType.SM}>
                    {t("aiAssistant.home.emptyHint")}
                  </ThemedText>
                </View>
              </View>
            )}
            {conversations.slice(0, 5).map((conversation) => (
              <PressedButton
                key={conversation.id}
                accessibilityRole="button"
                accessibilityLabel={conversation.title}
                animatePress
                showShadow={false}
                style={[styles.row, { backgroundColor: theme.surfaceVariant }]}
                onPress={() =>
                  router.push({
                    pathname: "/ai-assistant/chat/[id]",
                    params: { id: conversation.id },
                  })
                }
              >
                <Ionicons
                  name="chatbubble-ellipses-outline"
                  size={19}
                  color={theme.onSurfaceVariant}
                />
                <ThemedText
                  numberOfLines={2}
                  style={{ flex: 1, color: theme.onSurfaceVariant }}
                >
                  {conversation.title}
                </ThemedText>
                <Ionicons
                  name="chevron-forward"
                  size={17}
                  color={theme.onSurfaceVariant}
                />
              </PressedButton>
            ))}
          </View>
        </View>
      </CustomScrollView>
    </ThemedView>
  );
}
const styles = StyleSheet.create({
  page: {
    padding: 16,
    gap: 16,
    width: "100%",
    maxWidth: 640,
    alignSelf: "center",
  },
  hero: {
    borderRadius: 28,
    padding: 16,
    gap: 8,
    alignItems: "center",
    overflow: "hidden",
  },
  line: { flexDirection: "row", gap: 6, alignItems: "center" },
  badge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    borderRadius: 18,
    paddingHorizontal: 12,
    paddingVertical: 5,
  },
  center: { textAlign: "center", flexShrink: 1 },
  empty: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    borderRadius: 18,
    borderWidth: 1,
    padding: 16,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    minHeight: 52,
    borderRadius: 16,
    padding: 12,
  },
});
