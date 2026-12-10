import BackBtnWithTitle from "@/components/BackBtnWithTitle";
import { TextType, ThemedText } from "@/components/ThemedText";
import { ThemedView } from "@/components/ThemedView";
import { useTheme } from "@/theme/ThemeContext";
import { useCommonStyles } from "@/utils/useCommonStyles";
import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import TouchableOpacity from "@/components/PressedButton";
import { useFeatureUsage } from "@/features/useFeatureUsage";

type RadioMode = "burmese" | "international";

const RadioModeSelectionPage = () => {
  useFeatureUsage("radio");
  const { t } = useTranslation();
  const { theme } = useTheme();
  const commonStyles = useCommonStyles();

  const openStations = (mode: RadioMode) => {
    router.push(`/radio/stations?mode=${mode}`);
  };

  return (
    <ThemedView style={{ flex: 1 }} useTheme>
      <BackBtnWithTitle title={t("home.radio")} />
      <ThemedView
        style={{
          flex: 1,
          padding: 16,
          justifyContent: "flex-start",
          gap: 18,
        }}
      >
        <ThemedView
          style={{
            flexDirection: "row",
            alignItems: "center",
            gap: 14,
            padding: 18,
            borderRadius: 24,
            backgroundColor: theme.primaryContainer,
            ...commonStyles.lightShadow,
          }}
        >
          <ThemedView
            style={{
              width: 64,
              height: 64,
              alignItems: "center",
              justifyContent: "center",
              borderRadius: 22,
              backgroundColor: theme.background,
            }}
          >
            <Ionicons name="radio" size={34} color={theme.onPrimaryContainer} />
          </ThemedView>
          <ThemedView style={{ flex: 1, gap: 4 }}>
            <ThemedText
              type={TextType.XL}
              bold
              style={{ color: theme.onPrimaryContainer }}
            >
              {t("radio.choose-mode")}
            </ThemedText>
            <ThemedText style={{ color: theme.onPrimaryContainer }}>
              {t("radio.collection-description")}
            </ThemedText>
          </ThemedView>
        </ThemedView>
        <ThemedView style={{ flexDirection: "row", gap: 12 }}>
          <RadioModeCard
            icon="radio-outline"
            title={t("radio.burmese-only")}
            description={t("radio.burmese-description")}
            onPress={() => openStations("burmese")}
            backgroundColor={theme.primaryContainer}
            foregroundColor={theme.onPrimaryContainer}
          />
          <RadioModeCard
            icon="globe-outline"
            title={t("radio.international")}
            description={t("radio.international-description")}
            onPress={() => openStations("international")}
            backgroundColor={theme.secondaryContainer}
            foregroundColor={theme.onSecondaryContainer}
          />
        </ThemedView>
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel={`${t("radio.radio-favorites")}. ${t("radio.favorites-description")}`}
          activeOpacity={0.8}
          onPress={() => router.push("/radio/favourites")}
          style={[
            {
              minHeight: 84,
              flexDirection: "row",
              alignItems: "center",
              gap: 14,
              padding: 14,
              borderRadius: 22,
              borderWidth: 1,
              borderColor: theme.outlineVariant,
              backgroundColor: theme.surface,
            },
            commonStyles.lightShadow,
          ]}
        >
          <ThemedView
            style={{
              width: 52,
              height: 52,
              alignItems: "center",
              justifyContent: "center",
              borderRadius: 18,
              backgroundColor: theme.errorContainer,
            }}
          >
            <Ionicons name="heart" size={24} color={theme.onErrorContainer} />
          </ThemedView>
          <ThemedView style={{ flex: 1, gap: 2 }}>
            <ThemedText type={TextType.L} bold style={{ color: theme.text }}>
              {t("radio.radio-favorites")}
            </ThemedText>
            <ThemedText type={TextType.SM} style={{ color: theme.textTint }}>
              {t("radio.favorites-description")}
            </ThemedText>
          </ThemedView>
          <Ionicons name="chevron-forward" size={20} color={theme.textTint} />
        </TouchableOpacity>
      </ThemedView>
    </ThemedView>
  );
};

const RadioModeCard = ({
  icon,
  title,
  description,
  onPress,
  backgroundColor,
  foregroundColor,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  description: string;
  onPress: () => void;
  backgroundColor: string;
  foregroundColor: string;
}) => {
  const { theme } = useTheme();
  const commonStyles = useCommonStyles();
  const [pressed, setPressed] = useState(false);

  return (
    <TouchableOpacity
      accessibilityRole="button"
      accessibilityLabel={`${title}. ${description}`}
      activeOpacity={0.8}
      onPress={onPress}
      onPressIn={() => setPressed(true)}
      onPressOut={() => setPressed(false)}
      style={[
        {
          flex: 1,
          minWidth: 0,
          minHeight: 184,
          justifyContent: "space-between",
          padding: 14,
          borderRadius: 24,
          borderWidth: 1,
          borderColor: theme.outlineVariant,
          backgroundColor,
        },
        !pressed ? commonStyles.lightShadow : undefined,
      ]}
    >
      <ThemedView
        style={{
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          backgroundColor: "transparent",
        }}
      >
        <ThemedView
          style={{
            width: 48,
            height: 48,
            alignItems: "center",
            justifyContent: "center",
            borderRadius: 17,
            backgroundColor: theme.background,
          }}
        >
          <Ionicons name={icon} size={26} color={foregroundColor} />
        </ThemedView>
        <Ionicons name="chevron-forward" size={20} color={foregroundColor} />
      </ThemedView>
      <ThemedView style={{ gap: 4, backgroundColor: "transparent" }}>
        <ThemedText type={TextType.L} bold style={{ color: foregroundColor }}>
          {title}
        </ThemedText>
        <ThemedText type={TextType.SM} style={{ color: foregroundColor }}>
          {description}
        </ThemedText>
      </ThemedView>
    </TouchableOpacity>
  );
};

export default RadioModeSelectionPage;
