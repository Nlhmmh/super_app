import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { useAIAssistant } from "@/contexts/AIAssistantContext";
import {
  applyPerformanceProfile,
  DEFAULT_AI_SETTINGS,
} from "@/services/ai-assistant/aiSettingsStore";
import {
  resolveDraft,
  withoutProfileInputs,
  type Parameter,
  type ParameterInputs,
} from "@/utils/ai-assistant/settingsDraft";
import type { AiAssistantSettings } from "@/utils/ai-assistant/types";

export function useSettingsDraft() {
  const { t } = useTranslation();
  const { settings, saveSettings } = useAIAssistant();
  const [draft, setDraft] = useState(settings);
  const [inputs, setInputs] = useState<ParameterInputs>({});
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    setDraft(settings);
    setInputs({});
  }, [settings]);

  const { values, invalid } = resolveDraft(draft, inputs);
  const dirty = (Object.keys(values) as (keyof AiAssistantSettings)[]).some(
    (key) => values[key] !== settings[key],
  );
  function update(patch: Partial<AiAssistantSettings>) {
    setDraft((current) => ({ ...current, ...patch }));
    setError("");
  }
  function changeParameter(key: Parameter, text: string) {
    setInputs((current) => ({ ...current, [key]: text }));
    setError("");
  }
  function chooseProfile(profile: AiAssistantSettings["performanceProfile"]) {
    setDraft((current) => applyPerformanceProfile(current, profile));
    setInputs(withoutProfileInputs);
    setError("");
  }
  function reset() {
    setInputs({});
    setDraft(DEFAULT_AI_SETTINGS);
    setError("");
  }
  const canSave = dirty && !invalid.length && !saving;
  async function save() {
    if (!canSave) return;
    setSaving(true);
    setError("");
    try {
      await saveSettings(values);
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : t("aiAssistant.preferences.saveError"),
      );
    } finally {
      setSaving(false);
    }
  }
  const message =
    error ||
    (invalid.length
      ? t("aiAssistant.preferences.invalid", {
          field: t(`aiAssistant.${invalid[0]}`),
        })
      : t(
          saving
            ? "aiAssistant.settingsSaving"
            : dirty
              ? "aiAssistant.settingsUnsaved"
              : "aiAssistant.settingsSaved",
        ));
  return {
    values,
    inputs,
    invalid,
    update,
    changeParameter,
    chooseProfile,
    reset,
    save,
    saving,
    canSave,
    message,
    hasError: !!error || !!invalid.length,
    dirty,
  };
}
