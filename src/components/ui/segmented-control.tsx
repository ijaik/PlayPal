import { type ComponentType, useEffect, useState } from "react";
import { type LayoutChangeEvent, Pressable, Text, View } from "react-native";
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { cn } from "@/lib/cn";
import { EASE_IN_OUT } from "@/lib/motion";
import { useThemeTokens } from "@/theme/tokens";
type SegmentItem<T extends string> = {
  key: T;
  label: string;
  Icon?: ComponentType<{ size?: number; color?: string }>;
};
export function SegmentedControl<T extends string>({
  items,
  value,
  onChange,
  compact = false,
  className,
}: {
  items: readonly SegmentItem<T>[];
  value: T;
  onChange: (next: T) => void;
  compact?: boolean;
  className?: string;
}) {
  const tokens = useThemeTokens();
  const reduced = useReducedMotion();
  const [layouts, setLayouts] = useState<
    Partial<Record<T, { x: number; width: number }>>
  >({});
  const pillX = useSharedValue(0);
  const pillW = useSharedValue(0);
  const initialized = useSharedValue(false);
  useEffect(() => {
    const active = layouts[value];
    if (!active) return;
    if (!initialized.get() || reduced) {
      pillX.set(active.x);
      pillW.set(active.width);
      initialized.set(true);
      return;
    }
    pillX.set(withTiming(active.x, { duration: 220, easing: EASE_IN_OUT }));
    pillW.set(withTiming(active.width, { duration: 220, easing: EASE_IN_OUT }));
  }, [initialized, layouts, pillW, pillX, reduced, value]);
  const pillStyle = useAnimatedStyle(() => ({
    opacity: pillW.get() > 0 ? 1 : 0,
    transform: [{ translateX: pillX.get() }],
    width: pillW.get(),
  }));
  const onItemLayout = (key: T) => (e: LayoutChangeEvent) => {
    const { x, width } = e.nativeEvent.layout;
    setLayouts((prev) => {
      const cur = prev[key];
      if (cur && Math.abs(cur.x - x) < 1 && Math.abs(cur.width - width) < 1)
        return prev;
      return { ...prev, [key]: { x, width } };
    });
  };
  return (
    <View
      accessibilityRole="tablist"
      className={cn(
        "relative flex-row items-center rounded-full border border-border bg-surface-elevated p-1",
        className,
      )}
    >
      <Animated.View
        pointerEvents="none"
        style={[
          { position: "absolute", top: 4, bottom: 4, left: 0 },
          pillStyle,
        ]}
        className="rounded-full bg-primary"
      />
      {items.map(({ key, label, Icon }) => {
        const active = key === value;
        return (
          <Pressable
            key={key}
            onLayout={onItemLayout(key)}
            onPress={() => onChange(key)}
            accessibilityRole="tab"
            accessibilityLabel={label}
            accessibilityState={{ selected: active }}
            hitSlop={4}
            className={cn(
              "min-h-10 flex-row items-center justify-center gap-1.5 rounded-full py-2",
              compact ? "px-3.5" : "px-3.5",
            )}
          >
            {Icon ? (
              <Icon
                size={14}
                color={active ? tokens.primaryForeground : tokens.foreground}
              />
            ) : null}
            {compact && Icon ? null : (
              <Text
                numberOfLines={1}
                className={cn(
                  "text-xs font-bold",
                  active ? "text-primary-foreground" : "text-foreground",
                )}
              >
                {label}
              </Text>
            )}
          </Pressable>
        );
      })}
    </View>
  );
}
