import { useTheme } from "@/theme/ThemeContext";
import { StyleSheet, View } from "react-native";

type ProgressBarProps = {
  value: number;
  accessibilityLabel?: string;
};

export default function ProgressBar({
  value,
  accessibilityLabel,
}: ProgressBarProps) {
  const { theme } = useTheme();
  const progress = Math.min(1, Math.max(0, value));

  return (
    <View
      accessibilityRole="progressbar"
      accessibilityLabel={accessibilityLabel}
      accessibilityValue={{ min: 0, max: 100, now: Math.round(progress * 100) }}
      style={[
        styles.track,
        {
          backgroundColor: theme.surfaceVariant,
          borderColor: theme.outlineVariant,
        },
      ]}
    >
      <View
        style={[
          styles.fill,
          {
            width: `${progress * 100}%`,
            backgroundColor: theme.primary,
          },
        ]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  track: {
    height: 10,
    width: "100%",
    overflow: "hidden",
    borderRadius: 5,
    borderWidth: 1,
  },
  fill: {
    height: "100%",
    borderRadius: 4,
  },
});
