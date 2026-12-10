import { useTheme } from "@/theme/ThemeContext";
import { useCommonStyles } from "@/utils/useCommonStyles";
import IconButton from "@/components/IconButton";
import { router } from "expo-router";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { TextType, ThemedText } from "./ThemedText";
import { ThemedView } from "./ThemedView";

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
  const commonStyles = useCommonStyles();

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
        justifyContent: "center",
        alignItems: "center",
        minHeight: 64,
        marginHorizontal: 12,
        marginTop: 8,
        marginBottom: 4,
        paddingHorizontal: 14,
        paddingVertical: 10,
        borderRadius: 20,
        borderWidth: 1,
        borderColor: theme.outlineVariant,
        backgroundColor: theme.secondaryContainer,
        ...commonStyles.lightShadow,
      }}
    >
      {showBack && (
        <IconButton
          onIcon="arrow-back"
          offIcon="arrow-back"
          size={22}
          touchTargetSize={44}
          variant="primary"
          accessibilityLabel={t("general.back")}
          onPress={goBack}
          animatePress
          hapticFeedback="light"
          showShadow={false}
          style={{
            position: "absolute",
            left: 12,
            width: 44,
            height: 44,
            zIndex: 1,
          }}
        />
      )}
      {rightElement && (
        <ThemedView
          style={{
            position: "absolute",
            right: 12,
            backgroundColor: "transparent",
            zIndex: 1,
          }}
        >
          {rightElement}
        </ThemedView>
      )}
      <ThemedView
        style={{
          flex: 1,
          justifyContent: showBack ? "center" : "flex-start",
          alignItems: showBack ? "center" : "flex-start",
          paddingHorizontal: showBack || rightElement ? 48 : 0,
        }}
      >
        <ThemedText
          type={TextType.XL}
          bold
          style={{
            color: theme.onSecondaryContainer,
            flexShrink: 1,
          }}
          numberOfLines={1}
          ellipsizeMode="tail"
        >
          {title}
        </ThemedText>
      </ThemedView>
    </ThemedView>
  );
};

export default BackBtnWithTitle;
