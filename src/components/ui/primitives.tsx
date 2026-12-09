import { BlurView } from 'expo-blur';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import React from 'react';
import { Pressable, Text, View, type PressableProps, type ViewProps } from 'react-native';
import { SafeAreaView as RNSafeAreaView } from 'react-native-safe-area-context';
import { withUniwind } from 'uniwind';

/**
 * Third-party components wrapped with Uniwind's withUniwind HOC.
 * Never wrap core react-native or react-native-reanimated primitives here.
 */
export const ExpoImage = withUniwind(Image);
export const GradientView = withUniwind(LinearGradient);
export const BlurredView = withUniwind(BlurView);
export const SafeArea = withUniwind(RNSafeAreaView);

type PillChipProps = PressableProps & {
  label: string;
  selected?: boolean;
  icon?: React.ReactNode;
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
      className={`flex-row items-center gap-1.5 rounded-full border px-3.5 py-2 active:opacity-80 ${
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

export function SkeletonBlock({ className }: { className?: string }) {
  return <View className={`rounded-2xl bg-surface-elevated opacity-70 ${className ?? ''}`} />;
}
