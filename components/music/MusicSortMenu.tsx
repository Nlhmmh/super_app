import TouchableOpacity from "@/components/PressedButton";
import { TextType, ThemedText } from "@/components/ThemedText";
import { motion } from "@/theme/motion";
import { useTheme } from "@/theme/ThemeContext";
import type { labelValuePair } from "@/utils/models";
import { Ionicons } from "@expo/vector-icons";
import type { ComponentRef, RefObject } from "react";
import { useTranslation } from "react-i18next";
import { View } from "react-native";
import Animated, { FadeIn } from "react-native-reanimated";
import AnchoredPopover from "./AnchoredPopover";

const SORT_ICONS: Record<string, keyof typeof Ionicons.glyphMap> = {
  newest: "calendar-outline",
  oldest: "calendar-clear-outline",
  "name-asc": "arrow-down-outline",
  "name-desc": "arrow-up-outline",
  artist: "person-outline",
  duration: "time-outline",
  "size-desc": "arrow-down-circle-outline",
  "size-asc": "arrow-up-circle-outline",
};

/** Single-column sort menu anchored under the sorting label. */
export default function MusicSortMenu({
  open,
  onClose,
  anchorRef,
  options,
  selectedValue,
  onSelect,
}: {
  open: boolean;
  onClose: () => void;
  anchorRef: RefObject<ComponentRef<typeof View> | null>;
  options: labelValuePair[];
  selectedValue: string;
  onSelect: (value: string) => void;
}) {
  const { t } = useTranslation();
  const { theme } = useTheme();

  return (
    <AnchoredPopover
      open={open}
      onClose={onClose}
      anchorRef={anchorRef}
      estimatedContentHeight={40 + options.length * 44 + 12}
    >
      <ThemedText
        type={TextType.XSM}
        style={{
          color: theme.textTint,
          paddingHorizontal: 14,
          paddingTop: 12,
          paddingBottom: 2,
          textTransform: "uppercase",
          letterSpacing: 0.6,
        }}
      >
        {t("music.sort-by")}
      </ThemedText>
      <View
        style={{
          paddingHorizontal: 6,
          paddingTop: 4,
          paddingBottom: 6,
        }}
      >
        {options.map((option) => {
          const selected = option.value === selectedValue;
          return (
            <TouchableOpacity
              key={option.value}
              accessibilityRole="radio"
              accessibilityLabel={option.label}
              accessibilityState={{ selected, checked: selected }}
              onPress={() => onSelect(option.value)}
              animatePress
              hapticFeedback="selection"
              showShadow={false}
              pressedBackgroundColor={theme.primaryContainer}
              style={{
                minHeight: 44,
                flexDirection: "row",
                alignItems: "center",
                gap: 12,
                paddingHorizontal: 10,
                borderRadius: 10,
                backgroundColor: selected
                  ? theme.primaryContainer
                  : "transparent",
              }}
            >
              <Ionicons
                name={SORT_ICONS[option.value] ?? "swap-vertical-outline"}
                size={18}
                color={selected ? theme.primary : theme.textTint}
              />
              <ThemedText
                type={TextType.SM}
                oneLineMode
                style={{
                  flex: 1,
                  minWidth: 0,
                  color: selected ? theme.onPrimaryContainer : theme.onSurface,
                }}
              >
                {option.label}
              </ThemedText>
              {selected && (
                <Animated.View entering={FadeIn.duration(motion.duration.fast)}>
                  <Ionicons name="checkmark" size={18} color={theme.primary} />
                </Animated.View>
              )}
            </TouchableOpacity>
          );
        })}
      </View>
    </AnchoredPopover>
  );
}
