import * as SunCalc from "suncalc";

export type SolarInfo = {
  sunrise: Date | undefined;
  sunset: Date | undefined;
  noon: Date;
  goldenHour: Date | undefined;
  civilDawn: Date | undefined;
  civilDusk: Date | undefined;
  nauticalDawn: Date | undefined;
  nauticalDusk: Date | undefined;
  astronomicalDawn: Date | undefined;
  astronomicalDusk: Date | undefined;
};

export type MoonInfo = {
  fraction: number;
  phase: number;
  phaseName: "newMoon" | "waxingCrescent" | "firstQuarter" | "waxingGibbous" | "fullMoon" | "waningGibbous" | "lastQuarter" | "waningCrescent";
  ageDays: number;
  waxing: boolean;
  times: ReturnType<typeof SunCalc.getMoonTimes>;
  position: ReturnType<typeof SunCalc.getMoonPosition>;
};

function optionalDate(value: Date | null | undefined): Date | undefined {
  return value instanceof Date && !Number.isNaN(value.getTime()) ? value : undefined;
}

export function getSolarInfo(date: Date, latitude: number, longitude: number): SolarInfo {
  const times = SunCalc.getTimes(date, latitude, longitude);
  return {
    sunrise: optionalDate(times.sunrise),
    sunset: optionalDate(times.sunset),
    noon: optionalDate(times.solarNoon) ?? date,
    goldenHour: optionalDate(times.goldenHourEnd),
    civilDawn: optionalDate(times.dawn),
    civilDusk: optionalDate(times.dusk),
    nauticalDawn: optionalDate(times.nauticalDawn),
    nauticalDusk: optionalDate(times.nauticalDusk),
    astronomicalDawn: optionalDate(times.nightEnd),
    astronomicalDusk: optionalDate(times.night),
  };
}

export function getMoonInfo(date: Date, latitude: number, longitude: number): MoonInfo {
  const illumination = SunCalc.getMoonIllumination(date);
  const phase = illumination.phase;
  let phaseName: MoonInfo["phaseName"];
  if (phase < 0.0625 || phase >= 0.9375) phaseName = "newMoon";
  else if (phase < 0.1875) phaseName = "waxingCrescent";
  else if (phase < 0.3125) phaseName = "firstQuarter";
  else if (phase < 0.4375) phaseName = "waxingGibbous";
  else if (phase < 0.5625) phaseName = "fullMoon";
  else if (phase < 0.6875) phaseName = "waningGibbous";
  else if (phase < 0.8125) phaseName = "lastQuarter";
  else phaseName = "waningCrescent";
  return {
    fraction: illumination.fraction,
    phase,
    phaseName,
    ageDays: phase * 29.53058867,
    waxing: phase < 0.5,
    times: SunCalc.getMoonTimes(date, latitude, longitude),
    position: SunCalc.getMoonPosition(date, latitude, longitude),
  };
}

export function findNextMajorMoonPhase(
  from: Date,
  targetPhase: number,
): Date {
  const target = ((targetPhase % 1) + 1) % 1;
  let result = new Date(from);
  result.setMinutes(Math.floor(result.getMinutes() / 30) * 30, 0, 0);
  let bestTime = result.getTime();
  let bestDistance = 1;
  for (let minutes = 30; minutes <= 31 * 24 * 60; minutes += 180) {
    const candidate = new Date(result.getTime() + minutes * 60 * 1000);
    const phase = SunCalc.getMoonIllumination(candidate).phase;
    let distance = Math.abs(phase - target);
    distance = Math.min(distance, 1 - distance);
    if (distance < bestDistance) {
      bestDistance = distance;
      bestTime = candidate.getTime();
    }
  }
  return new Date(bestTime);
}
