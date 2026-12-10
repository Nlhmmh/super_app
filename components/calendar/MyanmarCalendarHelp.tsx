import { TextType, ThemedText } from "@/components/ThemedText";
import { ThemedView } from "@/components/ThemedView";
import IconButton from "@/components/IconButton";
import { useTheme } from "@/theme/ThemeContext";
import { getCalendarPalette } from "@/theme/calendarTheme";
import { Ionicons } from "@expo/vector-icons";
import { useState, type ComponentProps } from "react";
import { useTranslation } from "react-i18next";
import {
  Modal,
  Pressable,
  ScrollView,
  useWindowDimensions,
  View,
} from "react-native";

type IconName = ComponentProps<typeof Ionicons>["name"];

const GUIDE_SECTIONS: {
  title: string;
  content: string;
  icon: IconName;
}[] = [
  {
    title: "calendar.help-basics-title",
    content: "calendar.help-basics",
    icon: "calendar-outline",
  },
  {
    title: "calendar.help-moon-title",
    content: "calendar.help-moon",
    icon: "moon-outline",
  },
  {
    title: "calendar.help-leap-title",
    content: "calendar.help-leap",
    icon: "sync-outline",
  },
  {
    title: "calendar.help-astrology-title",
    content: "calendar.help-astrology",
    icon: "sparkles-outline",
  },
  {
    title: "calendar.help-converter-title",
    content: "calendar.help-converter",
    icon: "swap-horizontal-outline",
  },
  {
    title: "calendar.help-events-title",
    content: "calendar.help-events",
    icon: "notifications-outline",
  },
  {
    title: "calendar.help-colors-title",
    content: "calendar.help-colors",
    icon: "color-palette-outline",
  },
  {
    title: "calendar.help-source-title",
    content: "calendar.help-source",
    icon: "information-circle-outline",
  },
];

export default function MyanmarCalendarHelp() {
  const { t } = useTranslation();
  const { scheme } = useTheme();
  const palette = getCalendarPalette(scheme);
  const { width, height } = useWindowDimensions();
  const [visible, setVisible] = useState(false);
  const close = () => setVisible(false);

  return (
    <>
      <IconButton
        onIcon="help-circle-outline"
        offIcon="help-circle-outline"
        accessibilityLabel={t("calendar.help-open")}
        accessibilityHint={t("calendar.help-open-hint")}
        onPress={() => setVisible(true)}
        variant="subtle"
        size={24}
        touchTargetSize={44}
        color={palette.primaryDeep}
        style={{
          width: 44,
          height: 44,
          alignItems: "center",
          justifyContent: "center",
          borderRadius: 21,
          backgroundColor: palette.gold,
        }}
      />

      <Modal
        visible={visible}
        transparent
        animationType="fade"
        statusBarTranslucent
        onRequestClose={close}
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
            accessibilityLabel={t("calendar.help-close")}
            onPress={close}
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
              backgroundColor: palette.surface,
              borderWidth: 1,
              borderColor: palette.border,
              elevation: 12,
              shadowColor: palette.shadow,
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
                borderBottomColor: palette.border,
              }}
            >
              <ThemedView style={{ flex: 1, backgroundColor: "transparent" }}>
                <ThemedText type={TextType.XL} bold>
                  {t("calendar.help")}
                </ThemedText>
              </ThemedView>
              <IconButton
                onIcon="close"
                offIcon="close"
                accessibilityLabel={t("calendar.help-close")}
                onPress={close}
                variant="subtle"
                size={24}
                touchTargetSize={44}
                color={palette.text}
                style={{
                  width: 44,
                  height: 44,
                  alignItems: "center",
                  justifyContent: "center",
                  borderRadius: 21,
                  backgroundColor: palette.surfaceRaised,
                }}
              />
            </ThemedView>

            <ScrollView
              contentContainerStyle={{ padding: 16, gap: 12 }}
              showsVerticalScrollIndicator
            >
              {GUIDE_SECTIONS.map((section) => (
                <ThemedView
                  key={section.content}
                  style={{
                    padding: 14,
                    gap: 10,
                    borderRadius: 18,
                    backgroundColor: palette.surfaceRaised,
                  }}
                >
                  <ThemedView
                    style={{
                      flexDirection: "row",
                      alignItems: "center",
                      gap: 8,
                      backgroundColor: "transparent",
                    }}
                  >
                    <Ionicons
                      name={section.icon}
                      size={20}
                      color={palette.primary}
                    />
                    <ThemedText type={TextType.M} bold>
                      {t(section.title)}
                    </ThemedText>
                  </ThemedView>
                  <ThemedText
                    type={TextType.SM}
                    style={{ lineHeight: 22, color: palette.muted }}
                  >
                    {t(section.content)}
                  </ThemedText>
                </ThemedView>
              ))}
            </ScrollView>
          </ThemedView>
        </View>
      </Modal>
    </>
  );
}
