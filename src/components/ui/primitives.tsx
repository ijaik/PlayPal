import { Image } from 'expo-image';
import { router } from 'expo-router';
import { ArrowLeft, RefreshCw } from 'lucide-react-native';
import { type ReactNode } from 'react';
import { Pressable, Text, View, type PressableProps, type ViewProps } from 'react-native';
import { SafeAreaView as RNSafeAreaView } from 'react-native-safe-area-context';
import { withUniwind } from 'uniwind';
import { useThemeColor } from '@/lib/use-theme-color';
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
      className={`min-h-11 flex-row items-center gap-1.5 overflow-hidden rounded-full px-4 py-2.5 active:opacity-80 ${selected ? 'bg-primary' : 'bg-surface-elevated'
        } ${className ?? ''}`}
    >
      {icon}
      <Text
        numberOfLines={1}
        className={`text-xs font-semibold tracking-wide ${selected ? 'text-primary-foreground' : 'text-foreground'
          }`}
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
    <View className={`px-4 pb-2 pt-3 ${className ?? ''}`}>
      {eyebrow ? (
        <Text className="text-[11px] font-bold uppercase leading-4 tracking-widest text-primary">
          {eyebrow}
        </Text>
      ) : null}
      <Text className="text-[26px] font-extrabold leading-8 tracking-tight text-foreground">
        {title}
      </Text>
    </View>
  );
}
type SectionHeaderProps = ViewProps & {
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
  className,
  ...rest
}: SectionHeaderProps) {
  return (
    <View
      {...rest}
      className={`flex-row items-end justify-between px-4 pb-2.5 pt-6 ${className ?? ''}`}
    >
      <View className="flex-1 pr-3">
        {subtitle ? (
          <Text
            numberOfLines={1}
            className="mb-0.5 text-[10px] font-bold uppercase leading-4 tracking-widest text-primary"
          >
            {subtitle}
          </Text>
        ) : null}
        <Text numberOfLines={1} className="text-[17px] font-bold leading-6 tracking-tight text-foreground">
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
export function ScreenHeader({ title }: { title: string }) {
  const fgColor = useThemeColor('--color-foreground', '#F5F5F2');
  return (
    <View className="flex-row items-center gap-3 px-4 pb-2 pt-2">
      <Pressable
        onPress={() => router.back()}
        accessibilityRole="button"
        accessibilityLabel="Go back"
        hitSlop={4}
        className="h-11 w-11 items-center justify-center rounded-full bg-surface active:opacity-70"
      >
        <ArrowLeft size={20} color={fgColor} />
      </Pressable>
      <Text numberOfLines={1} className="flex-1 text-base font-bold text-foreground">
        {title}
      </Text>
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
  const primaryFg = useThemeColor('--color-primary-foreground', '#111111');
  return (
    <View className="mx-4 mt-6 rounded-3xl border border-border bg-surface p-5">
      <Text className="text-base font-bold text-foreground">{title}</Text>
      <Text className="mt-1 text-xs leading-5 text-muted">{message}</Text>
      <View className="mt-4 flex-row gap-2.5">
        <Pressable
          onPress={onRetry}
          accessibilityRole="button"
          accessibilityLabel="Retry"
          className="min-h-12 flex-row items-center gap-1.5 rounded-full bg-primary px-5 py-3 active:opacity-85"
        >
          <RefreshCw size={14} color={primaryFg} />
          <Text className="text-xs font-bold text-primary-foreground">Retry</Text>
        </Pressable>
        {extraAction}
      </View>
    </View>
  );
}
export function SkeletonBlock({ className }: { className?: string }) {
  return <View className={`rounded-2xl bg-surface-elevated opacity-70 ${className ?? ''}`} />;
}
