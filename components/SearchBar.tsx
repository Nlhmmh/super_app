import { useTheme } from "@/theme/ThemeContext";
import IconButton from "@/components/IconButton";
import { Ionicons } from "@expo/vector-icons";
import { Platform, TextInput } from "react-native";
import { useTranslation } from "react-i18next";
import { ThemedView } from "./ThemedView";

export default function SearchBar({
  placeholder,
  searchText,
  setSearchText,
  onPressCountryOptions,
  onPressLanguageOptions,
  onPressFavourites,
  clearAccessibilityLabel,
}: {
  placeholder: string;
  searchText: string;
  setSearchText: React.Dispatch<React.SetStateAction<string>>;
  onPressCountryOptions?: () => void;
  onPressLanguageOptions?: () => void;
  onPressFavourites?: () => void;
  clearAccessibilityLabel?: string;
}) {
  const { theme } = useTheme();
  const { t } = useTranslation();
  const searchBarColors = {
    textColor: theme.accentBlue,
    iconColor: theme.accentBlue,
    background: theme.background,
    borderColor: theme.outline,
    placeholderColor: theme.accentBlue,
  };
  return (
    <ThemedView
      style={{
        width: "100%",
        flexDirection: "row",
        justifyContent: "space-between",
        alignItems: "center",
        backgroundColor: searchBarColors.background,
        paddingHorizontal: 16,
        paddingVertical: Platform.OS === "ios" ? 16 : 8,
        borderRadius: 24,
        borderWidth: 0.5,
        borderColor: searchBarColors.borderColor,
        gap: 10,
      }}
    >
      <Ionicons
        name="search-outline"
        size={24}
        color={searchBarColors.iconColor}
      />
      <TextInput
        value={searchText}
        onChangeText={setSearchText}
        style={{
          flex: 1,
          color: searchBarColors.textColor,
        }}
        placeholderTextColor={searchBarColors.placeholderColor}
        placeholder={placeholder}
      />
      {searchText.length > 0 && (
        <IconButton
          onIcon="close-circle-outline"
          offIcon="close-circle-outline"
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
    </ThemedView>
  );
}
