import { useTheme } from "@/theme/ThemeContext";
import IconButton from "@/components/IconButton";
import { router } from "expo-router";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { View } from "react-native";
import { TextType, ThemedText } from "./ThemedText";
import { ThemedView } from "./ThemedView";

/**
 * Flat, compact page header shared by feature screens: back button, a
 * single-line title, and an optional right-side action group. It carries no
 * background, border or shadow so content starts immediately below it.
 */
const BackBtnWithTitle = ({
  title,
  showBack = true,
  rightElement,
}: {
  title: string;
  showBack?: boolean;
  rightElement?: ReactNode;
}) => {
  const { theme } = useTheme();
  const { t } = useTranslation();

  const goBack = () => {
    if (router.canGoBack()) {
      router.back();
      return;
    }
    router.replace("/(tabs)/home");
  };

  return (
    <ThemedView
      style={{
        flexDirection: "row",
        alignItems: "center",
        minHeight: 52,
        gap: 2,
        marginHorizontal: 12,
        marginTop: 8,
        marginBottom: 4,
      }}
    >
      {showBack && (
        <IconButton
          onIcon="arrow-back"
          offIcon="arrow-back"
          size={22}
          touchTargetSize={44}
          accessibilityLabel={t("general.back")}
          onPress={goBack}
          animatePress
          hapticFeedback="light"
          showShadow={false}
          color={theme.onBackground}
          // Optical alignment: the 44dp touch target is wider than the
          // 22dp icon, so shift it left to line the icon up with the
          // screen's content edge.
          style={{ marginLeft: -11 }}
        />
      )}
      <ThemedText
        type={TextType.XL}
        bold
        numberOfLines={1}
        ellipsizeMode="tail"
        style={{
          flex: 1,
          minWidth: 0,
          color: theme.onBackground,
          marginLeft: showBack ? 2 : 0,
        }}
      >
        {title}
      </ThemedText>
      {rightElement ? (
        <View style={{ flexShrink: 0, flexDirection: "row", alignItems: "center" }}>
          {rightElement}
        </View>
      ) : null}
    </ThemedView>
  );
};

export default BackBtnWithTitle;
