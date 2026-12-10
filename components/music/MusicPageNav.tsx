import CommonButton from "@/components/CommonButton";
import { TextType } from "@/components/ThemedText";
import { ThemedView } from "@/components/ThemedView";
import { router, usePathname } from "expo-router";
import { useTranslation } from "react-i18next";

const LINKS = [
  { route: "/music/playlists", icon: "albums-outline", key: "playlists" },
  { route: "/music/insights", icon: "stats-chart-outline", key: "insights" },
] as const;

export default function MusicPageNav() {
  const { t } = useTranslation();
  const pathname = usePathname();

  return (
    <ThemedView style={{ flexDirection: "row", gap: 8, marginBottom: 12 }}>
      {LINKS.map(({ route, icon, key }) => {
        const selected = pathname === route;
        return (
          <CommonButton
            key={route}
            iconName={icon}
            text={t(`music.${key}`)}
            textType={TextType.XSM}
            variant={selected ? "primary" : "secondary"}
            selected={selected}
            accessibilityLabel={t(`music.${key}`)}
            onPress={() => router.push(route)}
            style={{
              flex: 1,
              minHeight: 44,
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "center",
              gap: 5,
              paddingHorizontal: 8,
            }}
            iconSize={17}
          />
        );
      })}
    </ThemedView>
  );
}
