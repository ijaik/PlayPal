import {
  CheckCircle2,
  DownloadCloud,
  Play,
  Shuffle,
  Trash2,
} from "lucide-react-native";
import { Text, View } from "react-native";
import { PressableScale } from "@/components/ui/pressable-scale";
import { SegmentedControl } from "@/components/ui/segmented-control";
import type { BulkDownloadProgress } from "@/hooks/use-bulk-download";
import { cn } from "@/lib/cn";
import { formatTrackCount } from "@/lib/format";
import { useThemeTokens } from "@/theme/tokens";
import type { Track } from "@/types/music";
export type TrackSortMode = "recent" | "title" | "artist";
const SORT_ITEMS = [
  { key: "recent" as const, label: "Recent" },
  { key: "title" as const, label: "Title" },
  { key: "artist" as const, label: "Artist" },
];
export function sortTracks(
  tracks: readonly Track[],
  mode: TrackSortMode,
): Track[] {
  const sorted = [...tracks];
  if (mode === "title") sorted.sort((a, b) => a.title.localeCompare(b.title));
  else if (mode === "artist")
    sorted.sort((a, b) => a.artistNames.localeCompare(b.artistNames));
  return sorted;
}
type SecondaryAction = {
  label: string;
  accessibilityLabel: string;
  disabled?: boolean;
  onPress: () => void;
};
type TrackCollectionHeaderProps = {
  trackCount: number;
  metaSuffix?: string;
  sortMode: TrackSortMode;
  onSortChange: (mode: TrackSortMode) => void;
  onPlay: () => void;
  onShuffle: () => void;
  playAccessibilityLabel?: string;
  shuffleAccessibilityLabel?: string;
  showDownloadAll?: boolean;
  missingCount?: number;
  downloadDisabled?: boolean;
  bulk?: BulkDownloadProgress | null;
  onDownloadAll?: () => void;
  secondaryAction?: SecondaryAction;
  className?: string;
};
export function TrackCollectionHeader({
  trackCount,
  metaSuffix,
  sortMode,
  onSortChange,
  onPlay,
  onShuffle,
  playAccessibilityLabel = "Play all songs",
  shuffleAccessibilityLabel = "Shuffle all songs",
  showDownloadAll = false,
  missingCount = 0,
  downloadDisabled = false,
  bulk = null,
  onDownloadAll,
  secondaryAction,
  className,
}: TrackCollectionHeaderProps) {
  const tokens = useThemeTokens();
  const isEmpty = trackCount === 0;
  const allOffline = trackCount > 0 && missingCount === 0 && !bulk;
  const bulkRatio = bulk && bulk.total > 0 ? bulk.done / bulk.total : 0;
  const downloadLabel = bulk
    ? `Saving ${bulk.done}/${bulk.total}`
    : allOffline
      ? "All offline"
      : missingCount > 0 && missingCount < trackCount
        ? `Download (${missingCount})`
        : "Download all";
  const hasUtilityRow =
    (showDownloadAll && Boolean(onDownloadAll)) || Boolean(secondaryAction);
  return (
    <View className={cn("w-full gap-3", className)}>
      <View className="gap-3 rounded-3xl border border-border bg-surface p-3.5">
        <View className="flex-row flex-wrap items-center justify-between gap-2">
          <View className="flex-row flex-wrap items-center gap-1.5">
            <Text className="text-sm font-bold text-foreground">
              {formatTrackCount(trackCount)}
            </Text>
            {metaSuffix ? (
              <Text className="text-xs font-medium text-muted">
                · {metaSuffix}
              </Text>
            ) : null}
          </View>
          {bulk ? (
            <View className="rounded-full border border-border bg-surface-elevated px-2.5 py-1">
              <Text className="font-mono text-caption text-foreground">
                {`${bulk.done}/${bulk.total}`}
              </Text>
            </View>
          ) : showDownloadAll && allOffline ? (
            <View className="flex-row items-center gap-1 rounded-full bg-moment-soft px-2.5 py-1">
              <CheckCircle2 size={12} color={tokens.success} />
              <Text className="text-caption font-semibold text-foreground">
                Offline
              </Text>
            </View>
          ) : null}
        </View>
        {bulk ? (
          <View className="h-1.5 w-full overflow-hidden rounded-full bg-surface-elevated">
            <View
              style={{ width: `${Math.round(bulkRatio * 100)}%` }}
              className="h-full rounded-full bg-primary"
            />
          </View>
        ) : null}
        <View className="flex-row gap-2.5">
          <PressableScale
            disabled={isEmpty}
            onPress={onPlay}
            accessibilityRole="button"
            accessibilityLabel={playAccessibilityLabel}
            accessibilityState={{ disabled: isEmpty }}
            className="flex-1"
            containerClassName={cn(
              "min-h-12 flex-row items-center justify-center gap-2 rounded-full bg-primary px-5 py-3",
              isEmpty && "opacity-40",
            )}
          >
            <Play
              size={16}
              color={tokens.primaryForeground}
              fill={tokens.primaryForeground}
            />
            <Text className="text-xs font-bold text-primary-foreground">
              Play all
            </Text>
          </PressableScale>
          <PressableScale
            disabled={isEmpty}
            onPress={onShuffle}
            accessibilityRole="button"
            accessibilityLabel={shuffleAccessibilityLabel}
            accessibilityState={{ disabled: isEmpty }}
            className="flex-1"
            containerClassName={cn(
              "min-h-12 flex-row items-center justify-center gap-2 rounded-full border border-border-strong bg-background px-5 py-3",
              isEmpty && "opacity-40",
            )}
          >
            <Shuffle size={16} color={tokens.foreground} />
            <Text className="text-xs font-bold text-foreground">Shuffle</Text>
          </PressableScale>
        </View>
        {hasUtilityRow ? (
          <View className="flex-row flex-wrap gap-2 border-t border-border/60 pt-3">
            {showDownloadAll && onDownloadAll ? (
              <PressableScale
                disabled={downloadDisabled}
                onPress={onDownloadAll}
                accessibilityRole="button"
                accessibilityLabel="Download all songs in this collection"
                accessibilityState={{
                  disabled: downloadDisabled,
                  busy: Boolean(bulk),
                }}
                className="min-w-35 flex-1"
                containerClassName={cn(
                  "min-h-11 flex-row items-center justify-center gap-1.5 rounded-full border border-border bg-surface-elevated px-4 py-2.5",
                  downloadDisabled && "opacity-45",
                )}
              >
                {allOffline ? (
                  <CheckCircle2 size={15} color={tokens.success} />
                ) : (
                  <DownloadCloud
                    size={15}
                    color={
                      downloadDisabled ? tokens.secondary : tokens.foreground
                    }
                  />
                )}
                <Text
                  numberOfLines={1}
                  className="text-xs font-semibold text-foreground"
                >
                  {downloadLabel}
                </Text>
              </PressableScale>
            ) : null}
            {secondaryAction ? (
              <PressableScale
                disabled={secondaryAction.disabled}
                onPress={secondaryAction.onPress}
                accessibilityRole="button"
                accessibilityLabel={secondaryAction.accessibilityLabel}
                accessibilityState={{
                  disabled: Boolean(secondaryAction.disabled),
                }}
                className="min-w-32.5 flex-1"
                containerClassName={cn(
                  "min-h-11 flex-row items-center justify-center gap-1.5 rounded-full border border-danger/30 bg-danger/10 px-4 py-2.5",
                  secondaryAction.disabled && "opacity-40",
                )}
              >
                <Trash2 size={15} color={tokens.danger} />
                <Text
                  numberOfLines={1}
                  className="text-xs font-semibold text-danger"
                >
                  {secondaryAction.label}
                </Text>
              </PressableScale>
            ) : null}
          </View>
        ) : null}
      </View>
      <View className="flex-row flex-wrap items-center justify-between gap-2 px-0.5">
        <Text className="text-caption font-bold uppercase tracking-widest text-muted">
          Sort
        </Text>
        <SegmentedControl
          items={SORT_ITEMS}
          value={sortMode}
          onChange={onSortChange}
        />
      </View>
    </View>
  );
}
