import TouchableOpacity from "@/components/PressedButton";
import { TextType, ThemedText } from "@/components/ThemedText";
import { useTheme } from "@/theme/ThemeContext";
import { Ionicons } from "@expo/vector-icons";
import { useTranslation } from "react-i18next";
import { View } from "react-native";

/** Compact source row shown once a link has been analyzed successfully. */
export default function AnalyzedSourceSummary({
  isYoutube,
  source,
  onChange,
}: {
  isYoutube: boolean;
  source: string;
  onChange: () => void;
}) {
  const { t } = useTranslation();
  const { theme } = useTheme();

  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: 10,
        padding: 12,
        borderRadius: 16,
        backgroundColor: theme.secondaryContainer,
      }}
    >
      <Ionicons
        name={isYoutube ? "logo-youtube" : "link-outline"}
        size={20}
        color={theme.primary}
      />
      <View style={{ flex: 1, minWidth: 0, gap: 1 }}>
        <ThemedText
          type={TextType.M}
          bold
          oneLineMode
          style={{ color: theme.onSecondaryContainer }}
        >
          {isYoutube ? t("mediaTools.youtubeLink") : t("mediaTools.directLink")}
        </ThemedText>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
          <Ionicons name="checkmark-circle" size={14} color={theme.primary} />
          <ThemedText
            type={TextType.SM}
            oneLineMode
            style={{ color: theme.textTint, flexShrink: 1 }}
          >
            {t("mediaTools.linkAnalyzed")}
            {source ? ` · ${source}` : ""}
          </ThemedText>
        </View>
      </View>
      <TouchableOpacity
        accessibilityRole="button"
        accessibilityLabel={t("mediaTools.changeSource")}
        onPress={onChange}
        animatePress
        hapticFeedback="selection"
        showShadow={false}
        pressedBackgroundColor={theme.primaryContainer}
        style={{
          minHeight: 44,
          justifyContent: "center",
          paddingHorizontal: 10,
          borderRadius: 10,
        }}
      >
        <ThemedText type={TextType.SM} bold style={{ color: theme.primary }}>
          {t("mediaTools.changeSource")}
        </ThemedText>
      </TouchableOpacity>
    </View>
  );
}
