import { Ionicons } from "@expo/vector-icons";
import { useRef, useState, type ComponentProps, type ReactNode } from "react";
import { StyleSheet, Switch, TextInput, View } from "react-native";
import { useTranslation } from "react-i18next";
import Slider from "@react-native-community/slider";
import Animated, {
  FadeIn,
  LinearTransition,
  useAnimatedStyle,
  withTiming,
} from "react-native-reanimated";
import { SettingCard } from "@/components/settings/SettingsLayout";
import { ThemedText, TextType } from "@/components/ThemedText";
import { useTheme } from "@/theme/ThemeContext";
import { useInteractionPreferences } from "@/contexts/InteractionPreferencesContext";
import { resolveMotionPreferences } from "@/theme/motion";
import { AI_PARAMETER_LIMITS } from "@/services/ai-assistant/aiSettingsStore";
import { isDecimal, type Parameter } from "@/utils/ai-assistant/settingsDraft";

type CardProps = {
  icon: ComponentProps<typeof Ionicons>["name"];
  title: string;
  children: ReactNode;
};
export function Panel({ icon, title, children }: CardProps) {
  const { theme } = useTheme();
  return (
    <View
      style={[
        styles.panel,
        { backgroundColor: theme.surface, borderColor: theme.outlineVariant },
      ]}
    >
      <View style={styles.line}>
        <View
          style={[styles.icon, { backgroundColor: theme.primaryContainer }]}
        >
          <Ionicons name={icon} size={20} color={theme.onPrimaryContainer} />
        </View>
        <ThemedText
          accessibilityRole="header"
          type={TextType.L}
          bold
          style={{ flex: 1 }}
        >
          {title}
        </ThemedText>
      </View>
      {children}
    </View>
  );
}

export function Expandable({
  title,
  icon,
  subtitle,
  onExpand,
  children,
}: CardProps & {
  subtitle: string;
  onExpand: (y: number, animated: boolean) => void;
}) {
  const top = useRef(0);
  const { theme } = useTheme();
  const [open, setOpen] = useState(false);
  const { motionPreferences, reducedMotion } = useInteractionPreferences();
  const { entranceAnimations, transitionDuration } = resolveMotionPreferences(
    motionPreferences,
    reducedMotion,
  );
  const rotation = useAnimatedStyle(() => ({
    transform: [
      {
        rotate: withTiming(open ? "180deg" : "0deg", {
          duration: entranceAnimations ? transitionDuration : 0,
        }),
      },
    ],
  }));
  return (
    <Animated.View
      onLayout={(event) => {
        top.current = event.nativeEvent.layout.y;
      }}
      layout={
        entranceAnimations
          ? LinearTransition.duration(transitionDuration)
          : undefined
      }
      style={{ gap: 8 }}
    >
      <SettingCard
        icon={icon}
        title={title}
        subtitle={subtitle}
        onPress={() => {
          if (!open) onExpand(top.current, entranceAnimations);
          setOpen(!open);
        }}
        animatePress
        expanded={open}
      >
        <Animated.View style={rotation}>
          <Ionicons name="chevron-down" size={21} color={theme.onSurface} />
        </Animated.View>
      </SettingCard>
      {open && (
        <Animated.View
          entering={
            entranceAnimations ? FadeIn.duration(transitionDuration) : undefined
          }
          style={[
            styles.panel,
            {
              backgroundColor: theme.surface,
              borderColor: theme.outlineVariant,
            },
          ]}
        >
          {children}
        </Animated.View>
      )}
    </Animated.View>
  );
}

export function Toggle({
  label,
  value,
  onChange,
}: {
  label: string;
  value: boolean;
  onChange: (value: boolean) => void;
}) {
  const { theme } = useTheme();
  return (
    <View
      style={[
        styles.line,
        {
          minHeight: 48,
          borderTopWidth: StyleSheet.hairlineWidth,
          borderColor: theme.outlineVariant,
          paddingTop: 6,
        },
      ]}
    >
      <ThemedText style={{ flex: 1 }}>{label}</ThemedText>
      <Switch
        accessibilityLabel={label}
        value={value}
        onValueChange={onChange}
        trackColor={{ true: theme.tertiary, false: theme.outline }}
        thumbColor={value ? theme.onTertiary : theme.surface}
      />
    </View>
  );
}

export function NumericControl({
  field,
  text,
  value,
  invalid,
  onChange,
}: {
  field: Parameter;
  text: string;
  value: number;
  invalid: boolean;
  onChange: (key: Parameter, text: string) => void;
}) {
  const { theme } = useTheme();
  const { t } = useTranslation();
  const [min, max] = AI_PARAMETER_LIMITS[field];
  const decimal = isDecimal(field);
  const label = t(`aiAssistant.${field}`);
  const [preview, setPreview] = useState<number | null>(null);
  const hint =
    field === "contextLength" || field === "maxOutputTokens"
      ? t(`aiAssistant.${field}Hint`)
      : min + " – " + max;
  return (
    <View style={{ gap: 3 }}>
      <View style={styles.line}>
        <ThemedText bold style={{ flex: 1 }}>
          {label}
        </ThemedText>
        <TextInput
          accessibilityLabel={label}
          keyboardType={decimal ? "decimal-pad" : "number-pad"}
          selectTextOnFocus
          value={preview === null ? text : String(preview)}
          onChangeText={(input) => onChange(field, input)}
          style={[
            styles.number,
            {
              backgroundColor: theme.background,
              color: theme.onSurface,
              borderColor: invalid ? theme.error : theme.outlineVariant,
            },
          ]}
        />
      </View>
      {(decimal || field === "threads" || field === "topK") && (
        <Slider
          style={{ height: 44 }}
          accessibilityLabel={label}
          minimumValue={min}
          maximumValue={max}
          step={decimal ? 0.01 : 1}
          minimumTrackTintColor={theme.primary}
          maximumTrackTintColor={theme.outlineVariant}
          thumbTintColor={theme.primary}
          value={value}
          onValueChange={(next) => setPreview(Number(next.toFixed(2)))}
          onSlidingComplete={(next) => {
            setPreview(null);
            onChange(field, String(Number(next.toFixed(2))));
          }}
        />
      )}
      <ThemedText
        type={TextType.SM}
        style={{ color: invalid ? theme.error : theme.onSurfaceVariant }}
      >
        {hint}
      </ThemedText>
    </View>
  );
}
const styles = StyleSheet.create({
  panel: { borderRadius: 22, padding: 14, gap: 10, borderWidth: 1 },
  line: { flexDirection: "row", alignItems: "center", gap: 10 },
  icon: {
    width: 36,
    height: 36,
    borderRadius: 13,
    alignItems: "center",
    justifyContent: "center",
  },
  number: {
    borderRadius: 12,
    borderWidth: 1,
    minHeight: 44,
    minWidth: 90,
    paddingHorizontal: 10,
    fontSize: 15,
    textAlign: "center",
  },
});
