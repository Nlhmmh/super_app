import { StyleSheet } from "react-native";

export type PersonalEvent = {
  id: string;
  title: string;
  date: string;
  calendar: "gregorian" | "myanmar";
  recurring: boolean;
  reminder: boolean;
  /** Scheduled local reminder, so edits/deletes can cancel it. */
  notificationId?: string;
};

export const MONTH_LABEL_KEYS: Record<string, string> = {
  "First Waso": "month-first-waso",
  Tagu: "month-tagu",
  Kason: "month-kason",
  Nayon: "month-nayon",
  Waso: "month-waso",
  "Second Waso": "month-second-waso",
  Wagaung: "month-wagaung",
  Tawthalin: "month-tawthalin",
  Thadingyut: "month-thadingyut",
  Tazaungmon: "month-tazaungmon",
  Nadaw: "month-nadaw",
  Pyatho: "month-pyatho",
  Tabodwe: "month-tabodwe",
  Tabaung: "month-tabaung",
  "Late Tagu": "month-late-tagu",
  "Late Kason": "month-late-kason",
};

export const styles = StyleSheet.create({
  content: {
    paddingHorizontal: 12,
    paddingTop: 12,
    gap: 12,
    paddingBottom: 28,
  },
  contentWithTodayFab: {
    paddingBottom: 80,
  },
  tabRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 7,
  },
  tab: {
    flexBasis: "31%",
    flexGrow: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    minHeight: 48,
    borderRadius: 15,
    borderWidth: 1,
    paddingHorizontal: 7,
    paddingVertical: 8,
  },
  tabLabel: {
    flexShrink: 1,
    fontSize: 12,
    fontWeight: "600",
  },
  monthView: {
    gap: 12,
  },
  monthHeader: {
    minHeight: 48,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  monthTitleButton: {
    flex: 1,
    minHeight: 44,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 5,
  },
  monthTitle: {
    flexShrink: 1,
    fontSize: 20,
    fontWeight: "700",
  },
  iconButton: {
    width: 44,
    height: 44,
    flexShrink: 0,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
  },
  todayFabArea: {
    position: "absolute",
    right: 16,
    alignItems: "flex-end",
    justifyContent: "center",
  },
  monthInfoCard: {
    minHeight: 78,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    borderRadius: 18,
    borderWidth: 1,
    padding: 12,
  },
  seasonalMark: {
    width: 46,
    height: 46,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 16,
    gap: 1,
  },
  monthInfoText: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  infoLabel: {
    fontSize: 10,
    fontWeight: "700",
    letterSpacing: 0.6,
  },
  infoValue: {
    fontSize: 14,
    fontWeight: "700",
  },
  infoCaption: {
    fontSize: 10,
  },
  infoDivider: {
    width: StyleSheet.hairlineWidth,
    height: 46,
  },
  calendarPanel: {
    borderRadius: 18,
    borderWidth: 1,
    padding: 7,
    overflow: "hidden",
  },
  smallAction: {
    minHeight: 44,
    alignItems: "center",
    justifyContent: "center",
    alignSelf: "flex-start",
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  weekRow: {
    flexDirection: "row",
    alignItems: "center",
    minHeight: 36,
    borderRadius: 10,
    marginBottom: 4,
  },
  weekLabel: {
    flex: 1,
    textAlign: "center",
    fontSize: 11,
    fontWeight: "700",
    paddingHorizontal: 1,
  },
  gridRow: {
    flexDirection: "row",
    alignItems: "stretch",
  },
  dayCell: {
    flex: 1,
    minWidth: 0,
    minHeight: 62,
    alignItems: "center",
    justifyContent: "flex-start",
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 9,
    margin: 1,
    paddingHorizontal: 1,
    paddingTop: 3,
    paddingBottom: 2,
  },
  dayNumber: {
    fontSize: 15,
    lineHeight: 19,
    fontWeight: "700",
  },
  dayMonth: {
    width: "100%",
    minHeight: 12,
    textAlign: "center",
    fontSize: 8,
    lineHeight: 11,
  },
  lunarMeta: {
    minHeight: 13,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 2,
  },
  lunarDay: {
    fontSize: 8,
    lineHeight: 11,
  },
  indicatorSpacer: {
    minHeight: 13,
  },
  dayIndicators: {
    minHeight: 6,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 3,
    marginTop: 1,
  },
  indicatorDot: {
    width: 5,
    height: 5,
    borderRadius: 3,
  },
  todayCell: {
    borderWidth: 1.5,
  },
  swipeHint: {
    paddingTop: 7,
    textAlign: "center",
    fontSize: 10,
  },
  legendCard: {
    minHeight: 44,
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-around",
    gap: 8,
    borderRadius: 15,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 9,
  },
  legendItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
  },
  legendLabel: {
    fontSize: 10,
  },
  selectedDateCard: {
    gap: 9,
    borderRadius: 18,
    borderWidth: 1,
    padding: 14,
  },
  selectedDateHeader: {
    minHeight: 46,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  selectedDateCopy: {
    flex: 1,
    minWidth: 0,
    gap: 3,
  },
  selectedDateTitle: {
    fontSize: 17,
    fontWeight: "700",
  },
  selectedDateSub: {
    fontSize: 11,
  },
  phaseBadge: {
    minHeight: 40,
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    borderRadius: 14,
    paddingHorizontal: 8,
  },
  phaseText: {
    fontSize: 10,
    fontWeight: "600",
  },
  dateDivider: {
    height: StyleSheet.hairlineWidth,
  },
  eraLine: {
    minHeight: 24,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  eraLineText: {
    flex: 1,
    fontSize: 13,
  },
  expandedDetails: {
    gap: 8,
    paddingTop: 4,
  },
  yearTypeText: {
    fontSize: 12,
  },
  todayBadge: {
    alignSelf: "flex-start",
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  todayBadgeText: {
    fontSize: 11,
    fontWeight: "700",
  },
  pickerOverlay: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 20,
    backgroundColor: "rgba(0,0,0,0.5)",
  },
  pickerScrim: {
    position: "absolute",
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
  },
  pickerCard: {
    width: "100%",
    maxWidth: 420,
    borderRadius: 22,
    borderWidth: 1,
    padding: 16,
  },
  pickerYearRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 14,
  },
  pickerYear: {
    fontSize: 21,
    fontWeight: "700",
  },
  pickerMonthGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  pickerMonth: {
    flexBasis: "30%",
    flexGrow: 1,
    minHeight: 48,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 14,
    paddingHorizontal: 7,
  },
  pickerMonthText: {
    fontSize: 13,
    fontWeight: "600",
  },
  todayDateHeading: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  detailCard: {
    borderRadius: 18,
    borderWidth: 1,
    padding: 14,
    gap: 7,
  },
  yearGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  yearCard: {
    flexBasis: "30%",
    flexGrow: 1,
    minHeight: 88,
    borderRadius: 14,
    borderWidth: 1,
    padding: 10,
    justifyContent: "center",
    gap: 4,
  },
  yearCardTitle: {
    fontSize: 14,
    fontWeight: "700",
  },
  yearCardSubtitle: {
    fontSize: 11,
  },
  input: {
    minHeight: 44,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 12,
  },
  fieldRow: {
    flexDirection: "row",
    gap: 8,
  },
  flexInput: {
    flex: 1,
  },
});

export type CalendarTab =
  "month" | "year" | "today" | "convert" | "events" | "holidays";
