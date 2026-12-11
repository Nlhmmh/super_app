import BackBtnWithTitle from "@/components/BackBtnWithTitle";
import CustomButton from "@/components/CustomButton";
import CustomScrollView from "@/components/CustomScrollView";
import { TextType, ThemedText } from "@/components/ThemedText";
import { ThemedView } from "@/components/ThemedView";
import { useAIAssistant } from "@/contexts/AIAssistantContext";
import {
  applyPerformanceProfile,
  DEFAULT_AI_SETTINGS,
  SUPER_AI_SYSTEM_PROMPT_FULL,
  SUPER_AI_SYSTEM_PROMPT_LIGHT,
} from "@/services/ai-assistant/aiSettingsStore";
import { useTheme } from "@/theme/ThemeContext";
import type { AiAssistantSettings } from "@/utils/ai-assistant/types";
import { useHeaderHeight } from "@react-navigation/elements";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  KeyboardAvoidingView,
  Platform,
  Switch,
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

export default function AISettingsScreen() {
  const { t } = useTranslation();
  const { theme } = useTheme();
  const insets = useSafeAreaInsets();
  const headerHeight = useHeaderHeight();
  const { settings, saveSettings } = useAIAssistant();
  const [draft, setDraft] = useState(settings);
  const [error, setError] = useState("");
  const [saveState, setSaveState] = useState<"idle" | "saving" | "saved">(
    "idle",
  );
  const hasUnsavedChanges = JSON.stringify(draft) !== JSON.stringify(settings);

  useEffect(() => setDraft(settings), [settings]);

  const update = <K extends keyof AiAssistantSettings>(
    key: K,
    value: AiAssistantSettings[K],
  ) => {
    setDraft((current) => ({ ...current, [key]: value }));
    setSaveState("idle");
    setError("");
  };

  const save = async () => {
    setError("");
    setSaveState("saving");
    try {
      await saveSettings(draft);
      setSaveState("saved");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Settings failed.");
      setSaveState("idle");
    }
  };

  const reset = () => {
    setDraft(DEFAULT_AI_SETTINGS);
    setSaveState("idle");
    setError("");
  };

  const updatePerformanceProfile = (
    profile: AiAssistantSettings["performanceProfile"],
  ) => {
    setDraft((current) => applyPerformanceProfile(current, profile));
    setSaveState("idle");
    setError("");
  };

  const saveStatus = error
    ? error
    : saveState === "saving"
      ? t("aiAssistant.settingsSaving")
      : saveState === "saved" || !hasUnsavedChanges
        ? t("aiAssistant.settingsSaved")
        : t("aiAssistant.settingsUnsaved");

  return (
    <ThemedView style={{ flex: 1 }} useTheme>
      <BackBtnWithTitle title={t("aiAssistant.settings")} />
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        // keyboardVerticalOffset={Platform.OS === "ios" ? headerHeight + insets.top : 0}
      >
        <CustomScrollView
          avoidKeyboard={false}
          contentContainerStyle={{ paddingBottom: 24 }}
        >
          <View style={{ padding: 16, gap: 16 }}>
          <ThemedText type={TextType.L} bold>
            {t("aiAssistant.performanceProfile")}
          </ThemedText>
          <View style={{ flexDirection: "row", gap: 8 }}>
            {(["battery", "balanced", "performance"] as const).map(
              (profile) => (
                <CustomButton
                  key={profile}
                  title={t(`aiAssistant.profile.${profile}`)}
                  onPress={() => updatePerformanceProfile(profile)}
                  variant={
                    draft.performanceProfile === profile
                      ? "primary"
                      : "secondary"
                  }
                  selected={draft.performanceProfile === profile}
                  style={{ flex: 1 }}
                />
              ),
            )}
          </View>

          <ThemedText bold>{t("aiAssistant.systemPrompt")}</ThemedText>
          <View style={{ flexDirection: "row", gap: 8 }}>
            <CustomButton
              title={t("aiAssistant.systemPromptFull")}
              onPress={() => update("systemPrompt", SUPER_AI_SYSTEM_PROMPT_FULL)}
              variant={draft.systemPrompt === SUPER_AI_SYSTEM_PROMPT_FULL ? "primary" : "secondary"}
              selected={draft.systemPrompt === SUPER_AI_SYSTEM_PROMPT_FULL}
              style={{ flex: 1 }}
            />
            <CustomButton
              title={t("aiAssistant.systemPromptLight")}
              onPress={() => update("systemPrompt", SUPER_AI_SYSTEM_PROMPT_LIGHT)}
              variant={draft.systemPrompt === SUPER_AI_SYSTEM_PROMPT_LIGHT ? "primary" : "secondary"}
              selected={draft.systemPrompt === SUPER_AI_SYSTEM_PROMPT_LIGHT}
              style={{ flex: 1 }}
            />
          </View>
          <ThemedText type={TextType.XSM} style={{ opacity: 0.7 }}>
            {t("aiAssistant.systemPromptHint")}
          </ThemedText>
          <TextInput
            value={draft.systemPrompt}
            onChangeText={(value) => update("systemPrompt", value)}
            multiline
            style={{
              minHeight: 120,
              borderWidth: 1,
              borderRadius: 14,
              padding: 12,
              textAlignVertical: "top",
            }}
          />

          {(
            [
              ["temperature", "temperature"],
              ["topP", "topP"],
              ["topK", "topK"],
              ["contextLength", "contextLength"],
              ["maxOutputTokens", "maxOutputTokens"],
              ["repetitionPenalty", "repetitionPenalty"],
              ["threads", "threads"],
            ] as const
          ).map(([key, label]) => (
            <View key={key} style={{ gap: 6 }}>
              <ThemedText bold>{t(`aiAssistant.${label}`)}</ThemedText>
              <TextInput
                value={String(draft[key])}
                onChangeText={(value) => {
                  const parsed = Number(value);
                  if (Number.isFinite(parsed)) update(key, parsed);
                }}
                keyboardType="numeric"
                style={{
                  minHeight: 48,
                  borderWidth: 1,
                  borderRadius: 12,
                  paddingHorizontal: 12,
                }}
              />
              {key === "contextLength" || key === "maxOutputTokens" ? (
                <ThemedText type={TextType.XSM} style={{ opacity: 0.7 }}>
                  {t(
                    key === "contextLength"
                      ? "aiAssistant.contextLengthHint"
                      : "aiAssistant.maxOutputTokensHint",
                  )}
                </ThemedText>
              ) : null}
            </View>
          ))}

          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 12,
            }}
          >
            <ThemedText style={{ flex: 1 }}>
              {t("aiAssistant.wifiOnlyDownloads")}
            </ThemedText>
            <Switch
              value={draft.wifiOnlyDownloads}
              onValueChange={(value) => update("wifiOnlyDownloads", value)}
            />
          </View>
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 12,
            }}
          >
            <ThemedText style={{ flex: 1 }}>
              {t("aiAssistant.unloadWhenInactive")}
            </ThemedText>
            <Switch
              value={draft.unloadWhenInactive}
              onValueChange={(value) => update("unloadWhenInactive", value)}
            />
          </View>

          <ThemedText type={TextType.L} bold>
            {t("aiAssistant.thinkingMode")}
          </ThemedText>
          <View style={{ flexDirection: "row", gap: 8 }}>
            {(["auto", "enabled", "disabled"] as const).map((mode) => (
              <CustomButton
                key={mode}
                title={t(
                  mode === "auto"
                    ? "aiAssistant.thinkingAuto"
                    : mode === "enabled"
                      ? "aiAssistant.thinkingEnabled"
                      : "aiAssistant.thinkingDisabled",
                )}
                onPress={() => update("thinkingMode", mode)}
                variant={draft.thinkingMode === mode ? "primary" : "secondary"}
                selected={draft.thinkingMode === mode}
                style={{ flex: 1 }}
              />
            ))}
          </View>

          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
            <ThemedText style={{ flex: 1 }}>{t("aiAssistant.showReasoning")}</ThemedText>
            <Switch value={draft.showReasoning} onValueChange={(value) => update("showReasoning", value)} />
          </View>
          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
            <ThemedText style={{ flex: 1 }}>{t("aiAssistant.autoExpandReasoning")}</ThemedText>
            <Switch value={draft.autoExpandReasoning} onValueChange={(value) => update("autoExpandReasoning", value)} />
          </View>
          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
            <ThemedText style={{ flex: 1 }}>{t("aiAssistant.showDiagnostics")}</ThemedText>
            <Switch value={draft.showDiagnostics} onValueChange={(value) => update("showDiagnostics", value)} />
          </View>

          </View>
        </CustomScrollView>
        <View
          style={{
            gap: 10,
            padding: 16,
            borderTopWidth: 1,
            borderColor: theme.outlineVariant,
            backgroundColor: theme.surface,
          }}
        >
          <ThemedText
            type={TextType.SM}
            style={{ color: error ? theme.error : theme.onSurfaceVariant }}
            accessibilityLiveRegion="polite"
          >
            {saveStatus}
          </ThemedText>
          <View style={{ flexDirection: "row", gap: 8 }}>
            <CustomButton
              title={t("aiAssistant.reset")}
              onPress={reset}
              variant="secondary"
              style={{ flex: 1 }}
              disabled={saveState === "saving"}
            />
            <CustomButton
              title={t("aiAssistant.saveSettings")}
              onPress={() => void save()}
              style={{ flex: 1 }}
              loading={saveState === "saving"}
              disabled={!hasUnsavedChanges || saveState === "saving"}
            />
          </View>
        </View>
      </KeyboardAvoidingView>
    </ThemedView>
  );
}
