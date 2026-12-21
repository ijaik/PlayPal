import { ChevronRight } from "lucide-react-native";
import type { ReactNode } from "react";
import { Text, View } from "react-native";
import { PressableScale } from "@/components/ui/pressable-scale";
import { cn } from "@/lib/cn";
import { formatTrackCount } from "@/lib/format";
import { useThemeTokens } from "@/theme/tokens";
export function FolderCard({
  label,
  subtitle,
  count,
  onPress,
  icon,
  className,
}: {
  label: string;
  subtitle: string;
  count: number;
  onPress: () => void;
  icon: ReactNode;
  className?: string;
}) {
  const { secondary } = useThemeTokens();
  return (
    <PressableScale
      onPress={onPress}
      scaleTo={0.97}
      accessibilityRole="button"
      accessibilityLabel={`Open ${label}, ${formatTrackCount(count)}`}
      className={cn("flex-1", className)}
      containerClassName="rounded-3xl border border-border bg-surface p-4"
    >
      <View className="flex-row items-center justify-between">
        <View className="h-11 w-11 items-center justify-center rounded-2xl bg-moment-soft">
          {icon}
        </View>
        <ChevronRight size={16} color={secondary} />
      </View>
      <Text
        numberOfLines={1}
        className="mt-3.5 text-base font-bold tracking-tight text-foreground"
      >
        {label}
      </Text>
      <Text numberOfLines={1} className="mt-0.5 text-xs font-medium text-muted">
        {formatTrackCount(count)} · {subtitle}
      </Text>
    </PressableScale>
  );
}
