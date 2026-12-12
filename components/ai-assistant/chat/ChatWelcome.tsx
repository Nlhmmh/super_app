import { ThemedText, TextType } from "@/components/ThemedText";
import { useInteractionPreferences } from "@/contexts/InteractionPreferencesContext";
import { resolveMotionPreferences } from "@/theme/motion";
import { useTheme } from "@/theme/ThemeContext";
import { memo, useState } from "react";
import { useTranslation } from "react-i18next";
import { View, useWindowDimensions } from "react-native";
import Animated, { FadeInDown } from "react-native-reanimated";
import Svg, {
  Defs,
  Ellipse,
  LinearGradient,
  Path,
  RadialGradient,
  Stop,
} from "react-native-svg";

const petals = Array.from({ length: 12 }, (_, i) => i * 30);

export const ChatWelcome = memo(function ChatWelcome() {
  const { t } = useTranslation();
  const { theme } = useTheme();
  const { motionPreferences, reducedMotion } = useInteractionPreferences();
  const motion = resolveMotionPreferences(motionPreferences, reducedMotion);
  const { fontScale } = useWindowDimensions();
  const [height, setHeight] = useState(0);
  const space = height / fontScale;
  return (
    <View
      style={{ flex: 1, alignItems: "center", justifyContent: "flex-end" }}
      onLayout={(event) => setHeight(event.nativeEvent.layout.height)}
    >
      {space > 178 && (
        <Animated.View
          pointerEvents="none"
          accessible={false}
          entering={
            motion.entranceAnimations
              ? FadeInDown.duration(motion.transitionDuration)
              : undefined
          }
          style={{ alignItems: "center", marginBottom: 18 }}
        >
          <Svg
            width={520}
            height={400}
            style={{ position: "absolute", top: -160 }}
          >
            <Defs>
              <RadialGradient id="mint">
                <Stop stopColor={theme.tertiaryContainer} stopOpacity={0.8} />
                <Stop
                  offset="1"
                  stopColor={theme.tertiaryContainer}
                  stopOpacity={0}
                />
              </RadialGradient>
              <RadialGradient id="gold">
                <Stop stopColor={theme.primaryContainer} stopOpacity={0.7} />
                <Stop
                  offset="1"
                  stopColor={theme.primaryContainer}
                  stopOpacity={0}
                />
              </RadialGradient>
            </Defs>
            <Ellipse cx={195} cy={204} rx={195} ry={174} fill="url(#gold)" />
            <Ellipse cx={339} cy={174} rx={180} ry={171} fill="url(#mint)" />
          </Svg>
          <Svg width={74} height={74} viewBox="0 0 100 100">
            <Defs>
              <LinearGradient id="petal" x1="0%" x2="100%" y1="0%" y2="100%">
                <Stop stopColor={theme.tertiary} />
                <Stop offset="1" stopColor={theme.primary} />
              </LinearGradient>
            </Defs>
            {petals.map((angle) => (
              <Path
                key={angle}
                d="M49 40 C40 27 43 5 52 4 C61 4 60 20 49 40Z"
                rotation={angle}
                origin="50,50"
                fill="url(#petal)"
              />
            ))}
          </Svg>
        </Animated.View>
      )}
      {space > 86 && (
        <ThemedText
          accessibilityRole="header"
          type={TextType.XXL}
          bold
          style={{
            textAlign: "center",
            color: theme.onBackground,
            paddingHorizontal: 18,
            marginBottom: 20,
            fontSize: 28,
            lineHeight: 40,
            letterSpacing: -0.5,
          }}
        >
          {t("aiAssistant.helpPrompt")}
        </ThemedText>
      )}
    </View>
  );
});
