import { TextType, ThemedText } from "@/components/ThemedText";
import { ThemedView } from "@/components/ThemedView";
import { useTheme } from "@/theme/ThemeContext";
import { Ionicons } from "@expo/vector-icons";
import type { ReactNode } from "react";

export default function InfoSection({
  title,
  icon,
  children,
}: {
  title: string;
  icon: keyof typeof Ionicons.glyphMap;
  children: ReactNode;
}) {
  const { theme } = useTheme();
  return (
    <ThemedView
      style={{
        padding: 16,
        gap: 12,
        borderWidth: 1,
        borderColor: theme.outlineVariant,
        borderRadius: 20,
        backgroundColor: theme.surface,
      }}
    >
      <ThemedView
        style={{
          flexDirection: "row",
          alignItems: "center",
          gap: 10,
          backgroundColor: "transparent",
        }}
      >
        <ThemedView
          style={{
            width: 38,
            height: 38,
            alignItems: "center",
            justifyContent: "center",
            borderRadius: 13,
            backgroundColor: theme.primaryContainer,
          }}
        >
          <Ionicons name={icon} size={21} color={theme.onPrimaryContainer} />
        </ThemedView>
        <ThemedText type={TextType.L} bold style={{ flex: 1 }}>
          {title}
        </ThemedText>
      </ThemedView>
      <ThemedView style={{ gap: 6, backgroundColor: "transparent" }}>
        {children}
      </ThemedView>
    </ThemedView>
  );
}
