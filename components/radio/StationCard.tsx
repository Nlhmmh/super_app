import { TextType, ThemedText } from "@/components/ThemedText";
import { ThemedView } from "@/components/ThemedView";
import { useTheme } from "@/theme/ThemeContext";
import { station } from "@/utils/models";
import { useCommonStyles } from "@/utils/useCommonStyles";
import { formatDisplayNumber } from "@/utils/utils";
import { Ionicons } from "@expo/vector-icons";
import { Image } from "expo-image";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import TouchableOpacity from "@/components/PressedButton";

const StationCard = ({
  station,
  disabled,
  onPress,
  layout = "list",
}: {
  station: station;
  disabled?: boolean;
  onPress: () => void;
  layout?: "grid" | "list";
}) => {
  const { t } = useTranslation();
  const { theme } = useTheme();
  const commonStyles = useCommonStyles();
  const [pressed, setPressed] = useState(false);
  const [failedFavicon, setFailedFavicon] = useState<string | null>(null);
  const imageStyle =
    layout === "grid"
      ? { width: "100%" as const, height: 124, borderRadius: 16 }
      : { width: 68, height: 68, borderRadius: 16 };
  const hasStationImage =
    Boolean(station.favicon) && failedFavicon !== station.favicon;
  const stationLocation = [station.country, station.language]
    .filter(Boolean)
    .join(" | ");

  return (
    <TouchableOpacity
      accessibilityRole="button"
      accessibilityLabel={station.name}
      accessibilityState={{ disabled: Boolean(disabled) }}
      style={[
        {
          width: layout === "grid" ? "48%" : "100%",
          minHeight: 44,
          borderWidth: 1,
          borderRadius: 22,
          borderColor: theme.outlineVariant,
          backgroundColor: theme.surface,
          padding: 10,
          flexDirection: layout === "grid" ? "column" : "row",
          gap: 10,
          alignItems: layout === "grid" ? "stretch" : "center",
        },
        !pressed ? commonStyles.lightShadow : undefined,
        disabled ? { opacity: 0.5 } : undefined,
      ]}
      disabled={disabled}
      onPress={onPress}
      onPressIn={() => setPressed(true)}
      onPressOut={() => setPressed(false)}
      activeOpacity={0.8}
    >
      <Image
        source={
          hasStationImage ? { uri: station.favicon } : station.fallbackImage
        }
        style={imageStyle}
        contentFit="cover"
        cachePolicy={hasStationImage ? "memory-disk" : "memory"}
        recyclingKey={hasStationImage ? station.favicon : "radio-fallback"}
        priority="high"
        onError={() => setFailedFavicon(station.favicon)}
      />
      <ThemedView
        style={{
          flex: 1,
          minWidth: 0,
          gap: 4,
          width: layout === "grid" ? "100%" : undefined,
        }}
      >
        <ThemedText type={TextType.M} bold oneLineMode>
          {station.name}
        </ThemedText>
        {stationLocation ? (
          <ThemedView
            style={{
              flexDirection: "row",
              alignItems: "center",
              gap: 4,
              backgroundColor: "transparent",
            }}
          >
            <Ionicons
              name="location-outline"
              size={14}
              color={theme.textTint}
            />
            <ThemedText type={TextType.SM} oneLineMode style={{ flex: 1 }}>
              {stationLocation}
            </ThemedText>
          </ThemedView>
        ) : null}
        <ThemedView
          style={{
            alignSelf: "flex-start",
            flexDirection: "row",
            alignItems: "center",
            gap: 5,
            marginTop: 2,
            paddingHorizontal: 8,
            paddingVertical: 3,
            borderRadius: 12,
            backgroundColor: theme.tertiaryContainer,
          }}
        >
          <Ionicons
            name="thumbs-up-outline"
            size={13}
            color={theme.onTertiaryContainer}
          />
          <ThemedText
            type={TextType.XSM}
            bold
            style={{ color: theme.onTertiaryContainer }}
          >
            {formatDisplayNumber(station.votes)} {t("radio.votes")}
          </ThemedText>
        </ThemedView>
      </ThemedView>
    </TouchableOpacity>
  );
};

export default StationCard;
