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
import type { AiAssistantSettings } from "@/utils/ai-assistant/types";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Switch, TextInput, View } from "react-native";

export default function AISettingsScreen() {
  const { t } = useTranslation();
  const { settings, saveSettings } = useAIAssistant();
  const [draft, setDraft] = useState(settings);
  const [error, setError] = useState("");

  useEffect(() => setDraft(settings), [settings]);

  const update = <K extends keyof AiAssistantSettings>(
    key: K,
    value: AiAssistantSettings[K],
  ) => setDraft((current) => ({ ...current, [key]: value }));

  const save = async () => {
    setError("");
    try {
      await saveSettings(draft);
      setError("");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Settings failed.");
    }
  };

  return (
    <ThemedView style={{ flex: 1 }} useTheme>
      <BackBtnWithTitle title={t("aiAssistant.settings")} />
      <CustomScrollView>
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
                  onPress={() =>
                    setDraft((current) =>
                      applyPerformanceProfile(current, profile),
                    )
                  }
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

          {error ? (
            <ThemedText style={{ color: "#BA1A1A" }}>{error}</ThemedText>
          ) : null}
          <View style={{ flexDirection: "row", gap: 8 }}>
            <CustomButton
              title={t("aiAssistant.reset")}
              onPress={() => setDraft(DEFAULT_AI_SETTINGS)}
              variant="secondary"
              style={{ flex: 1 }}
            />
            <CustomButton
              title={t("aiAssistant.save")}
              onPress={() => void save()}
              style={{ flex: 1 }}
            />
          </View>
        </View>
      </CustomScrollView>
    </ThemedView>
  );
}
