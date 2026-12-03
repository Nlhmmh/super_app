import PressedButton from "@/components/PressedButton";
import { TextType, ThemedText } from "@/components/ThemedText";
import { ThemedView } from "@/components/ThemedView";
import { useTheme } from "@/theme/ThemeContext";
import { Ionicons } from "@expo/vector-icons";
import { useCallback, useEffect, useRef, useState } from "react";
import { Animated, View } from "react-native";

export function SensorPanel({ children }: { children: React.ReactNode }) {
  const { theme } = useTheme();
  return (
    <ThemedView
      style={{
        padding: 16,
        gap: 16,
        borderWidth: 1,
        borderColor: theme.outlineVariant,
        borderRadius: 24,
        backgroundColor: theme.surface,
      }}
    >
      {children}
    </ThemedView>
  );
}

export function SensorStatus({
  label,
  active,
}: {
  label: string;
  active: boolean;
}) {
  const { theme } = useTheme();
  return (
    <ThemedView style={{ flexDirection: "row", alignItems: "center", gap: 7 }}>
      <Ionicons
        name={active ? "radio-button-on" : "alert-circle-outline"}
        size={16}
        color={active ? theme.tertiary : theme.textTint}
      />
      <ThemedText type={TextType.SM} style={{ color: theme.textTint }}>
        {label}
      </ThemedText>
    </ThemedView>
  );
}

export function SensorMetric({
  label,
  value,
  unit = "",
}: {
  label: string;
  value: string;
  unit?: string;
}) {
  const { theme } = useTheme();
  return (
    <ThemedView
      style={{
        flex: 1,
        alignItems: "center",
        justifyContent: "center",
        gap: 3,
        minHeight: 66,
        padding: 9,
        borderRadius: 14,
        backgroundColor: theme.surfaceVariant,
      }}
    >
      <ThemedText
        type={TextType.XSM}
        style={{ color: theme.textTint, textAlign: "center" }}
      >
        {label}
      </ThemedText>
      <ThemedText type={TextType.M} bold numberOfLines={1}>
        {value}
        {unit}
      </ThemedText>
    </ThemedView>
  );
}

export function SensorActionButton({
  icon,
  label,
  onPress,
  secondary = false,
  disabled = false,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  onPress: () => void;
  secondary?: boolean;
  disabled?: boolean;
}) {
  const { theme } = useTheme();
  const color = secondary
    ? theme.onSecondaryContainer
    : theme.onPrimaryContainer;
  return (
    <PressedButton
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={disabled}
      onPress={onPress}
      style={{
        flex: 1,
        minHeight: 46,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        gap: 6,
        paddingHorizontal: 9,
        borderRadius: 14,
        backgroundColor: secondary
          ? theme.secondaryContainer
          : theme.primaryContainer,
      }}
    >
      <Ionicons name={icon} size={18} color={color} />
      <ThemedText
        type={TextType.SM}
        bold
        style={{ color, textAlign: "center", flexShrink: 1 }}
      >
        {label}
      </ThemedText>
    </PressedButton>
  );
}

export function SensorModeButton({
  label,
  selected,
  onPress,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
}) {
  const { theme } = useTheme();
  return (
    <PressedButton
      accessibilityRole="button"
      accessibilityState={{ selected }}
      onPress={onPress}
      style={{
        flex: 1,
        alignItems: "center",
        justifyContent: "center",
        minHeight: 40,
        paddingHorizontal: 8,
        borderRadius: 13,
        backgroundColor: selected
          ? theme.primaryContainer
          : theme.surfaceVariant,
      }}
    >
      <ThemedText
        type={TextType.SM}
        bold={selected}
        style={{
          color: selected ? theme.onPrimaryContainer : theme.textTint,
          textAlign: "center",
        }}
      >
        {label}
      </ThemedText>
    </PressedButton>
  );
}

export function SensorProgress({
  progress,
  label,
}: {
  progress: number;
  label: string;
}) {
  const { theme } = useTheme();
  const animated = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(animated, {
      toValue: Math.max(0, Math.min(1, progress)),
      duration: 280,
      useNativeDriver: false,
    }).start();
  }, [animated, progress]);
  const width = animated.interpolate({
    inputRange: [0, 1],
    outputRange: ["0%", "100%"],
  });
  return (
    <ThemedView style={{ gap: 7 }}>
      <ThemedText type={TextType.SM} style={{ color: theme.textTint }}>
        {label}
      </ThemedText>
      <View
        style={{
          height: 16,
          overflow: "hidden",
          borderRadius: 9,
          backgroundColor: theme.surfaceVariant,
        }}
      >
        <Animated.View
          style={{
            width,
            height: "100%",
            borderRadius: 9,
            backgroundColor: theme.primaryContainer,
          }}
        />
      </View>
    </ThemedView>
  );
}

export function SensorChart({
  title,
  values,
  unit,
}: {
  title: string;
  values: { label: string; value: number }[];
  unit?: string;
}) {
  const { theme } = useTheme();
  const maximum = Math.max(1, ...values.map((item) => item.value));
  return (
    <ThemedView style={{ gap: 8 }}>
      <ThemedText type={TextType.SM} style={{ color: theme.textTint }}>
        {title}
      </ThemedText>
      <ThemedView
        style={{
          minHeight: 116,
          flexDirection: "row",
          alignItems: "flex-end",
          gap: 5,
          paddingHorizontal: 6,
          paddingTop: 8,
          borderRadius: 14,
          backgroundColor: theme.surfaceVariant,
        }}
      >
        {values.map((item, index) => (
          <ChartBar
            key={`${item.label}-${index}`}
            label={item.label}
            value={item.value}
            maximum={maximum}
          />
        ))}
      </ThemedView>
      {unit ? (
        <ThemedText type={TextType.XSM} style={{ color: theme.textTint }}>
          {unit}
        </ThemedText>
      ) : null}
    </ThemedView>
  );
}

export function SensorLineGraph({
  title,
  values,
  unit,
}: {
  title: string;
  values: number[];
  unit: string;
}) {
  const { theme } = useTheme();
  const [width, setWidth] = useState(0);
  const height = 120;
  const minimum = values.length ? Math.min(...values) : 0;
  const maximum = values.length ? Math.max(...values) : 1;
  const range = maximum - minimum || Math.max(Math.abs(minimum) * 0.0001, 0.01);
  const onLayout = useCallback(
    (event: { nativeEvent: { layout: { width: number } } }) => {
      setWidth(event.nativeEvent.layout.width);
    },
    [],
  );
  const points = values.map((value, index) => ({
    x: values.length < 2 ? width / 2 : (index / (values.length - 1)) * width,
    y: height - 8 - ((value - minimum) / range) * (height - 16),
  }));
  return (
    <ThemedView style={{ gap: 7 }}>
      <ThemedText type={TextType.SM} style={{ color: theme.textTint }}>
        {title}
      </ThemedText>
      <View
        onLayout={onLayout}
        style={{
          height,
          overflow: "hidden",
          borderRadius: 14,
          backgroundColor: theme.surfaceVariant,
        }}
      >
        {[0.25, 0.5, 0.75].map((position) => (
          <View
            key={position}
            style={{
              position: "absolute",
              top: height * position,
              width: "100%",
              borderTopWidth: 1,
              borderColor: theme.outlineVariant,
            }}
          />
        ))}
        {points.slice(1).map((point, index) => {
          const previous = points[index];
          const dx = point.x - previous.x;
          const dy = point.y - previous.y;
          const length = Math.hypot(dx, dy);
          const angle = (Math.atan2(dy, dx) * 180) / Math.PI;
          return (
            <View
              key={index}
              style={{
                position: "absolute",
                left: (previous.x + point.x - length) / 2,
                top: (previous.y + point.y) / 2 - 1.5,
                width: length,
                height: 3,
                borderRadius: 2,
                backgroundColor: theme.primary,
                transform: [{ rotate: `${angle}deg` }],
              }}
            />
          );
        })}
      </View>
      <ThemedText type={TextType.XSM} style={{ color: theme.textTint }}>
        {unit}
      </ThemedText>
    </ThemedView>
  );
}

function ChartBar({
  label,
  value,
  maximum,
}: {
  label: string;
  value: number;
  maximum: number;
}) {
  const { theme } = useTheme();
  const barHeight = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(barHeight, {
      toValue: Math.max(0.03, value / maximum),
      duration: 240,
      useNativeDriver: false,
    }).start();
  }, [barHeight, maximum, value]);
  const height = barHeight.interpolate({
    inputRange: [0, 1],
    outputRange: [2, 70],
  });
  return (
    <ThemedView
      style={{
        flex: 1,
        minWidth: 0,
        alignItems: "center",
        justifyContent: "flex-end",
        gap: 5,
        backgroundColor: "transparent",
      }}
    >
      <View style={{ height: 70, justifyContent: "flex-end", width: "100%" }}>
        <Animated.View
          style={{
            width: "72%",
            height,
            alignSelf: "center",
            borderTopLeftRadius: 5,
            borderTopRightRadius: 5,
            backgroundColor: theme.primaryContainer,
          }}
        />
      </View>
      <ThemedText
        type={TextType.XSM}
        numberOfLines={1}
        style={{ color: theme.textTint, maxWidth: "100%" }}
      >
        {label}
      </ThemedText>
    </ThemedView>
  );
}
