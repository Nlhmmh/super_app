import { GpsInfoTool } from "./location/GpsInfoTool";
import { SpeedometerTool } from "./location/SpeedometerTool";
import { DistanceTool } from "./location/DistanceTool";
import { AltimeterTool } from "./location/AltimeterTool";

type LocationTool = "gps" | "speedometer" | "distance" | "altimeter";

function isLocationTool(value: string): value is LocationTool {
  return ["gps", "speedometer", "distance", "altimeter"].includes(value);
}

export default function LocationToolScreen({
  tool,
  active,
  screenFocused,
}: {
  tool: LocationTool;
  active: boolean;
  screenFocused: boolean;
}) {
  if (!isLocationTool(tool)) return null;
  if (tool === "gps") return <GpsInfoTool active={active} />;
  if (tool === "speedometer") return <SpeedometerTool active={active} />;
  if (tool === "distance") {
    return <DistanceTool active={active} screenFocused={screenFocused} />;
  }
  return <AltimeterTool active={active} />;
}
