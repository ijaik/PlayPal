import { Mic2 } from "lucide-react-native";
import { useEffect, useRef } from "react";
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  ScrollView,
  Text,
  View,
} from "react-native";
import { cn } from "@/lib/cn";
import { useProgressStore } from "@/stores/use-progress-store";
import { useThemeTokens } from "@/theme/tokens";
import type { LyricsResult } from "@/types/music";
type LyricsPaneProps = {
  lyrics: LyricsResult | null;
  loading: boolean;
  onSeek: (seconds: number) => void;
};
function findActiveLyricIndex(
  lines: { timeMs: number }[],
  currentTimeSec: number,
): number {
  const posMs = currentTimeSec * 1000;
  let lo = 0;
  let hi = lines.length - 1;
  let found = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (lines[mid].timeMs <= posMs) {
      found = mid;
      lo = mid + 1;
    } else {
      hi = mid - 1;
    }
  }
  return found;
}
export function LyricsPane({ lyrics, loading, onSeek }: LyricsPaneProps) {
  const activeIndex = useProgressStore((s) =>
    lyrics?.synced && lyrics.lines.length > 0
      ? findActiveLyricIndex(lyrics.lines, s.currentTime)
      : -1,
  );
  const { muted } = useThemeTokens();
  const listRef = useRef<FlatList<{ timeMs: number; text: string }>>(null);
  useEffect(() => {
    if (activeIndex >= 0 && lyrics?.synced) {
      listRef.current?.scrollToIndex({
        index: activeIndex,
        animated: true,
        viewPosition: 0.4,
      });
    }
  }, [activeIndex, lyrics?.synced]);
  if (loading) {
    return (
      <View className="flex-1 items-center justify-center gap-2">
        <ActivityIndicator size="large" colorClassName="accent-primary" />
        <Text className="text-xs text-muted">Loading lyrics...</Text>
      </View>
    );
  }
  if (lyrics?.synced && lyrics.lines.length > 0) {
    return (
      <FlatList
        ref={listRef}
        data={lyrics.lines}
        keyExtractor={(item, idx) => `${item.timeMs}-${idx}`}
        showsVerticalScrollIndicator={false}
        contentContainerClassName="py-12 gap-4"
        initialNumToRender={40}
        onScrollToIndexFailed={(info) => {
          listRef.current?.scrollToOffset({
            offset: info.averageItemLength * info.index,
            animated: false,
          });
          setTimeout(() => {
            listRef.current?.scrollToIndex({
              index: info.index,
              animated: true,
              viewPosition: 0.4,
            });
          }, 100);
        }}
        renderItem={({ item, index }) => {
          const isCurrent = index === activeIndex;
          return (
            <Pressable
              onPress={() => onSeek(item.timeMs / 1000)}
              className="py-1 active:opacity-80"
            >
              <Text
                className={cn(
                  "text-center leading-8",
                  isCurrent
                    ? "text-2xl font-extrabold text-foreground"
                    : "text-lg font-semibold text-muted/65",
                )}
              >
                {item.text}
              </Text>
            </Pressable>
          );
        }}
      />
    );
  }
  if (lyrics?.plainText) {
    return (
      <ScrollView showsVerticalScrollIndicator={false}>
        <Text className="mb-3 text-center text-caption font-bold uppercase tracking-widest text-primary">
          {lyrics.source === "ytmusic" ? "YouTube Music Lyrics" : "Lyrics"}
        </Text>
        <Text className="text-center text-base font-medium leading-7 text-foreground/90">
          {lyrics.plainText}
        </Text>
      </ScrollView>
    );
  }
  return (
    <View className="flex-1 items-center justify-center px-6">
      <Mic2 size={32} color={muted} />
      <Text className="mt-3 text-base font-bold text-foreground">
        Lyrics unavailable
      </Text>
      <Text className="mt-1 text-center text-xs text-muted">
        No synced or plain lyrics found for this moment.
      </Text>
    </View>
  );
}
