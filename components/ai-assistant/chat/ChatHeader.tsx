import IconButton from "@/components/IconButton";
import PressedButton from "@/components/PressedButton";
import { ThemedText, TextType } from "@/components/ThemedText";
import { useTheme } from "@/theme/ThemeContext";
import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { useTranslation } from "react-i18next";
import { ActivityIndicator, View } from "react-native";

type Props = {
  empty: boolean;
  title: string;
  subtitle: string;
  ready: boolean;
  loading: boolean;
  onPressModel: () => void;
  onPressNew: () => void;
  onPressMenu: () => void;
};
export function ChatHeader({
  empty,
  title,
  subtitle,
  ready,
  loading,
  onPressModel,
  onPressNew,
  onPressMenu,
}: Props) {
  const { theme, scheme } = useTheme();
  const { t } = useTranslation();
  return (
    <View
      style={{
        marginHorizontal: 10,
        marginVertical: 8,
        borderRadius: 22,
        backgroundColor: theme.background,
        padding: 6,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        gap: 8,
      }}
    >
      <IconButton
        onIcon="arrow-back"
        offIcon="arrow-back"
        variant="secondary"
        size={21}
        animatePress
        accessibilityLabel={t("general.back")}
        onPress={() =>
          router.canGoBack() ? router.back() : router.replace("/ai-assistant")
        }
      />
      <PressedButton
        accessibilityRole="button"
        accessibilityLabel={[title, subtitle, t("aiAssistant.models")].join(
          ", ",
        )}
        animatePress
        showShadow={false}
        disabled={loading}
        accessibilityState={{ busy: loading, disabled: loading }}
        onPress={onPressModel}
        style={{
          flex: empty ? undefined : 1,
          flexShrink: 1,
          minWidth: 0,
          minHeight: empty ? 44 : 48,
          justifyContent: "center",
          paddingHorizontal: 12,
          borderRadius: empty ? 24 : 16,
          backgroundColor:
            empty && scheme === "light"
              ? theme.onPrimary
              : theme.surfaceVariant,
          borderWidth: empty ? 1 : 0,
          borderColor: theme.outlineVariant,
        }}
      >
        {!empty && (
          <ThemedText
            type={TextType.L}
            numberOfLines={1}
            style={{ lineHeight: 26, color: theme.onSurfaceVariant }}
          >
            {title}
          </ThemedText>
        )}
        <View style={{ flexDirection: "row", alignItems: "center", gap: 5 }}>
          {loading ? (
            <ActivityIndicator size="small" color={theme.primary} />
          ) : (
            <View
              style={{
                height: 7,
                width: 7,
                borderRadius: 4,
                backgroundColor: ready ? theme.tertiary : theme.outline,
              }}
            />
          )}
          <ThemedText
            type={empty ? TextType.M : TextType.SM}
            accessibilityLiveRegion="polite"
            bold={empty}
            numberOfLines={1}
            style={{ flexShrink: 1, color: theme.onSurfaceVariant }}
          >
            {subtitle}
          </ThemedText>
          {!loading && (
            <Ionicons
              name="chevron-down"
              size={13}
              color={theme.onSurfaceVariant}
            />
          )}
        </View>
      </PressedButton>
      {!empty && (
        <IconButton
          onIcon="add"
          offIcon="add"
          variant="secondary"
          animatePress
          accessibilityLabel={t("aiAssistant.newConversation")}
          onPress={onPressNew}
        />
      )}
      <IconButton
        onIcon="ellipsis-horizontal"
        offIcon="ellipsis-horizontal"
        variant="secondary"
        size={21}
        animatePress
        accessibilityLabel={t("aiAssistant.conversationOptions")}
        onPress={onPressMenu}
      />
    </View>
  );
}
