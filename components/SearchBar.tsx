import { useTheme } from "@/theme/ThemeContext";
import IconButton from "@/components/IconButton";
import { Ionicons } from "@expo/vector-icons";
import { useState } from "react";
import { Platform, TextInput } from "react-native";
import { useTranslation } from "react-i18next";
import Animated, {
  FadeIn,
  FadeOut,
  interpolateColor,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { useInteractionPreferences } from "@/contexts/InteractionPreferencesContext";
import { motion, resolveMusicMotionPreferences } from "@/theme/motion";

export default function SearchBar({
  placeholder,
  searchText,
  setSearchText,
  onPressCountryOptions,
  onPressLanguageOptions,
  onPressFavourites,
  clearAccessibilityLabel,
  variant = "default",
  autoFocus = false,
}: {
  placeholder: string;
  searchText: string;
  setSearchText: React.Dispatch<React.SetStateAction<string>>;
  onPressCountryOptions?: () => void;
  onPressLanguageOptions?: () => void;
  onPressFavourites?: () => void;
  clearAccessibilityLabel?: string;
  /** "filled" uses semantic surface tokens and animates focus (Music). */
  variant?: "default" | "filled";
  autoFocus?: boolean;
}) {
  const { theme } = useTheme();
  const { t } = useTranslation();
  const { motionPreferences, reducedMotion } = useInteractionPreferences();
  const motionSettings = resolveMusicMotionPreferences(
    motionPreferences,
    reducedMotion,
  );
  const filled = variant === "filled";
  const [focused, setFocused] = useState(false);
  const focus = useSharedValue(0);
  const focusStyle = useAnimatedStyle(
    () => ({
      borderColor: interpolateColor(
        focus.value,
        [0, 1],
        [theme.outlineVariant, theme.primary],
      ),
    }),
    [theme.outlineVariant, theme.primary],
  );
  const updateFocus = (next: boolean) => {
    setFocused(next);
    focus.value = motionSettings.enabled
      ? withTiming(next ? 1 : 0, { duration: motion.music.trackHighlightDuration })
      : next
        ? 1
        : 0;
  };
  const searchBarColors = filled
    ? {
        textColor: theme.onSurface,
        iconColor: focused ? theme.primary : theme.textTint,
        background: theme.secondaryContainer,
        borderColor: theme.outlineVariant,
        placeholderColor: theme.textTint,
      }
    : {
    textColor: theme.accentBlue,
    iconColor: theme.accentBlue,
    background: theme.background,
    borderColor: theme.outline,
    placeholderColor: theme.accentBlue,
      };
  return (
    <Animated.View
      style={[{
        width: "100%",
        flexDirection: "row",
        justifyContent: "space-between",
        alignItems: "center",
        backgroundColor: searchBarColors.background,
        paddingHorizontal: filled ? 14 : 16,
        paddingVertical: filled ? (Platform.OS === "ios" ? 10 : 2) : Platform.OS === "ios" ? 16 : 8,
        borderRadius: filled ? 16 : 24,
        borderWidth: filled ? 1 : 0.5,
        borderColor: searchBarColors.borderColor,
        gap: 10,
      }, filled ? focusStyle : null]}
    >
      <Ionicons
        name="search-outline"
        size={filled ? 20 : 24}
        color={searchBarColors.iconColor}
      />
      <TextInput
        autoFocus={autoFocus}
        value={searchText}
        onChangeText={setSearchText}
        onFocus={() => updateFocus(true)}
        onBlur={() => updateFocus(false)}
        returnKeyType={filled ? "search" : undefined}
        selectionColor={filled ? theme.primary : undefined}
        style={{
          flex: 1,
          minHeight: filled ? 44 : undefined,
          color: searchBarColors.textColor,
        }}
        placeholderTextColor={searchBarColors.placeholderColor}
        placeholder={placeholder}
      />
      {searchText.length > 0 && (
        <Animated.View
          entering={filled && motionSettings.enabled ? FadeIn.duration(motion.duration.fast) : undefined}
          exiting={filled && motionSettings.enabled ? FadeOut.duration(motion.duration.press) : undefined}
        >
        <IconButton
          onIcon={filled ? "close-circle" : "close-circle-outline"}
          offIcon={filled ? "close-circle" : "close-circle-outline"}
          size={22}
          touchTargetSize={44}
          color={searchBarColors.iconColor}
          accessibilityLabel={
            clearAccessibilityLabel ?? t("featurePreferences.clearSearch")
          }
          animatePress
          hapticFeedback="light"
          showShadow={false}
          onPress={() => setSearchText("")}
        />
        </Animated.View>
      )}
      {onPressCountryOptions && (
        <IconButton
          onIcon="earth-outline"
          offIcon="earth-outline"
          size={24}
          color={searchBarColors.iconColor}
          accessibilityLabel={t("radio.country")}
          animatePress
          hapticFeedback="light"
          showShadow={false}
          onPress={onPressCountryOptions}
        />
      )}
      {onPressLanguageOptions && (
        <IconButton
          onIcon="language-outline"
          offIcon="language-outline"
          size={24}
          color={searchBarColors.iconColor}
          accessibilityLabel={t("radio.language")}
          animatePress
          hapticFeedback="light"
          showShadow={false}
          onPress={onPressLanguageOptions}
        />
      )}
      {onPressFavourites && (
        <IconButton
          onIcon="heart"
          offIcon="heart"
          size={24}
          color={searchBarColors.iconColor}
          accessibilityLabel={t("radio.radio-favorites")}
          animatePress
          hapticFeedback="light"
          showShadow={false}
          onPress={onPressFavourites}
        />
      )}
    </Animated.View>
  );
}
