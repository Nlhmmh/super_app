import type { WeatherTone } from "@/utils/home/homeSummaries";

export type WeatherTonePalette = {
  /** Gradient start (top-left) and end (bottom-right). */
  from: string;
  to: string;
  /** Text on the gradient; contrast ≥ 7:1 against both stops. */
  foreground: string;
  /** Condition icon colour. */
  icon: string;
  /** Translucent disc behind the icon. */
  iconBackground: string;
};

// Weather-condition palettes for the Home weather chip, light and dark
// variants. Light tones use soft skies with dark text; dark tones use deep
// skies with light text, so the chip stays readable in both app themes.
export const weatherTones: Record<
  "light" | "dark",
  Record<WeatherTone, WeatherTonePalette>
> = {
  light: {
    sunny: { from: "#FFE79A", to: "#FFB870", foreground: "#3D2400", icon: "#B45A00", iconBackground: "rgba(255,255,255,0.55)" },
    night: { from: "#4A4FA3", to: "#23275E", foreground: "#F4F3FF", icon: "#FFE8A3", iconBackground: "rgba(255,255,255,0.16)" },
    cloudy: { from: "#E1EAF5", to: "#B9C9DD", foreground: "#1D2A3F", icon: "#3F5A80", iconBackground: "rgba(255,255,255,0.6)" },
    fog: { from: "#E8E6E0", to: "#CBC7BD", foreground: "#2C2A25", icon: "#625D51", iconBackground: "rgba(255,255,255,0.55)" },
    rain: { from: "#C6E2F8", to: "#7EB1E4", foreground: "#0A2742", icon: "#14579A", iconBackground: "rgba(255,255,255,0.55)" },
    storm: { from: "#8F86CC", to: "#4A4290", foreground: "#FAF8FF", icon: "#FFD54F", iconBackground: "rgba(255,255,255,0.18)" },
    snow: { from: "#F4FBFF", to: "#CBE6F7", foreground: "#17354A", icon: "#2F83BE", iconBackground: "rgba(255,255,255,0.7)" },
  },
  dark: {
    sunny: { from: "#77521A", to: "#8F4A1C", foreground: "#FFF3DC", icon: "#FFC94D", iconBackground: "rgba(0,0,0,0.22)" },
    night: { from: "#2B2F6C", to: "#171A3B", foreground: "#ECEBFF", icon: "#FFE8A3", iconBackground: "rgba(255,255,255,0.1)" },
    cloudy: { from: "#3A4757", to: "#27303C", foreground: "#E6EDF5", icon: "#AFC2DB", iconBackground: "rgba(255,255,255,0.1)" },
    fog: { from: "#403E38", to: "#2C2B27", foreground: "#EFECE4", icon: "#C3BEB1", iconBackground: "rgba(255,255,255,0.1)" },
    rain: { from: "#21466E", to: "#142C47", foreground: "#E4F1FD", icon: "#8CC4F5", iconBackground: "rgba(255,255,255,0.1)" },
    storm: { from: "#453C80", to: "#272150", foreground: "#F3F0FF", icon: "#FFD54F", iconBackground: "rgba(255,255,255,0.1)" },
    snow: { from: "#33516A", to: "#223849", foreground: "#EAF7FF", icon: "#C2E7FF", iconBackground: "rgba(255,255,255,0.12)" },
  },
};
