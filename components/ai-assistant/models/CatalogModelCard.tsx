import CustomButton from "@/components/CustomButton";
import ProgressBar from "@/components/ProgressBar";
import { TextType, ThemedText } from "@/components/ThemedText";
import { ThemedView } from "@/components/ThemedView";
import { type AiModelCatalogEntry } from "@/services/ai-assistant/models/ModelCatalog";
import {
  formatFileSize,
  formatRecommendedMemory,
} from "@/utils/ai-assistant/formatFileSize";
import type {
  AiInferenceStatus,
  AiModelRecord,
} from "@/utils/ai-assistant/types";
import { useTranslation } from "react-i18next";
import { Linking, View } from "react-native";
import { useTheme } from "@/theme/ThemeContext";

import type { ModelDownloadProgress } from "@/services/ai-assistant/models/ModelManager";
import {
  getModelCompatibility,
  hasInsufficientModelStorage,
} from "@/services/ai-assistant/models/modelCompatibility";

export function CatalogModelCard({
  entry,
  record,
  isActive,
  busy,
  status,
  progress,
  availableStorage,
  memory,
  architectures,
  onPause,
  onCancel,
  onResume,
  onActivate,
  onDownload,
  onRemove,
}: {
  entry: AiModelCatalogEntry;
  record?: AiModelRecord;
  isActive: boolean;
  busy: boolean;
  status: AiInferenceStatus;
  progress: ModelDownloadProgress | null;
  availableStorage: number;
  memory: number | null;
  architectures: string[] | null;
  onPause: () => void;
  onCancel: () => void;
  onResume: () => void;
  onActivate: () => void;
  onDownload: () => void;
  onRemove: () => void;
}) {
  const { t } = useTranslation();
  const { theme } = useTheme();
  const modelCompatibility = getModelCompatibility(
    entry,
    memory,
    record ? Number.MAX_SAFE_INTEGER : availableStorage,
    architectures,
  );
  const originalName =
    entry.originalName ?? `${entry.family} ${entry.parameterCount}`;
  return (
    <ModelCard isActive={isActive}>
      <View style={{ gap: 4 }}>
        <ThemedText type={TextType.L} bold>
          {entry.name}
        </ThemedText>
        <ThemedText
          type={TextType.SM}
          style={{ color: theme.onSurfaceVariant }}
        >
          {originalName}
        </ThemedText>
      </View>
      <ThemedText type={TextType.SM}>{entry.description}</ThemedText>
      <ThemedText type={TextType.XSM}>
        {entry.parameterCount} · {entry.quantization} ·{" "}
        {formatFileSize(entry.fileSize)} ·{" "}
        {formatRecommendedMemory(entry.recommendedMemoryMb)}
      </ThemedText>
      <ThemedText type={TextType.XSM}>
        {entry.license} ·{" "}
        {t("aiAssistant.modelContext", {
          tokens: entry.contextLength.toLocaleString(),
        })}
      </ThemedText>
      <ThemedText type={TextType.XSM}>
        {t("aiAssistant.defaultModelConfig", {
          context: entry.defaultContextLength.toLocaleString(),
          output: entry.defaultMaxOutputTokens.toLocaleString(),
        })}
      </ThemedText>
      <ThemedText type={TextType.XSM}>{entry.filename}</ThemedText>
      <ThemedText type={TextType.XSM}>
        {t("aiAssistant.modelLanguages")}: {entry.supportedLanguages.join(", ")}
      </ThemedText>
      {entry.candidate ? (
        <ThemedText
          type={TextType.XSM}
          style={{ color: theme.onSurfaceVariant }}
        >
          {t("aiAssistant.candidateModel")}
        </ThemedText>
      ) : null}
      <ThemedText
        type={TextType.XSM}
        style={{
          color:
            modelCompatibility === "incompatible"
              ? theme.error
              : theme.onSurfaceVariant,
        }}
      >
        {t(`aiAssistant.compatibility.${modelCompatibility}`)}
      </ThemedText>
      <ThemedText type={TextType.XSM}>
        {record?.status === "installed" || isActive
          ? t("aiAssistant.installed")
          : t("aiAssistant.available")}
        {isActive ? ` · ${t("aiAssistant.activeModel")}` : ""}
      </ThemedText>
      {record?.status === "failed" && record.error ? (
        <ThemedText type={TextType.XSM} style={{ color: theme.error }}>
          {record.error}
        </ThemedText>
      ) : null}
      {busy || record?.status === "downloading" ? (
        <View style={{ gap: 6 }}>
          <ProgressBar
            value={
              progress && progress.totalBytes > 0
                ? progress.downloadedBytes / progress.totalBytes
                : 0
            }
            accessibilityLabel={t("aiAssistant.modelDownloadProgress")}
          />
          <ThemedText type={TextType.XSM}>
            {progress && progress.totalBytes > 0
              ? `${formatFileSize(progress.downloadedBytes)} / ${formatFileSize(progress.totalBytes)}`
              : t("aiAssistant.preparing")}
          </ThemedText>
          {progress?.bytesPerSecond ? (
            <ThemedText type={TextType.XSM}>
              {t("aiAssistant.downloadRate", {
                rate: `${formatFileSize(progress.bytesPerSecond)}/s`,
                remaining:
                  progress.estimatedSecondsRemaining === null
                    ? "—"
                    : `${Math.ceil(progress.estimatedSecondsRemaining / 60)} min`,
              })}
            </ThemedText>
          ) : null}
        </View>
      ) : null}
      {record?.status === "downloading" ? (
        <View style={{ flexDirection: "row", gap: 8 }}>
          <CustomButton
            title={t("aiAssistant.pauseDownload")}
            onPress={onPause}
            variant="secondary"
            style={{ flex: 1 }}
          />
          <CustomButton
            title={t("aiAssistant.cancelDownload")}
            onPress={onCancel}
            variant="tertiary"
            style={{ flex: 1 }}
          />
        </View>
      ) : record?.status === "paused" ? (
        <View style={{ flexDirection: "row", gap: 8 }}>
          <CustomButton
            title={t("aiAssistant.resumeDownload")}
            onPress={onResume}
            loading={busy}
            disabled={busy}
            variant="primary"
            style={{ flex: 1 }}
          />
          <CustomButton
            title={t("aiAssistant.cancelDownload")}
            onPress={onCancel}
            variant="tertiary"
            style={{ flex: 1 }}
          />
        </View>
      ) : record?.status === "installed" || isActive ? (
        <CustomButton
          title={
            isActive ? t("aiAssistant.activeModel") : t("aiAssistant.useModel")
          }
          onPress={onActivate}
          disabled={
            isActive || busy || status === "loading" || status === "unloading"
          }
          variant={isActive ? "secondary" : "primary"}
          stretch
        />
      ) : (
        <CustomButton
          title={
            record?.status === "failed"
              ? t("aiAssistant.retry")
              : t("aiAssistant.downloadModel")
          }
          onPress={onDownload}
          loading={busy}
          disabled={
            busy ||
            (!record &&
              hasInsufficientModelStorage(entry.fileSize, availableStorage))
          }
          stretch
        />
      )}
      {record &&
      record.status !== "downloading" &&
      record.status !== "paused" ? (
        <CustomButton
          title={
            isActive
              ? t("aiAssistant.unloadModel")
              : t("aiAssistant.deleteModel")
          }
          disabled={status === "loading" || status === "unloading"}
          onPress={onRemove}
          variant={isActive ? "secondary" : "tertiary"}
          stretch
        />
      ) : null}
      <CustomButton
        title={t("aiAssistant.modelDetails")}
        onPress={() => void Linking.openURL(entry.repositoryUrl)}
        variant="secondary"
        stretch
      />
    </ModelCard>
  );
}

export function CustomModelCard({
  model,
  isActive,
  status,
  onActivate,
  onRemove,
}: {
  model: AiModelRecord;
  isActive: boolean;
  status: AiInferenceStatus;
  onActivate: () => void;
  onRemove: () => void;
}) {
  const { t } = useTranslation();
  return (
    <ModelCard isActive={isActive}>
      <ThemedText type={TextType.L} bold>
        {model.name}
      </ThemedText>
      <ThemedText type={TextType.SM}>
        GGUF · {model.quantization} · {formatFileSize(model.fileSize)}
      </ThemedText>
      <ThemedText type={TextType.XSM}>
        {t("aiAssistant.compatibility.unknown")}
      </ThemedText>
      <CustomButton
        title={
          isActive ? t("aiAssistant.activeModel") : t("aiAssistant.useModel")
        }
        onPress={onActivate}
        disabled={isActive || status === "loading" || status === "unloading"}
        variant={isActive ? "secondary" : "primary"}
        stretch
      />
      <CustomButton
        title={t("aiAssistant.deleteModel")}
        disabled={status === "loading" || status === "unloading"}
        onPress={onRemove}
        variant="tertiary"
        stretch
      />
    </ModelCard>
  );
}

function ModelCard({
  isActive,
  children,
}: {
  isActive: boolean;
  children: React.ReactNode;
}) {
  const { theme } = useTheme();
  return (
    <ThemedView
      style={{
        gap: 10,
        padding: 14,
        borderRadius: 18,
        borderWidth: 1,
        borderColor: isActive ? theme.primary : theme.outlineVariant,
      }}
    >
      {children}
    </ThemedView>
  );
}
