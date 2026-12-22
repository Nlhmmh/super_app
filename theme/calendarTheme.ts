import type { ThemeScheme } from "./ThemeContext";
import type { DayTone } from "@/utils/myanmarCalendarClassification";

export type CalendarDayTonePalette = {
  background: string;
  foreground: string;
  /** Secondary text (lunar line) on this background. */
  muted: string;
  /** Hairline cell border. */
  border: string;
};

export type CalendarPalette = {
  background: string;
  surface: string;
  surfaceRaised: string;
  primary: string;
  primaryDeep: string;
  gold: string;
  goldSoft: string;
  text: string;
  muted: string;
  border: string;
  holiday: string;
  observance: string;
  selectedText: string;
  shadow: string;
  /** Today outline. */
  todayRing: string;
  /** Selected-date outline; contrasts with every day tone. */
  selectedRing: string;
  /** Background day tones, by occasion priority. */
  dayTones: Record<DayTone, CalendarDayTonePalette>;
  /** Accent (icons, chips) per occasion. */
  accents: {
    public: string;
    sabbath: string;
    sabbathEve: string;
    festival: string;
    event: string;
  };
};

const palettes: Record<ThemeScheme, CalendarPalette> = {
  light: {
    background: "#F8F3E8",
    surface: "#FFFCF5",
    surfaceRaised: "#F2E8D4",
    primary: "#842B3D",
    primaryDeep: "#571827",
    gold: "#C49A45",
    goldSoft: "#E8D7AF",
    text: "#34251F",
    muted: "#76685A",
    border: "#DFD0B4",
    holiday: "#B64042",
    observance: "#34745D",
    selectedText: "#FFF9EC",
    shadow: "rgba(54, 28, 22, 0.12)",
    todayRing: "#C49A45",
    selectedRing: "#2A0F17",
    dayTones: {
      normal: { background: "#FFFDF6", foreground: "#38291F", muted: "#76685A", border: "#E8DCC4" },
      public: { background: "#B52E3E", foreground: "#FFFFFF", muted: "#FFE3E6", border: "#B52E3E" },
      publicProvisional: { background: "#F8E1E3", foreground: "#8E1F2E", muted: "#8E3F49", border: "#B52E3E" },
      sabbath: { background: "#B9D8C3", foreground: "#18543A", muted: "#24603F", border: "#9CC5A9" },
      sabbathEve: { background: "#E4EDDF", foreground: "#487653", muted: "#4F6F55", border: "#CBDCC4" },
      festival: { background: "#E8CB80", foreground: "#65470F", muted: "#6E5016", border: "#D8B663" },
      event: { background: "#E8DDF3", foreground: "#69428A", muted: "#6B4F86", border: "#D3C2E6" },
    },
    accents: {
      public: "#B52E3E",
      sabbath: "#2E7A51",
      sabbathEve: "#5F8F6A",
      festival: "#A87A1C",
      event: "#7C4FA3",
    },
  },
  dark: {
    background: "#17151A",
    surface: "#252129",
    surfaceRaised: "#332934",
    primary: "#A64658",
    primaryDeep: "#281820",
    gold: "#D6B66C",
    goldSoft: "#55452E",
    text: "#F5EBDD",
    muted: "#B8AA9B",
    border: "#51464A",
    holiday: "#F1847B",
    observance: "#8FC5A8",
    selectedText: "#FFF9EC",
    shadow: "rgba(0, 0, 0, 0.3)",
    todayRing: "#E0BE6E",
    selectedRing: "#FFF9EC",
    dayTones: {
      normal: { background: "#211D24", foreground: "#F5EBDD", muted: "#B8AA9B", border: "#3A3238" },
      public: { background: "#9E2A38", foreground: "#FFFFFF", muted: "#FFD9DD", border: "#9E2A38" },
      publicProvisional: { background: "#3A1E24", foreground: "#FFB3BC", muted: "#E39AA3", border: "#C95563" },
      sabbath: { background: "#1F4A33", foreground: "#C4ECD2", muted: "#A6D6B7", border: "#2D5E43" },
      sabbathEve: { background: "#27352A", foreground: "#B8D5B6", muted: "#9DBB9B", border: "#35473A" },
      festival: { background: "#57441A", foreground: "#F6E2AA", muted: "#E2CB8E", border: "#6E5727" },
      event: { background: "#3D2F51", foreground: "#E2D0F6", muted: "#C9B5E2", border: "#4E3E66" },
    },
    accents: {
      public: "#F08A95",
      sabbath: "#7FCB9C",
      sabbathEve: "#A9C9A5",
      festival: "#E3C373",
      event: "#C7A8EC",
    },
  },
};

export function getCalendarPalette(scheme: ThemeScheme): CalendarPalette {
  return palettes[scheme];
}
