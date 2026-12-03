import PressedButton from "@/components/PressedButton";
import { useTheme } from "@/theme/ThemeContext";
import { Ionicons } from "@expo/vector-icons";
import type { TouchableOpacityProps } from "react-native";
import Loading from "./Loading";
import { ThemedView } from "./ThemedView";

const IconButton = ({
  isOn,
  onIcon,
  offIcon,
  size = 24,
  color,
  style,
  loading,
  onPress,
  touchTargetSize = size,
}: TouchableOpacityProps & {
  isOn?: boolean;
  onIcon: keyof typeof Ionicons.glyphMap;
  offIcon: keyof typeof Ionicons.glyphMap;
  size?: number;
  color?: string;
  loading?: boolean;
  onPress: () => void;
  touchTargetSize?: number;
}) => {
  const { theme } = useTheme();
  return (
    <PressedButton
      onPress={() => onPress()}
      style={[
        style,
        {
          minWidth: touchTargetSize,
          minHeight: touchTargetSize,
          alignItems: "center",
          justifyContent: "center",
        },
      ]}
      activeOpacity={0.9}
    >
      {loading ? (
        <ThemedView
          style={{
            width: size * 0.75,
            height: size * 0.75,
            justifyContent: "center",
            alignItems: "center",
            borderRadius: "100%",
            backgroundColor: color ? color : theme.onPrimaryContainer,
          }}
        >
          <Loading size="small" />
        </ThemedView>
      ) : (
        <Ionicons
          name={isOn ? onIcon : offIcon}
          size={size}
          color={color ? color : theme.onPrimaryContainer}
        />
      )}
    </PressedButton>
  );
};

export default IconButton;
