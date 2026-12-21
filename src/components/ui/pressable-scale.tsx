import { useState, type ReactNode } from "react";
import { Pressable, type PressableProps } from "react-native";
import Animated, { useReducedMotion } from "react-native-reanimated";
import { CSS_EASE_OUT } from "@/lib/motion";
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
  const [pressed, setPressed] = useState(false);
  const reduced = useReducedMotion();
  return (
    <Pressable
      disabled={disabled}
      hitSlop={hitSlop}
      pressRetentionOffset={pressRetentionOffset}
      onPressIn={(e) => {
        setPressed(true);
        onPressIn?.(e);
      }}
      onPressOut={(e) => {
        setPressed(false);
        onPressOut?.(e);
      }}
      {...rest}
    >
      <Animated.View
        className={containerClassName}
        style={{
          opacity: pressed && !disabled ? 0.9 : 1,
          transform: [
            { scale: pressed && !disabled && !reduced ? scaleTo : 1 },
          ],
          transitionProperty: ["transform", "opacity"],
          transitionDuration: "120ms",
          transitionTimingFunction: CSS_EASE_OUT,
        }}
      >
        {children}
      </Animated.View>
    </Pressable>
  );
}
