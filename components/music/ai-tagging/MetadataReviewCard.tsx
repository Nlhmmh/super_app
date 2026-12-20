import CustomButton from "@/components/CustomButton";
import { TextType, ThemedText } from "@/components/ThemedText";
import { ThemedView } from "@/components/ThemedView";
import { useTheme } from "@/theme/ThemeContext";
import type { TaggingReviewItem } from "@/hooks/music/useMusicTagging";
import { getFilenameWithoutPath } from "@/services/music/ai-tagging/filenameNormalizer";
import { cleanMetadataValue, type TaggingConfidence } from "@/services/music/ai-tagging/musicTaggingTypes";
import { Ionicons } from "@expo/vector-icons";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { ActivityIndicator, TextInput, View } from "react-native";
import MusicTrackArtwork from "../MusicTrackArtwork";

type Props = {
  item: TaggingReviewItem;
  hasOverride: boolean;
  disabled?: boolean;
  onDraftChange: (
    key: string,
    patch: Partial<Pick<TaggingReviewItem, "draftTitle" | "draftArtist" | "draftAlbum" | "selected">>,
  ) => void;
  onApply: (item: TaggingReviewItem) => void;
  onReject: (item: TaggingReviewItem) => void;
  onRegenerate: (item: TaggingReviewItem) => void;
  onRestore: (item: TaggingReviewItem) => void;
};

const confidenceColor = (
  level: TaggingConfidence,
  theme: ReturnType<typeof useTheme>["theme"],
) =>
  level === "high"
    ? theme.primary
    : level === "medium"
      ? theme.accentBlue
      : level === "low"
        ? theme.error
        : theme.textTint;

function FieldRow({
  label,
  original,
  value,
  confidence,
  onChangeText,
  disabled,
}: {
  label: string;
  original: string | null;
  value: string;
  confidence?: TaggingConfidence;
  onChangeText: (text: string) => void;
  disabled?: boolean;
}) {
  const { t } = useTranslation();
  const { theme } = useTheme();
  const changed = cleanMetadataValue(value) !== original;
  return (
    <ThemedView style={{ gap: 2 }}>
      <ThemedView
        style={{
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 8,
        }}
      >
        <ThemedText type={TextType.SM} bold>
          {label}
        </ThemedText>
        {confidence && (
          <ThemedText
            type={TextType.XSM}
            style={{ color: confidenceColor(confidence, theme) }}
          >
            {t(`music.ai-tagger-confidence-${confidence}`)}
          </ThemedText>
        )}
      </ThemedView>
      <ThemedText type={TextType.XSM} style={{ color: theme.textTint }}>
        {original ?? t("music.ai-tagger-missing")}
      </ThemedText>
      <TextInput
        value={value}
        onChangeText={onChangeText}
        editable={!disabled}
        accessibilityLabel={label}
        placeholderTextColor={theme.textTint}
        style={{
          minHeight: 44,
          borderWidth: 1,
          borderRadius: 10,
          paddingHorizontal: 10,
          paddingVertical: 8,
          color: theme.onBackground,
          borderColor: changed ? theme.primary : theme.outlineVariant,
          backgroundColor: changed ? theme.primaryContainer : theme.surface,
        }}
      />
    </ThemedView>
  );
}

export default function MetadataReviewCard({
  item,
  hasOverride,
  disabled,
  onDraftChange,
  onApply,
  onReject,
  onRegenerate,
  onRestore,
}: Props) {
  const { t } = useTranslation();
  const { theme } = useTheme();
  const [applying, setApplying] = useState(false);
  const [regenerating, setRegenerating] = useState(false);
  const { track } = item;
  const busy = disabled || applying || regenerating;
  const statusLabel =
    item.status === "processing"
      ? t("music.ai-tagger-processing")
      : item.status === "failed"
        ? t("music.ai-tagger-failed")
        : item.status === "applied"
          ? t("music.ai-tagger-applied")
          : item.status === "rejected"
            ? t("music.ai-tagger-rejected")
            : item.status === "skipped"
              ? t("music.ai-tagger-skipped")
              : item.status === "cancelled"
                ? t("music.ai-tagger-cancelled")
                : item.source === "deterministic"
                  ? t("music.ai-tagger-source-filename")
                  : item.source === "cache"
                    ? t("music.ai-tagger-source-cache")
                    : item.source === "manual"
                      ? t("music.ai-tagger-source-manual")
                      : t("music.ai-tagger-source-ai");

  const runApply = async () => {
    setApplying(true);
    try {
      await onApply(item);
    } finally {
      setApplying(false);
    }
  };
  const runRegenerate = async () => {
    setRegenerating(true);
    try {
      await onRegenerate(item);
    } finally {
      setRegenerating(false);
    }
  };

  return (
    <ThemedView
      style={{
        gap: 10,
        borderWidth: 1,
        borderRadius: 16,
        borderColor: theme.outlineVariant,
        backgroundColor: theme.surface,
        padding: 12,
      }}
    >
      <ThemedView
        style={{ flexDirection: "row", alignItems: "center", gap: 10 }}
      >
        <MusicTrackArtwork
          uri={track.uri}
          artwork={track.artwork}
          size={48}
          borderRadius={8}
          recyclingKey={track.uri}
        />
        <ThemedView style={{ flex: 1, minWidth: 0 }}>
          <ThemedText bold oneLineMode>
            {getFilenameWithoutPath(track)}
          </ThemedText>
          <ThemedView
            style={{ flexDirection: "row", alignItems: "center", gap: 6 }}
          >
            <Ionicons
              name="sparkles-outline"
              size={14}
              color={theme.primary}
            />
            <ThemedText type={TextType.XSM} style={{ color: theme.textTint }}>
              {statusLabel}
              {item.errorCode && item.status === "failed"
                ? ` · ${t(`music.ai-tagger-error-${item.errorCode}`, {
                    defaultValue: t("music.ai-tagger-failed"),
                  })}`
                : ""}
            </ThemedText>
            {(busy || item.status === "processing" || item.status === "pending") && (
              <ActivityIndicator size="small" color={theme.primary} />
            )}
          </ThemedView>
        </ThemedView>
      </ThemedView>

      {(item.status === "suggested" || item.status === "applied" || item.source === "manual") && (
        <ThemedView style={{ gap: 10 }}>
          <FieldRow
            label={t("music.track-detail-title")}
            original={cleanMetadataValue(track.title)}
            value={item.draftTitle}
            confidence={item.suggestion?.confidence.title}
            disabled={busy || item.status === "applied"}
            onChangeText={(text) =>
              onDraftChange(item.key, { draftTitle: text })
            }
          />
          <FieldRow
            label={t("music.track-detail-artist")}
            original={cleanMetadataValue(track.artist)}
            value={item.draftArtist}
            confidence={item.suggestion?.confidence.artist}
            disabled={busy || item.status === "applied"}
            onChangeText={(text) =>
              onDraftChange(item.key, { draftArtist: text })
            }
          />
          <FieldRow
            label={t("music.track-detail-album")}
            original={cleanMetadataValue(track.album)}
            value={item.draftAlbum}
            confidence={item.suggestion?.confidence.album}
            disabled={busy || item.status === "applied"}
            onChangeText={(text) =>
              onDraftChange(item.key, { draftAlbum: text })
            }
          />
        </ThemedView>
      )}

      {item.status === "failed" && (
        <ThemedText type={TextType.ERROR}>
          {t("music.ai-tagger-failed-description")}
        </ThemedText>
      )}

      <ThemedView style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        {item.status === "suggested" && (
          <>
            <CustomButton
              title={t("music.ai-tagger-apply")}
              size="small"
              loading={applying}
              disabled={busy}
              onPress={() => void runApply()}
              style={{ minHeight: 44 }}
            />
            <CustomButton
              title={t("music.ai-tagger-reject")}
              variant="secondary"
              size="small"
              disabled={busy}
              onPress={() => void onReject(item)}
              style={{ minHeight: 44 }}
            />
            <CustomButton
              title={t("music.ai-tagger-regenerate")}
              variant="tertiary"
              size="small"
              loading={regenerating}
              disabled={busy}
              onPress={() => void runRegenerate()}
              style={{ minHeight: 44 }}
            />
          </>
        )}
        {item.status === "failed" && (
          <CustomButton
            title={t("music.ai-tagger-retry")}
            size="small"
            loading={regenerating}
            disabled={busy}
            onPress={() => void runRegenerate()}
            style={{ minHeight: 44 }}
          />
        )}
        {hasOverride && (
          <CustomButton
            title={t("music.ai-tagger-restore")}
            variant="secondary"
            size="small"
            disabled={busy}
            onPress={() => void onRestore(item)}
            style={{ minHeight: 44 }}
          />
        )}
        {(item.status === "applied" || item.status === "rejected") && (
          <View style={{ minHeight: 44, justifyContent: "center" }}>
            <ThemedText type={TextType.SM} style={{ color: theme.textTint }}>
              {statusLabel}
            </ThemedText>
          </View>
        )}
      </ThemedView>
    </ThemedView>
  );
}
