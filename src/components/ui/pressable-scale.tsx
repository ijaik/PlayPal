import type { ReactNode } from "react";
import { Pressable, type PressableProps } from "react-native";
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { EASE_OUT } from "@/lib/motion";
type PressableScaleProps = Omit<PressableProps, "children"> & {
  children: ReactNode;
  scaleTo?: number;
  containerClassName?: string;
};
export function PressableScale({
  children,
  scaleTo = 0.96,
  containerClassName,
  onPressIn,
  onPressOut,
  disabled,
  hitSlop = 4,
  pressRetentionOffset = 16,
  ...rest
}: PressableScaleProps) {
  const pressed = useSharedValue(0);
  const reduced = useReducedMotion();
  const animatedStyle = useAnimatedStyle(() => {
    const p = pressed.get();
    return {
      opacity: 1 - p * 0.1,
      transform: [{ scale: reduced ? 1 : 1 - p * (1 - scaleTo) }],
    };
  });
  return (
    <Pressable
      disabled={disabled}
      hitSlop={hitSlop}
      pressRetentionOffset={pressRetentionOffset}
      onPressIn={(e) => {
        if (!disabled)
          pressed.set(withTiming(1, { duration: 120, easing: EASE_OUT }));
        onPressIn?.(e);
      }}
      onPressOut={(e) => {
        pressed.set(withTiming(0, { duration: 120, easing: EASE_OUT }));
        onPressOut?.(e);
      }}
      {...rest}
    >
      <Animated.View className={containerClassName} style={animatedStyle}>
        {children}
      </Animated.View>
    </Pressable>
  );
}
