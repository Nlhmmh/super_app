export type TextButtonVariant =
  "primary" | "secondary" | "tertiary" | "outline" | "subtle" | "destructive";

export type IconButtonVariant =
  "primary" | "secondary" | "tertiary" | "outline" | "subtle" | "destructive";

export type ButtonSize = "small" | "medium" | "large";

type ButtonTheme = {
  primaryContainer: string;
  onPrimaryContainer: string;
  secondaryContainer: string;
  onSecondaryContainer: string;
  tertiaryContainer: string;
  onTertiaryContainer: string;
  errorContainer: string;
  onErrorContainer: string;
  surface: string;
  onSurface: string;
  surfaceVariant: string;
  onSurfaceVariant: string;
  outline: string;
  outlineVariant: string;
};

export type ButtonPalette = {
  backgroundColor: string;
  foregroundColor: string;
  borderColor: string;
  pressedBackgroundColor: string;
  hasBorder: boolean;
};

export const BUTTON_SHADOW = {
  elevation: 2,
  pressedElevation: 1,
  offsetY: 2,
  pressedOffsetY: 1,
  opacity: 0.14,
  pressedOpacity: 0.1,
  radius: 3,
  pressedRadius: 2,
} as const;

export function getButtonPalette(
  theme: ButtonTheme,
  variant: TextButtonVariant = "primary",
  selected = false,
): ButtonPalette {
  let palette: Omit<ButtonPalette, "pressedBackgroundColor">;

  switch (variant) {
    case "secondary":
      palette = {
        backgroundColor: theme.secondaryContainer,
        foregroundColor: theme.onSecondaryContainer,
        borderColor: "transparent",
        hasBorder: false,
      };
      break;
    case "tertiary":
      palette = {
        backgroundColor: theme.tertiaryContainer,
        foregroundColor: theme.onTertiaryContainer,
        borderColor: "transparent",
        hasBorder: false,
      };
      break;
    case "outline":
      palette = {
        backgroundColor: theme.surface,
        foregroundColor: theme.onSurface,
        borderColor: theme.outline,
        hasBorder: true,
      };
      break;
    case "subtle":
      palette = {
        backgroundColor: "transparent",
        foregroundColor: theme.onSurfaceVariant,
        borderColor: "transparent",
        hasBorder: false,
      };
      break;
    case "destructive":
      palette = {
        backgroundColor: theme.errorContainer,
        foregroundColor: theme.onErrorContainer,
        borderColor: theme.errorContainer,
        hasBorder: true,
      };
      break;
    case "primary":
    default:
      palette = {
        backgroundColor: theme.primaryContainer,
        foregroundColor: theme.onPrimaryContainer,
        borderColor: "transparent",
        hasBorder: false,
      };
      break;
  }

  return {
    ...palette,
    borderColor: selected ? theme.outline : palette.borderColor,
    hasBorder: selected || palette.hasBorder,
    pressedBackgroundColor:
      variant === "subtle" ? theme.surfaceVariant : palette.backgroundColor,
  };
}

export function getButtonSize(size: ButtonSize = "medium") {
  switch (size) {
    case "small":
      return { minHeight: 44, horizontalPadding: 12, radius: 12 };
    case "large":
      return { minHeight: 52, horizontalPadding: 20, radius: 16 };
    case "medium":
    default:
      return { minHeight: 48, horizontalPadding: 16, radius: 14 };
  }
}
