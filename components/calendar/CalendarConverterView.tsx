import {
  CalendarOptionPicker,
  GregorianDatePicker,
} from "@/components/calendar/CalendarPickerControls";
import CustomButton from "@/components/CustomButton";
import { TextType, ThemedText } from "@/components/ThemedText";
import { ThemedView } from "@/components/ThemedView";
import { getCalendarPalette } from "@/theme/calendarTheme";
import {
  gregorianToMyanmar,
  formatMyanmarEraAndMoon,
  MYANMAR_MONTH_NAMES,
  myanmarToGregorian,
  toBurmeseNumerals,
  toDateKey,
  type MoonPhase,
} from "@/utils/myanmarCalendar";
import { useTheme } from "@/theme/ThemeContext";
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Share, TextInput, View } from "react-native";
import { MONTH_LABEL_KEYS, styles } from "./calendarShared";

export function ConverterView({ useBurmese }: { useBurmese: boolean }) {
  const { t } = useTranslation();
  const { scheme } = useTheme();
  const palette = getCalendarPalette(scheme);
  const [gregorianDate, setGregorianDate] = useState(() => new Date());
  const [convertedGregorianKey, setConvertedGregorianKey] = useState<
    string | null
  >(() => toDateKey(new Date()));
  const gregorianResult = useMemo(() => {
    // Fast Refresh can retain the old result object in this state slot.
    const convertedKey =
      typeof convertedGregorianKey === "string"
        ? convertedGregorianKey
        : convertedGregorianKey === null
          ? null
          : toDateKey(gregorianDate);
    if (convertedKey !== toDateKey(gregorianDate)) return null;
    return gregorianToMyanmar(gregorianDate);
  }, [gregorianDate, convertedGregorianKey]);
  const [year, setYear] = useState(() =>
    String(gregorianToMyanmar(new Date()).eraYear),
  );
  const [month, setMonth] = useState(
    () => gregorianToMyanmar(new Date()).monthEn,
  );
  const [moonPhase, setMoonPhase] = useState<MoonPhase>(
    () => gregorianToMyanmar(new Date()).moonPhase,
  );
  const [day, setDay] = useState(() =>
    String(gregorianToMyanmar(new Date()).fortnightDay),
  );
  const [myanmarResult, setMyanmarResult] = useState<Date | null>(null);
  const [error, setError] = useState("");

  const monthOptions = MYANMAR_MONTH_NAMES.map((value) => ({
    value,
    label: t(`calendar.${MONTH_LABEL_KEYS[value]}`),
  }));
  const phaseOptions = [
    { value: "waxing", label: t("calendar.phase-waxing") },
    { value: "full", label: t("calendar.phase-full") },
    { value: "waning", label: t("calendar.phase-waning") },
    { value: "new", label: t("calendar.phase-new") },
  ] as const;

  const convertGregorian = () => {
    setError("");
    setConvertedGregorianKey(toDateKey(gregorianDate));
  };

  const convertMyanmar = () => {
    const converted = myanmarToGregorian({
      year: Number(year),
      month,
      moonPhase,
      day: Number(day),
    });
    if (!converted) {
      setError(t("calendar.invalid-date"));
      setMyanmarResult(null);
      return;
    }
    setError("");
    setMyanmarResult(converted);
  };

  const shareText = gregorianResult
    ? `${toDateKey(gregorianDate)} = ${useBurmese ? gregorianResult.monthMy : gregorianResult.monthEn} ${useBurmese ? toBurmeseNumerals(gregorianResult.fortnightDay) : gregorianResult.fortnightDay}, ${useBurmese ? `${toBurmeseNumerals(gregorianResult.eraYear)} မြန်မာသက္ကရာဇ်` : `${gregorianResult.eraYear} ME`} · ${useBurmese ? gregorianResult.moonPhaseMy : gregorianResult.moonPhase}`
    : "";

  return (
    <ThemedView style={{ gap: 12, backgroundColor: "transparent" }}>
      <ThemedView
        style={[
          styles.detailCard,
          { backgroundColor: palette.surface, borderColor: palette.border },
        ]}
      >
        <ThemedText type={TextType.L}>
          {t("calendar.gregorian-to-myanmar")}
        </ThemedText>
        <GregorianDatePicker
          date={gregorianDate}
          onChange={(date) => {
            setGregorianDate(date);
            setConvertedGregorianKey(null);
            setError("");
          }}
          useBurmese={useBurmese}
        />
        <CustomButton
          title={t("calendar.convert")}
          onPress={convertGregorian}
          variant="primary"
          large
        />
        {gregorianResult && (
          <ThemedView style={{ backgroundColor: "transparent", gap: 4 }}>
            <ThemedText type={TextType.L}>
              {useBurmese ? gregorianResult.monthMy : gregorianResult.monthEn}
            </ThemedText>
            <ThemedText>
              {formatMyanmarEraAndMoon(gregorianResult, useBurmese)}
            </ThemedText>
            <CustomButton
              title={t("calendar.share")}
              onPress={() => Share.share({ message: shareText })}
              variant="secondary"
              size="small"
            />
          </ThemedView>
        )}
      </ThemedView>

      <ThemedView
        style={[
          styles.detailCard,
          { backgroundColor: palette.surface, borderColor: palette.border },
        ]}
      >
        <ThemedText type={TextType.L}>
          {t("calendar.myanmar-to-gregorian")}
        </ThemedText>
        <View style={styles.fieldRow}>
          <ThemedText style={styles.flexInput}>
            {t("calendar.myanmar-year")}
          </ThemedText>
          <ThemedText style={styles.flexInput}>
            {t("calendar.fortnight-day")}
          </ThemedText>
        </View>
        <View style={styles.fieldRow}>
          <TextInput
            value={year}
            accessibilityLabel={t("calendar.myanmar-year")}
            onChangeText={(value) => {
              setYear(value);
              setMyanmarResult(null);
              setError("");
            }}
            keyboardType="number-pad"
            placeholder={t("calendar.myanmar-year")}
            placeholderTextColor="#888"
            style={[styles.input, styles.flexInput]}
          />
          <TextInput
            value={day}
            accessibilityLabel={t("calendar.fortnight-day")}
            onChangeText={(value) => {
              setDay(value);
              setMyanmarResult(null);
              setError("");
            }}
            keyboardType="number-pad"
            placeholder={t("calendar.fortnight-day")}
            placeholderTextColor="#888"
            style={[styles.input, styles.flexInput]}
          />
        </View>
        <CalendarOptionPicker
          title={t("calendar.select-month")}
          value={month}
          options={monthOptions}
          onChange={(value) => {
            setMonth(value);
            setMyanmarResult(null);
            setError("");
          }}
        />
        <CalendarOptionPicker
          title={t("calendar.select-moon-phase")}
          value={moonPhase}
          options={phaseOptions}
          onChange={(value) => {
            setMoonPhase(value);
            setMyanmarResult(null);
            setError("");
          }}
        />
        <CustomButton
          title={t("calendar.convert")}
          onPress={convertMyanmar}
          variant="primary"
          large
        />
        {myanmarResult && (
          <ThemedText type={TextType.L}>{toDateKey(myanmarResult)}</ThemedText>
        )}
      </ThemedView>
      {!!error && <ThemedText type={TextType.ERROR}>{error}</ThemedText>}
    </ThemedView>
  );
}
