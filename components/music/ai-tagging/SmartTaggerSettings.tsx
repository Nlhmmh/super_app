import CustomButton from "@/components/CustomButton";
import { TextType, ThemedText } from "@/components/ThemedText";
import { ThemedView } from "@/components/ThemedView";
import { useAIAssistant } from "@/contexts/AIAssistantContext";
import { useTheme } from "@/theme/ThemeContext";
import { isInstalledModel } from "@/services/ai-assistant/models/autoLoad";
import {
  clearAllMetadataOverrides,
} from "@/services/music/ai-tagging/metadataOverrideStore";
import {
  clearPendingTaggingRecords,
  clearTaggingHistory,
} from "@/services/music/ai-tagging/musicTaggingStore";
import {
  loadSmartTaggerSettings,
  saveSmartTaggerSettings,
} from "@/services/music/ai-tagging/smartTaggerSettingsStore";
import type { SmartTaggerSettings as SmartTaggerSettingsValue } from "@/services/music/ai-tagging/smartTaggerSettings";
import { router } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Alert, Pressable, Switch, View } from "react-native";

const SWITCH_ROWS: {
  key: keyof SmartTaggerSettingsValue;
  labelKey: string;
}[] = [
  { key: "enabled", labelKey: "music.ai-tagger-setting-enabled" },
  { key: "automaticSuggestions", labelKey: "music.ai-tagger-setting-auto-suggestions" },
  { key: "automaticallyApply", labelKey: "music.ai-tagger-setting-auto-apply" },
  { key: "correctTitles", labelKey: "music.ai-tagger-setting-correct-titles" },
  { key: "predictArtists", labelKey: "music.ai-tagger-setting-predict-artists" },
  { key: "predictAlbums", labelKey: "music.ai-tagger-setting-predict-albums" },
  { key: "preserveOriginalLanguage", labelKey: "music.ai-tagger-setting-preserve-language" },
  { key: "preserveReliableMetadata", labelKey: "music.ai-tagger-setting-preserve-reliable" },
  { key: "skipPreviouslyCorrected", labelKey: "music.ai-tagger-setting-skip-corrected" },
  { key: "externalVerification", labelKey: "music.ai-tagger-setting-verification" },
  { key: "requireApproval", labelKey: "music.ai-tagger-setting-require-approval" },
  { key: "processInBackground", labelKey: "music.ai-tagger-setting-background" },
];

export default function SmartTaggerSettings() {
  const { t } = useTranslation();
  const { theme } = useTheme();
  const assistant = useAIAssistant();
  const [settings, setSettings] = useState<SmartTaggerSettingsValue | null>(
    null,
  );
  const [error, setError] = useState(false);
  const [modelsChecked, setModelsChecked] = useState(false);

  useEffect(() => {
    let active = true;
    void loadSmartTaggerSettings().then((loaded) => {
      if (active) setSettings(loaded);
    });
    void assistant.refreshModels().then(
      () => {
        if (active) setModelsChecked(true);
      },
      () => {
        if (active) setModelsChecked(true);
      },
    );
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const persist = useCallback(
    async (next: SmartTaggerSettingsValue) => {
      setSettings(next);
      setError(false);
      try {
        const saved = await saveSmartTaggerSettings(next);
        setSettings(saved);
      } catch (saveError) {
        console.error("Could not save AI Smart Tagger settings:", saveError);
        setError(true);
      }
    },
    [],
  );

  if (!settings) return null;

  const installedModels = assistant.models.filter(isInstalledModel);
  const selectedModelId =
    settings.modelId ??
    assistant.activeModel?.id ??
    installedModels[0]?.id ??
    null;

  const confirmAction = (
    titleKey: string,
    messageKey: string,
    action: () => Promise<void>,
  ) => {
    Alert.alert(t(titleKey), t(messageKey), [
      { text: t("general.cancel"), style: "cancel" },
      {
        text: t("music.delete"),
        style: "destructive",
        onPress: () => {
          void action().catch((actionError: unknown) => {
            console.error("Could not complete Smart Tagger action:", actionError);
            setError(true);
          });
        },
      },
    ]);
  };

  return (
    <ThemedView style={{ gap: 10 }}>
      <ThemedText type={TextType.SM} bold>
        {t("music.ai-tagger-settings-title")}
      </ThemedText>
      {error && (
        <ThemedText type={TextType.ERROR}>
          {t("music.ai-tagger-settings-error")}
        </ThemedText>
      )}

      <ThemedText type={TextType.SM}>
        {t("music.ai-tagger-setting-model")}
      </ThemedText>
      {installedModels.length === 0 ? (
        <ThemedText type={TextType.SM} style={{ color: theme.textTint }}>
          {modelsChecked
            ? t("music.ai-tagger-no-model")
            : t("music.ai-tagger-model-checking")}
        </ThemedText>
      ) : (
        <ThemedView style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
          {installedModels.map((model) => {
            const selected = selectedModelId === model.id;
            return (
              <Pressable
                key={model.id}
                accessibilityRole="radio"
                accessibilityState={{ checked: selected }}
                accessibilityLabel={model.name}
                onPress={() => void persist({ ...settings, modelId: model.id })}
                style={{
                  minHeight: 44,
                  justifyContent: "center",
                  borderRadius: 16,
                  paddingHorizontal: 12,
                  backgroundColor: selected
                    ? theme.primaryContainer
                    : theme.surface,
                }}
              >
                <ThemedText
                  type={TextType.SM}
                  style={{ color: selected ? theme.onPrimaryContainer : theme.onSurface }}
                >
                  {model.name}
                  {assistant.activeModel?.id === model.id
                    ? ` · ${t("music.ai-tagger-active-model")}`
                    : ""}
                </ThemedText>
              </Pressable>
            );
          })}
        </ThemedView>
      )}

      {SWITCH_ROWS.map(({ key, labelKey }) => (
        <View
          key={key}
          style={{
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 12,
          }}
        >
          <ThemedText style={{ flex: 1 }}>{t(labelKey)}</ThemedText>
          <Switch
            value={settings[key] as boolean}
            onValueChange={(value) =>
              void persist({ ...settings, [key]: value })
            }
            accessibilityLabel={t(labelKey)}
          />
        </View>
      ))}

      <ThemedView style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        <CustomButton
          title={t("music.ai-tagger-open-models")}
          variant="secondary"
          size="small"
          onPress={() => router.push("/ai-assistant/models")}
          style={{ minHeight: 44 }}
        />
        <CustomButton
          title={t("music.ai-tagger-clear-pending")}
          variant="secondary"
          size="small"
          onPress={() =>
            confirmAction(
              "music.ai-tagger-clear-pending-confirm-title",
              "music.ai-tagger-clear-pending-confirm-message",
              clearPendingTaggingRecords,
            )
          }
          style={{ minHeight: 44 }}
        />
        <CustomButton
          title={t("music.ai-tagger-clear-history")}
          variant="secondary"
          size="small"
          onPress={() =>
            confirmAction(
              "music.ai-tagger-clear-history-confirm-title",
              "music.ai-tagger-clear-history-confirm-message",
              clearTaggingHistory,
            )
          }
          style={{ minHeight: 44 }}
        />
        <CustomButton
          title={t("music.ai-tagger-restore-all")}
          variant="secondary"
          size="small"
          onPress={() =>
            confirmAction(
              "music.ai-tagger-restore-all-confirm-title",
              "music.ai-tagger-restore-all-confirm-message",
              async () => {
                await clearAllMetadataOverrides();
              },
            )
          }
          style={{ minHeight: 44 }}
        />
      </ThemedView>
    </ThemedView>
  );
}
