import TouchableOpacity from "@/components/PressedButton";
import { TextType, ThemedText } from "@/components/ThemedText";
import { useTheme } from "@/theme/ThemeContext";
import type { QualityGroup } from "@/utils/media-tools/formatGroups";
import { Ionicons } from "@expo/vector-icons";
import { memo, useState } from "react";
import { useTranslation } from "react-i18next";
import { View, useWindowDimensions } from "react-native";

const GAP = 8;
const MIN_TILE_WIDTH = 92;

/**
 * Fixed-size tile grid: three columns normally, fewer when the container is
 * narrow or the system font is large. Each tile represents one grouped
 * resolution (or bitrate + codec); the underlying formats stay in the group.
 */
function QualityGrid({
  groups,
  selectedKey,
  onSelect,
  label,
}: {
  groups: readonly QualityGroup[];
  selectedKey: string | null;
  onSelect: (key: string) => void;
  label: string;
}) {
  const { t } = useTranslation();
  const { theme } = useTheme();
  const { fontScale } = useWindowDimensions();
  const [containerWidth, setContainerWidth] = useState(0);

  const maxColumns = fontScale > 1.3 ? 2 : 3;
  let columns = maxColumns;
  while (
    columns > 1 &&
    (containerWidth - GAP * (columns - 1)) / columns < MIN_TILE_WIDTH
  ) {
    columns -= 1;
  }
  const tileWidth =
    containerWidth > 0
      ? Math.floor((containerWidth - GAP * (columns - 1)) / columns)
      : 0;

  return (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel={label}
      onLayout={(event) => setContainerWidth(event.nativeEvent.layout.width)}
      style={{ flexDirection: "row", flexWrap: "wrap", gap: GAP }}
    >
      {tileWidth > 0
        ? groups.map((group) => {
            const selected = group.key === selectedKey;
            const primary = group.primary ?? t("mediaTools.unknownQuality");
            return (
              <TouchableOpacity
                key={group.key}
                accessibilityRole="radio"
                accessibilityLabel={`${primary}${group.secondary ? `, ${group.secondary}` : ""}`}
                accessibilityState={{ selected, checked: selected }}
                onPress={() => onSelect(group.key)}
                animatePress
                hapticFeedback="selection"
                showShadow={false}
                pressedBackgroundColor={theme.primaryContainer}
                style={{
                  width: tileWidth,
                  minHeight: 58,
                  alignItems: "center",
                  justifyContent: "center",
                  paddingVertical: 8,
                  paddingHorizontal: 6,
                  borderRadius: 14,
                  borderWidth: 1.5,
                  borderColor: selected ? theme.primary : "transparent",
                  backgroundColor: selected
                    ? theme.primaryContainer
                    : theme.secondaryContainer,
                }}
              >
                <ThemedText
                  type={TextType.M}
                  bold
                  style={{
                    color: selected
                      ? theme.onPrimaryContainer
                      : theme.onSecondaryContainer,
                    textAlign: "center",
                  }}
                >
                  {primary}
                </ThemedText>
                {group.secondary ? (
                  <ThemedText
                    type={TextType.SM}
                    style={{
                      color: selected
                        ? theme.onPrimaryContainer
                        : theme.textTint,
                      textAlign: "center",
                    }}
                  >
                    {group.secondary}
                  </ThemedText>
                ) : null}
                {selected ? (
                  <View
                    importantForAccessibility="no-hide-descendants"
                    style={{ position: "absolute", top: 4, right: 4 }}
                  >
                    <Ionicons
                      name="checkmark-circle"
                      size={14}
                      color={theme.primary}
                    />
                  </View>
                ) : null}
              </TouchableOpacity>
            );
          })
        : null}
    </View>
  );
}

export default memo(QualityGrid);
