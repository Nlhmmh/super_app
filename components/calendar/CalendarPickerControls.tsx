import { TextType, ThemedText } from "@/components/ThemedText";
import { ThemedView } from "@/components/ThemedView";
import { useTheme } from "@/theme/ThemeContext";
import { getCalendarPalette } from "@/theme/calendarTheme";
import IconButton from "@/components/IconButton";
import CalendarButton from "@/components/calendar/CalendarButton";
import {
  getMonthGrid,
  SUPPORTED_YEAR_MAX,
  SUPPORTED_YEAR_MIN,
  toBurmeseNumerals,
  toDateKey,
  type MoonPhase,
} from "@/utils/myanmarCalendar";
import { Ionicons } from "@expo/vector-icons";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Modal,
  Pressable,
  ScrollView,
  TouchableOpacity,
  useWindowDimensions,
  type ScrollViewInstance,
  View,
} from "react-native";

type PickerOption<T extends string> = {
  value: T;
  label: string;
};

export function GregorianDatePicker({
  date,
  onChange,
  useBurmese,
}: {
  date: Date;
  onChange: (date: Date) => void;
  useBurmese: boolean;
}) {
  const { t } = useTranslation();
  const { scheme } = useTheme();
  const palette = getCalendarPalette(scheme);
  const { width, height } = useWindowDimensions();
  const [visible, setVisible] = useState(false);
  const [visibleMonth, setVisibleMonth] = useState(
    () => new Date(date.getFullYear(), date.getMonth(), 1),
  );
  const [yearJumpOpen, setYearJumpOpen] = useState(false);
  const yearScrollRef = useRef<ScrollViewInstance>(null);
  const formatYear = (year: number) =>
    useBurmese ? toBurmeseNumerals(year) : String(year);
  const cells = getMonthGrid(
    visibleMonth.getFullYear(),
    visibleMonth.getMonth(),
    0,
  );
  const weekLabels = ["S", "M", "T", "W", "T", "F", "S"];

  useEffect(() => {
    if (visible) {
      setVisibleMonth(new Date(date.getFullYear(), date.getMonth(), 1));
      setYearJumpOpen(false);
    }
  }, [date, visible]);

  const moveMonth = (amount: number) => {
    const next = new Date(
      visibleMonth.getFullYear(),
      visibleMonth.getMonth() + amount,
      1,
    );
    if (
      next.getFullYear() < SUPPORTED_YEAR_MIN ||
      next.getFullYear() > SUPPORTED_YEAR_MAX
    ) {
      return;
    }
    setVisibleMonth(next);
  };

  return (
    <>
      <TouchableOpacity
        accessibilityRole="button"
        accessibilityLabel={t("calendar.choose-gregorian-date")}
        onPress={() => setVisible(true)}
        style={{
          minHeight: 44,
          flexDirection: "row",
          alignItems: "center",
          gap: 10,
          borderRadius: 12,
          borderWidth: 1,
          borderColor: palette.border,
          paddingHorizontal: 12,
          backgroundColor: palette.surface,
        }}
      >
        <Ionicons name="calendar-outline" size={20} color={palette.muted} />
        <ThemedText style={{ flex: 1 }}>
          {date.toLocaleDateString(useBurmese ? "my-MM" : "en-US", {
            year: "numeric",
            month: "long",
            day: "numeric",
          })}
        </ThemedText>
        <Ionicons name="chevron-down" size={18} color={palette.muted} />
      </TouchableOpacity>

      <Modal
        visible={visible}
        transparent
        animationType="fade"
        statusBarTranslucent
        onRequestClose={() => setVisible(false)}
      >
        <View
          style={{
            flex: 1,
            alignItems: "center",
            justifyContent: "center",
            padding: 16,
          }}
        >
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t("calendar.cancel")}
            onPress={() => setVisible(false)}
            style={{
              position: "absolute",
              top: 0,
              right: 0,
              bottom: 0,
              left: 0,
              backgroundColor: palette.scrim,
            }}
          />
          <ThemedView
            style={{
              width: Math.min(width - 32, 420),
              maxHeight: height * 0.86,
              padding: 16,
              gap: 12,
              borderRadius: 24,
              borderWidth: 1,
              borderColor: palette.border,
              backgroundColor: palette.surface,
              elevation: 12,
              shadowColor: palette.shadow,
              shadowOpacity: 0.28,
              shadowRadius: 16,
              shadowOffset: { width: 0, height: 8 },
            }}
          >
            <ThemedView
              style={{
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "space-between",
                backgroundColor: "transparent",
              }}
            >
              <IconButton
                onIcon="chevron-back"
                offIcon="chevron-back"
                accessibilityLabel={t("calendar.previous-month")}
                disabled={
                  visibleMonth.getFullYear() === SUPPORTED_YEAR_MIN &&
                  visibleMonth.getMonth() === 0
                }
                onPress={() => moveMonth(-1)}
                style={styles.monthButton}
                variant="subtle"
                size={20}
                touchTargetSize={44}
                color={palette.text}
              />
              <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel={t("calendar.choose-year")}
                accessibilityState={{ expanded: yearJumpOpen }}
                onPress={() => setYearJumpOpen((open) => !open)}
                style={{
                  minHeight: 44,
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 4,
                }}
              >
                <ThemedText type={TextType.L} bold>
                  {visibleMonth.toLocaleDateString(
                    useBurmese ? "my-MM" : "en-US",
                    { year: "numeric", month: "long" },
                  )}
                </ThemedText>
                <Ionicons
                  name={yearJumpOpen ? "chevron-up" : "chevron-down"}
                  size={16}
                  color={palette.muted}
                />
              </TouchableOpacity>
              <IconButton
                onIcon="chevron-forward"
                offIcon="chevron-forward"
                accessibilityLabel={t("calendar.next-month")}
                disabled={
                  visibleMonth.getFullYear() === SUPPORTED_YEAR_MAX &&
                  visibleMonth.getMonth() === 11
                }
                onPress={() => moveMonth(1)}
                style={styles.monthButton}
                variant="subtle"
                size={20}
                touchTargetSize={44}
                color={palette.text}
              />
            </ThemedView>

            {yearJumpOpen ? (
              <ThemedView style={{ gap: 12, backgroundColor: "transparent" }}>
                <ThemedText type={TextType.SM}>
                  {t("calendar.choose-year-hint", {
                    min: formatYear(SUPPORTED_YEAR_MIN),
                    max: formatYear(SUPPORTED_YEAR_MAX),
                  })}
                </ThemedText>
                <ScrollView
                  ref={yearScrollRef}
                  style={{ maxHeight: Math.min(height * 0.52, 420) }}
                  contentContainerStyle={styles.yearGrid}
                  showsVerticalScrollIndicator
                  onContentSizeChange={() => {
                    const row = Math.floor(
                      (visibleMonth.getFullYear() - SUPPORTED_YEAR_MIN) / 4,
                    );
                    yearScrollRef.current?.scrollTo({
                      y: Math.max(0, row * 52 - 100),
                      animated: false,
                    });
                  }}
                >
                  {Array.from(
                    {
                      length: SUPPORTED_YEAR_MAX - SUPPORTED_YEAR_MIN + 1,
                    },
                    (_, index) => SUPPORTED_YEAR_MIN + index,
                  ).map((year) => {
                    const selected = year === visibleMonth.getFullYear();
                    return (
                      <TouchableOpacity
                        key={year}
                        accessibilityRole="radio"
                        accessibilityLabel={t("calendar.year-option", {
                          year: formatYear(year),
                        })}
                        accessibilityState={{ selected, checked: selected }}
                        onPress={() => {
                          setVisibleMonth(
                            new Date(year, visibleMonth.getMonth(), 1),
                          );
                          setYearJumpOpen(false);
                        }}
                        style={[
                          styles.yearOption,
                          {
                            backgroundColor: selected
                              ? palette.primary
                              : palette.surfaceRaised,
                          },
                        ]}
                      >
                        <ThemedText
                          type={TextType.SM}
                          style={{
                            color: selected
                              ? palette.selectedText
                              : palette.text,
                          }}
                        >
                          {formatYear(year)}
                        </ThemedText>
                      </TouchableOpacity>
                    );
                  })}
                </ScrollView>
                <CalendarButton
                  title={t("calendar.cancel")}
                  onPress={() => setYearJumpOpen(false)}
                  variant="secondary"
                  size="small"
                  style={{ alignSelf: "flex-end", minHeight: 44 }}
                />
              </ThemedView>
            ) : (
              <>
                <ThemedView style={styles.weekRow}>
                  {weekLabels.map((label, index) => (
                    <ThemedText
                      key={`${label}-${index}`}
                      type={TextType.XSM}
                      bold
                      style={styles.weekLabel}
                    >
                      {label}
                    </ThemedText>
                  ))}
                </ThemedView>
                <ThemedView style={styles.dayGrid}>
                  {cells.map(({ date: cellDate, inMonth }) => {
                    const selected = toDateKey(cellDate) === toDateKey(date);
                    const isSupported =
                      cellDate.getFullYear() >= SUPPORTED_YEAR_MIN &&
                      cellDate.getFullYear() <= SUPPORTED_YEAR_MAX;
                    return (
                      <TouchableOpacity
                        key={toDateKey(cellDate)}
                        accessibilityRole="radio"
                        accessibilityLabel={cellDate.toLocaleDateString(
                          useBurmese ? "my-MM" : "en-US",
                          { dateStyle: "full" },
                        )}
                        accessibilityState={{
                          selected,
                          checked: selected,
                          disabled: !isSupported,
                        }}
                        disabled={!isSupported}
                        onPress={() => {
                          onChange(cellDate);
                          setVisible(false);
                        }}
                        style={{
                          width: "13%",
                          minHeight: 44,
                          alignItems: "center",
                          justifyContent: "center",
                          borderRadius: 10,
                          backgroundColor: selected
                            ? palette.primary
                            : "transparent",
                          opacity: isSupported ? (inMonth ? 1 : 0.45) : 0.25,
                        }}
                      >
                        <ThemedText type={TextType.SM}>
                          {useBurmese
                            ? toBurmeseNumerals(cellDate.getDate())
                            : cellDate.getDate()}
                        </ThemedText>
                      </TouchableOpacity>
                    );
                  })}
                </ThemedView>
                <CalendarButton
                  title={t("calendar.cancel")}
                  onPress={() => setVisible(false)}
                  variant="secondary"
                  size="small"
                  style={{ alignSelf: "flex-end", minHeight: 44 }}
                />
              </>
            )}
          </ThemedView>
        </View>
      </Modal>
    </>
  );
}

export function CalendarOptionPicker<T extends string>({
  title,
  value,
  options,
  onChange,
}: {
  title: string;
  value: T;
  options: readonly PickerOption<T>[];
  onChange: (value: T) => void;
}) {
  const { t } = useTranslation();
  const { scheme } = useTheme();
  const palette = getCalendarPalette(scheme);
  const { width, height } = useWindowDimensions();
  const [visible, setVisible] = useState(false);
  const selected = options.find((option) => option.value === value);

  return (
    <>
      <TouchableOpacity
        accessibilityRole="button"
        accessibilityLabel={title}
        accessibilityValue={{ text: selected?.label }}
        onPress={() => setVisible(true)}
        style={{
          minHeight: 44,
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          borderRadius: 12,
          borderWidth: 1,
          borderColor: palette.border,
          paddingHorizontal: 12,
          backgroundColor: palette.surface,
        }}
      >
        <ThemedText>{selected?.label ?? value}</ThemedText>
        <Ionicons name="chevron-down" size={18} color={palette.muted} />
      </TouchableOpacity>

      <Modal
        visible={visible}
        transparent
        animationType="fade"
        statusBarTranslucent
        onRequestClose={() => setVisible(false)}
      >
        <View
          style={{
            flex: 1,
            alignItems: "center",
            justifyContent: "center",
            padding: 16,
          }}
        >
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t("calendar.cancel")}
            onPress={() => setVisible(false)}
            style={{
              position: "absolute",
              top: 0,
              right: 0,
              bottom: 0,
              left: 0,
              backgroundColor: palette.scrim,
            }}
          />
          <ThemedView
            style={{
              width: Math.min(width - 32, 420),
              maxHeight: height * 0.8,
              overflow: "hidden",
              borderRadius: 24,
              borderWidth: 1,
              borderColor: palette.border,
              backgroundColor: palette.surface,
              elevation: 12,
              shadowColor: palette.shadow,
              shadowOpacity: 0.28,
              shadowRadius: 16,
              shadowOffset: { width: 0, height: 8 },
            }}
          >
            <ThemedView
              style={{
                minHeight: 60,
                flexDirection: "row",
                alignItems: "center",
                gap: 12,
                paddingLeft: 18,
                paddingRight: 12,
                borderBottomWidth: 1,
                borderBottomColor: palette.border,
              }}
            >
              <ThemedView style={{ flex: 1, backgroundColor: "transparent" }}>
                <ThemedText type={TextType.L} bold>
                  {title}
                </ThemedText>
              </ThemedView>
              <IconButton
                onIcon="close"
                offIcon="close"
                accessibilityLabel={t("calendar.cancel")}
                onPress={() => setVisible(false)}
                style={styles.monthButton}
                variant="subtle"
                size={22}
                touchTargetSize={44}
                color={palette.muted}
              />
            </ThemedView>
            <ScrollView
              contentContainerStyle={{ padding: 12, gap: 6 }}
              showsVerticalScrollIndicator
            >
              {options.map((option) => {
                const active = option.value === value;
                return (
                  <TouchableOpacity
                    key={option.value}
                    accessibilityRole="radio"
                    accessibilityLabel={option.label}
                    accessibilityState={{ selected: active, checked: active }}
                    onPress={() => {
                      onChange(option.value);
                      setVisible(false);
                    }}
                    style={{
                      minHeight: 44,
                      flexDirection: "row",
                      alignItems: "center",
                      justifyContent: "space-between",
                      borderRadius: 12,
                      paddingHorizontal: 12,
                      backgroundColor: active
                        ? palette.primary
                        : palette.surfaceRaised,
                    }}
                  >
                    <ThemedText>{option.label}</ThemedText>
                    {active && (
                      <Ionicons
                        name="checkmark"
                        size={18}
                        color={palette.selectedText}
                      />
                    )}
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          </ThemedView>
        </View>
      </Modal>
    </>
  );
}

const styles = {
  monthButton: {
    minWidth: 44,
    minHeight: 44,
    alignItems: "center" as const,
    justifyContent: "center" as const,
    borderRadius: 20,
  },
  weekRow: {
    flexDirection: "row" as const,
    justifyContent: "space-between" as const,
    backgroundColor: "transparent",
  },
  weekLabel: {
    width: "13%",
    textAlign: "center" as const,
  },
  dayGrid: {
    flexDirection: "row" as const,
    flexWrap: "wrap" as const,
    justifyContent: "space-between" as const,
    backgroundColor: "transparent",
  },
  cancelButton: {
    alignSelf: "flex-end" as const,
    minHeight: 44,
    justifyContent: "center" as const,
    borderRadius: 10,
    paddingHorizontal: 12,
  },
  yearGrid: {
    flexDirection: "row" as const,
    flexWrap: "wrap" as const,
    justifyContent: "space-between" as const,
    gap: 8,
    backgroundColor: "transparent",
  },
  yearOption: {
    width: "23%" as const,
    minHeight: 44,
    alignItems: "center" as const,
    justifyContent: "center" as const,
    borderRadius: 10,
  },
};

export type { MoonPhase, PickerOption };
