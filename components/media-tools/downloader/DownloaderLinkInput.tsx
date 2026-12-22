import IconButton from "@/components/IconButton";
import TouchableOpacity from "@/components/PressedButton";
import { TextType, ThemedText } from "@/components/ThemedText";
import { useTheme } from "@/theme/ThemeContext";
import { Ionicons } from "@expo/vector-icons";
import { useTranslation } from "react-i18next";
import { ActivityIndicator, TextInput, View } from "react-native";

/**
 * Premium link-entry card: URL input with integrated Paste and Clear
 * actions plus the Analyze action. Clipboard access only happens when the
 * user taps Paste. Uses the same contrasting surface tokens as the Media
 * Tools hero card and the mini player.
 */
export default function DownloaderLinkInput({
  url,
  onChangeUrl,
  onPaste,
  onClear,
  onAnalyze,
  analyzing,
  analyzeDisabled,
  hint,
}: {
  url: string;
  onChangeUrl: (value: string) => void;
  onPaste: () => void;
  onClear: () => void;
  onAnalyze: () => void;
  analyzing: boolean;
  analyzeDisabled: boolean;
  hint?: string | null;
}) {
  const { t } = useTranslation();
  const { theme } = useTheme();

  return (
    <View style={{ gap: 6 }}>
      <View
        style={{
          borderRadius: 20,
          padding: 18,
          backgroundColor: theme.miniPlayerBackground,
          shadowColor: theme.shadow,
          shadowOffset: { width: 0, height: 4 },
          shadowOpacity: 0.18,
          shadowRadius: 10,
          elevation: 5,
        }}
      >
        <View
          style={{
            width: 44,
            height: 44,
            borderRadius: 14,
            alignItems: "center",
            justifyContent: "center",
            backgroundColor: theme.miniPlayerAccent,
          }}
        >
          <Ionicons
            name="link-outline"
            size={22}
            color={theme.miniPlayerOnAccent}
          />
        </View>
        <ThemedText
          type={TextType.L}
          bold
          style={{ color: theme.miniPlayerForeground, marginTop: 12 }}
        >
          {t("mediaTools.downloadMediaTitle")}
        </ThemedText>
        <ThemedText
          type={TextType.M}
          style={{ color: theme.miniPlayerSecondaryText }}
        >
          {t("mediaTools.pasteLinkDescription")}
        </ThemedText>
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            gap: 4,
            marginTop: 14,
            paddingLeft: 12,
            paddingRight: 4,
            borderRadius: 14,
            backgroundColor: theme.miniPlayerProgressTrack,
          }}
        >
          <Ionicons
            name="link-outline"
            size={18}
            color={theme.miniPlayerSecondaryText}
          />
          <TextInput
            accessibilityLabel={t("mediaTools.urlLabel")}
            value={url}
            onChangeText={onChangeUrl}
            onSubmitEditing={analyzeDisabled ? undefined : onAnalyze}
            editable={!analyzing}
            placeholder={t("mediaTools.enterMediaUrl")}
            placeholderTextColor={theme.miniPlayerSecondaryText}
            selectionColor={theme.miniPlayerAccent}
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="url"
            returnKeyType="go"
            style={{
              flex: 1,
              minHeight: 48,
              minWidth: 0,
              paddingHorizontal: 6,
              color: theme.miniPlayerForeground,
            }}
          />
          {url.length > 0 && !analyzing ? (
            <IconButton
              onIcon="close-circle"
              offIcon="close-circle"
              size={18}
              touchTargetSize={44}
              accessibilityLabel={t("mediaTools.clear")}
              onPress={onClear}
              animatePress
              hapticFeedback="light"
              showShadow={false}
              color={theme.miniPlayerSecondaryText}
            />
          ) : null}
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel={t("mediaTools.paste")}
            accessibilityState={{ disabled: analyzing }}
            disabled={analyzing}
            onPress={onPaste}
            animatePress
            hapticFeedback="light"
            showShadow={false}
            pressedBackgroundColor={theme.miniPlayerHandle}
            style={{
              flexDirection: "row",
              alignItems: "center",
              gap: 4,
              minHeight: 44,
              paddingHorizontal: 10,
              borderRadius: 10,
            }}
          >
            <Ionicons
              name="clipboard-outline"
              size={16}
              color={theme.miniPlayerAccent}
            />
            <ThemedText
              type={TextType.SM}
              bold
              style={{ color: theme.miniPlayerAccent }}
            >
              {t("mediaTools.paste")}
            </ThemedText>
          </TouchableOpacity>
        </View>
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel={t("mediaTools.analyzeLink")}
          accessibilityState={{ disabled: analyzeDisabled, busy: analyzing }}
          disabled={analyzeDisabled}
          onPress={onAnalyze}
          animatePress
          hapticFeedback="light"
          showShadow={false}
          pressedBackgroundColor={theme.miniPlayerAccent}
          style={{
            marginTop: 14,
            minHeight: 48,
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "center",
            gap: 8,
            borderRadius: 14,
            backgroundColor: theme.miniPlayerAccent,
            opacity: analyzeDisabled && !analyzing ? 0.5 : 1,
          }}
        >
          {analyzing ? (
            <ActivityIndicator size="small" color={theme.miniPlayerOnAccent} />
          ) : (
            <Ionicons
              name="search-outline"
              size={18}
              color={theme.miniPlayerOnAccent}
            />
          )}
          <ThemedText
            type={TextType.M}
            bold
            style={{ color: theme.miniPlayerOnAccent }}
          >
            {analyzing
              ? t("mediaTools.analyzingHint")
              : t("mediaTools.analyzeLink")}
          </ThemedText>
        </TouchableOpacity>
      </View>
      {hint ? (
        <ThemedText
          type={TextType.M}
          accessibilityRole="alert"
          style={{ color: theme.error, paddingHorizontal: 4 }}
        >
          {hint}
        </ThemedText>
      ) : null}
    </View>
  );
}
