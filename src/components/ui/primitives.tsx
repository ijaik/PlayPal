import { Image } from "expo-image";
import { RefreshCw } from "lucide-react-native";
import type { ReactNode } from "react";
import {
  ActivityIndicator,
  Pressable,
  Text,
  View,
  type PressableProps,
} from "react-native";
import { SafeAreaView as RNSafeAreaView } from "react-native-safe-area-context";
import { withUniwind } from "uniwind";
import { cn } from "@/lib/cn";
import { useThemeTokens } from "@/theme/tokens";
export const ExpoImage = withUniwind(Image);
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
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected }}
      hitSlop={{ top: 4, bottom: 4 }}
      {...rest}
      className={cn(
        "min-h-11 flex-row items-center gap-1.5 overflow-hidden rounded-full px-4 py-2.5 active:opacity-80",
        selected ? "bg-primary" : "bg-surface-elevated",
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
    </Pressable>
  );
}
export function ScreenTitle({
  eyebrow,
  title,
  className,
}: {
  eyebrow?: string;
  title: string;
  className?: string;
}) {
  return (
    <View className={cn("px-4 pb-2 pt-3", className)}>
      {eyebrow ? (
        <Text className="text-caption font-bold uppercase leading-4 tracking-widest text-primary">
          {eyebrow}
        </Text>
      ) : null}
      <Text className="text-title font-extrabold leading-8 tracking-tight text-foreground">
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
        {subtitle ? (
          <Text
            numberOfLines={1}
            className="mb-0.5 text-micro font-bold uppercase leading-4 tracking-widest text-primary"
          >
            {subtitle}
          </Text>
        ) : null}
        <Text
          numberOfLines={1}
          className="text-card font-bold leading-6 tracking-tight text-foreground"
        >
          {title}
        </Text>
      </View>
      {actionLabel && onActionPress ? (
        <Pressable
          onPress={onActionPress}
          hitSlop={{ top: 4, bottom: 4 }}
          accessibilityRole="button"
          accessibilityLabel={actionLabel}
          className="min-h-11 justify-center rounded-full bg-surface-elevated px-4 py-2 active:opacity-70"
        >
          <Text className="text-xs font-bold text-primary">{actionLabel}</Text>
        </Pressable>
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
      <Text className="mt-1 text-xs font-sans leading-5 text-muted">{message}</Text>
      <View className="mt-4 flex-row gap-2.5">
        <Pressable
          onPress={onRetry}
          accessibilityRole="button"
          accessibilityLabel="Retry"
          className="min-h-12 flex-row items-center gap-1.5 rounded-full bg-primary px-5 py-3 active:opacity-85"
        >
          <RefreshCw size={14} color={primaryForeground} />
          <Text className="text-xs font-bold text-primary-foreground">Retry</Text>
        </Pressable>
        {extraAction}
      </View>
    </View>
  );
}
export function AsyncContentState({
  loading,
  error,
  title,
  fallbackMessage,
  onRetry,
}: {
  loading: boolean;
  error: Error | null;
  title: string;
  fallbackMessage?: string;
  onRetry: () => void;
}) {
  if (loading) {
    return (
      <View className="flex-1 items-center justify-center">
        <ActivityIndicator size="large" colorClassName="accent-primary" />
      </View>
    );
  }
  if (error) {
    return (
      <View className="flex-1 justify-center">
        <ErrorRetryCard
          title={title}
          message={error.message || fallbackMessage || title}
          onRetry={onRetry}
        />
      </View>
    );
  }
  return null;
}
export function SkeletonBlock({ className }: { className?: string }) {
  return (
    <View
      className={cn("rounded-2xl bg-surface-elevated opacity-70", className)}
    />
  );
}
