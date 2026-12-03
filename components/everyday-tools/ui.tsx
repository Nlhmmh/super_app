import BackBtnWithTitle from "@/components/BackBtnWithTitle";
import CommonButton from "@/components/CommonButton";
import { TextType, ThemedText } from "@/components/ThemedText";
import { ThemedView } from "@/components/ThemedView";
import { useTheme } from "@/theme/ThemeContext";
import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import type { ReactNode } from "react";
import {
  StyleSheet,
  TextInput,
  View,
  type StyleProp,
  type TextInputProps,
  type ViewStyle,
} from "react-native";
import PressedButton from "@/components/PressedButton";
import { useTranslation } from "react-i18next";

export function ScreenShell({
  title,
  children,
  helpRoute = "/everyday-tools/help",
  settings = false,
  showHelp = true,
}: {
  title: string;
  children: ReactNode;
  helpRoute?: string;
  settings?: boolean;
  showHelp?: boolean;
}) {
  const { theme } = useTheme();
  const { t } = useTranslation();
  return (
    <ThemedView style={{ flex: 1 }} useTheme>
      <BackBtnWithTitle
        title={title}
        rightElement={
          <View style={{ flexDirection: "row", gap: 8 }}>
            {settings && (
              <PressedButton
                accessibilityRole="button"
                accessibilityLabel={t("everydayTools.settingsButtonLabel")}
                onPress={() => router.push("/everyday-tools/settings")}
                style={[
                  commonStyles.headerButton,
                  { backgroundColor: theme.primaryContainer },
                ]}
              >
                <Ionicons
                  name="settings-outline"
                  size={20}
                  color={theme.onPrimaryContainer}
                />
              </PressedButton>
            )}
            {showHelp && (
              <PressedButton
                accessibilityRole="button"
                accessibilityLabel={t("everydayTools.helpButtonLabel")}
                onPress={() => router.push(helpRoute)}
                style={[
                  commonStyles.headerButton,
                  { backgroundColor: theme.primaryContainer },
                ]}
              >
                <Ionicons
                  name="help"
                  size={20}
                  color={theme.onPrimaryContainer}
                />
              </PressedButton>
            )}
          </View>
        }
      />
      {children}
    </ThemedView>
  );
}

export function Panel({
  children,
  style,
}: {
  children: ReactNode;
  style?: object;
}) {
  const { theme } = useTheme();
  return (
    <ThemedView
      style={[
        commonStyles.panel,
        { backgroundColor: theme.surfaceVariant },
        style,
      ]}
    >
      {children}
    </ThemedView>
  );
}

export function DisclosurePanel({
  title,
  expanded,
  onToggle,
  children,
}: {
  title: string;
  expanded: boolean;
  onToggle: () => void;
  children: ReactNode;
}) {
  const { theme } = useTheme();
  return (
    <Panel style={{ padding: 0, overflow: "hidden" }}>
      <PressedButton
        accessibilityRole="button"
        accessibilityState={{ expanded }}
        onPress={onToggle}
        style={{
          minHeight: 58,
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          paddingHorizontal: 16,
          backgroundColor: "transparent",
        }}
      >
        <ThemedText type={TextType.L} bold style={{ flex: 1 }}>
          {title}
        </ThemedText>
        <Ionicons
          name={expanded ? "chevron-up" : "chevron-down"}
          size={20}
          color={theme.textTint}
        />
      </PressedButton>
      {expanded && (
        <ThemedView
          style={{
            gap: 10,
            paddingHorizontal: 16,
            paddingBottom: 16,
            backgroundColor: "transparent",
          }}
        >
          {children}
        </ThemedView>
      )}
    </Panel>
  );
}

export function RemovableChip({
  label,
  onRemove,
}: {
  label: string;
  onRemove: () => void;
}) {
  const { theme } = useTheme();
  const { t } = useTranslation();
  return (
    <ThemedView
      style={{
        minHeight: 40,
        flexDirection: "row",
        alignItems: "center",
        gap: 6,
        paddingLeft: 12,
        paddingRight: 4,
        borderRadius: 16,
        backgroundColor: theme.surface,
        borderWidth: StyleSheet.hairlineWidth,
        borderColor: theme.outlineVariant,
      }}
    >
      <ThemedText type={TextType.SM} style={{ flexShrink: 1 }}>
        {label}
      </ThemedText>
      <PressedButton
        accessibilityRole="button"
        accessibilityLabel={`${t("everydayTools.remove")} ${label}`}
        onPress={onRemove}
        style={{
          width: 32,
          height: 32,
          alignItems: "center",
          justifyContent: "center",
          borderRadius: 16,
          backgroundColor: theme.surfaceVariant,
        }}
      >
        <Ionicons name="close" size={16} color={theme.textTint} />
      </PressedButton>
    </ThemedView>
  );
}

export function Label({ children }: { children: ReactNode }) {
  return (
    <ThemedText type={TextType.SM} bold>
      {children}
    </ThemedText>
  );
}

export function Field({
  label,
  value,
  onChangeText,
  placeholder,
  keyboardType = "default",
  ...props
}: TextInputProps & {
  label: string;
  value: string;
  onChangeText: (value: string) => void;
}) {
  const { theme } = useTheme();
  return (
    <View style={{ gap: 4, flex: 1 }}>
      <Label>{label}</Label>
      <TextInput
        {...props}
        accessibilityLabel={label}
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={theme.textTint}
        keyboardType={keyboardType}
        style={[
          commonStyles.input,
          {
            color: theme.text,
            backgroundColor: theme.surfaceVariant,
            borderColor: theme.outlineVariant,
          },
        ]}
      />
    </View>
  );
}

export function ChoiceButton({
  label,
  value,
  onPress,
}: {
  label: string;
  value: string;
  onPress: () => void;
}) {
  const { theme } = useTheme();
  return (
    <View style={{ flex: 1, gap: 4 }}>
      <Label>{label}</Label>
      <PressedButton
        accessibilityRole="button"
        onPress={onPress}
        style={[
          commonStyles.choice,
          {
            backgroundColor: theme.surfaceVariant,
            borderColor: theme.outlineVariant,
          },
        ]}
      >
        <ThemedText bold numberOfLines={1} style={{ flex: 1 }}>
          {value}
        </ThemedText>
        <Ionicons name="chevron-down" size={18} color={theme.textTint} />
      </PressedButton>
    </View>
  );
}

export function ActionButton({
  label,
  icon,
  onPress,
  variant = "primary",
  disabled,
  accessibilityLabel,
  compact = false,
  style,
}: {
  label: string;
  icon?: keyof typeof Ionicons.glyphMap;
  onPress: () => void;
  variant?: "primary" | "secondary" | "quiet" | "danger";
  disabled?: boolean;
  accessibilityLabel?: string;
  compact?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const { theme } = useTheme();
  const backgroundColor =
    variant === "primary"
      ? theme.primaryContainer
      : variant === "danger"
        ? theme.errorContainer
        : variant === "quiet"
          ? "transparent"
          : theme.surfaceVariant;
  const color =
    variant === "primary"
      ? theme.onPrimaryContainer
      : variant === "danger"
        ? theme.onErrorContainer
        : theme.text;
  return (
    <CommonButton
      iconName={icon}
      iconSize={18}
      text={label}
      textType={compact ? TextType.SM : TextType.M}
      bold
      variant={
        variant === "primary" || variant === "danger" ? "primary" : "secondary"
      }
      accessibilityLabel={accessibilityLabel ?? label}
      disabled={disabled}
      onPress={onPress}
      textColor={color}
      iconColor={color}
      style={[
        commonStyles.action,
        {
          backgroundColor,
          borderColor: theme.outlineVariant,
          borderWidth: variant === "quiet" ? 0 : StyleSheet.hairlineWidth,
          paddingVertical: compact ? 4 : 8,
          paddingHorizontal: compact ? 9 : 12,
          minHeight: compact ? 34 : 42,
          borderRadius: compact ? 11 : 13,
          opacity: disabled ? 0.5 : 1,
          flexDirection: "row",
          alignSelf: "flex-start",
        },
        style,
      ]}
    />
  );
}

export function SectionTitle({ children }: { children: ReactNode }) {
  return (
    <ThemedText type={TextType.L} bold>
      {children}
    </ThemedText>
  );
}

export const commonStyles = StyleSheet.create({
  content: { padding: 16, gap: 12, paddingBottom: 36 },
  row: { flexDirection: "row", alignItems: "center", gap: 10 },
  wrap: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 8,
  },
  headerButton: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: "center",
    justifyContent: "center",
  },
  panel: {
    padding: 16,
    gap: 10,
    borderRadius: 18,
  },
  input: {
    minHeight: 48,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 12,
    fontSize: 16,
  },
  choice: {
    minHeight: 48,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 12,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
  },
  action: {
    minHeight: 42,
    borderRadius: 13,
    paddingHorizontal: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 7,
    borderWidth: StyleSheet.hairlineWidth,
  },
});
