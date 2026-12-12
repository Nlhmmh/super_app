import { useRef, useState } from "react";
import { useAudioPlayer } from "@/contexts/AudioPlayerContext";
import { useCountryCode } from "@/contexts/CountryCodeContext";
import { useLanguageCode } from "@/contexts/LanguageCodeContext";
import { useLanguage } from "@/contexts/LanguageContext";
import { useUser } from "@/contexts/UserContext";
import { useTheme } from "@/theme/ThemeContext";
import { resetSettings } from "@/services/resetSettings";

export function useSettingsReset() {
  const { clearUser } = useUser();
  const { clearLanguage } = useLanguage();
  const { clearLanguageCode } = useLanguageCode();
  const { clearCountryCode } = useCountryCode();
  const { clearCurrentStation } = useAudioPlayer();
  const { clearScheme } = useTheme();
  const [resetting, setResetting] = useState(false);
  const resettingRef = useRef(false);

  async function clearSettings() {
    if (resettingRef.current) return [];
    resettingRef.current = true;
    setResetting(true);
    try {
      return await resetSettings([
        { id: "user", clear: clearUser },
        { id: "language", clear: clearLanguage },
        { id: "country", clear: clearCountryCode },
        { id: "radio-language", clear: clearLanguageCode },
        { id: "playback", clear: clearCurrentStation },
        { id: "theme", clear: clearScheme },
      ]);
    } finally {
      resettingRef.current = false;
      setResetting(false);
    }
  }

  return { resetting, clearSettings };
}
