import CustomModal from "@/components/CustomModal";
import { ThemedText } from "@/components/ThemedText";
import { useTheme } from "@/theme/ThemeContext";
import { formatFileSize } from "@/utils/ai-assistant/formatFileSize";
import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { Pressable, View } from "react-native";

import type { AiModelRecord } from "@/utils/ai-assistant/types";

export function ChatModelPicker({
  open,
  models,
  activeModelId,
  onClose,
  onManage,
  onChoose,
}: {
  open: boolean;
  models: AiModelRecord[];
  activeModelId?: string;
  onClose: () => void;
  onManage: () => void;
  onChoose: (model: AiModelRecord) => void;
}) {
  const { t } = useTranslation();
  const { theme } = useTheme();
  const installed = useMemo(
    () =>
      models.filter(
        (model) => model.status === "installed" || model.status === "ready",
      ),
    [models],
  );
  return (
    <CustomModal
      open={open}
      onClose={onClose}
      title={t("aiAssistant.selectModel")}
      centered
      body={
        <View style={{ gap: 8 }}>
          {installed.length === 0 ? (
            <ThemedText style={{ color: theme.onSurfaceVariant }}>
              {t("aiAssistant.installModelPrompt")}
            </ThemedText>
          ) : (
            installed.map((model) => (
              <Pressable
                key={model.id}
                accessibilityRole="button"
                onPress={() => onChoose(model)}
                style={{
                  minHeight: 52,
                  borderRadius: 14,
                  borderWidth: 1,
                  borderColor:
                    activeModelId === model.id
                      ? theme.primary
                      : theme.outlineVariant,
                  backgroundColor:
                    activeModelId === model.id
                      ? theme.primaryContainer
                      : theme.surface,
                  paddingHorizontal: 14,
                  justifyContent: "center",
                  gap: 2,
                }}
              >
                <ThemedText
                  bold
                  style={{
                    color:
                      activeModelId === model.id
                        ? theme.onPrimaryContainer
                        : theme.onSurface,
                  }}
                >
                  {model.name}
                </ThemedText>
                <ThemedText
                  style={{
                    fontSize: 12,
                    color:
                      activeModelId === model.id
                        ? theme.onPrimaryContainer
                        : theme.onSurfaceVariant,
                  }}
                >
                  {model.quantization} · {formatFileSize(model.fileSize)}
                </ThemedText>
              </Pressable>
            ))
          )}
          <Pressable
            accessibilityRole="button"
            onPress={onManage}
            style={{
              minHeight: 44,
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <ThemedText style={{ color: theme.primary }}>
              {t("aiAssistant.manageModels")}
            </ThemedText>
          </Pressable>
        </View>
      }
    />
  );
}
