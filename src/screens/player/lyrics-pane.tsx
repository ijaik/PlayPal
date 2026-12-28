import { Mic2 } from "lucide-react-native";
import { memo, useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  ScrollView,
  Text,
  View,
} from "react-native";
import { useReducedMotion } from "react-native-reanimated";
import { FadeEdgeMask } from "@/components/ui/fade-edge-mask";
import { PressableScale } from "@/components/ui/pressable-scale";
import { cn } from "@/lib/cn";
import { useProgressStore } from "@/stores/use-progress-store";
import { useThemeTokens } from "@/theme/tokens";
import type { LyricsResult } from "@/types/music";
export function findActiveLyricIndex(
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
    } else hi = mid - 1;
  }
  return found;
}
const LyricRow = memo(function LyricRow({
  text,
  timeMs,
  isCurrent,
  onSeek,
}: {
  text: string;
  timeMs: number;
  isCurrent: boolean;
  onSeek: (seconds: number) => void;
}) {
  return (
    <Pressable
      onPress={() => onSeek(timeMs / 1000)}
      accessibilityRole="button"
      accessibilityLabel={`Jump to lyric: ${text}`}
      accessibilityState={{ selected: isCurrent }}
      className="px-4 py-1.5 active:opacity-80"
    >
      <Text
        className={cn(
          "text-center leading-8",
          isCurrent
            ? "text-2xl font-extrabold text-foreground"
            : "text-lg font-semibold text-muted opacity-50",
        )}
      >
        {text}
      </Text>
    </Pressable>
  );
});
const LYRICS_FOOTER = (
  <Text className="pt-8 text-center text-caption font-medium text-muted">
    Synced via LRCLIB · Tap any line to jump
  </Text>
);
export function LyricsPane({
  lyrics,
  loading,
  active = true,
  onSeek,
}: {
  lyrics: LyricsResult | null;
  loading: boolean;
  active?: boolean;
  onSeek: (seconds: number) => void;
}) {
  const activeIndex = useProgressStore((s) =>
    active && lyrics?.synced && lyrics.lines.length > 0
      ? findActiveLyricIndex(lyrics.lines, s.currentTime)
      : -1,
  );
  const { secondary, background } = useThemeTokens();
  const reducedMotion = useReducedMotion();
  const [autoSync, setAutoSync] = useState(true);
  const [lastVideoId, setLastVideoId] = useState<string | undefined>(
    lyrics?.videoId,
  );
  if (lyrics?.videoId !== lastVideoId) {
    setLastVideoId(lyrics?.videoId);
    setAutoSync(true);
  }
  const listRef = useRef<FlatList<{ timeMs: number; text: string }>>(null);
  const retryTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const autoSyncRef = useRef(autoSync);
  const activeRef = useRef(active);
  const activeIndexRef = useRef(activeIndex);
  useEffect(() => {
    autoSyncRef.current = autoSync;
    activeRef.current = active;
    activeIndexRef.current = activeIndex;
  }, [autoSync, active, activeIndex]);
  const clearRetryTimer = useCallback(() => {
    if (retryTimerRef.current) {
      clearTimeout(retryTimerRef.current);
      retryTimerRef.current = null;
    }
  }, []);
  const handleRowSeek = useCallback(
    (seconds: number) => {
      setAutoSync(true);
      onSeek(seconds);
    },
    [onSeek],
  );
  const scrollToActive = useCallback(
    (index: number) => {
      if (index < 0) return;
      listRef.current?.scrollToIndex({
        index,
        animated: !reducedMotion,
        viewPosition: 0.38,
      });
    },
    [reducedMotion],
  );
  useEffect(() => {
    if (active && autoSync && activeIndex >= 0 && lyrics?.synced)
      scrollToActive(activeIndex);
  }, [active, activeIndex, autoSync, lyrics?.synced, scrollToActive]);
  useEffect(() => clearRetryTimer, [clearRetryTimer, lyrics?.videoId]);
  if (loading) {
    return (
      <View className="flex-1 items-center justify-center gap-2">
        <ActivityIndicator size="large" colorClassName="accent-primary" />
        <Text className="text-xs font-medium text-muted">
          Loading lyrics...
        </Text>
      </View>
    );
  }
  if (lyrics?.synced && lyrics.lines.length > 0) {
    return (
      <View className="relative flex-1">
        <FadeEdgeMask edge="top" color={background} height={32} />
        <FlatList
          ref={listRef}
          data={lyrics.lines}
          extraData={activeIndex}
          keyExtractor={(item, idx) => `${item.timeMs}-${idx}`}
          showsVerticalScrollIndicator={false}
          contentContainerClassName="py-12 gap-3"
          initialNumToRender={16}
          maxToRenderPerBatch={10}
          windowSize={7}
          onScrollBeginDrag={() => {
            clearRetryTimer();
            setAutoSync(false);
          }}
          ListFooterComponent={LYRICS_FOOTER}
          onScrollToIndexFailed={(info) => {
            listRef.current?.scrollToOffset({
              offset: info.averageItemLength * info.index,
              animated: false,
            });
            clearRetryTimer();
            retryTimerRef.current = setTimeout(() => {
              retryTimerRef.current = null;
              if (!autoSyncRef.current || !activeRef.current) return;
              if (activeIndexRef.current !== info.index) return;
              scrollToActive(info.index);
            }, 100);
          }}
          renderItem={({ item, index }) => (
            <LyricRow
              text={item.text}
              timeMs={item.timeMs}
              isCurrent={index === activeIndex}
              onSeek={handleRowSeek}
            />
          )}
        />
        <FadeEdgeMask edge="bottom" color={background} height={36} />
        {autoSync ? null : (
          <View className="absolute bottom-3 left-0 right-0 items-center">
            <PressableScale
              onPress={() => {
                setAutoSync(true);
                scrollToActive(activeIndex);
              }}
              accessibilityRole="button"
              accessibilityLabel="Resume synced lyrics scrolling"
              containerClassName="min-h-10 justify-center rounded-full border border-border-strong bg-surface px-4 py-2 shadow"
            >
              <Text className="text-xs font-bold text-foreground">
                Resume sync
              </Text>
            </PressableScale>
          </View>
        )}
      </View>
    );
  }
  if (lyrics?.plainText) {
    return (
      <View className="relative flex-1">
        <FadeEdgeMask edge="top" color={background} height={24} />
        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerClassName="px-4 py-8"
        >
          <Text className="text-center text-base font-medium leading-7 text-foreground">
            {lyrics.plainText}
          </Text>
          <Text className="pt-8 text-center text-caption font-medium text-muted">
            {lyrics.source === "ytmusic"
              ? "Lyrics via YouTube Music"
              : "Plain lyrics"}
          </Text>
        </ScrollView>
        <FadeEdgeMask edge="bottom" color={background} height={28} />
      </View>
    );
  }
  return (
    <View className="flex-1 items-center justify-center px-6">
      <Mic2 size={32} color={secondary} />
      <Text className="mt-3 text-base font-bold text-foreground">
        Lyrics unavailable
      </Text>
      <Text className="mt-1 text-center text-xs font-medium text-muted">
        No synced or plain lyrics found for this moment.
      </Text>
    </View>
  );
}
