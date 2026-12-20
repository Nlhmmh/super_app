import { ThemedText, TextType } from "@/components/ThemedText";
import { ThemedView } from "@/components/ThemedView";
import { useTheme } from "@/theme/ThemeContext";
import type { TaggingProgress as TaggingProgressValue } from "@/services/music/ai-tagging/musicTaggingQueue";
import { useTranslation } from "react-i18next";
import { View } from "react-native";

export default function TaggingProgress({
  progress,
}: {
  progress: TaggingProgressValue;
}) {
  const { t } = useTranslation();
  const { theme } = useTheme();
  const ratio =
    progress.total > 0 ? Math.min(1, progress.processed / progress.total) : 0;
  return (
    <ThemedView style={{ gap: 6, paddingVertical: 8 }}>
      <ThemedText type={TextType.SM}>
        {t("music.ai-tagger-progress", {
          processed: progress.processed,
          total: progress.total,
          succeeded: progress.succeeded,
          failed: progress.failed,
        })}
      </ThemedText>
      <View
        accessibilityRole="progressbar"
        accessibilityValue={{
          min: 0,
          max: progress.total,
          now: progress.processed,
          text: t("music.ai-tagger-progress", {
            processed: progress.processed,
            total: progress.total,
            succeeded: progress.succeeded,
            failed: progress.failed,
          }),
        }}
        style={{
          height: 8,
          borderRadius: 4,
          backgroundColor: theme.surfaceVariant,
          overflow: "hidden",
        }}
      >
        <View
          style={{
            height: "100%",
            width: `${Math.round(ratio * 100)}%`,
            backgroundColor: theme.primary,
          }}
        />
      </View>
    </ThemedView>
  );
}
