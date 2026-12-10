import BackBtnWithTitle from "@/components/BackBtnWithTitle";
import CommonButton from "@/components/CommonButton";
import CustomButton from "@/components/CustomButton";
import CustomScrollView from "@/components/CustomScrollView";
import HeaderActionButton from "@/components/HeaderActionButton";
import { TextType, ThemedText } from "@/components/ThemedText";
import { ThemedView } from "@/components/ThemedView";
import { useTheme } from "@/theme/ThemeContext";
import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import {
  Switch,
  TextInput,
  View,
  type KeyboardTypeOptions,
  type StyleProp,
  type ViewStyle,
} from "react-native";

export function HealthPage({
  title,
  children,
  showSettings = false,
  showHelp = true,
}: {
  title: string;
  children: ReactNode;
  showSettings?: boolean;
  showHelp?: boolean;
}) {
  const { t } = useTranslation();
  const { theme } = useTheme();
  return (
    <ThemedView style={{ flex: 1 }} useTheme>
      <BackBtnWithTitle
        title={title}
        rightElement={
          showHelp ? (
            <HeaderActionButton
              icon="help-circle-outline"
              accessibilityLabel={t("healthLifestyle.helpTitle")}
              onPress={() => router.push("/health-lifestyle/help")}
              variant="primary"
            />
          ) : undefined
        }
      />
      <CustomScrollView avoidKeyboard>
        <View style={{ padding: 16, gap: 14 }}>
          {children}
          {showSettings && (
            <HealthCard style={{ marginTop: 8 }}>
              <View
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 12,
                }}
              >
                <View
                  style={{
                    width: 48,
                    height: 48,
                    borderRadius: 16,
                    alignItems: "center",
                    justifyContent: "center",
                    backgroundColor: theme.primaryContainer,
                  }}
                >
                  <Ionicons
                    name="settings-outline"
                    size={24}
                    color={theme.onPrimaryContainer}
                  />
                </View>
                <View style={{ flex: 1, gap: 2 }}>
                  <HealthHeading>
                    {t("healthLifestyle.settingsTitle")}
                  </HealthHeading>
                  <ThemedText
                    type={TextType.SM}
                    style={{ color: theme.textTint }}
                  >
                    {t("healthLifestyle.settingsDescription")}
                  </ThemedText>
                </View>
              </View>
              <CommonButton
                text={t("healthLifestyle.settingsTitle")}
                onPress={() => router.push("/health-lifestyle/settings")}
                variant="secondary"
                style={{ width: "100%", minHeight: 52 }}
              />
            </HealthCard>
          )}
        </View>
      </CustomScrollView>
    </ThemedView>
  );
}

export function HealthCard({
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
        {
          gap: 12,
          padding: 16,
          borderRadius: 20,
          borderWidth: 1,
          borderColor: theme.outlineVariant,
          backgroundColor: theme.surface,
        },
        style,
      ]}
    >
      {children}
    </ThemedView>
  );
}

export function HealthHeading({ children }: { children: ReactNode }) {
  return (
    <ThemedText type={TextType.L} bold>
      {children}
    </ThemedText>
  );
}

export function HealthField({
  label,
  value,
  onChangeText,
  placeholder,
  unit,
  keyboardType = "decimal-pad",
  error,
}: {
  label: string;
  value: string;
  onChangeText: (value: string) => void;
  placeholder?: string;
  unit?: string;
  keyboardType?: KeyboardTypeOptions;
  error?: string;
}) {
  const { theme } = useTheme();
  return (
    <View style={{ gap: 6 }}>
      <ThemedText bold>{label}</ThemedText>
      <View
        style={{
          minHeight: 52,
          flexDirection: "row",
          alignItems: "center",
          borderWidth: 1,
          borderColor: error ? theme.error : theme.outlineVariant,
          borderRadius: 12,
          paddingHorizontal: 12,
          backgroundColor: theme.background,
        }}
      >
        <TextInput
          accessibilityLabel={label}
          value={value}
          onChangeText={onChangeText}
          placeholder={placeholder}
          placeholderTextColor={theme.textTint}
          keyboardType={keyboardType}
          returnKeyType="done"
          style={{
            flex: 1,
            minHeight: 48,
            color: theme.text,
            fontSize: 16,
            paddingVertical: 8,
          }}
        />
        {unit ? (
          <ThemedText type={TextType.SM} style={{ color: theme.textTint }}>
            {unit}
          </ThemedText>
        ) : null}
      </View>
      {error ? (
        <ThemedText type={TextType.SM} style={{ color: theme.error }}>
          {error}
        </ThemedText>
      ) : null}
    </View>
  );
}

export function HealthChoice({
  label,
  selected,
  onPress,
  accessibilityLabel,
  compact = false,
  style,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
  accessibilityLabel?: string;
  compact?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const { theme } = useTheme();
  return (
    <ThemedView
      style={[
        {
          flex: compact ? undefined : 1,
          backgroundColor: "transparent",
        },
        style,
      ]}
    >
      <CustomButton
        title={label}
        textType={TextType.SM}
        large
        variant={selected ? "primary" : "secondary"}
        selected={selected}
        onPress={() => onPress()}
        accessibilityLabel={accessibilityLabel ?? label}
        accessibilityState={{ selected }}
        style={{
          minHeight: 48,
          borderColor: selected ? theme.primary : theme.outlineVariant,
          borderWidth: 1,
          borderRadius: 14,
        }}
      />
    </ThemedView>
  );
}

export function HealthButton({
  label,
  onPress,
  variant = "primary",
  disabled = false,
}: {
  label: string;
  onPress: () => void;
  variant?: "primary" | "secondary" | "tertiary";
  disabled?: boolean;
}) {
  return (
    <CustomButton
      title={label}
      onPress={() => onPress()}
      variant={variant}
      large
      stretch
      disabled={disabled}
      accessibilityLabel={label}
      style={{ minHeight: 48 }}
    />
  );
}

export function HealthNotice({
  children,
  tone = "info",
}: {
  children: ReactNode;
  tone?: "info" | "warning" | "error";
}) {
  const { theme } = useTheme();
  return (
    <ThemedView
      accessibilityRole="text"
      style={{
        padding: 14,
        borderRadius: 14,
        borderWidth: 1,
        borderColor: tone === "error" ? theme.error : theme.outlineVariant,
        backgroundColor:
          tone === "warning"
            ? theme.tertiaryContainer
            : tone === "error"
              ? theme.errorContainer
              : theme.primaryContainer,
      }}
    >
      <ThemedText
        type={TextType.SM}
        style={{
          color:
            tone === "warning"
              ? theme.onTertiaryContainer
              : tone === "error"
                ? theme.onErrorContainer
                : theme.onPrimaryContainer,
        }}
      >
        {children}
      </ThemedText>
    </ThemedView>
  );
}

export function HealthSettingRow({
  title,
  description,
  value,
  onValueChange,
}: {
  title: string;
  description?: string;
  value: boolean;
  onValueChange: (value: boolean) => void;
}) {
  const { theme } = useTheme();
  return (
    <View
      style={{
        minHeight: 56,
        flexDirection: "row",
        alignItems: "center",
        gap: 12,
      }}
    >
      <View style={{ flex: 1, gap: 2 }}>
        <ThemedText bold>{title}</ThemedText>
        {description ? (
          <ThemedText type={TextType.SM} style={{ color: theme.textTint }}>
            {description}
          </ThemedText>
        ) : null}
      </View>
      <Switch
        accessibilityLabel={title}
        value={value}
        onValueChange={onValueChange}
        trackColor={{ true: theme.primary, false: theme.outlineVariant }}
        thumbColor={theme.surface}
      />
    </View>
  );
}

export function HealthStat({
  label,
  value,
  unit,
}: {
  label: string;
  value: string;
  unit?: string;
}) {
  const { theme } = useTheme();
  return (
    <View
      style={{
        flex: 1,
        minWidth: 120,
        gap: 2,
        padding: 12,
        borderRadius: 14,
        backgroundColor: theme.secondaryContainer,
      }}
    >
      <ThemedText type={TextType.SM} style={{ color: theme.textTint }}>
        {label}
      </ThemedText>
      <ThemedText type={TextType.XL} bold>
        {value}
        {unit ? ` ${unit}` : ""}
      </ThemedText>
    </View>
  );
}

export function formatNumber(value: number, decimals = 0): string {
  return new Intl.NumberFormat(undefined, {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(value);
}
