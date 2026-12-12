import AstrologyCard from "./AstrologyCard";
import CalendarMoonPhaseIcon from "@/components/calendar/CalendarMoonPhaseIcon";
import HolidayCard from "@/components/calendar/HolidayCard";
import CustomButton from "@/components/CustomButton";
import { TextType, ThemedText } from "@/components/ThemedText";
import { ThemedView } from "@/components/ThemedView";
import { getCalendarPalette } from "@/theme/calendarTheme";
import {
  gregorianToMyanmar,
  moonIcon,
  toBurmeseNumerals,
} from "@/utils/myanmarCalendar";
import {
  getHolidaysForDate,
  getUpcomingHolidays,
  type MyanmarHoliday,
} from "@/utils/myanmarHolidays";
import { useTheme } from "@/theme/ThemeContext";
import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { ActivityIndicator, View } from "react-native";
import { styles } from "./calendarShared";

export function TodayView({
  astrologyEnabled,
  updateAstrology,
  showMoonPhases,
}: {
  astrologyEnabled: boolean;
  updateAstrology: (enabled: boolean) => void;
  showMoonPhases: boolean;
}) {
  const { t, i18n } = useTranslation();
  const { scheme } = useTheme();
  const palette = getCalendarPalette(scheme);
  const [now] = useState(() => new Date());
  const [upcoming, setUpcoming] = useState<MyanmarHoliday[] | null>(null);
  const mm = useMemo(() => gregorianToMyanmar(now), [now]);
  const holidays = useMemo(() => getHolidaysForDate(now), [now]);
  const useBurmese = (i18n.language ?? "").toLowerCase().startsWith("my");

  useEffect(() => {
    let cancelled = false;
    setUpcoming(null);
    void getUpcomingHolidays(now, 5, () => cancelled).then((result) => {
      if (!cancelled) setUpcoming(result);
    });
    return () => {
      cancelled = true;
    };
  }, [now]);

  return (
    <ThemedView style={{ gap: 12, backgroundColor: "transparent" }}>
      <ThemedView
        style={[
          styles.detailCard,
          { backgroundColor: palette.surface, borderColor: palette.border },
        ]}
      >
        <View style={styles.todayDateHeading}>
          {showMoonPhases && (
            <CalendarMoonPhaseIcon
              phase={mm.moonPhase}
              size={28}
              color={palette.gold}
              backgroundColor={palette.surface}
            />
          )}
          <ThemedText type={TextType.XL} bold>
            {useBurmese ? mm.weekdayMy : mm.weekdayEn}
          </ThemedText>
        </View>
        <ThemedText type={TextType.L}>
          {useBurmese ? mm.monthMy : mm.monthEn}
          {showMoonPhases ? ` · ${moonIcon(mm.moonPhase)}` : " ·"}{" "}
          {useBurmese ? toBurmeseNumerals(mm.fortnightDay) : mm.fortnightDay}
        </ThemedText>
        <ThemedText>
          {useBurmese ? mm.eraYearMy : `${mm.eraYear} Myanmar Era`}
        </ThemedText>
        {mm.sabbath && (
          <ThemedText>
            {mm.sabbath === "sabbath"
              ? t("calendar.sabbath")
              : t("calendar.sabbath-eve")}
          </ThemedText>
        )}
      </ThemedView>
      <CustomButton
        title={
          astrologyEnabled
            ? t("calendar.astrology-on")
            : t("calendar.astrology-off")
        }
        variant="secondary"
        textType={TextType.SM}
        onPress={() => updateAstrology(!astrologyEnabled)}
        selected={astrologyEnabled}
      />
      {astrologyEnabled && <AstrologyCard date={mm} />}

      <ThemedText type={TextType.L}>{t("calendar.today-holidays")}</ThemedText>
      {holidays.length ? (
        holidays.map((holiday) => (
          <HolidayCard
            key={`${holiday.date}-${holiday.nameEn}`}
            holiday={holiday}
            useBurmese={useBurmese}
          />
        ))
      ) : (
        <ThemedText>{t("calendar.no-special-day")}</ThemedText>
      )}

      <ThemedText type={TextType.L}>{t("calendar.upcoming")}</ThemedText>
      {upcoming === null ? (
        <ActivityIndicator size="small" color={palette.primary} />
      ) : (
        upcoming.map((holiday) => (
          <HolidayCard
            key={`${holiday.date}-${holiday.nameEn}`}
            holiday={holiday}
            useBurmese={useBurmese}
          />
        ))
      )}
    </ThemedView>
  );
}
