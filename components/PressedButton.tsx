import { useTheme } from "@/theme/ThemeContext";
import { useState } from "react";
import {
  TouchableOpacity,
  type TouchableOpacityProps,
  type ViewStyle,
} from "react-native";

type Props = TouchableOpacityProps;

export default function PressedButton({
  children,
  disabled = false,
  onPressIn,
  onPressOut,
  style,
  ...props
}: Props) {
  const { theme } = useTheme();
  const [pressed, setPressed] = useState(false);
  const isPressed = pressed && !disabled;
  const shadow: ViewStyle = {
    elevation: disabled ? 0 : isPressed ? 1 : 5,
    shadowColor: theme.shadow,
    shadowOffset: { width: 0, height: isPressed ? 1 : 4 },
    shadowOpacity: disabled ? 0 : isPressed ? 0.14 : 0.24,
    shadowRadius: isPressed ? 2 : 4,
  };

  return (
    <TouchableOpacity
      {...props}
      disabled={disabled}
      onPressIn={(event) => {
        setPressed(true);
        onPressIn?.(event);
      }}
      onPressOut={(event) => {
        setPressed(false);
        onPressOut?.(event);
      }}
      style={[style, shadow]}
    >
      {children}
    </TouchableOpacity>
  );
}
