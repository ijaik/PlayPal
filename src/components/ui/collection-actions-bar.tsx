import * as Haptics from "expo-haptics";
import { Play, Shuffle } from "lucide-react-native";
import { Pressable, Text, View } from "react-native";
import { cn } from "@/lib/cn";
import { useThemeTokens } from "@/theme/tokens";
type CollectionActionsBarProps = {
  playLabel?: string;
  playAccessibilityLabel?: string;
  shuffleAccessibilityLabel?: string;
  disabled?: boolean;
  onPlay: () => void;
  onShuffle: () => void;
  className?: string;
};
export function CollectionActionsBar({
  playLabel = "Play",
  playAccessibilityLabel,
  shuffleAccessibilityLabel = "Shuffle",
  disabled = false,
  onPlay,
  onShuffle,
  className,
}: CollectionActionsBarProps) {
  const { primaryForeground, foreground } = useThemeTokens();
  return (
    <View className={cn("flex-row gap-3", className)}>
      <Pressable
        disabled={disabled}
        onPress={() => {
          void Haptics.selectionAsync();
          onPlay();
        }}
        accessibilityRole="button"
        accessibilityLabel={playAccessibilityLabel ?? playLabel}
        className={cn(
          "min-h-12 flex-row items-center gap-2 rounded-full bg-primary px-6 py-3 active:opacity-85",
          disabled && "opacity-40",
        )}
      >
        <Play size={16} color={primaryForeground} fill={primaryForeground} />
        <Text className="text-xs font-bold text-primary-foreground">
          {playLabel}
        </Text>
      </Pressable>
      <Pressable
        disabled={disabled}
        onPress={() => {
          void Haptics.selectionAsync();
          onShuffle();
        }}
        accessibilityRole="button"
        accessibilityLabel={shuffleAccessibilityLabel}
        className={cn(
          "min-h-12 flex-row items-center gap-2 rounded-full border border-border bg-surface px-5 py-3 active:bg-surface-elevated",
          disabled && "opacity-40",
        )}
      >
        <Shuffle size={16} color={foreground} />
        <Text className="text-xs font-bold text-foreground">Shuffle</Text>
      </Pressable>
    </View>
  );
}
