import BackBtnWithTitle from "@/components/BackBtnWithTitle";
import CustomButton from "@/components/CustomButton";
import CustomScrollView from "@/components/CustomScrollView";
import ProgressBar from "@/components/ProgressBar";
import { TextType, ThemedText } from "@/components/ThemedText";
import { ThemedView } from "@/components/ThemedView";
import { useAIAssistant } from "@/contexts/AIAssistantContext";
import { AI_MODEL_CATALOG } from "@/services/ai-assistant/models/ModelCatalog";
import {
  formatFileSize,
  formatRecommendedMemory,
} from "@/utils/ai-assistant/formatFileSize";
import type { AiModelRecord } from "@/utils/ai-assistant/types";
import * as DocumentPicker from "expo-document-picker";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Alert, View } from "react-native";

export default function AIModelsScreen() {
  const { t } = useTranslation();
  const {
    models,
    activeModel,
    settings,
    status,
    modelDownloadProgress,
    loadModel,
    unloadModel,
    refreshModels,
    resetModelDownloadProgress,
    modelManager,
  } = useAIAssistant();
  const [busyModelId, setBusyModelId] = useState<string | null>(null);
  const [error, setError] = useState("");

  const installed = (modelId: string): AiModelRecord | undefined =>
    models.find((model) => model.id === modelId);

  const download = async (modelId: string) => {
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

  const importModel = async (modelId: string) => {
    setError("");
    try {
      const result = await DocumentPicker.getDocumentAsync({
        copyToCacheDirectory: true,
        type: "*/*",
      });
      if (result.canceled) return;
      setBusyModelId(modelId);
      await modelManager.importFromUri(result.assets[0].uri, modelId);
      await refreshModels();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Import failed.");
    } finally {
      setBusyModelId(null);
    }
  };

  const remove = async (model: AiModelRecord) => {
    Alert.alert(
      t("aiAssistant.deleteModel"),
      t("aiAssistant.deleteModelConfirm"),
      [
        { text: t("general.cancel"), style: "cancel" },
        {
          text: t("general.ok"),
          onPress: async () => {
            setError("");
            try {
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

  return (
    <ThemedView style={{ flex: 1 }} useTheme>
      <BackBtnWithTitle title={t("aiAssistant.models")} />
      <CustomScrollView>
        <View style={{ padding: 16, gap: 14 }}>
          <ThemedText>{t("aiAssistant.modelPrivacy")}</ThemedText>
          {AI_MODEL_CATALOG.map((entry) => {
            const record = installed(entry.id);
            const isActive = activeModel?.id === entry.id;
            const busy = busyModelId === entry.id;
            return (
              <ThemedView
                key={entry.id}
                style={{
                  gap: 10,
                  padding: 14,
                  borderRadius: 18,
                  borderWidth: 1,
                }}
              >
                <ThemedText type={TextType.L} bold>
                  {entry.name}
                </ThemedText>
                <ThemedText type={TextType.SM}>{entry.description}</ThemedText>
                <ThemedText type={TextType.XSM}>
                  {entry.quantization} ·{" "}
                  {formatFileSize(entry.fileSize)} ·{" "}
                  {entry.license} · {formatRecommendedMemory(entry.recommendedMemoryMb)}
                </ThemedText>
                {entry.candidate ? (
                  <ThemedText type={TextType.XSM}>
                    {t("aiAssistant.candidateModel")}
                  </ThemedText>
                ) : null}
                {busy ? (
                  <View style={{ gap: 6 }}>
                    <ProgressBar
                      value={modelDownloadProgress}
                      accessibilityLabel={t("aiAssistant.modelDownloadProgress")}
                    />
                    <ThemedText type={TextType.XSM}>
                      {Math.round(modelDownloadProgress * 100)}%
                    </ThemedText>
                  </View>
                ) : null}
                {record?.status === "installed" || isActive ? (
                  <CustomButton
                    title={
                      isActive
                        ? t("aiAssistant.unloadModel")
                        : t("aiAssistant.loadModel")
                    }
                    onPress={() =>
                      void (isActive ? unloadModel() : loadModel(record!))
                    }
                    disabled={status === "loading" || status === "unloading"}
                    variant={isActive ? "secondary" : "primary"}
                    stretch
                  />
                ) : (
                  <CustomButton
                    title={t("aiAssistant.downloadModel")}
                    onPress={() => void download(entry.id)}
                    loading={busy}
                    disabled={busy}
                    stretch
                  />
                )}
                <View style={{ flexDirection: "row", gap: 8 }}>
                  <CustomButton
                    title={t("aiAssistant.importModel")}
                    onPress={() => void importModel(entry.id)}
                    disabled={busy}
                    variant="secondary"
                    style={{ flex: 1 }}
                  />
                  {record ? (
                    <CustomButton
                      title={t("aiAssistant.deleteModel")}
                      onPress={() => void remove(record)}
                      variant="tertiary"
                      style={{ flex: 1 }}
                    />
                  ) : null}
                </View>
              </ThemedView>
            );
          })}
          {error ? (
            <ThemedText style={{ color: "#BA1A1A" }}>{error}</ThemedText>
          ) : null}
        </View>
      </CustomScrollView>
    </ThemedView>
  );
}
