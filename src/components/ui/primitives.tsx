import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { ArrowLeft, RefreshCw } from 'lucide-react-native';
import { type ReactNode } from 'react';
import { Pressable, Text, View, type PressableProps, type ViewProps } from 'react-native';
import { SafeAreaView as RNSafeAreaView } from 'react-native-safe-area-context';
import { withUniwind } from 'uniwind';
import { useThemeColor } from '@/lib/use-theme-color';
export const ExpoImage = withUniwind(Image);
export const GradientView = withUniwind(LinearGradient);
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
      {...rest}
      className={`flex-row items-center gap-1.5 overflow-hidden rounded-2xl border px-3.5 py-2 active:opacity-80 ${
        selected ? 'border-primary bg-primary' : 'border-border bg-surface-elevated'
      } ${className ?? ''}`}
    >
      {icon}
      <Text
        numberOfLines={1}
        className={`text-xs font-semibold tracking-wide ${
          selected ? 'text-primary-foreground' : 'text-foreground'
        }`}
      >
        {label}
      </Text>
    </Pressable>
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
      className={`flex-row items-end justify-between px-4 pb-3 pt-5 ${className ?? ''}`}
    >
      <View className="flex-1 pr-3">
        {subtitle ? (
          <Text
            numberOfLines={1}
            className="mb-0.5 text-[11px] font-semibold uppercase tracking-widest text-primary"
          >
            {subtitle}
          </Text>
        ) : null}
        <Text numberOfLines={1} className="text-lg font-bold tracking-tight text-foreground">
          {title}
        </Text>
      </View>
      {actionLabel && onActionPress ? (
        <Pressable
          onPress={onActionPress}
          className="rounded-full bg-surface-elevated px-3 py-1.5 active:opacity-75"
        >
          <Text className="text-xs font-semibold text-foreground">{actionLabel}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}
export function ScreenHeader({ title }: { title: string }) {
  const fgColor = useThemeColor('--color-foreground', '#FAF6EE');
  return (
    <View className="flex-row items-center gap-3 px-4 py-3">
      <Pressable
        onPress={() => router.back()}
        className="h-10 w-10 items-center justify-center rounded-full bg-surface-elevated active:opacity-80"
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
  const primaryFg = useThemeColor('--color-primary-foreground', '#0B0B0F');
  return (
    <View className="mx-4 mt-6 rounded-3xl border border-border bg-surface p-5">
      <Text className="text-base font-bold text-foreground">{title}</Text>
      <Text className="mt-1 text-xs leading-5 text-muted">{message}</Text>
      <View className="mt-4 flex-row gap-2.5">
        <Pressable
          onPress={onRetry}
          className="flex-row items-center gap-1.5 rounded-full bg-primary px-4 py-2.5 active:opacity-85"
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
