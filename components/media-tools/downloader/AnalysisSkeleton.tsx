import { useTheme } from "@/theme/ThemeContext";
import { View } from "react-native";

/** Static placeholder blocks shown while analysis runs (no looping motion). */
export default function AnalysisSkeleton() {
  const { theme } = useTheme();
  const block = (height: number, width: `${number}%`, radius = 10) => (
    <View
      style={{
        height,
        width,
        borderRadius: radius,
        backgroundColor: theme.secondaryContainer,
      }}
    />
  );
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{ gap: 12 }}
    >
      <View
        style={{
          borderRadius: 20,
          overflow: "hidden",
          backgroundColor: theme.surfaceVariant,
        }}
      >
        <View
          style={{
            aspectRatio: 16 / 9,
            backgroundColor: theme.secondaryContainer,
            opacity: 0.7,
          }}
        />
        <View style={{ padding: 14, gap: 8 }}>
          {block(16, "85%")}
          {block(12, "45%")}
        </View>
      </View>
      {block(44, "100%", 14)}
      <View style={{ flexDirection: "row", gap: 8 }}>
        {[0, 1, 2].map((index) => (
          <View key={index} style={{ flex: 1 }}>
            {block(58, "100%", 14)}
          </View>
        ))}
      </View>
    </View>
  );
}
