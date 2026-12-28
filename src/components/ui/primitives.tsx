import { Image, type ImageProps } from "expo-image";
import { RefreshCw, WifiOff } from "lucide-react-native";
import { type ReactNode, useEffect } from "react";
import {
  ActivityIndicator,
  Pressable,
  Text,
  View,
  type PressableProps,
} from "react-native";
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from "react-native-reanimated";
import { SafeAreaView as RNSafeAreaView } from "react-native-safe-area-context";
import { withUniwind } from "uniwind";
import { PressableScale } from "@/components/ui/pressable-scale";
import { cn } from "@/lib/cn";
import { useThemeTokens } from "@/theme/tokens";
const StyledImage = withUniwind(Image);
export function ExpoImage(props: ImageProps) {
  return <StyledImage cachePolicy="memory-disk" {...props} />;
}
export const SafeArea = withUniwind(RNSafeAreaView);
type PillChipProps = PressableProps & {
  label: string;
  selected?: boolean;
  icon?: ReactNode;
  className?: string;
};
export function PillChip({
  label,
  selected = false,
  icon,
  className,
  ...rest
}: PillChipProps) {
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected }}
      hitSlop={{ top: 4, bottom: 4, left: 2, right: 2 }}
      {...rest}
      containerClassName={cn(
        "min-h-11 flex-row items-center gap-1.5 overflow-hidden rounded-full border px-4 py-2.5",
        selected ? "border-primary bg-primary" : "border-border bg-surface",
        className,
      )}
    >
      {icon}
      <Text
        numberOfLines={1}
        className={cn(
          "text-xs font-semibold tracking-wide",
          selected ? "text-primary-foreground" : "text-foreground",
        )}
      >
        {label}
      </Text>
    </PressableScale>
  );
}
export function ScreenTitle({
  title,
  className,
}: {
  title: string;
  className?: string;
}) {
  return (
    <View className={cn("px-4 pb-2 pt-3", className)}>
      <Text className="text-[28px] font-extrabold leading-9 tracking-tight text-foreground">
        {title}
      </Text>
    </View>
  );
}
type SectionHeaderProps = {
  title: string;
  subtitle?: string;
  actionLabel?: string;
  onActionPress?: () => void;
};
export function SectionHeader({
  title,
  subtitle,
  actionLabel,
  onActionPress,
}: SectionHeaderProps) {
  return (
    <View className="flex-row items-end justify-between px-4 pb-2.5 pt-6">
      <View className="flex-1 pr-3">
        <Text
          numberOfLines={1}
          className="text-lg font-bold leading-6 tracking-tight text-foreground"
        >
          {title}
        </Text>
        {subtitle ? (
          <Text
            numberOfLines={1}
            className="mt-0.5 text-xs font-medium text-muted"
          >
            {subtitle}
          </Text>
        ) : null}
      </View>
      {actionLabel && onActionPress ? (
        <PressableScale
          onPress={onActionPress}
          hitSlop={{ top: 4, bottom: 4, left: 4, right: 4 }}
          accessibilityRole="button"
          accessibilityLabel={actionLabel}
          containerClassName="min-h-10 justify-center rounded-full border border-border bg-surface px-4 py-2"
        >
          <Text className="text-xs font-bold text-foreground">
            {actionLabel}
          </Text>
        </PressableScale>
      ) : null}
    </View>
  );
}
export function ErrorRetryCard({
  title,
  message,
  onRetry,
  extraAction,
}: {
  title: string;
  message: string;
  onRetry: () => void;
  extraAction?: ReactNode;
}) {
  const { primaryForeground } = useThemeTokens();
  return (
    <View className="mx-4 mt-6 rounded-3xl border border-border bg-surface p-5">
      <Text className="text-base font-bold text-foreground">{title}</Text>
      <Text className="mt-1 text-xs font-sans leading-5 text-muted">
        {message}
      </Text>
      <View className="mt-4 flex-row flex-wrap gap-2.5">
        <Pressable
          onPress={onRetry}
          accessibilityRole="button"
          accessibilityLabel="Retry"
          className="min-h-12 flex-row items-center gap-1.5 rounded-full bg-primary px-5 py-3 active:opacity-85"
        >
          <RefreshCw size={14} color={primaryForeground} />
          <Text className="text-xs font-bold text-primary-foreground">
            Retry
          </Text>
        </Pressable>
        {extraAction}
      </View>
    </View>
  );
}
export function InlineRetryBanner({
  message,
  onRetry,
}: {
  message: string;
  onRetry: () => void;
}) {
  const { primary } = useThemeTokens();
  return (
    <View className="mx-4 mt-3 flex-row items-center justify-between gap-2 rounded-2xl border border-border bg-surface px-3.5 py-2.5">
      <Text numberOfLines={2} className="flex-1 text-xs font-medium text-muted">
        {message}
      </Text>
      <Pressable
        onPress={onRetry}
        hitSlop={6}
        accessibilityRole="button"
        accessibilityLabel="Retry loading"
        className="min-h-10 flex-row items-center gap-1 rounded-full border border-border-strong px-3 py-1.5 active:opacity-75"
      >
        <RefreshCw size={12} color={primary} />
        <Text className="text-xs font-bold text-foreground">Retry</Text>
      </Pressable>
    </View>
  );
}
export function NotFoundState({
  title,
  message,
  onGoBack,
}: {
  title: string;
  message: string;
  onGoBack: () => void;
}) {
  return (
    <View className="flex-1 items-center justify-center px-6">
      <Text className="text-base font-bold text-foreground">{title}</Text>
      <Text className="mt-1 text-center text-xs font-medium text-muted">
        {message}
      </Text>
      <PressableScale
        onPress={onGoBack}
        accessibilityRole="button"
        accessibilityLabel="Go back"
        containerClassName="mt-5 min-h-12 justify-center rounded-full bg-primary px-6 py-3"
      >
        <Text className="text-xs font-bold text-primary-foreground">
          Go back
        </Text>
      </PressableScale>
    </View>
  );
}
export function AsyncContentState({
  loading,
  paused = false,
  error,
  title,
  onRetry,
}: {
  loading: boolean;
  paused?: boolean;
  error: Error | null;
  title: string;
  onRetry: () => void;
}) {
  const { secondary } = useThemeTokens();
  if (loading) {
    return (
      <View className="flex-1 items-center justify-center">
        <ActivityIndicator size="large" colorClassName="accent-primary" />
      </View>
    );
  }
  if (paused) {
    return (
      <View className="flex-1 justify-center">
        <ErrorRetryCard
          title="You are offline"
          message="Connect to the internet to load this content."
          onRetry={onRetry}
          extraAction={
            <View className="min-h-12 flex-row items-center gap-1.5 rounded-full border border-border px-4">
              <WifiOff size={14} color={secondary} />
              <Text className="text-xs font-semibold text-muted">Offline</Text>
            </View>
          }
        />
      </View>
    );
  }
  if (error) {
    return (
      <View className="flex-1 justify-center">
        <ErrorRetryCard
          title={title}
          message={error.message || title}
          onRetry={onRetry}
        />
      </View>
    );
  }
  return null;
}
export function SkeletonBlock({ className }: { className?: string }) {
  const reduced = useReducedMotion();
  const opacity = useSharedValue(0.6);
  useEffect(() => {
    if (reduced) {
      cancelAnimation(opacity);
      opacity.set(0.6);
      return;
    }
    opacity.set(
      withRepeat(
        withSequence(
          withTiming(0.95, {
            duration: 680,
            easing: Easing.inOut(Easing.ease),
          }),
          withTiming(0.45, {
            duration: 680,
            easing: Easing.inOut(Easing.ease),
          }),
        ),
        -1,
        true,
      ),
    );
    return () => cancelAnimation(opacity);
  }, [opacity, reduced]);
  const animStyle = useAnimatedStyle(() => ({ opacity: opacity.get() }));
  return (
    <Animated.View
      style={animStyle}
      className={cn("rounded-2xl bg-surface-elevated", className)}
    />
  );
}
