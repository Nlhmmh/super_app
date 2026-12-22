import Svg, { Circle, Path } from "react-native-svg";

export default function CalendarMoonPhaseIcon({
  phase,
  size = 16,
  color,
  backgroundColor = "transparent",
}: {
  phase: "waxing" | "full" | "waning" | "new";
  size?: number;
  /** Calendar palette colour; required so no hard-coded fallback exists. */
  color: string;
  backgroundColor?: string;
}) {
  const fill = phase === "full" ? color : backgroundColor;

  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Circle
        cx="12"
        cy="12"
        r="9"
        fill={fill}
        stroke={color}
        strokeWidth="1.5"
      />
      {phase === "waxing" && <Path d="M12 3a9 9 0 0 1 0 18V3Z" fill={color} />}
      {phase === "waning" && <Path d="M12 3a9 9 0 0 0 0 18V3Z" fill={color} />}
    </Svg>
  );
}
