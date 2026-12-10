import PressedButton from "@/components/PressedButton";
import IconButton from "@/components/IconButton";
import { getCalendarPalette } from "@/theme/calendarTheme";
import { useTheme } from "@/theme/ThemeContext";
import { useTranslation } from "react-i18next";
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from "react-native";

type Props = {
  visible: boolean;
  onClose: () => void;
  firstDay: number;
  onFirstDayChange: (day: number) => void;
  astrologyEnabled: boolean;
  onAstrologyChange: (enabled: boolean) => void;
  compactGrid: boolean;
  onCompactGridChange: (enabled: boolean) => void;
  showSeasonalArt: boolean;
  onSeasonalArtChange: (enabled: boolean) => void;
  showMoonPhases: boolean;
  onMoonPhasesChange: (enabled: boolean) => void;
  showObservances: boolean;
  onObservancesChange: (enabled: boolean) => void;
};

export default function CalendarSettingsModal({
  visible,
  onClose,
  firstDay,
  onFirstDayChange,
  astrologyEnabled,
  onAstrologyChange,
  compactGrid,
  onCompactGridChange,
  showSeasonalArt,
  onSeasonalArtChange,
  showMoonPhases,
  onMoonPhasesChange,
  showObservances,
  onObservancesChange,
}: Props) {
  const { t } = useTranslation();
  const { scheme } = useTheme();
  const palette = getCalendarPalette(scheme);

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      statusBarTranslucent
      onRequestClose={onClose}
    >
      <View style={styles.overlay}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t("calendar.settings-close")}
          onPress={onClose}
          style={styles.scrim}
        />
        <View
          accessibilityViewIsModal
          style={[
            styles.sheet,
            { backgroundColor: palette.surface, borderColor: palette.border },
          ]}
        >
          <View style={styles.heading}>
            <View style={styles.titleBlock}>
              <Text style={[styles.title, { color: palette.text }]}>
                {t("calendar.settings")}
              </Text>
              <Text style={[styles.caption, { color: palette.muted }]}>
                {t("calendar.settings-caption")}
              </Text>
            </View>
            <IconButton
              onIcon="close"
              offIcon="close"
              accessibilityLabel={t("calendar.settings-close")}
              onPress={onClose}
              variant="subtle"
              size={22}
              touchTargetSize={44}
              color={palette.text}
              style={styles.closeButton}
            />
          </View>
          <ScrollView contentContainerStyle={styles.options}>
            <Text style={[styles.label, { color: palette.text }]}>
              {t("calendar.week-start")}
            </Text>
            <View style={styles.weekChoices}>
              {[1, 0].map((day) => {
                const selected = firstDay === day;
                return (
                  <PressedButton
                    key={day}
                    accessibilityRole="radio"
                    accessibilityLabel={t(
                      day === 1
                        ? "calendar.first-monday"
                        : "calendar.first-sunday",
                    )}
                    accessibilityState={{ selected, checked: selected }}
                    onPress={() => onFirstDayChange(day)}
                    style={[
                      styles.weekChoice,
                      {
                        backgroundColor: selected
                          ? palette.primary
                          : palette.surfaceRaised,
                      },
                    ]}
                  >
                    <Text
                      style={{
                        color: selected ? palette.selectedText : palette.text,
                        fontWeight: "700",
                      }}
                    >
                      {t(
                        day === 1
                          ? "calendar.first-monday"
                          : "calendar.first-sunday",
                      )}
                    </Text>
                  </PressedButton>
                );
              })}
            </View>
            <SettingRow
              label={t("calendar.astrology-setting")}
              value={astrologyEnabled}
              onValueChange={onAstrologyChange}
              palette={palette}
            />
            <SettingRow
              label={t("calendar.compact-grid")}
              value={compactGrid}
              onValueChange={onCompactGridChange}
              palette={palette}
            />
            <SettingRow
              label={t("calendar.seasonal-art")}
              value={showSeasonalArt}
              onValueChange={onSeasonalArtChange}
              palette={palette}
            />
            <SettingRow
              label={t("calendar.show-moon-phases")}
              value={showMoonPhases}
              onValueChange={onMoonPhasesChange}
              palette={palette}
            />
            <SettingRow
              label={t("calendar.show-observances")}
              value={showObservances}
              onValueChange={onObservancesChange}
              palette={palette}
            />
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

function SettingRow({
  label,
  value,
  onValueChange,
  palette,
}: {
  label: string;
  value: boolean;
  onValueChange: (value: boolean) => void;
  palette: ReturnType<typeof getCalendarPalette>;
}) {
  return (
    <View style={[styles.settingRow, { borderColor: palette.border }]}>
      <Text style={[styles.label, { color: palette.text }]}>{label}</Text>
      <Switch
        accessibilityLabel={label}
        value={value}
        onValueChange={onValueChange}
        trackColor={{ false: palette.border, true: palette.gold }}
        thumbColor={value ? palette.primary : palette.surface}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: "flex-end",
    backgroundColor: "rgba(0,0,0,0.48)",
  },
  scrim: {
    position: "absolute",
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: "transparent",
  },
  sheet: {
    maxHeight: "86%",
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    borderTopWidth: 1,
    paddingTop: 16,
    paddingHorizontal: 18,
    paddingBottom: 20,
  },
  heading: {
    minHeight: 56,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    marginBottom: 8,
  },
  titleBlock: {
    flex: 1,
    gap: 2,
  },
  title: {
    fontSize: 20,
    fontWeight: "700",
  },
  caption: {
    fontSize: 12,
  },
  closeButton: {
    width: 44,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 16,
  },
  options: {
    gap: 12,
    paddingBottom: 12,
  },
  label: {
    fontSize: 14,
    fontWeight: "600",
    flex: 1,
  },
  weekChoices: {
    flexDirection: "row",
    gap: 10,
  },
  weekChoice: {
    flex: 1,
    minHeight: 48,
    justifyContent: "center",
    alignItems: "center",
    borderRadius: 14,
    paddingHorizontal: 8,
  },
  settingRow: {
    minHeight: 54,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    paddingVertical: 4,
  },
});
