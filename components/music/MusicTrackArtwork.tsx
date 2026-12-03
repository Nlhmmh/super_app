import { ThemedView } from "@/components/ThemedView";
import { useTheme } from "@/theme/ThemeContext";
import { Ionicons } from "@expo/vector-icons";
import { Image } from "expo-image";
import { useMemo } from "react";

type MusicTrackArtworkProps = {
  uri: string;
  artwork?: string;
  size: number | "100%";
  borderRadius?: number;
  recyclingKey?: string;
  active?: boolean;
};

const hashTrack = (value: string) => {
  let hash = 0;
  for (let index = 0; index < value.length; index += 1) {
    hash = (hash * 31 + value.charCodeAt(index)) >>> 0;
  }
  return hash;
};

export default function MusicTrackArtwork({
  uri,
  artwork,
  size,
  borderRadius = 12,
  recyclingKey,
  active = false,
}: MusicTrackArtworkProps) {
  const { theme } = useTheme();
  const fallbackIndex = useMemo(() => hashTrack(uri) % 3, [uri]);
  const style = { width: size, height: size, borderRadius };
  const fallbackColor =
    fallbackIndex === 0
      ? theme.secondaryContainer
      : fallbackIndex === 1
        ? theme.surfaceVariant
        : theme.primaryContainer;
  const fallbackTextColor =
    fallbackIndex === 1 ? theme.onSurfaceVariant : theme.onSecondaryContainer;

  if (artwork) {
    return (
      <Image
        source={{ uri: artwork }}
        style={style}
        contentFit="cover"
        cachePolicy="memory-disk"
        recyclingKey={recyclingKey ?? uri}
      />
    );
  }

  return (
    <ThemedView
      style={[
        style,
        {
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: fallbackColor,
        },
      ]}
    >
      <Ionicons
        name={
          fallbackIndex === 0
            ? "musical-notes"
            : fallbackIndex === 1
              ? "radio-outline"
              : "musical-note"
        }
        size={Math.min(typeof size === "number" ? size * 0.42 : 32, 44)}
        color={active ? theme.primary : fallbackTextColor}
      />
    </ThemedView>
  );
}
