import { useTranslation } from "react-i18next";
import { ThemedView } from "@/components/ThemedView";
import { useTheme } from "@/theme/ThemeContext";
import type { gregorianToMyanmar } from "@/utils/myanmarCalendar";
import { TextType, ThemedText } from "@/components/ThemedText";
import { getCalendarPalette } from "@/theme/calendarTheme";
import { getMyanmarAstrology } from "@/utils/myanmarAstrology";
import { styles } from "./calendarShared";

export default function AstrologyCard({
  date,
}: {
  date: ReturnType<typeof gregorianToMyanmar>;
}) {
  const { i18n } = useTranslation();
  const { scheme } = useTheme();
  const palette = getCalendarPalette(scheme);
  const astrology = getMyanmarAstrology(date);
  const useBurmese = (i18n.language ?? "").toLowerCase().startsWith("my");
  return (
    <ThemedView
      style={[
        styles.detailCard,
        { backgroundColor: palette.surfaceRaised, borderColor: palette.border },
      ]}
    >
      <ThemedText type={TextType.L} bold>
        {useBurmese ? "ရိုးရာဗေဒင်" : "Traditional astrology"}
      </ThemedText>
      <ThemedText>
        {useBurmese ? "ရက်ရာဇာ" : "Yatyaza"}: {astrology.yatyaza}
      </ThemedText>
      <ThemedText>
        {useBurmese ? "ပြဿဒါး" : "Pyathada"}: {astrology.pyathada}
      </ThemedText>
      <ThemedText>
        {useBurmese ? "နဂါးလှည့်" : "Nagahle"}: {astrology.nagahle}
      </ThemedText>
      <ThemedText>
        {useBurmese ? "နက္ခတ်" : "Nakhat"}: {astrology.nakhat}
      </ThemedText>
      <ThemedText type={TextType.XSM}>
        {useBurmese
          ? "ယင်းအချက်များသည် ဗေဒင်ယုံကြည်ချက်သာဖြစ်ပြီး သိပ္ပံနည်းဆိုင်ရာခန့်မှန်းချက် မဟုတ်ပါ။"
          : "These are traditional cultural beliefs, not scientifically proven predictions."}
      </ThemedText>
    </ThemedView>
  );
}
