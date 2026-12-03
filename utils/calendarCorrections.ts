export type CalendarCorrectionType = "full-moon" | "watat";

export type CalendarCorrection = {
  era: "era-1-3" | "era-2" | "era-3";
  year: number;
  type: CalendarCorrectionType;
  correction: number;
  source: string;
  explanation: string;
};

export const CALENDAR_CORRECTION_VERSION = "mycal-2.2.0-exceptions-1";

export const CALENDAR_CORRECTIONS: readonly CalendarCorrection[] = [
  { era: "era-1-3", year: 1201, type: "watat", correction: 1, source: "mycal EXCEPTIONS.md; Yan Naing Aye mmcal exception tables", explanation: "Force ME 1201 to a Watat year." },
  { era: "era-1-3", year: 1202, type: "watat", correction: 0, source: "mycal EXCEPTIONS.md; Yan Naing Aye mmcal exception tables", explanation: "Force ME 1202 to a common year." },
  { era: "era-2", year: 1261, type: "full-moon", correction: -1, source: "mycal EXCEPTIONS.md; Yan Naing Aye mmcal exception tables", explanation: "Adjust the calculated Waso full-moon reference by one day." },
  { era: "era-2", year: 1263, type: "watat", correction: 1, source: "mycal EXCEPTIONS.md; Yan Naing Aye mmcal exception tables", explanation: "Force ME 1263 to a Watat year." },
  { era: "era-2", year: 1264, type: "watat", correction: 0, source: "mycal EXCEPTIONS.md; Yan Naing Aye mmcal exception tables", explanation: "Force ME 1264 to a common year." },
  { era: "era-3", year: 1344, type: "watat", correction: 1, source: "mycal EXCEPTIONS.md; Yan Naing Aye mmcal exception tables", explanation: "Force ME 1344 to a Watat year." },
  { era: "era-3", year: 1345, type: "watat", correction: 0, source: "mycal EXCEPTIONS.md; Yan Naing Aye mmcal exception tables", explanation: "Force ME 1345 to a common year." },
  { era: "era-3", year: 1377, type: "full-moon", correction: 1, source: "mycal EXCEPTIONS.md; Yan Naing Aye mmcal exception tables", explanation: "Adjust the calculated full-moon reference by one day." },
];
