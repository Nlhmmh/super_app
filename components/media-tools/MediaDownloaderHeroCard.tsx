import TouchableOpacity from "@/components/PressedButton";
import { TextType, ThemedText } from "@/components/ThemedText";
import { useTheme } from "@/theme/ThemeContext";
import { Ionicons } from "@expo/vector-icons";
import { memo } from "react";
import { useTranslation } from "react-i18next";
import { View } from "react-native";

/**
 * Primary dashboard action. The whole card is one pressable surface; the
 * "New download" element inside is presentational so nested presses can
 * never navigate twice.
 */
function MediaDownloaderHeroCard({ onPress }: { onPress: () => void }) {
  const { t } = useTranslation();
  const { theme } = useTheme();

  return (
    <TouchableOpacity
      accessibilityRole="button"
      accessibilityLabel={`${t("mediaTools.downloader")}, ${t("mediaTools.newDownload")}`}
      onPress={onPress}
      animatePress
      activeOpacity={1}
      hapticFeedback="light"
      showShadow={false}
      pressedBackgroundColor={theme.miniPlayerBackground}
      style={{
        borderRadius: 20,
        padding: 18,
        backgroundColor: theme.miniPlayerBackground,
        shadowColor: theme.shadow,
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.18,
        shadowRadius: 10,
        elevation: 5,
      }}
    >
      <View
        style={{
          flexDirection: "row",
          alignItems: "flex-start",
          justifyContent: "space-between",
        }}
      >
        <View
          style={{
            width: 44,
            height: 44,
            borderRadius: 14,
            alignItems: "center",
            justifyContent: "center",
            backgroundColor: theme.miniPlayerAccent,
          }}
        >
          <Ionicons
            name="download-outline"
            size={24}
            color={theme.miniPlayerOnAccent}
          />
        </View>
        <Ionicons
          name="open-outline"
          size={20}
          color={theme.miniPlayerSecondaryText}
        />
      </View>
      <ThemedText
        type={TextType.L}
        bold
        style={{ color: theme.miniPlayerForeground, marginTop: 14 }}
      >
        {t("mediaTools.downloader")}
      </ThemedText>
      <ThemedText
        type={TextType.SM}
        style={{ color: theme.miniPlayerSecondaryText, marginTop: 2 }}
      >
        {t("mediaTools.heroDescription")}
      </ThemedText>
      <View
        pointerEvents="none"
        style={{
          alignSelf: "flex-start",
          flexDirection: "row",
          alignItems: "center",
          gap: 6,
          marginTop: 16,
          minHeight: 40,
          paddingHorizontal: 16,
          borderRadius: 14,
          backgroundColor: theme.miniPlayerAccent,
        }}
      >
        <Ionicons name="add" size={18} color={theme.miniPlayerOnAccent} />
        <ThemedText
          type={TextType.SM}
          bold
          style={{ color: theme.miniPlayerOnAccent }}
        >
          {t("mediaTools.newDownload")}
        </ThemedText>
      </View>
    </TouchableOpacity>
  );
}

export default memo(MediaDownloaderHeroCard);
