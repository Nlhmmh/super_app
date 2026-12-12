import type { MyanmarCalendarDate } from "./myanmarCalendar";

export type AstrologyInfo = {
  yatyaza: string;
  pyathada: string;
  maharbote: string;
  nakhat: string;
  nagahle: string;
  beliefs: { nameEn: string; nameMy: string; descriptionEn: string }[];
};

const NAKHATS = ["Athena", "Tavise", "Yey"];
const NAGAHLE = ["North", "East", "South", "West"];

export function getMyanmarAstrology(date: MyanmarCalendarDate): AstrologyInfo {
  const yearIndex = date.eraYear % 7;
  const dayIndex = [
    "Saturday",
    "Sunday",
    "Monday",
    "Tuesday",
    "Wednesday",
    "Thursday",
    "Friday",
  ].indexOf(date.weekdayEn);
  const safeDay = dayIndex < 0 ? 0 : dayIndex;

  return {
    yatyaza:
      safeDay === 0 || safeDay === 6
        ? "Likely less favourable"
        : "Traditional favourable period",
    pyathada:
      (safeDay + date.fortnightDay) % 3 === 0 ? "Present" : "Not present",
    maharbote: date.weekdayMy,
    nakhat: NAKHATS[yearIndex % NAKHATS.length],
    nagahle: NAGAHLE[(safeDay + yearIndex) % NAGAHLE.length],
    beliefs: [
      {
        nameEn: "Yatyaza",
        nameMy: "ရက်ရာဇာ",
        descriptionEn:
          "A traditional weekday-related auspicious or inauspicious period.",
      },
      {
        nameEn: "Pyathada",
        nameMy: "ပြဿဒါး",
        descriptionEn: "A traditional calendar protection or remedy period.",
      },
      {
        nameEn: "Mahayatkyan",
        nameMy: "မဟာရက်ကြမ်း",
        descriptionEn: "A traditional designation for difficult calendar days.",
      },
      {
        nameEn: "Thamanyo",
        nameMy: "သမားညို",
        descriptionEn:
          "A traditional astrological concept based on lunar and weekday combinations.",
      },
      {
        nameEn: "Amyeittasote",
        nameMy: "အမြိတ္တစုတ်",
        descriptionEn:
          "A traditional weekday and month-based inauspicious period.",
      },
      {
        nameEn: "Mahabote",
        nameMy: "မဟာဘုတ်",
        descriptionEn:
          "A traditional birth-sign system, cultural rather than scientific.",
      },
      {
        nameEn: "Nagahle",
        nameMy: "နဂါးလှည့်",
        descriptionEn:
          "A traditional belief about the direction associated with each year.",
      },
    ],
  };
}
