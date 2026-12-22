import {
  CalendarOptionPicker,
  GregorianDatePicker,
} from "@/components/calendar/CalendarPickerControls";
import CalendarButton from "@/components/calendar/CalendarButton";
import IconButton from "@/components/IconButton";
import {
  getMyanmarMonthLength,
  gregorianToMyanmar,
  MYANMAR_MONTH_NAMES,
  myanmarToGregorian,
  SUPPORTED_YEAR_MAX,
  SUPPORTED_YEAR_MIN,
  toDateKey,
  type MoonPhase,
} from "@/utils/myanmarCalendar";
import * as Clipboard from "expo-clipboard";
import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Share, StyleSheet, Text, TextInput, View } from "react-native";
import Animated, {
  FadeInDown,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { fortnightLabel, lunarMonthLabel, useCalendarDisplay } from "./CalendarDisplayContext";
import { MONTH_LABEL_KEYS } from "./calendarShared";

type Direction = "toMyanmar" | "toGregorian";
const ME_MIN = SUPPORTED_YEAR_MIN - 639;
const ME_MAX = SUPPORTED_YEAR_MAX - 638;

type ReverseResult =
  | { ok: true; date: Date }
  | { ok: false; errorKey: string; params?: Partial<Record<string, string | number>> };

export function ConverterView() {
  const { t } = useTranslation();
  const display = useCalendarDisplay();
  const { palette, useBurmese, locale, formatNumber, transitionMs } = display;
  const [direction, setDirection] = useState<Direction>("toMyanmar");
  const [gregorianDate, setGregorianDate] = useState(() => new Date());
  const initial = useMemo(() => gregorianToMyanmar(new Date()), []);
  const [year, setYear] = useState(String(initial.eraYear));
  const [month, setMonth] = useState(initial.monthEn);
  const [moonPhase, setMoonPhase] = useState<MoonPhase>(initial.moonPhase);
  const [day, setDay] = useState(String(initial.fortnightDay));
  const [copied, setCopied] = useState(false);
  const rotation = useSharedValue(0);

  useEffect(() => {
    rotation.value = withTiming(direction === "toMyanmar" ? 0 : 180, { duration: transitionMs });
  }, [direction, rotation, transitionMs]);
  const swapStyle = useAnimatedStyle(() => ({ transform: [{ rotate: `${rotation.value}deg` }] }));

  const forward = useMemo(() => gregorianToMyanmar(gregorianDate), [gregorianDate]);

  // Immediate reverse conversion with specific validation messages.
  const reverse = useMemo<ReverseResult>(() => {
    const eraYear = Number(year);
    if (!/^\d{3,4}$/.test(year) || eraYear < ME_MIN || eraYear > ME_MAX) {
      return { ok: false, errorKey: "calendar.error-year-range", params: { min: formatNumber(ME_MIN), max: formatNumber(ME_MAX) } };
    }
    const dayNumber = Number(day);
    if (!/^\d{1,2}$/.test(day) || dayNumber < 1 || dayNumber > 15) {
      return { ok: false, errorKey: "calendar.error-fortnight-day" };
    }
    if (moonPhase === "full" && dayNumber !== 15) {
      return { ok: false, errorKey: "calendar.error-full-moon-day" };
    }
    const monthLength = getMyanmarMonthLength(eraYear, month);
    if (monthLength === null) {
      return {
        ok: false,
        errorKey: "calendar.error-month-not-in-year",
        params: { month: t(`calendar.${MONTH_LABEL_KEYS[month]}`), year: formatNumber(eraYear) },
      };
    }
    if (moonPhase === "new" && dayNumber !== monthLength - 15) {
      return { ok: false, errorKey: "calendar.error-new-moon-day", params: { day: formatNumber(monthLength - 15) } };
    }
    if ((moonPhase === "waxing" && dayNumber > 14) || (moonPhase === "waning" && dayNumber > monthLength - 16)) {
      return { ok: false, errorKey: "calendar.error-phase-day", params: { max: formatNumber(moonPhase === "waxing" ? 14 : monthLength - 16) } };
    }
    const date = myanmarToGregorian({ year: eraYear, month, moonPhase, day: dayNumber });
    return date ? { ok: true, date } : { ok: false, errorKey: "calendar.invalid-date" };
  }, [day, formatNumber, month, moonPhase, t, year]);

  const resultMain =
    direction === "toMyanmar"
      ? `${lunarMonthLabel(forward, useBurmese, t)} ${fortnightLabel(forward, display, t)}`
      : reverse.ok
        ? reverse.date.toLocaleDateString(locale, { weekday: "long", day: "numeric", month: "long", year: "numeric" })
        : null;
  const resultSub =
    direction === "toMyanmar"
      ? `${useBurmese ? forward.eraYearMy : t("calendar.myanmar-era-full", { year: formatNumber(forward.eraYear) })} · ${useBurmese ? forward.weekdayMy : forward.weekdayEn}`
      : reverse.ok
        ? toDateKey(reverse.date)
        : null;
  const sourceText =
    direction === "toMyanmar"
      ? gregorianDate.toLocaleDateString(locale, { day: "numeric", month: "long", year: "numeric" })
      : `${t(`calendar.${MONTH_LABEL_KEYS[month]}`)} ${t(`calendar.phase-${moonPhase}`)} ${formatNumber(day)}, ${t("calendar.myanmar-era-short", { year: formatNumber(year) })}`;
  const shareText = resultMain ? `${sourceText} = ${resultMain}${resultSub ? ` (${resultSub})` : ""}` : "";

  useEffect(() => setCopied(false), [shareText]);

  const monthOptions = MYANMAR_MONTH_NAMES.map((value) => ({ value, label: t(`calendar.${MONTH_LABEL_KEYS[value]}`) }));
  const phaseOptions = [
    { value: "waxing", label: t("calendar.phase-waxing") },
    { value: "full", label: t("calendar.phase-full") },
    { value: "waning", label: t("calendar.phase-waning") },
    { value: "new", label: t("calendar.phase-new") },
  ] as const;
  const inputStyle = [styles.input, { color: palette.text, backgroundColor: palette.surfaceRaised, borderColor: palette.border }];

  return (
    <View style={styles.container}>
      <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
        <View style={styles.directionRow}>
          <Text style={[styles.directionLabel, { color: palette.text }]} numberOfLines={2}>
            {t(direction === "toMyanmar" ? "calendar.gregorian" : "calendar.myanmar")}
          </Text>
          <Animated.View style={swapStyle}>
            <IconButton
              onIcon="swap-horizontal"
              offIcon="swap-horizontal"
              accessibilityLabel={t("calendar.swap-direction")}
              accessibilityHint={t(direction === "toMyanmar" ? "calendar.myanmar-to-gregorian" : "calendar.gregorian-to-myanmar")}
              onPress={() => setDirection((value) => (value === "toMyanmar" ? "toGregorian" : "toMyanmar"))}
              variant="subtle"
              color={palette.primary}
              size={22}
              touchTargetSize={44}
            />
          </Animated.View>
          <Text style={[styles.directionLabel, styles.directionRight, { color: palette.text }]} numberOfLines={2}>
            {t(direction === "toMyanmar" ? "calendar.myanmar" : "calendar.gregorian")}
          </Text>
        </View>

        {direction === "toMyanmar" ? (
          <GregorianDatePicker date={gregorianDate} onChange={setGregorianDate} useBurmese={useBurmese} />
        ) : (
          <View style={styles.form}>
            <View style={styles.fieldRow}>
              <View style={styles.field}>
                <Text style={[styles.fieldLabel, { color: palette.muted }]}>{t("calendar.myanmar-year")}</Text>
                <TextInput
                  value={year}
                  onChangeText={(value) => setYear(value.replace(/[^0-9]/g, ""))}
                  keyboardType="number-pad"
                  maxLength={4}
                  accessibilityLabel={t("calendar.myanmar-year")}
                  style={inputStyle}
                />
              </View>
              <View style={styles.field}>
                <Text style={[styles.fieldLabel, { color: palette.muted }]}>{t("calendar.fortnight-day")}</Text>
                <TextInput
                  value={day}
                  onChangeText={(value) => setDay(value.replace(/[^0-9]/g, ""))}
                  keyboardType="number-pad"
                  maxLength={2}
                  accessibilityLabel={t("calendar.fortnight-day")}
                  style={inputStyle}
                />
              </View>
            </View>
            <CalendarOptionPicker title={t("calendar.select-month")} value={month} options={monthOptions} onChange={setMonth} />
            <CalendarOptionPicker
              title={t("calendar.select-moon-phase")}
              value={moonPhase}
              options={phaseOptions}
              onChange={(value) => {
                setMoonPhase(value);
                if (value === "full") setDay("15");
              }}
            />
          </View>
        )}
      </View>

      {resultMain ? (
        <Animated.View
          key={shareText}
          entering={transitionMs > 0 ? FadeInDown.duration(transitionMs) : undefined}
          accessibilityLiveRegion="polite"
          style={[styles.result, { backgroundColor: palette.primaryDeep }]}
        >
          <Text style={[styles.resultLabel, { color: palette.gold }]}>{t("calendar.result")}</Text>
          <Text selectable style={[styles.resultMain, { color: palette.selectedText }]}>{resultMain}</Text>
          {!!resultSub && <Text selectable style={[styles.resultSub, { color: palette.goldSoft }]}>{resultSub}</Text>}
          <View style={styles.resultActions}>
            <CalendarButton
              title={t(copied ? "calendar.copied" : "calendar.copy")}
              iconName={copied ? "checkmark" : "copy-outline"}
              variant="secondary"
              size="small"
              onPress={() => {
                void Clipboard.setStringAsync(shareText).then(
                  () => setCopied(true),
                  () => setCopied(false),
                );
              }}
            />
            <CalendarButton
              title={t("calendar.share")}
              iconName="share-social-outline"
              variant="secondary"
              size="small"
              onPress={() => {
                void Share.share({ message: shareText }).catch(() => undefined);
              }}
            />
          </View>
        </Animated.View>
      ) : (
        !reverse.ok && (
          <View accessibilityLiveRegion="polite" style={[styles.error, { borderColor: palette.accents.public }]}>
            <Text style={[styles.errorText, { color: palette.accents.public }]}>{t(reverse.errorKey, reverse.params)}</Text>
          </View>
        )
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: 10 },
  card: {
    borderRadius: 18,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 14,
    gap: 12,
  },
  directionRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  directionLabel: {
    flex: 1,
    fontSize: 15,
    fontWeight: "700",
  },
  directionRight: { textAlign: "right" },
  form: { gap: 10 },
  fieldRow: { flexDirection: "row", gap: 8 },
  field: { flex: 1, gap: 4 },
  fieldLabel: { fontSize: 12 },
  input: {
    minHeight: 46,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 12,
    fontSize: 16,
  },
  result: {
    borderRadius: 18,
    padding: 16,
    gap: 4,
  },
  resultLabel: {
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 0.6,
  },
  resultMain: {
    fontSize: 20,
    fontWeight: "800",
  },
  resultSub: { fontSize: 13 },
  resultActions: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginTop: 8,
  },
  error: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 12,
  },
  errorText: {
    fontSize: 13,
    lineHeight: 19,
  },
});
