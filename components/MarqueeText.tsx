import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from "react-native-reanimated";
import {
  Text,
  StyleSheet,
  View,
  type LayoutChangeEvent,
  type StyleProp,
  type TextStyle,
  type ViewStyle,
} from "react-native";
import { useCallback, useEffect, useState } from "react";

type MarqueeTextProps = {
  text: string;
  resetKey?: string | number;
  active?: boolean;
  containerStyle?: StyleProp<ViewStyle>;
  style?: StyleProp<TextStyle>;
};

const PAUSE_DURATION_MS = 1200;
const PIXEL_SCROLL_DURATION_MS = 30;
const MIN_SCROLL_DURATION_MS = 1200;

const MarqueeText = ({
  text,
  resetKey,
  active = true,
  containerStyle,
  style,
}: MarqueeTextProps) => {
  const measurementId = resetKey ?? text;
  const textAlign = StyleSheet.flatten(style)?.textAlign;
  const [viewportWidth, setViewportWidth] = useState(0);
  const [contentLayout, setContentLayout] = useState<{
    id: string | number;
    width: number;
  } | null>(null);
  const scrollPosition = useSharedValue(0);
  // Slide the text with a transform instead of issuing a native scrollTo
  // command every frame; the (non-scrollable) ScrollView still measures the
  // unconstrained text width and clips the overflow.
  const textMotionStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: -scrollPosition.value }],
  }));

  const onViewportLayout = useCallback((event: LayoutChangeEvent) => {
    const width = event.nativeEvent.layout.width;
    setViewportWidth((currentWidth) =>
      currentWidth === width ? currentWidth : width,
    );
  }, []);

  const onContentSizeChange = useCallback(
    (width: number) => setContentLayout({ id: measurementId, width }),
    [measurementId],
  );

  useEffect(() => {
    cancelAnimation(scrollPosition);
    scrollPosition.value = 0;

    if (
      !active ||
      viewportWidth <= 0 ||
      contentLayout?.id !== measurementId ||
      contentLayout.width <= viewportWidth
    ) {
      return;
    }

    const distance = contentLayout.width - viewportWidth;
    const duration = Math.max(
      MIN_SCROLL_DURATION_MS,
      distance * PIXEL_SCROLL_DURATION_MS,
    );
    scrollPosition.value = withRepeat(
      withSequence(
        withDelay(
          PAUSE_DURATION_MS,
          withTiming(distance, { duration, easing: Easing.linear }),
        ),
        withDelay(
          PAUSE_DURATION_MS,
          withTiming(0, { duration, easing: Easing.linear }),
        ),
      ),
      -1,
      false,
    );

    return () => cancelAnimation(scrollPosition);
  }, [active, contentLayout, measurementId, scrollPosition, viewportWidth]);

  return (
    <View
      onLayout={onViewportLayout}
      style={[{ overflow: "hidden" }, containerStyle]}
    >
      <Animated.ScrollView
        key={measurementId}
        horizontal
        bounces={false}
        showsHorizontalScrollIndicator={false}
        scrollEnabled={false}
        onContentSizeChange={onContentSizeChange}
        style={{ width: "100%" }}
        contentContainerStyle={{
          alignItems: "flex-start",
          justifyContent: textAlign === "center" ? "center" : "flex-start",
          minWidth: "100%",
        }}
      >
        <Animated.View style={textMotionStyle}>
          <Text numberOfLines={1} style={[style, { flexShrink: 0 }]}>
            {text}
          </Text>
        </Animated.View>
      </Animated.ScrollView>
    </View>
  );
};

export default MarqueeText;
