import type { ThemeScheme } from "./ThemeContext";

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
  },
};

export function getCalendarPalette(scheme: ThemeScheme): CalendarPalette {
  return palettes[scheme];
}
