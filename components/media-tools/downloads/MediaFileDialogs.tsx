import { TextType, ThemedText } from "@/components/ThemedText";
import { useDownloadManager } from "@/contexts/DownloadManagerContext";
import type { MediaDownload } from "@/services/media-tools/mediaDatabase";
import { useTheme } from "@/theme/ThemeContext";
import {
  buildRenamedFilename,
  getFileExtension,
  getFilenameStem,
  getKnownFileSize,
} from "@/utils/media-tools/downloadsView";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { TextInput, View } from "react-native";
import { formatBytes } from "../mediaShared";
import {
  DetailRows,
  formatDateTime,
  MediaDialog,
  sourceHost,
} from "./shared";

/**
 * Rename dialog for a downloaded file. Only the stem is editable; the
 * extension is kept. Used by the Library and the Video Player.
 */
export function RenameMediaDialog({
  item,
  onClose,
}: {
  /** The file to rename; null closes the dialog. */
  item: MediaDownload | null;
  onClose: () => void;
}) {
  // Keyed per file so the field starts from that file's current name.
  return <RenameForm key={item?.id ?? ""} item={item} onClose={onClose} />;
}

function RenameForm({
  item,
  onClose,
}: {
  item: MediaDownload | null;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const { theme } = useTheme();
  const manager = useDownloadManager();
  const [text, setText] = useState(() =>
    item ? getFilenameStem(item.filename) : "",
  );
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    if (!item) return;
    const nextName = buildRenamedFilename(text, item.filename);
    if (!nextName) {
      setError(t("mediaTools.downloadsUi.renameRequired"));
      return;
    }
    if (nextName === item.filename) {
      onClose();
      return;
    }
    setBusy(true);
    try {
      await manager.rename(item.id, nextName);
      onClose();
    } catch (renameError) {
      console.error("Could not rename downloaded media:", renameError);
      setError(
        renameError instanceof Error && renameError.message
          ? renameError.message
          : t("mediaTools.renameFailed"),
      );
    } finally {
      setBusy(false);
    }
  };

  const extension = item ? getFileExtension(item.filename) : null;
  return (
    <MediaDialog
      open={item !== null}
      onClose={onClose}
      icon="create-outline"
      title={t("mediaTools.downloadsUi.renameTitle")}
      description={
        extension
          ? t("mediaTools.downloadsUi.renameKeepsExtension", {
              extension: `.${extension.toLowerCase()}`,
            })
          : undefined
      }
      confirmLabel={t("mediaTools.save")}
      onConfirm={() => void submit()}
      busy={busy}
    >
      <View style={{ gap: 6 }}>
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            borderWidth: 1,
            borderColor: error ? theme.error : theme.outline,
            borderRadius: 14,
            paddingHorizontal: 14,
          }}
        >
          <TextInput
            accessibilityLabel={t("mediaTools.fileName")}
            value={text}
            onChangeText={(value) => {
              setText(value);
              setError("");
            }}
            autoFocus
            selectTextOnFocus
            returnKeyType="done"
            onSubmitEditing={() => void submit()}
            placeholder={t("mediaTools.fileName")}
            placeholderTextColor={theme.textTint}
            style={{ flex: 1, minHeight: 48, color: theme.text }}
          />
          {extension ? (
            <ThemedText type={TextType.SM} style={{ color: theme.textTint }}>
              .{extension.toLowerCase()}
            </ThemedText>
          ) : null}
        </View>
        {error ? (
          <ThemedText
            type={TextType.SM}
            accessibilityLiveRegion="assertive"
            style={{ color: theme.error }}
          >
            {error}
          </ThemedText>
        ) : null}
      </View>
    </MediaDialog>
  );
}

/** Read-only file details for a downloaded file. */
export function MediaDetailsDialog({
  item,
  onClose,
  extraRows = [],
}: {
  item: MediaDownload | null;
  onClose: () => void;
  /** Additional known facts (e.g. resolution, duration from the player). */
  extraRows?: readonly { label: string; value: string | null | undefined }[];
}) {
  const { t, i18n } = useTranslation();
  const size = item ? getKnownFileSize(item) : null;
  return (
    <MediaDialog
      open={item !== null}
      onClose={onClose}
      icon="information-circle-outline"
      title={t("mediaTools.downloadsUi.fileDetails")}
    >
      {item ? (
        <DetailRows
          rows={[
            { label: t("mediaTools.fileName"), value: item.filename },
            {
              label: t("mediaTools.downloadsUi.mediaType"),
              value:
                item.mediaType === "audio"
                  ? t("mediaTools.audio")
                  : t("mediaTools.video"),
            },
            { label: t("mediaTools.format"), value: getFileExtension(item.filename) },
            {
              label: t("mediaTools.downloadsUi.fileSize"),
              value: size !== null ? formatBytes(size) : null,
            },
            ...extraRows,
            {
              label: t("mediaTools.downloadsUi.mimeType"),
              value: item.mimeType,
            },
            {
              label: t("mediaTools.downloadsUi.downloadedOn"),
              value: formatDateTime(
                item.completedAt ?? item.createdAt,
                i18n.language,
              ),
            },
            {
              label: t("mediaTools.downloadsUi.source"),
              value:
                item.provider === "youtube"
                  ? t("mediaTools.sourceYoutube")
                  : sourceHost(item.sourceUrl),
            },
          ]}
        />
      ) : null}
    </MediaDialog>
  );
}
