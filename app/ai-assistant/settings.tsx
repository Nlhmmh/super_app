import BackBtnWithTitle from "@/components/BackBtnWithTitle";
import CommonButton from "@/components/CommonButton";
import CustomButton from "@/components/CustomButton";
import { type ComponentRef, useRef } from "react";
import { TextType, ThemedText } from "@/components/ThemedText";
import { ThemedView } from "@/components/ThemedView";
import {
  Expandable,
  NumericControl,
  Panel,
  Toggle,
} from "@/components/ai-assistant/settings/SettingsControls";
import { useSettingsDraft } from "@/hooks/ai-assistant/useSettingsDraft";
import {
  SUPER_AI_SYSTEM_PROMPT_FULL,
  SUPER_AI_SYSTEM_PROMPT_LIGHT,
} from "@/services/ai-assistant/aiSettingsStore";
import { useTheme } from "@/theme/ThemeContext";
import { promptLabel } from "@/utils/ai-assistant/settingsDraft";
import { Ionicons } from "@expo/vector-icons";
import { useTranslation } from "react-i18next";
import {
  Alert,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  TextInput,
  useWindowDimensions,
  View,
} from "react-native";

const profiles = [
  ["battery", "battery-half-outline"],
  ["balanced", "scale-outline"],
  ["performance", "speedometer-outline"],
] as const;
const modes = [
  ["auto", "thinkingAuto"],
  ["enabled", "thinkingEnabled"],
  ["disabled", "thinkingDisabled"],
] as const;
const groups = [
  ["creativity", ["temperature", "topP", "topK"]],
  ["quality", ["repetitionPenalty"]],
  ["memory", ["contextLength", "maxOutputTokens", "threads"]],
] as const;

export default function AISettingsScreen() {
  const { theme } = useTheme();
  const { t, i18n } = useTranslation();
  const { width, fontScale } = useWindowDimensions();
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const reveal = useRef<{ y: number; animated: boolean } | null>(null);
  const revealSection = (y: number, animated: boolean) => {
    reveal.current = { y, animated };
  };
  const stacked = width / fontScale < 350;
  const {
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
    hasError,
    dirty,
  } = useSettingsDraft();
  const pref = (key: string) => t(`aiAssistant.preferences.${key}`);
  const confirmReset = () => {
    Keyboard.dismiss();
    Alert.alert(t("aiAssistant.reset"), pref("confirmReset"), [
      { text: t("general.cancel"), style: "cancel" },
      { text: t("aiAssistant.reset"), style: "destructive", onPress: reset },
    ]);
  };
  const choices = [styles.choices, stacked && styles.stack];
  const choiceStyle = stacked ? styles.verticalChoice : styles.choice;
  const toggle = (
    key:
      | "showReasoning"
      | "autoExpandReasoning"
      | "wifiOnlyDownloads"
      | "unloadWhenInactive"
      | "showDiagnostics",
  ) => (
    <Toggle
      label={t(`aiAssistant.${key}`)}
      value={values[key]}
      onChange={(value) => update({ [key]: value })}
    />
  );
  return (
    <ThemedView style={{ flex: 1 }} useTheme>
      <BackBtnWithTitle title={t("aiAssistant.settings")} />
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <ScrollView
          ref={scroll}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode={
            Platform.OS === "ios" ? "interactive" : "on-drag"
          }
          onContentSizeChange={() => {
            if (reveal.current) {
              scroll.current?.scrollTo(reveal.current);
              reveal.current = null;
            }
          }}
          style={{ flex: 1 }}
          contentContainerStyle={styles.page}
        >
          <View
            style={{ gap: 14 }}
            pointerEvents={saving ? "none" : "auto"}
            accessibilityState={{ busy: saving }}
          >
            <Panel
              icon="flash-outline"
              title={t("aiAssistant.performanceProfile")}
            >
              <View style={choices}>
                {profiles.map(([profile, icon]) => {
                  const selected = values.performanceProfile === profile;
                  return (
                    <View
                      key={profile}
                      style={stacked ? undefined : { flex: 1 }}
                    >
                      <CommonButton
                        iconName={icon}
                        text={t(`aiAssistant.profile.${profile}`)}
                        onPress={() => chooseProfile(profile)}
                        selected={selected}
                        variant={selected ? "primary" : "secondary"}
                        animatePress
                        animateIcon
                        showShadow={false}
                        bold={selected}
                        textType={TextType.SM}
                        style={{
                          minHeight: stacked ? 62 : 82,
                          flexGrow: 1,
                          paddingHorizontal: 4,
                        }}
                      />
                      {selected && (
                        <View style={styles.check} pointerEvents="none">
                          <Ionicons
                            name="checkmark-circle"
                            size={17}
                            color={theme.onPrimaryContainer}
                          />
                        </View>
                      )}
                    </View>
                  );
                })}
              </View>
              <ThemedText
                type={TextType.SM}
                style={{ color: theme.onSurfaceVariant, textAlign: "center" }}
              >
                {t("aiAssistant.preferences.summary", {
                  threads: values.threads,
                  context: values.contextLength.toLocaleString(i18n.language),
                  output: values.maxOutputTokens.toLocaleString(i18n.language),
                })}
              </ThemedText>
            </Panel>
            <Panel icon="bulb-outline" title={t("aiAssistant.thinkingMode")}>
              <View style={choices}>
                {modes.map(([mode, key]) => (
                  <CustomButton
                    key={mode}
                    title={t(`aiAssistant.${key}`)}
                    selected={values.thinkingMode === mode}
                    variant={
                      values.thinkingMode === mode ? "primary" : "secondary"
                    }
                    animatePress
                    showShadow={false}
                    style={choiceStyle}
                    size="small"
                    onPress={() => update({ thinkingMode: mode })}
                  />
                ))}
              </View>
              {toggle("showReasoning")}
              {toggle("autoExpandReasoning")}
            </Panel>
            <Panel icon="phone-portrait-outline" title={pref("device")}>
              {toggle("wifiOnlyDownloads")}
              {toggle("unloadWhenInactive")}
            </Panel>
            <Expandable
              onExpand={revealSection}
              icon="chatbox-ellipses-outline"
              title={t("aiAssistant.systemPrompt")}
              subtitle={t(promptLabel(values.systemPrompt))}
            >
              <View style={choices}>
                {[
                  SUPER_AI_SYSTEM_PROMPT_FULL,
                  SUPER_AI_SYSTEM_PROMPT_LIGHT,
                ].map((prompt) => (
                  <CustomButton
                    key={prompt}
                    title={t(promptLabel(prompt))}
                    selected={values.systemPrompt === prompt}
                    variant={
                      values.systemPrompt === prompt ? "primary" : "secondary"
                    }
                    onPress={() => update({ systemPrompt: prompt })}
                    animatePress
                    showShadow={false}
                    style={choiceStyle}
                  />
                ))}
              </View>
              <ThemedText
                type={TextType.SM}
                style={{ color: theme.onSurfaceVariant }}
              >
                {t("aiAssistant.systemPromptHint")}
              </ThemedText>
              <TextInput
                multiline
                accessibilityLabel={t("aiAssistant.systemPrompt")}
                value={values.systemPrompt}
                onChangeText={(systemPrompt) => update({ systemPrompt })}
                editable={!saving}
                style={[
                  styles.prompt,
                  {
                    color: theme.onSurface,
                    backgroundColor: theme.background,
                    borderColor: theme.outlineVariant,
                  },
                ]}
              />
            </Expandable>
            <Expandable
              onExpand={revealSection}
              icon="options-outline"
              title={pref("advanced")}
              subtitle={invalid.length ? message : pref("advancedHint")}
            >
              {groups.map(([label, fields]) => (
                <View key={label} style={{ gap: 12 }}>
                  <ThemedText
                    type={TextType.L}
                    bold
                    accessibilityRole="header"
                    style={{ color: theme.primary }}
                  >
                    {pref(label)}
                  </ThemedText>
                  {fields.map((field) => (
                    <NumericControl
                      key={field}
                      field={field}
                      value={values[field]}
                      text={inputs[field] ?? String(values[field])}
                      invalid={invalid.includes(field)}
                      onChange={changeParameter}
                    />
                  ))}
                </View>
              ))}
              <ThemedText
                type={TextType.L}
                bold
                accessibilityRole="header"
                style={{ color: theme.primary }}
              >
                {pref("developer")}
              </ThemedText>
              {toggle("showDiagnostics")}
            </Expandable>
          </View>
        </ScrollView>
        <View
          style={[
            styles.footer,
            {
              backgroundColor: theme.surface,
              borderColor: theme.outlineVariant,
            },
          ]}
        >
          <View style={styles.status}>
            <Ionicons
              name={
                hasError
                  ? "alert-circle-outline"
                  : saving
                    ? "hourglass-outline"
                    : dirty
                      ? "create-outline"
                      : "checkmark-circle-outline"
              }
              size={16}
              color={hasError ? theme.error : theme.tertiary}
            />
            <ThemedText
              type={TextType.SM}
              accessibilityLiveRegion="polite"
              style={{
                color: hasError ? theme.error : theme.onSurfaceVariant,
                flexShrink: 1,
              }}
            >
              {message}
            </ThemedText>
          </View>
          <View style={styles.choices}>
            <CustomButton
              title={t("aiAssistant.reset")}
              onPress={confirmReset}
              variant="destructive"
              style={styles.choice}
              disabled={saving}
              animatePress
            />
            <CustomButton
              title={t("aiAssistant.saveSettings")}
              onPress={() => {
                Keyboard.dismiss();
                void save();
              }}
              variant="primary"
              style={[styles.choice, { flex: 1.6 }]}
              loading={saving}
              disabled={!canSave}
              animatePress
            />
          </View>
        </View>
      </KeyboardAvoidingView>
    </ThemedView>
  );
}
const styles = StyleSheet.create({
  page: {
    width: "100%",
    maxWidth: 680,
    alignSelf: "center",
    padding: 14,
    paddingBottom: 28,
  },
  choices: { flexDirection: "row", gap: 8 },
  stack: { flexDirection: "column" },
  choice: { flex: 1, paddingHorizontal: 4 },
  verticalChoice: { paddingHorizontal: 8 },
  check: { position: "absolute", right: 5, top: 5 },
  prompt: {
    minHeight: 132,
    maxHeight: 240,
    borderWidth: 1,
    borderRadius: 14,
    padding: 12,
    textAlignVertical: "top",
    fontSize: 15,
    lineHeight: 24,
  },
  footer: {
    borderTopWidth: 1,
    gap: 6,
    paddingHorizontal: 16,
    paddingTop: 6,
    paddingBottom: 12,
  },
  status: {
    flexDirection: "row",
    gap: 6,
    alignItems: "center",
    justifyContent: "center",
  },
});
