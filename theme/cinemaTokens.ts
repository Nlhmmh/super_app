// Semantic colours for the cinematic Video Player. Video reads best on a dark
// surface, so the player uses this fixed palette in both app themes; every
// foreground/background pair below keeps WCAG AA contrast on `background`.
export const cinemaColors = {
  /** Screen background around the video. */
  background: "#111113",
  /** Letterbox / video surface. */
  video: "#000000",
  /** Raised surfaces: chips, rows, sheets. */
  elevated: "#252529",
  /** Pressed/selected overlay on dark surfaces. */
  pressed: "rgba(255,255,255,0.12)",
  divider: "#303035",
  accent: "#E4CC76",
  /** Foreground on `accent`. */
  onAccent: "#1D1A0C",
  text: "#F6F6F7",
  textSecondary: "#99999F",
  danger: "#F2B8B5",
  /** Scrims over arbitrary video frames. */
  scrim: "rgba(0,0,0,0.6)",
  controlFill: "rgba(0,0,0,0.4)",
  track: "rgba(255,255,255,0.24)",
  buffered: "rgba(255,255,255,0.45)",
} as const;

/** Top/bottom gradient scrims (native CSS gradients, React Native ≥ 0.76). */
export const cinemaGradients = {
  top: "linear-gradient(to bottom, rgba(0,0,0,0.7), rgba(0,0,0,0))",
  bottom: "linear-gradient(to top, rgba(0,0,0,0.78), rgba(0,0,0,0))",
} as const;
