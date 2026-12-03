import { DarkTheme, LightTheme } from "@/theme/theme";
import { useTheme } from "@/theme/ThemeContext";

export function useThemeColor(
  props: { light?: string; dark?: string },
  colorName: keyof typeof LightTheme & keyof typeof DarkTheme,
) {
  const { theme, scheme } = useTheme();
  const colorScheme = scheme;
  const colorFromProps = props[colorScheme];
  if (colorFromProps) {
    return colorFromProps;
  } else {
    return theme[colorName];
  }
}
