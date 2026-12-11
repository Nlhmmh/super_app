import BackBtnWithTitle from "@/components/BackBtnWithTitle";
import CustomButton from "@/components/CustomButton";
import CustomScrollView from "@/components/CustomScrollView";
import ProgressBar from "@/components/ProgressBar";
import { TextType, ThemedText } from "@/components/ThemedText";
import { ThemedView } from "@/components/ThemedView";
import { useAIAssistant } from "@/contexts/AIAssistantContext";
import {
  AI_MODEL_CATALOG,
  type AiModelCatalogEntry,
} from "@/services/ai-assistant/models/ModelCatalog";
import {
  formatFileSize,
  formatRecommendedMemory,
} from "@/utils/ai-assistant/formatFileSize";
import type { AiModelRecord } from "@/utils/ai-assistant/types";
import { Paths } from "expo-file-system";
import * as Device from "expo-device";
import * as DocumentPicker from "expo-document-picker";
import * as Network from "expo-network";
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Alert,
  Linking,
  TextInput,
  View,
} from "react-native";
import { useTheme } from "@/theme/ThemeContext";

const PRIMARY_MODEL_IDS = new Set([
  "qwen3-0.6b-q4-k-m",
  "qwen3.5-2b-q4-k-m",
  "qwen3.5-4b-q4-k-m",
  "qwen3.5-9b-q4-k-m",
]);

function compatibility(
  entry: AiModelCatalogEntry,
  totalMemory: number | null,
  availableStorage: number,
  architectures: string[] | null,
): "recommended" | "resourceIntensive" | "incompatible" | "unknown" {
  if (availableStorage < entry.fileSize) return "incompatible";
  if (architectures) {
    const supported = architectures.some((architecture) => {
      const normalized = architecture.toLowerCase();
      return (
        normalized.includes("arm64") ||
        normalized.includes("aarch64") ||
        normalized.includes("x86-64") ||
        normalized.includes("x86_64")
      );
    });
    if (!supported) return "incompatible";
  }
  if (totalMemory === null || architectures === null) return "unknown";
  const memoryMb = totalMemory / (1024 * 1024);
  if (memoryMb >= entry.recommendedMemoryMb * 1.25) return "recommended";
  return "resourceIntensive";
}

export default function AIModelsScreen() {
  const { t } = useTranslation();
  const { theme } = useTheme();
  const {
    models,
    activeModel,
    settings,
    status,
    modelDownloadProgress,
    loadModel,
    unloadModel,
    stopGeneration,
    refreshModels,
    resetModelDownloadProgress,
    modelManager,
  } = useAIAssistant();
  const [busyModelId, setBusyModelId] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [error, setError] = useState("");
  const searchQuery = search.trim().toLocaleLowerCase();

  const catalogMatches = useMemo(() => {
    return AI_MODEL_CATALOG.filter((entry) => {
      if (!searchQuery) return true;
      return [
        entry.name,
        entry.family,
        entry.parameterCount,
        entry.quantization,
        entry.description,
      ].some((value) => value.toLocaleLowerCase().includes(searchQuery));
    });
  }, [searchQuery]);
  const primaryModels = catalogMatches.filter((entry) =>
    PRIMARY_MODEL_IDS.has(entry.id) &&
    !models.some((model) => model.id === entry.id),
  );
  const alternativeModels = catalogMatches.filter(
    (entry) =>
      !PRIMARY_MODEL_IDS.has(entry.id) &&
      !models.some((model) => model.id === entry.id),
  );
  const installedCatalogModels = catalogMatches.filter((entry) =>
    models.some((model) => model.id === entry.id),
  );
  const customModels = models.filter(
    (model) =>
      !AI_MODEL_CATALOG.some((entry) => entry.id === model.id) &&
      (!searchQuery ||
        [model.name, model.id, model.quantization].some((value) =>
          value.toLocaleLowerCase().includes(searchQuery),
        )),
  );
  const installedModels = models.filter(
    (model) =>
      (model.status === "installed" || model.status === "ready") &&
      Boolean(model.localPath),
  );
  const installedSize = installedModels
    .reduce((total, model) => total + model.fileSize, 0);

  const installed = (modelId: string): AiModelRecord | undefined =>
    models.find((model) => model.id === modelId);

  const startDownload = async (modelId: string) => {
    setError("");
    setBusyModelId(modelId);
    resetModelDownloadProgress();
    try {
      await modelManager.download(modelId, {
        wifiOnly: settings.wifiOnlyDownloads,
      });
      await refreshModels();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Download failed.");
    } finally {
      setBusyModelId(null);
      resetModelDownloadProgress();
    }
  };

  const download = async (modelId: string) => {
    try {
      if (!settings.wifiOnlyDownloads) {
        const network = await Network.getNetworkStateAsync();
        if (network.type === Network.NetworkStateType.CELLULAR) {
          Alert.alert(
            t("aiAssistant.mobileDataTitle"),
            t("aiAssistant.mobileDataWarning"),
            [
              { text: t("general.cancel"), style: "cancel" },
              {
                text: t("aiAssistant.continueDownload"),
                onPress: () => void startDownload(modelId),
              },
            ],
          );
          return;
        }
      }
      await startDownload(modelId);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t("aiAssistant.failed"));
    }
  };

  const resume = async (modelId: string) => {
    setError("");
    setBusyModelId(modelId);
    try {
      await modelManager.resume(modelId);
      await refreshModels();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Resume failed.");
    } finally {
      setBusyModelId(null);
    }
  };

  const importModel = async () => {
    setError("");
    try {
      const result = await DocumentPicker.getDocumentAsync({
        copyToCacheDirectory: true,
        type: "*/*",
      });
      if (result.canceled) return;
      setBusyModelId("custom-import");
      await modelManager.importCustomFromUri(
        result.assets[0].uri,
        result.assets[0].name,
      );
      await refreshModels();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Import failed.");
    } finally {
      setBusyModelId(null);
    }
  };

  const activateModel = async (record: AiModelRecord) => {
    const architectures = Device.supportedCpuArchitectures;
    const hasSupportedCpu = architectures?.some((architecture) => {
      const normalized = architecture.toLowerCase();
      return (
        normalized.includes("arm64") ||
        normalized.includes("aarch64") ||
        normalized.includes("x86-64") ||
        normalized.includes("x86_64")
      );
    });
    if (architectures && !hasSupportedCpu) {
      setError(t("aiAssistant.unsupportedDevice"));
      return;
    }
    const activate = async () => {
      setError("");
      setBusyModelId(record.id);
      try {
        await loadModel(record);
      } catch (cause) {
        setError(cause instanceof Error ? cause.message : t("aiAssistant.failed"));
      } finally {
        setBusyModelId(null);
      }
    };
    if (status === "generating") {
      Alert.alert(t("aiAssistant.switchModel"), t("aiAssistant.stopToSwitch"), [
        { text: t("general.cancel"), style: "cancel" },
        {
          text: t("aiAssistant.switchModel"),
          onPress: () => {
            void stopGeneration().then(activate).catch((cause: unknown) => {
              setError(cause instanceof Error ? cause.message : t("aiAssistant.failed"));
            });
          },
        },
      ]);
      return;
    }
    await activate();
  };

  const remove = async (model: AiModelRecord) => {
    Alert.alert(
      t("aiAssistant.deleteModel"),
      t("aiAssistant.deleteModelConfirm"),
      [
        { text: t("general.cancel"), style: "cancel" },
        {
          text: t("general.ok"),
          style: "destructive",
          onPress: async () => {
            setError("");
            try {
              if (activeModel?.id === model.id && status === "generating") {
                await stopGeneration();
              }
              if (activeModel?.id === model.id) await unloadModel();
              await modelManager.delete(model.id);
              await refreshModels();
            } catch (cause) {
              setError(
                cause instanceof Error ? cause.message : "Model deletion failed.",
              );
            }
          },
        },
      ],
    );
  };

  const renderCatalogModel = (entry: AiModelCatalogEntry) => {
    const record = installed(entry.id);
    const isActive = activeModel?.id === entry.id;
    const busy = busyModelId === entry.id;
    const modelCompatibility = compatibility(
      entry,
      Device.totalMemory,
      record ? Number.POSITIVE_INFINITY : Paths.availableDiskSpace,
      Device.supportedCpuArchitectures,
    );
    const progress =
      modelDownloadProgress?.modelId === entry.id
        ? modelDownloadProgress
        : null;
    const originalName =
      entry.originalName ?? `${entry.family} ${entry.parameterCount}`;
    return (
      <ThemedView
        key={entry.id}
        style={{
          gap: 10,
          padding: 14,
          borderRadius: 18,
          borderWidth: 1,
          borderColor: isActive ? theme.primary : theme.outlineVariant,
        }}
      >
        <View style={{ gap: 4 }}>
          <ThemedText type={TextType.L} bold>
            {entry.name}
          </ThemedText>
          <ThemedText type={TextType.SM} style={{ color: theme.onSurfaceVariant }}>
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
          <ThemedText type={TextType.XSM} style={{ color: theme.onSurfaceVariant }}>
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
              onPress={() =>
                void modelManager
                  .pause()
                  .catch((cause: unknown) =>
                    setError(cause instanceof Error ? cause.message : t("aiAssistant.failed")),
                  )
              }
              variant="secondary"
              style={{ flex: 1 }}
            />
            <CustomButton
              title={t("aiAssistant.cancelDownload")}
              onPress={() =>
                void modelManager
                  .cancel(entry.id)
                  .then(refreshModels)
                  .catch((cause: unknown) =>
                    setError(cause instanceof Error ? cause.message : t("aiAssistant.failed")),
                  )
              }
              variant="tertiary"
              style={{ flex: 1 }}
            />
          </View>
        ) : record?.status === "paused" ? (
          <View style={{ flexDirection: "row", gap: 8 }}>
            <CustomButton
              title={t("aiAssistant.resumeDownload")}
              onPress={() => void resume(entry.id)}
              loading={busy}
              disabled={busy}
              variant="primary"
              style={{ flex: 1 }}
            />
            <CustomButton
              title={t("aiAssistant.cancelDownload")}
              onPress={() =>
                void modelManager
                  .cancel(entry.id)
                  .then(refreshModels)
                  .catch((cause: unknown) =>
                    setError(cause instanceof Error ? cause.message : t("aiAssistant.failed")),
                  )
              }
              variant="tertiary"
              style={{ flex: 1 }}
            />
          </View>
        ) : record?.status === "installed" || isActive ? (
          <CustomButton
            title={isActive ? t("aiAssistant.activeModel") : t("aiAssistant.useModel")}
            onPress={() => void activateModel(record!)}
            disabled={
              isActive ||
              busy ||
              status === "loading" ||
              status === "unloading"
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
            onPress={() => void download(entry.id)}
            loading={busy}
            disabled={
              busy ||
              (!record && Paths.availableDiskSpace < entry.fileSize)
            }
            stretch
          />
        )}
        {record && record.status !== "downloading" && record.status !== "paused" ? (
          <CustomButton
            title={isActive ? t("aiAssistant.unloadModel") : t("aiAssistant.deleteModel")}
            onPress={() =>
              isActive
                ? void unloadModel()
                : void remove(record)
            }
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
      </ThemedView>
    );
  };

  const renderCustomModel = (model: AiModelRecord) => {
    const isActive = activeModel?.id === model.id;
    return (
      <ThemedView
        key={model.id}
        style={{
          gap: 10,
          padding: 14,
          borderRadius: 18,
          borderWidth: 1,
          borderColor: isActive ? theme.primary : theme.outlineVariant,
        }}
      >
        <ThemedText type={TextType.L} bold>{model.name}</ThemedText>
        <ThemedText type={TextType.SM}>
          GGUF · {model.quantization} · {formatFileSize(model.fileSize)}
        </ThemedText>
        <ThemedText type={TextType.XSM}>
          {t("aiAssistant.compatibility.unknown")}
        </ThemedText>
        <CustomButton
          title={isActive ? t("aiAssistant.activeModel") : t("aiAssistant.useModel")}
          onPress={() => void activateModel(model)}
          disabled={
            isActive ||
            status === "loading" ||
            status === "unloading"
          }
          variant={isActive ? "secondary" : "primary"}
          stretch
        />
        <CustomButton
          title={t("aiAssistant.deleteModel")}
          onPress={() => void remove(model)}
          variant="tertiary"
          stretch
        />
      </ThemedView>
    );
  };

  return (
    <ThemedView style={{ flex: 1 }} useTheme>
      <BackBtnWithTitle title={t("aiAssistant.models")} />
      <CustomScrollView>
        <View style={{ padding: 16, gap: 14 }}>
          <ThemedText>{t("aiAssistant.modelPrivacy")}</ThemedText>
          <ThemedView style={{ padding: 14, borderRadius: 16, gap: 5 }}>
            <ThemedText bold>{t("aiAssistant.storageUsage")}</ThemedText>
            <ThemedText type={TextType.SM}>
              {t("aiAssistant.storageSummary", {
                count: installedModels.length,
                installed: formatFileSize(installedSize),
                available: formatFileSize(Paths.availableDiskSpace),
              })}
            </ThemedText>
          </ThemedView>
          {activeModel ? (
            <ThemedView
              style={{
                padding: 14,
                gap: 5,
                borderRadius: 16,
                borderWidth: 1,
                borderColor: theme.primary,
                backgroundColor: theme.primaryContainer,
              }}
            >
              <ThemedText type={TextType.SM} bold>
                {t("aiAssistant.activeModel")}
              </ThemedText>
              <ThemedText style={{ color: theme.onPrimaryContainer }}>
                {activeModel.name}
              </ThemedText>
            </ThemedView>
          ) : null}
          <TextInput
            value={search}
            onChangeText={setSearch}
            placeholder={t("aiAssistant.searchModels")}
            placeholderTextColor={theme.onSurfaceVariant}
            accessibilityLabel={t("aiAssistant.searchModels")}
            style={{
              minHeight: 48,
              paddingHorizontal: 14,
              borderRadius: 14,
              borderWidth: 1,
              borderColor: theme.outlineVariant,
              color: theme.onSurface,
              backgroundColor: theme.surface,
            }}
          />
          <CustomButton
            title={t("aiAssistant.importCustomModel")}
            onPress={() => void importModel()}
            loading={busyModelId === "custom-import"}
            disabled={busyModelId !== null}
            variant="secondary"
            stretch
          />
          {installedCatalogModels.length > 0 ? (
            <>
              <ThemedText type={TextType.L} bold>
                {t("aiAssistant.installedModels")}
              </ThemedText>
              {installedCatalogModels.map(renderCatalogModel)}
            </>
          ) : null}
          {primaryModels.length > 0 ? (
            <>
              <ThemedText type={TextType.L} bold>
                {t("aiAssistant.recommendedModels")}
              </ThemedText>
              {primaryModels.map(renderCatalogModel)}
            </>
          ) : null}
          {alternativeModels.length > 0 ? (
            <>
              <ThemedText type={TextType.L} bold>
                {t("aiAssistant.alternativeModels")}
              </ThemedText>
              {alternativeModels.map(renderCatalogModel)}
            </>
          ) : null}
          {customModels.length > 0 ? (
            <>
              <ThemedText type={TextType.L} bold>
                {t("aiAssistant.customModels")}
              </ThemedText>
              {customModels.map(renderCustomModel)}
            </>
          ) : null}
          {catalogMatches.length === 0 && customModels.length === 0 ? (
            <ThemedText>{t("aiAssistant.noMatchingModels")}</ThemedText>
          ) : null}
          {error ? (
            <ThemedText style={{ color: theme.error }}>{error}</ThemedText>
          ) : null}
        </View>
      </CustomScrollView>
    </ThemedView>
  );
}
