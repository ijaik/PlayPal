import { useEffect } from "react";
import { View } from "react-native";
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from "react-native-reanimated";
function EqBar({
  playing,
  color,
  delay,
  minScale,
  barHeight,
}: {
  playing: boolean;
  color: string;
  delay: number;
  minScale: number;
  barHeight: number;
}) {
  const reduced = useReducedMotion();
  const scaleY = useSharedValue(minScale);
  useEffect(() => {
    if (!playing || reduced) {
      cancelAnimation(scaleY);
      scaleY.set(withTiming(playing ? 0.72 : minScale, { duration: 180 }));
      return () => cancelAnimation(scaleY);
    }
    scaleY.set(
      withDelay(
        delay,
        withRepeat(
          withSequence(
            withTiming(1, { duration: 340, easing: Easing.inOut(Easing.ease) }),
            withTiming(minScale, {
              duration: 360,
              easing: Easing.inOut(Easing.ease),
            }),
          ),
          -1,
          true,
        ),
      ),
    );
    return () => cancelAnimation(scaleY);
  }, [delay, minScale, playing, reduced, scaleY]);
  const style = useAnimatedStyle(() => ({
    transform: [
      { translateY: (1 - scaleY.get()) * barHeight * 0.5 },
      { scaleY: scaleY.get() },
    ],
  }));
  return (
    <Animated.View
      style={[
        {
          height: barHeight,
          width: 3,
          backgroundColor: color,
          borderRadius: 2,
        },
        style,
      ]}
    />
  );
}
export function EqualizerBars({
  playing,
  color,
  height = 14,
}: {
  playing: boolean;
  color: string;
  height?: number;
}) {
  return (
    <View className="flex-row items-end gap-[2.5px]" style={{ height }}>
      <EqBar
        playing={playing}
        color={color}
        delay={0}
        minScale={0.35}
        barHeight={height}
      />
      <EqBar
        playing={playing}
        color={color}
        delay={130}
        minScale={0.5}
        barHeight={height}
      />
      <EqBar
        playing={playing}
        color={color}
        delay={240}
        minScale={0.3}
        barHeight={height}
      />
    </View>
  );
}
