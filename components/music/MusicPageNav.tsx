import PressedButton from "@/components/PressedButton";
import { ThemedText } from "@/components/ThemedText";
import { ThemedView } from "@/components/ThemedView";
import { useTheme } from "@/theme/ThemeContext";
import { Ionicons } from "@expo/vector-icons";
import { router, usePathname } from "expo-router";
import { useTranslation } from "react-i18next";

const LINKS = [
  { route: "/music/playlists", icon: "albums-outline", key: "playlists" },
  { route: "/music/insights", icon: "stats-chart-outline", key: "insights" },
] as const;

export default function MusicPageNav() {
  const { theme } = useTheme();
  const { t } = useTranslation();
  const pathname = usePathname();

  return (
    <ThemedView style={{ flexDirection: "row", gap: 8, marginBottom: 12 }}>
      {LINKS.map(({ route, icon, key }) => {
        const selected = pathname === route;
        return (
          <PressedButton
            key={route}
            accessibilityRole="button"
            accessibilityState={{ selected }}
            onPress={() => router.push(route)}
            style={{
              flex: 1,
              minHeight: 40,
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "center",
              gap: 5,
              paddingHorizontal: 8,
              borderRadius: 16,
              backgroundColor: selected
                ? theme.primaryContainer
                : theme.secondaryContainer,
            }}
          >
            <Ionicons
              name={icon}
              size={17}
              color={
                selected ? theme.onPrimaryContainer : theme.onSecondaryContainer
              }
            />
            <ThemedText
              numberOfLines={1}
              style={{
                color: selected
                  ? theme.onPrimaryContainer
                  : theme.onSecondaryContainer,
                fontSize: 12,
                fontWeight: "700",
              }}
            >
              {t(`music.${key}`)}
            </ThemedText>
          </PressedButton>
        );
      })}
    </ThemedView>
  );
}
