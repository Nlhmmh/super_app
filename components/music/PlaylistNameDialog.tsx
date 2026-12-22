import CustomModal from "@/components/CustomModal";
import { useTheme } from "@/theme/ThemeContext";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { TextInput } from "react-native";

const PLAYLIST_NAME_MAX_LENGTH = 60;

/**
 * Shared create/rename playlist dialog with the existing name validation.
 * Persistence stays with the caller (`onSubmit`), so the playlist screen and
 * the Music Player selector use exactly the same rules.
 */
export default function PlaylistNameDialog({
  open,
  mode,
  initialName = "",
  busy = false,
  externalError,
  onClose,
  onSubmit,
}: {
  open: boolean;
  mode: "create" | "rename";
  initialName?: string;
  busy?: boolean;
  externalError?: string;
  onClose: () => void;
  onSubmit: (name: string) => void;
}) {
  const { t } = useTranslation();
  const { theme } = useTheme();
  const [name, setName] = useState(initialName);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open) return;
    setName(initialName);
    setError("");
  }, [initialName, open]);

  const submit = () => {
    const trimmed = name.trim();
    if (!trimmed) {
      setError(t("music.playlist-name-required"));
      return;
    }
    if (trimmed.length > PLAYLIST_NAME_MAX_LENGTH) {
      setError(t("music.playlist-name-too-long"));
      return;
    }
    onSubmit(trimmed);
  };

  return (
    <CustomModal
      open={open}
      onClose={onClose}
      centered
      flexStart
      title={
        mode === "rename"
          ? t("music.rename-playlist")
          : t("music.create-playlist")
      }
      buttonTitle={
        mode === "rename" ? t("music.save-playlist-name") : t("music.create")
      }
      buttonLoading={busy}
      errMsg={error || externalError}
      onConfirm={submit}
      body={
        <TextInput
          value={name}
          onChangeText={(value) => {
            setName(value);
            setError("");
          }}
          placeholder={t("music.playlist-name-placeholder")}
          placeholderTextColor={theme.outline}
          maxLength={PLAYLIST_NAME_MAX_LENGTH}
          autoFocus
          returnKeyType="done"
          onSubmitEditing={submit}
          style={{
            color: theme.text,
            borderColor: theme.outline,
            borderWidth: 1,
            borderRadius: 14,
            paddingHorizontal: 14,
            paddingVertical: 12,
          }}
        />
      }
    />
  );
}
