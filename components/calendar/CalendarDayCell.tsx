import PressedButton from "@/components/PressedButton";
import { Ionicons } from "@expo/vector-icons";
import { memo } from "react";
import { StyleSheet, Text, View } from "react-native";
import type { CalendarPalette } from "@/theme/calendarTheme";
import type { MyanmarCalendarDate } from "@/utils/myanmarCalendar";
import type { DayClassification } from "@/utils/myanmarCalendarClassification";
import { type IoniconName, OCCASION_ICONS } from "./CalendarDisplayContext";

export type DayCellModel = {
  key: string;
  dayOfMonth: string;
  inMonth: boolean;
  today: boolean;
  mm: MyanmarCalendarDate;
  classification: DayClassification;
  /** Lunar month abbreviation when this cell starts a month/row, else null. */
  monthLabel: string | null;
  fortnight: string;
  accessibilityLabel: string;
  /** Saturday or Sunday. */
  weekend: boolean;
};

/** Icons for every occasion the cell has; at most two fit in a cell. */
function markerIcons(model: DayCellModel): IoniconName[] {
  const { markers } = model.classification;
  const icons: IoniconName[] = [];
  if (markers.publicHoliday) icons.push(OCCASION_ICONS.public);
  else if (markers.provisionalHoliday) icons.push(OCCASION_ICONS.provisional);
  if (markers.sabbath) icons.push(OCCASION_ICONS.sabbath);
  else if (markers.sabbathEve) icons.push(OCCASION_ICONS.sabbathEve);
  if (markers.festival) icons.push(OCCASION_ICONS.festival);
  if (markers.personalEvent) icons.push(OCCASION_ICONS.event);
  return icons.slice(0, 2);
}

function CalendarDayCell({
  model,
  selected,
  palette,
  showMoonPhases,
  compact,
  onPress,
}: {
  model: DayCellModel;
  selected: boolean;
  palette: CalendarPalette;
  showMoonPhases: boolean;
  compact: boolean;
  onPress: (key: string, inMonth: boolean) => void;
}) {
  const special = model.classification.tone !== "normal";
  // Normal days outside the month use the muted outside tone; occasions keep
  // their colour (slightly reduced) so they stay recognizable.
  const tone = palette.dayTones[!model.inMonth && !special ? "outside" : model.classification.tone];
  // Weekend colour applies only to normal in-month dates; occasion text wins.
  const numberColor = model.weekend && !special && model.inMonth ? palette.weekend : tone.foreground;
  const icons = markerIcons(model);
  // Rings never replace the occasion background.
  const ringColor = selected ? tone.selectedRing : model.today ? tone.todayRing : tone.border;
  const ringWidth = selected || model.today ? 2 : StyleSheet.hairlineWidth;

  return (
    <PressedButton
      accessibilityRole="button"
      accessibilityLabel={model.accessibilityLabel}
      accessibilityState={{ selected }}
      onPress={() => onPress(model.key, model.inMonth)}
      style={[
        styles.cell,
        {
          minHeight: compact ? 50 : 58,
          backgroundColor: tone.background,
          borderColor: ringColor,
          borderWidth: ringWidth,
          opacity: model.inMonth || !special ? 1 : 0.72,
        },
      ]}
    >
      {selected && model.today && (
        <View
          pointerEvents="none"
          style={[styles.innerRing, { borderColor: tone.todayRing }]}
        />
      )}
      {model.classification.tone === "publicProvisional" && !selected && !model.today && (
        <View pointerEvents="none" style={[styles.provisionalRing, { borderColor: tone.border }]} />
      )}
      {icons.length > 0 && (
        <View style={styles.markers} pointerEvents="none">
          {icons.map((icon) => (
            <Ionicons key={icon} name={icon} size={9} color={tone.icon} />
          ))}
        </View>
      )}
      <Text
        style={[
          styles.number,
          { color: numberColor },
          model.today && styles.todayNumber,
        ]}
      >
        {model.dayOfMonth}
      </Text>
      <View style={styles.lunar}>
        {showMoonPhases && <MoonGlyph phase={model.mm.moonPhase} color={tone.icon} />}
        <Text numberOfLines={1} style={[styles.lunarText, { color: tone.muted }]}>
          {model.fortnight}
        </Text>
      </View>
      {!compact && (
        <Text
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.7}
          style={[styles.month, { color: tone.muted }]}
        >
          {model.monthLabel ?? " "}
        </Text>
      )}
      {selected && (
        <View
          pointerEvents="none"
          style={[styles.selectionBar, { backgroundColor: tone.selectedRing }]}
        />
      )}
    </PressedButton>
  );
}

/** Plain-View moon (cheaper than an SVG in each of 42 cells). */
function MoonGlyph({ phase, color }: { phase: MyanmarCalendarDate["moonPhase"]; color: string }) {
  return (
    <View style={[styles.moon, { borderColor: color }, phase === "full" && { backgroundColor: color }]}>
      {(phase === "waxing" || phase === "waning") && (
        <View style={[styles.moonHalf, phase === "waxing" ? styles.moonRight : styles.moonLeft, { backgroundColor: color }]} />
      )}
    </View>
  );
}

export default memo(CalendarDayCell);

const styles = StyleSheet.create({
  cell: {
    flex: 1,
    minWidth: 0,
    alignItems: "center",
    justifyContent: "flex-start",
    borderRadius: 9,
    margin: 1.5,
    paddingTop: 4,
    paddingBottom: 3,
    paddingHorizontal: 1,
    overflow: "hidden",
  },
  innerRing: {
    position: "absolute",
    top: 1,
    right: 1,
    bottom: 1,
    left: 1,
    borderRadius: 7,
    borderWidth: 1.5,
  },
  provisionalRing: {
    position: "absolute",
    top: 2,
    right: 2,
    bottom: 2,
    left: 2,
    borderRadius: 7,
    borderWidth: 1,
    borderStyle: "dashed",
  },
  markers: {
    position: "absolute",
    top: 2,
    right: 2,
    flexDirection: "row",
    gap: 1,
  },
  number: {
    fontSize: 16,
    lineHeight: 20,
    fontWeight: "700",
  },
  todayNumber: {
    fontWeight: "900",
  },
  lunar: {
    minHeight: 13,
    flexDirection: "row",
    alignItems: "center",
    gap: 2,
  },
  moon: {
    width: 9,
    height: 9,
    borderRadius: 4.5,
    borderWidth: 1,
    overflow: "hidden",
  },
  moonHalf: {
    position: "absolute",
    top: 0,
    bottom: 0,
    width: "50%",
  },
  moonRight: { right: 0 },
  moonLeft: { left: 0 },
  lunarText: {
    fontSize: 9,
    lineHeight: 12,
    fontWeight: "600",
  },
  month: {
    width: "100%",
    textAlign: "center",
    fontSize: 8,
    lineHeight: 11,
  },
  selectionBar: {
    position: "absolute",
    bottom: 2,
    width: 14,
    height: 3,
    borderRadius: 2,
  },
});
