import IconButton from "@/components/IconButton";
import { HOLIDAY_DATASET_VERSION } from "@/data/myanmar-calendar/officialHolidays";
import { getHolidayDataset, getHolidaySources, getVerifiedHolidayYears } from "@/utils/myanmarHolidays";
import { Ionicons } from "@expo/vector-icons";
import { useTranslation } from "react-i18next";
import { Linking, Modal, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useCalendarDisplay } from "./CalendarDisplayContext";

/** Dataset provenance: years, version, verification date, sources, limits. */
export function HolidayDataInfo({ year }: { year?: number }) {
  const { t } = useTranslation();
  const { palette, formatNumber, locale } = useCalendarDisplay();
  const years = getVerifiedHolidayYears();
  const dataset = year === undefined ? null : getHolidayDataset(year);
  const sources = getHolidaySources();
  const lastVerified = years
    .map((value) => getHolidayDataset(value)?.lastVerified ?? "")
    .sort()
    .at(-1);
  const relevantSources = dataset ? sources.filter((source) => dataset.sourceIds.includes(source.id)) : sources;

  return (
    <View style={styles.body}>
      <InfoRow label={t("calendar.data-years")} value={years.map((value) => formatNumber(value)).join(", ")} />
      <InfoRow label={t("calendar.data-version")} value={HOLIDAY_DATASET_VERSION} />
      {lastVerified && (
        <InfoRow
          label={t("calendar.data-verified")}
          value={new Date(`${lastVerified}T12:00:00`).toLocaleDateString(locale, { day: "numeric", month: "long", year: "numeric" })}
        />
      )}
      {dataset?.notes && dataset.notes.length > 0 && (
        <View style={styles.block}>
          <Text style={[styles.heading, { color: palette.text }]}>{t("calendar.data-year-notes", { year: formatNumber(dataset.year) })}</Text>
          {dataset.notes.map((note) => (
            <Text key={note} style={[styles.note, { color: palette.muted }]}>
              • {note}
            </Text>
          ))}
          <Text style={[styles.note, { color: palette.muted }]}>{t("calendar.data-notes-english")}</Text>
        </View>
      )}
      <View style={styles.block}>
        <Text style={[styles.heading, { color: palette.text }]}>{t("calendar.data-sources")}</Text>
        {relevantSources.map((source) => (
          <Pressable
            key={source.id}
            accessibilityRole="link"
            accessibilityLabel={`${source.publisher}: ${source.title}`}
            onPress={() => {
              void Linking.openURL(source.url).catch(() => undefined);
            }}
            style={[styles.source, { borderColor: palette.border }]}
          >
            <Ionicons
              name={source.authority === "primary" ? "shield-checkmark-outline" : "newspaper-outline"}
              size={16}
              color={source.authority === "primary" ? palette.accents.sabbath : palette.muted}
            />
            <View style={styles.sourceCopy}>
              <Text style={[styles.sourceTitle, { color: palette.text }]}>{source.publisher}</Text>
              <Text style={[styles.note, { color: palette.muted }]}>
                {t(source.authority === "primary" ? "calendar.source-primary" : "calendar.source-secondary")}
                {source.publishedOn ? ` · ${source.publishedOn}` : ""}
              </Text>
            </View>
            <Ionicons name="open-outline" size={14} color={palette.primary} />
          </Pressable>
        ))}
      </View>
      <View style={styles.block}>
        <Text style={[styles.heading, { color: palette.text }]}>{t("calendar.data-limitations")}</Text>
        {(["calendar.limitation-provisional", "calendar.limitation-unannounced", "calendar.limitation-separate", "calendar.limitation-timezone"] as const).map((key) => (
          <Text key={key} style={[styles.note, { color: palette.muted }]}>
            • {t(key)}
          </Text>
        ))}
      </View>
    </View>
  );
}

function InfoRow({ label, value }: { label: string; value: string }) {
  const { palette } = useCalendarDisplay();
  return (
    <View style={styles.infoRow}>
      <Text style={[styles.infoLabel, { color: palette.muted }]}>{label}</Text>
      <Text style={[styles.infoValue, { color: palette.text }]}>{value}</Text>
    </View>
  );
}

export default function HolidayDataInfoModal({ visible, onClose, year }: { visible: boolean; onClose: () => void; year: number }) {
  const { t } = useTranslation();
  const { palette } = useCalendarDisplay();
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} transparent animationType="slide" statusBarTranslucent onRequestClose={onClose}>
      <View style={[styles.overlay, { backgroundColor: palette.scrim }]}>
        <Pressable accessibilityRole="button" accessibilityLabel={t("calendar.cancel")} onPress={onClose} style={StyleSheet.absoluteFill} />
        <View accessibilityViewIsModal style={[styles.sheet, { backgroundColor: palette.surface, borderColor: palette.border, paddingBottom: 12 + insets.bottom }]}>
          <View style={styles.header}>
            <Text accessibilityRole="header" style={[styles.title, { color: palette.text }]}>{t("calendar.holiday-data-info")}</Text>
            <IconButton onIcon="close" offIcon="close" accessibilityLabel={t("calendar.close")} onPress={onClose} variant="subtle" size={22} touchTargetSize={44} color={palette.text} />
          </View>
          <ScrollView contentContainerStyle={styles.scroll}>
            <HolidayDataInfo year={year} />
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, justifyContent: "flex-end" },
  sheet: {
    maxHeight: "86%",
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 16,
    paddingTop: 10,
  },
  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  title: { flex: 1, fontSize: 18, fontWeight: "700" },
  scroll: { paddingBottom: 12 },
  body: { gap: 10 },
  block: { gap: 4 },
  heading: { fontSize: 14, fontWeight: "700", marginTop: 4 },
  note: { fontSize: 12, lineHeight: 18 },
  infoRow: { flexDirection: "row", justifyContent: "space-between", gap: 12 },
  infoLabel: { fontSize: 12, flexShrink: 0 },
  infoValue: { flex: 1, fontSize: 12, fontWeight: "600", textAlign: "right" },
  source: {
    minHeight: 48,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    paddingVertical: 6,
  },
  sourceCopy: { flex: 1, minWidth: 0 },
  sourceTitle: { fontSize: 13, fontWeight: "600" },
});
