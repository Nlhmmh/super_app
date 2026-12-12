import { TextType, ThemedText } from "@/components/ThemedText";
import { ThemedView } from "@/components/ThemedView";
import { useTheme } from "@/theme/ThemeContext";
import { useCommonStyles } from "@/utils/useCommonStyles";
import { Ionicons } from "@expo/vector-icons";
import TouchableOpacity from "@/components/PressedButton";

export const SettingCard = ({
  icon,
  title,
  subtitle,
  expanded,
  children,
  onPress,
  animatePress = false,
  hapticFeedback,
  pressedBackgroundColor,
  pressCooldownMs,
}: {
  icon?: keyof typeof Ionicons.glyphMap;
  title: string;
  subtitle?: string;
  expanded?: boolean;
  children?: React.ReactNode;
  onPress?: () => void;
  animatePress?: boolean;
  hapticFeedback?: "light" | "medium" | "selection" | "success";
  pressedBackgroundColor?: string;
  pressCooldownMs?: number;
}) => {
  const { theme } = useTheme();
  const commonStyles = useCommonStyles();
  const cardStyle = {
    padding: 14,
    borderRadius: 18,
    backgroundColor: theme.surface,
    minHeight: 76,
    justifyContent: "center" as const,
    borderWidth: 1,
    borderColor: theme.outlineVariant,
    ...commonStyles.lightShadow,
  };
  const content = (
    <ThemedView
      style={{
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        gap: 8,
      }}
    >
      <ThemedView
        style={{
          flex: 1,
          minWidth: 0,
          flexDirection: "row",
          alignItems: "center",
          gap: 12,
        }}
      >
        <ThemedView
          style={{
            width: 42,
            height: 42,
            alignItems: "center",
            justifyContent: "center",
            borderRadius: 14,
            backgroundColor: theme.primaryContainer,
          }}
        >
          <Ionicons
            name={
              icon || ("settings-outline" as keyof typeof Ionicons.glyphMap)
            }
            size={21}
            color={theme.onPrimaryContainer}
          />
        </ThemedView>
        <ThemedView style={{ flex: 1, minWidth: 0, gap: 2 }}>
          <ThemedText type={TextType.M} bold style={{ color: theme.text }}>
            {title}
          </ThemedText>
          {subtitle && (
            <ThemedText type={TextType.SM} style={{ color: theme.textTint }}>
              {subtitle}
            </ThemedText>
          )}
        </ThemedView>
      </ThemedView>
      {children && (
        <ThemedView
          style={{
            maxWidth: "48%",
            alignItems: "flex-end",
          }}
        >
          {children}
        </ThemedView>
      )}
      {!children && onPress && (
        <Ionicons name="chevron-forward" size={18} color={theme.textTint} />
      )}
    </ThemedView>
  );
  return onPress ? (
    <TouchableOpacity
      animatePress={animatePress}
      hapticFeedback={hapticFeedback}
      pressedBackgroundColor={pressedBackgroundColor}
      pressCooldownMs={pressCooldownMs}
      activeOpacity={0.8}
      accessibilityRole="button"
      accessibilityLabel={expanded === undefined ? title : [title, subtitle].join(", ")}
      accessibilityState={expanded === undefined ? undefined : { expanded }}
      style={cardStyle}
      onPress={onPress}
    >
      {content}
    </TouchableOpacity>
  ) : (
    <ThemedView style={cardStyle}>{content}</ThemedView>
  );
};

export const SettingsSection = ({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) => {
  const { theme } = useTheme();
  return (
    <ThemedView style={{ gap: 10 }}>
      <ThemedText
        type={TextType.SM}
        bold
        style={{
          color: theme.textTint,
          paddingHorizontal: 4,
          letterSpacing: 0.6,
        }}
      >
        {title.toLocaleUpperCase()}
      </ThemedText>
      <ThemedView style={{ gap: 10 }}>{children}</ThemedView>
    </ThemedView>
  );
};
