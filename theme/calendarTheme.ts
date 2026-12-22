import type { ThemeScheme } from "./ThemeContext";
import type { DayTone } from "@/utils/myanmarCalendarClassification";

/**
 * Myanmar Calendar colour system (calendar-only; the global app theme is not
 * touched). Royal burgundy, warm parchment, antique gold, crimson and jade.
 * Text pairs target WCAG AA (≥ 4.5:1 for small lunar text, ≥ 3:1 for rings).
 */
export type CalendarDayTonePalette = {
  background: string;
  /** Gregorian number and primary text. */
  foreground: string;
  /** Lunar line, month label (secondary text). */
  muted: string;
  /** Moon symbol and occasion icons. */
  icon: string;
  /** Hairline cell border. */
  border: string;
  /** Today outline drawn on this background. */
  todayRing: string;
  /** Selected-date outline and bar drawn on this background. */
  selectedRing: string;
};

export type CalendarButtonPalette = {
  background: string;
  foreground: string;
  border: string;
  pressed: string;
};

export type CalendarPalette = {
  /** Screen background (traditional ivory). */
  background: string;
  /** Cards and sheets (warm parchment). */
  surface: string;
  /** Inactive navigation, inputs, chips (muted parchment). */
  surfaceRaised: string;
  /** Active navigation and primary actions (burgundy). */
  primary: string;
  /** Header and hero background (royal burgundy). */
  primaryDeep: string;
  /** Decorative antique gold. */
  gold: string;
  /** Header icons, Burmese subtitle and accents on burgundy (light gold). */
  goldSoft: string;
  text: string;
  muted: string;
  border: string;
  /** Warm white text on burgundy surfaces. */
  selectedText: string;
  /** Header title. */
  headerTitle: string;
  /** Saturday/Sunday headings and normal weekend dates. */
  weekend: string;
  shadow: string;
  /** Modal scrim. */
  scrim: string;
  /** Today/selected outlines outside the grid (pills, year cards). */
  todayRing: string;
  selectedRing: string;
  /** Background day tones; `outside` is a normal day outside the month. */
  dayTones: Record<DayTone | "outside", CalendarDayTonePalette>;
  /** Readable semantic colours for icons/text on cards (match the cells). */
  accents: {
    public: string;
    sabbath: string;
    sabbathEve: string;
    festival: string;
    event: string;
  };
  buttons: {
    primary: CalendarButtonPalette;
    secondary: CalendarButtonPalette;
    tertiary: CalendarButtonPalette;
  };
  switchTrackOn: string;
  switchTrackOff: string;
  switchThumbOn: string;
  switchThumbOff: string;
};

// Light rings: dark antique gold / teak, except on crimson where light gold /
// warm white keep ≥ 3:1. Shared so every tone resolves the same way.
const LIGHT_RINGS = { todayRing: "#8A6114", selectedRing: "#33271E" } as const;
const LIGHT_HOLIDAY = {
  background: "#B32635",
  foreground: "#FFF8E9",
  muted: "#FFE4D9",
  icon: "#FFF8E9",
  border: "#B32635",
  todayRing: "#F3D27A",
  selectedRing: "#FFF8E9",
} as const;
const DARK_RINGS = { todayRing: "#D6B45D", selectedRing: "#FFF4E5" } as const;
const DARK_HOLIDAY = {
  background: "#A5293C",
  foreground: "#FFF4E5",
  muted: "#FFDCCF",
  icon: "#FFF4E5",
  border: "#A5293C",
  ...DARK_RINGS,
} as const;

const palettes: Record<ThemeScheme, CalendarPalette> = {
  light: {
    background: "#F5EEDF",
    surface: "#FFFCF3",
    surfaceRaised: "#EAE0CD",
    primary: "#81283B",
    primaryDeep: "#591C2A",
    gold: "#C49A40",
    goldSoft: "#D6B45D",
    text: "#33271E",
    // #786A56 adjusted to #6E604D: 4.0:1 → 4.7:1 on muted parchment chips.
    muted: "#6E604D",
    border: "#D9C9AA",
    selectedText: "#FFFCF3",
    headerTitle: "#FFFCF3",
    weekend: "#81283B",
    shadow: "rgba(51, 39, 30, 0.12)",
    scrim: "rgba(33, 26, 23, 0.5)",
    todayRing: "#8A6114",
    selectedRing: "#33271E",
    dayTones: {
      normal: { background: "#FFFCF3", foreground: "#33271E", muted: "#6E604D", icon: "#81283B", border: "#E4D7BE", ...LIGHT_RINGS },
      outside: { background: "#F0EBE0", foreground: "#6E604D", muted: "#6E604D", icon: "#6E604D", border: "#E4DCCB", ...LIGHT_RINGS },
      public: LIGHT_HOLIDAY,
      // Not yet confirmed: same crimson, distinguished by a dashed outline
      // and the outline ribbon icon.
      publicProvisional: { ...LIGHT_HOLIDAY, border: "#FFE4D9" },
      // Secondary text darkened from #38684C (4.2:1) to #2D5F43 (4.9:1).
      sabbath: { background: "#BBD8C4", foreground: "#24583D", muted: "#2D5F43", icon: "#24583D", border: "#A6C9B1", ...LIGHT_RINGS },
      sabbathEve: { background: "#E5EDDF", foreground: "#42694A", muted: "#42694A", icon: "#42694A", border: "#CFDDC6", ...LIGHT_RINGS },
      festival: { background: "#EBD39B", foreground: "#79500E", muted: "#79500E", icon: "#79500E", border: "#DCBF7C", ...LIGHT_RINGS },
      event: { background: "#E8DDF0", foreground: "#634479", muted: "#634479", icon: "#634479", border: "#D6C6E3", ...LIGHT_RINGS },
    },
    accents: {
      public: "#B32635",
      sabbath: "#24583D",
      sabbathEve: "#42694A",
      festival: "#79500E",
      event: "#634479",
    },
    buttons: {
      primary: { background: "#81283B", foreground: "#FFFCF3", border: "#81283B", pressed: "#591C2A" },
      secondary: { background: "#EAE0CD", foreground: "#33271E", border: "#D9C9AA", pressed: "#DDD0B7" },
      tertiary: { background: "transparent", foreground: "#81283B", border: "transparent", pressed: "#EAE0CD" },
    },
    switchTrackOn: "#C49A40",
    switchTrackOff: "#D9C9AA",
    switchThumbOn: "#81283B",
    switchThumbOff: "#FFFCF3",
  },
  dark: {
    background: "#211A17",
    surface: "#302620",
    surfaceRaised: "#3B2F27",
    primary: "#81283B",
    primaryDeep: "#591C2A",
    gold: "#D6B45D",
    goldSoft: "#D6B45D",
    text: "#F4E8D0",
    muted: "#C7B8A3",
    border: "#514238",
    selectedText: "#FFF8E9",
    headerTitle: "#FFF8E9",
    weekend: "#E89AA5",
    shadow: "rgba(0, 0, 0, 0.32)",
    scrim: "rgba(0, 0, 0, 0.58)",
    todayRing: "#D6B45D",
    selectedRing: "#FFF4E5",
    dayTones: {
      normal: { background: "#302620", foreground: "#F4E8D0", muted: "#C7B8A3", icon: "#D6B45D", border: "#43372E", ...DARK_RINGS },
      outside: { background: "#2A221D", foreground: "#B3A48F", muted: "#B3A48F", icon: "#B3A48F", border: "#3A2F28", ...DARK_RINGS },
      public: DARK_HOLIDAY,
      publicProvisional: { ...DARK_HOLIDAY, border: "#FFDCCF" },
      sabbath: { background: "#244E3B", foreground: "#BCE4C7", muted: "#A9D6B6", icon: "#BCE4C7", border: "#2F5E48", ...DARK_RINGS },
      sabbathEve: { background: "#303D2E", foreground: "#A6C49B", muted: "#A6C49B", icon: "#A6C49B", border: "#3D4C3A", ...DARK_RINGS },
      festival: { background: "#58441E", foreground: "#F0D18A", muted: "#E6C77E", icon: "#F0D18A", border: "#6B5428", ...DARK_RINGS },
      event: { background: "#45334F", foreground: "#DCC5EF", muted: "#D0B8E6", icon: "#DCC5EF", border: "#56415F", ...DARK_RINGS },
    },
    accents: {
      public: "#F0909C",
      sabbath: "#BCE4C7",
      sabbathEve: "#A6C49B",
      festival: "#F0D18A",
      event: "#DCC5EF",
    },
    buttons: {
      primary: { background: "#81283B", foreground: "#FFF8E9", border: "#81283B", pressed: "#6B2132" },
      secondary: { background: "#3B2F27", foreground: "#F4E8D0", border: "#514238", pressed: "#463830" },
      tertiary: { background: "transparent", foreground: "#E8C66E", border: "transparent", pressed: "#3B2F27" },
    },
    switchTrackOn: "#C49A40",
    switchTrackOff: "#514238",
    switchThumbOn: "#F4E8D0",
    switchThumbOff: "#C7B8A3",
  },
};

export function getCalendarPalette(scheme: ThemeScheme): CalendarPalette {
  return palettes[scheme];
}
