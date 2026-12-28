import { MoreVertical } from "lucide-react-native";
import type { ReactNode } from "react";
import { Pressable, Text, View } from "react-native";
import { ExpoImage } from "@/components/ui/primitives";
import { enhanceArtworkUrl } from "@/services/ytmusic/mappers";
import { cn } from "@/lib/cn";
import { useThemeTokens } from "@/theme/tokens";
export function LibraryItemRow({
  title,
  subtitle,
  artworkUrl,
  recyclingKey,
  badge,
  circular = false,
  placeholderIcon,
  accessibilityLabel,
  onPress,
  onLongPress,
  onMorePress,
  moreAccessibilityLabel,
}: {
  title: string;
  subtitle: string;
  artworkUrl?: string | null;
  recyclingKey?: string;
  badge?: string;
  circular?: boolean;
  placeholderIcon: ReactNode;
  accessibilityLabel: string;
  onPress: () => void;
  onLongPress?: () => void;
  onMorePress?: () => void;
  moreAccessibilityLabel?: string;
}) {
  const { secondary } = useThemeTokens();
  return (
    <Pressable
      onPress={onPress}
      onLongPress={onLongPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      className="flex-row items-center gap-3 rounded-2xl border border-border bg-surface p-3 active:bg-surface-elevated"
    >
      <View
        className={cn(
          "h-14 w-14 overflow-hidden bg-surface-elevated",
          circular ? "rounded-full" : "rounded-xl",
        )}
      >
        {artworkUrl ? (
          <ExpoImage
            source={{ uri: enhanceArtworkUrl(artworkUrl, 180) }}
            recyclingKey={recyclingKey ?? artworkUrl}
            className="h-full w-full"
            contentFit="cover"
          />
        ) : (
          <View className="h-full w-full items-center justify-center">
            {placeholderIcon}
          </View>
        )}
      </View>
      <View className="flex-1">
        <View className="flex-row items-center gap-2">
          <Text
            numberOfLines={1}
            className="shrink text-base font-bold text-foreground"
          >
            {title}
          </Text>
          {badge ? (
            <View className="rounded-full border border-border bg-surface-elevated px-2 py-0.5">
              <Text className="text-micro font-semibold text-muted">
                {badge}
              </Text>
            </View>
          ) : null}
        </View>
        {subtitle ? (
          <Text
            numberOfLines={1}
            className="mt-0.5 text-xs font-medium text-muted"
          >
            {subtitle}
          </Text>
        ) : null}
      </View>
      {onMorePress ? (
        <Pressable
          hitSlop={6}
          accessibilityRole="button"
          accessibilityLabel={moreAccessibilityLabel ?? `Options for ${title}`}
          onPress={(e) => {
            e.stopPropagation();
            onMorePress();
          }}
          className="h-11 w-11 items-center justify-center rounded-full active:bg-surface-elevated"
        >
          <MoreVertical size={18} color={secondary} />
        </Pressable>
      ) : null}
    </Pressable>
  );
}
