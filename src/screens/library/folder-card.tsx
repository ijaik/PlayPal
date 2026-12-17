import { ChevronRight } from "lucide-react-native";
import type { ReactNode } from "react";
import { Pressable, Text, View } from "react-native";
import { ExpoImage } from "@/components/ui/primitives";
import { cn } from "@/lib/cn";
import { useThemeTokens } from "@/theme/tokens";
import type { Track } from "@/types/music";
export function FolderCard({
  label,
  count,
  tracks,
  onPress,
  icon,
  className,
}: {
  label: string;
  count: number;
  tracks: Track[];
  onPress: () => void;
  icon: ReactNode;
  className?: string;
}) {
  const { secondary } = useThemeTokens();
  const covers = tracks
    .map((track) => track.artworkThumbUrl || track.artworkUrl)
    .filter((uri): uri is string => Boolean(uri))
    .slice(0, 4);
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`Open ${label}, ${count} songs`}
      className={cn(
        "flex-1 overflow-hidden rounded-3xl border border-border bg-surface p-2.5 active:bg-surface-elevated",
        className,
      )}
    >
      <View className="h-24 w-full overflow-hidden rounded-2xl bg-surface-elevated">
        {covers.length > 0 ? (
          <View className="h-full w-full flex-row flex-wrap">
            {covers.map((uri, idx) => (
              <ExpoImage
                key={`${uri}-${idx}`}
                source={{ uri }}
                className="h-1/2 w-1/2"
                contentFit="cover"
              />
            ))}
          </View>
        ) : (
          <View className="h-full w-full items-center justify-center">
            {icon}
          </View>
        )}
      </View>
      <View className="mt-2 flex-row items-center justify-between">
        <View className="flex-1">
          <Text
            numberOfLines={1}
            className="text-body-sm font-extrabold text-foreground"
          >
            {label}
          </Text>
          <Text className="font-sans text-micro text-muted">{count} songs</Text>
        </View>
        <ChevronRight size={14} color={secondary} />
      </View>
    </Pressable>
  );
}
