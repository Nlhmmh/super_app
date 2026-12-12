import IconButton from "@/components/IconButton";
import { useTheme } from "@/theme/ThemeContext";
import { memo, useState } from "react";
import { useTranslation } from "react-i18next";
import { TextInput, View } from "react-native";

type Props = {
  value: string;
  onChangeText: (value: string) => void;
  onSend: () => void;
  onStop: () => void;
  generating: boolean;
  canSend: boolean;
  followUp: boolean;
};
export const MessageComposer = memo(function MessageComposer({
  value,
  onChangeText,
  onSend,
  onStop,
  generating,
  canSend,
  followUp,
}: Props) {
  const { theme, scheme } = useTheme();
  const { t } = useTranslation();
  const [focused, setFocused] = useState(false);
  const label = t(
    generating
      ? "aiAssistant.generating"
      : followUp
        ? "aiAssistant.chatUI.followUp"
        : "aiAssistant.chatUI.ask",
  );
  const icon = generating ? "stop" : "arrow-up";
  return (
    <View
      style={{
        marginHorizontal: 16,
        marginTop: 6,
        marginBottom: 10,
        borderRadius: 34,
        padding: 8,
        paddingLeft: 20,
        borderWidth: 1,
        borderColor: focused ? theme.primary : theme.outlineVariant,
        backgroundColor:
          scheme === "light" ? theme.onPrimary : theme.surfaceVariant,
        elevation: 4,
        shadowColor: theme.shadow,
        shadowOffset: { width: 0, height: 5 },
        shadowRadius: 12,
        shadowOpacity: 0.09,
        flexDirection: "row",
        alignItems: "flex-end",
        gap: 8,
      }}
    >
      <TextInput
        value={value}
        onChangeText={onChangeText}
        multiline
        editable={!generating}
        accessibilityLabel={label}
        placeholder={label}
        placeholderTextColor={theme.onSurfaceVariant}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        style={{
          flex: 1,
          minHeight: 44,
          maxHeight: 140,
          fontSize: 16,
          lineHeight: 24,
          paddingVertical: 10,
          paddingHorizontal: 0,
          color: theme.onSurface,
        }}
      />
      <IconButton
        onIcon={icon}
        offIcon={icon}
        size={21}
        variant={generating ? "destructive" : "primary"}
        style={
          !generating
            ? {
                backgroundColor: canSend
                  ? theme.onSurface
                  : theme.tertiaryContainer,
                opacity: 1,
              }
            : undefined
        }
        color={
          generating
            ? theme.onErrorContainer
            : canSend
              ? theme.surface
              : theme.onTertiaryContainer
        }
        disabled={!generating && !canSend}
        onPress={generating ? onStop : onSend}
        animatePress
        accessibilityLabel={t(
          generating ? "aiAssistant.stop" : "aiAssistant.send",
        )}
      />
    </View>
  );
});
