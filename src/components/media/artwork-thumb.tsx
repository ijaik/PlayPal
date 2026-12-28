import { Music2, Play } from "lucide-react-native";
import { View } from "react-native";
import { EqualizerBars } from "@/components/ui/equalizer-bars";
import { ExpoImage } from "@/components/ui/primitives";
import { cn } from "@/lib/cn";
type ArtworkThumbProps = {
  uri?: string;
  recyclingKey?: string;
  fallbackColor: string;
  fallbackSize?: number;
  className?: string;
  overlayMode?: "none" | "playing" | "paused";
  onMediaColor?: string;
  equalizerHeight?: number;
  playIconSize?: number;
};
export function ArtworkThumb({
  uri,
  recyclingKey,
  fallbackColor,
  fallbackSize = 18,
  className,
  overlayMode = "none",
  onMediaColor,
  equalizerHeight = 14,
  playIconSize = 14,
}: ArtworkThumbProps) {
  return (
    <View
      className={cn("relative overflow-hidden bg-surface-elevated", className)}
    >
      {uri ? (
        <ExpoImage
          source={{ uri }}
          recyclingKey={recyclingKey}
          className="h-full w-full"
          contentFit="cover"
        />
      ) : (
        <View className="h-full w-full items-center justify-center">
          <Music2 size={fallbackSize} color={fallbackColor} />
        </View>
      )}
      {overlayMode !== "none" && onMediaColor ? (
        <View className="absolute inset-0 items-center justify-center bg-scrim">
          {overlayMode === "playing" ? (
            <EqualizerBars
              playing
              color={onMediaColor}
              height={equalizerHeight}
            />
          ) : (
            <Play
              size={playIconSize}
              color={onMediaColor}
              fill={onMediaColor}
            />
          )}
        </View>
      ) : null}
    </View>
  );
}
