import { useThemeColor } from "@/theme/useThemeColor";
import { View, type ViewProps } from "react-native";

export type ThemedViewProps = ViewProps & {
  lightColor?: string;
  darkColor?: string;
  useTheme?: boolean;
};

export function ThemedView({
  style,
  lightColor,
  darkColor,
  useTheme = false,
  ...otherProps
}: ThemedViewProps) {
  const backgroundColor = useThemeColor(
    { light: lightColor, dark: darkColor },
    "background",
  );
  const themedColor = useTheme ? backgroundColor : undefined;
  return (
    <View
      style={[
        typeof themedColor === "string"
          ? { backgroundColor: themedColor }
          : undefined,
        style,
      ]}
      {...otherProps}
    />
  );
}
