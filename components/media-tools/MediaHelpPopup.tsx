import IconButton from "@/components/IconButton";
import { TextType, ThemedText } from "@/components/ThemedText";
import { ThemedView } from "@/components/ThemedView";
import { useTheme } from "@/theme/ThemeContext";
import { Ionicons } from "@expo/vector-icons";
import { useTranslation } from "react-i18next";
import {
  Modal,
  Pressable,
  ScrollView,
  View,
  useWindowDimensions,
} from "react-native";

export function MediaHelpPopup({
  visible,
  onClose,
}: {
  visible: boolean;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const { theme } = useTheme();
  const { height, width } = useWindowDimensions();
  const sections = [
    { key: "howToHelp", icon: "flash-outline" },
    { key: "directLinks", icon: "link-outline" },
    { key: "youtubeHelp", icon: "logo-youtube" },
    { key: "formatHelp", icon: "videocam-outline" },
    { key: "storageHelp", icon: "folder-outline" },
    { key: "playerHelp", icon: "play-circle-outline" },
    { key: "privacyHelp", icon: "shield-checkmark-outline" },
  ] as const;
  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={onClose}
    >
      <View
        style={{
          flex: 1,
          alignItems: "center",
          justifyContent: "center",
          paddingHorizontal: 16,
          paddingVertical: 24,
        }}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t("mediaTools.helpClose")}
          onPress={onClose}
          style={{
            position: "absolute",
            top: 0,
            right: 0,
            bottom: 0,
            left: 0,
            backgroundColor: "rgba(0,0,0,0.56)",
          }}
        />
        <ThemedView
          accessibilityViewIsModal
          style={{
            width: Math.min(width - 32, 560),
            maxHeight: height * 0.9,
            overflow: "hidden",
            borderRadius: 24,
            backgroundColor: theme.surface,
            borderWidth: 1,
            borderColor: theme.outlineVariant,
            elevation: 12,
            shadowColor: theme.shadow,
            shadowOpacity: 0.28,
            shadowRadius: 16,
            shadowOffset: { width: 0, height: 8 },
          }}
        >
          <ThemedView
            style={{
              minHeight: 64,
              flexDirection: "row",
              alignItems: "center",
              gap: 12,
              paddingLeft: 18,
              paddingRight: 12,
              borderBottomWidth: 1,
              borderBottomColor: theme.outlineVariant,
            }}
          >
            <ThemedText
              type={TextType.XL}
              bold
              numberOfLines={2}
              style={{ flex: 1 }}
            >
              {t("mediaTools.help")}
            </ThemedText>
            <IconButton
              onIcon="close"
              offIcon="close"
              accessibilityLabel={t("mediaTools.helpClose")}
              onPress={onClose}
            />
          </ThemedView>
          <ScrollView contentContainerStyle={{ padding: 16, gap: 12 }}>
            <ThemedText type={TextType.SM}>
              {t("mediaTools.helpIntro")}
            </ThemedText>
            {sections.map(({ key, icon }) => (
              <ThemedView
                key={key}
                style={{
                  gap: 10,
                  padding: 16,
                  borderRadius: 18,
                  backgroundColor: theme.surfaceVariant,
                }}
              >
                <ThemedView
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    gap: 10,
                    backgroundColor: "transparent",
                  }}
                >
                  <Ionicons
                    name={icon}
                    size={22}
                    color={theme.onSurfaceVariant}
                  />
                  <ThemedText type={TextType.L} bold style={{ flex: 1 }}>
                    {t(`mediaTools.helpSections.${key}.title`)}
                  </ThemedText>
                </ThemedView>
                <ThemedText type={TextType.SM}>
                  {t(`mediaTools.helpSections.${key}.body`)}
                </ThemedText>
              </ThemedView>
            ))}
          </ScrollView>
        </ThemedView>
      </View>
    </Modal>
  );
}
