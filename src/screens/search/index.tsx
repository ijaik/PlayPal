import { FlashList } from "@shopify/flash-list";
import { useQuery } from "@tanstack/react-query";
import { useLocalSearchParams, useRouter } from "expo-router";
import {
  ArrowUpLeft,
  ChevronRight,
  Clock,
  Search as SearchIcon,
  X,
} from "lucide-react-native";
import {
  type ComponentRef,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  Keyboard,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { MediaCard } from "@/components/media/media-card";
import { TrackActionSheet } from "@/components/media/track-action-sheet";
import { TrackRow } from "@/components/media/track-row";
import { PressableScale } from "@/components/ui/pressable-scale";
import {
  ErrorRetryCard,
  InlineRetryBanner,
  PillChip,
  SafeArea,
  ScreenTitle,
  SkeletonBlock,
} from "@/components/ui/primitives";
import { useLayoutMetrics } from "@/hooks/use-layout-metrics";
import { cn } from "@/lib/cn";
import { chunkItems } from "@/lib/format";
import { openMediaCard, openMoodBrowse } from "@/lib/navigation";
import {
  exploreQueryOptions,
  searchMusicQueryOptions,
  searchSuggestionsQueryOptions,
} from "@/services/ytmusic/queries";
import { useLibraryStore } from "@/stores/use-library-store";
import { usePlayerStore } from "@/stores/use-player-store";
import { useThemeTokens } from "@/theme/tokens";
import type {
  MediaCardItem,
  MoodGenreItem,
  SearchFilter,
  Track,
} from "@/types/music";
import {
  getActiveDebouncedQuery,
  shouldResetSubmittedSearch,
} from "./search-state";
const FILTERS: { key: SearchFilter; label: string }[] = [
  { key: "all", label: "All" },
  { key: "songs", label: "Songs" },
  { key: "albums", label: "Albums" },
  { key: "artists", label: "Artists" },
  { key: "playlists", label: "Playlists" },
  { key: "videos", label: "Videos" },
];
const STARTER_VIBES: MoodGenreItem[] = [
  { title: "Chill" },
  { title: "Focus" },
  { title: "Workout" },
  { title: "Lo-fi" },
  { title: "Acoustic" },
  { title: "Night Drive" },
];
type ResultRow =
  | { type: "header"; key: string; title: string; count: number }
  | { type: "track"; key: string; track: Track; index: number }
  | { type: "cardRow"; key: string; cards: MediaCardItem[] };
export default function SearchScreen() {
  const params = useLocalSearchParams<{ q?: string }>();
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [focused, setFocused] = useState(false);
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [submittedQuery, setSubmittedQuery] = useState("");
  const [filter, setFilter] = useState<SearchFilter>("all");
  const [sheetTrack, setSheetTrack] = useState<Track | null>(null);
  const recentSearches = useLibraryStore((s) => s.recentSearches);
  const addSearchQuery = useLibraryStore((s) => s.addSearchQuery);
  const removeSearchQuery = useLibraryStore((s) => s.removeSearchQuery);
  const clearSearchHistory = useLibraryStore((s) => s.clearSearchHistory);
  const playTrack = usePlayerStore((s) => s.playTrack);
  const tokens = useThemeTokens();
  const insets = useSafeAreaInsets();
  const { width, isWide, isExpanded } = useLayoutMetrics();
  const inputRef = useRef<ComponentRef<typeof TextInput>>(null);
  const lastConsumedParam = useRef<string | undefined>(undefined);
  const exploreQuery = useQuery({
    ...exploreQueryOptions(),
    select: (d) => d.moods.slice(0, 12),
  });
  const browseMoods = useMemo<MoodGenreItem[]>(() => {
    const moods = exploreQuery.data ?? [];
    return moods.length > 0 ? moods : STARTER_VIBES;
  }, [exploreQuery.data]);
  const gridCols = isWide ? 4 : isExpanded ? 3 : 2;
  const availableWidth = isExpanded ? width - 88 - insets.left : width;
  const contentWidth = Math.min(availableWidth, 1024);
  const gridCardWidth = Math.max(
    120,
    Math.floor((contentWidth - 32 - 12 * (gridCols - 1)) / gridCols),
  );
  const moodRows = useMemo(
    () => chunkItems(browseMoods, isExpanded ? 3 : 2),
    [browseMoods, isExpanded],
  );
  const clearConsumedParam = useCallback(() => {
    lastConsumedParam.current = undefined;
    if (params.q) router.setParams({ q: "" });
  }, [params.q, router]);
  const runSearch = useCallback(
    (text: string, nextFilter: SearchFilter = filter) => {
      const cleaned = text.trim();
      if (!cleaned) return;
      Keyboard.dismiss();
      clearConsumedParam();
      setQuery(cleaned);
      setDebouncedQuery("");
      setSubmittedQuery(cleaned);
      setFilter(nextFilter);
      addSearchQuery(cleaned);
    },
    [addSearchQuery, clearConsumedParam, filter],
  );
  const fillQuery = useCallback(
    (text: string) => {
      clearConsumedParam();
      setQuery(text);
      setDebouncedQuery("");
      setSubmittedQuery("");
      inputRef.current?.focus();
    },
    [clearConsumedParam],
  );
  const openMood = useCallback(
    (mood: MoodGenreItem) => {
      if (mood.browseId) openMoodBrowse(mood.browseId, mood.title, mood.params);
      else runSearch(mood.title, "all");
    },
    [runSearch],
  );
  useEffect(() => {
    const incoming = params.q?.trim();
    if (!incoming) {
      lastConsumedParam.current = undefined;
      return;
    }
    if (incoming === lastConsumedParam.current) return;
    lastConsumedParam.current = incoming;
    setQuery(incoming);
    setDebouncedQuery("");
    setSubmittedQuery(incoming);
    setFilter("all");
    addSearchQuery(incoming);
  }, [params.q, addSearchQuery]);
  useEffect(() => {
    const trimmed = query.trim();
    if (!trimmed || trimmed === submittedQuery) return;
    const timer = setTimeout(() => setDebouncedQuery(trimmed), 220);
    return () => clearTimeout(timer);
  }, [query, submittedQuery]);
  const activeDebounced = getActiveDebouncedQuery(
    query,
    submittedQuery,
    debouncedQuery,
  );
  const suggestionsQuery = useQuery(
    searchSuggestionsQueryOptions(activeDebounced),
  );
  const resultsQuery = useQuery(
    searchMusicQueryOptions(submittedQuery, filter),
  );
  const suggestions = activeDebounced ? (suggestionsQuery.data ?? []) : [];
  const results = submittedQuery ? resultsQuery.data : undefined;
  const loading = Boolean(submittedQuery) && resultsQuery.isLoading;
  const isPausedOffline =
    Boolean(submittedQuery) &&
    resultsQuery.fetchStatus === "paused" &&
    !results;
  const error = submittedQuery ? resultsQuery.error : null;
  const showFilters = query.trim().length > 0 || Boolean(submittedQuery);
  const handleQueryChange = (text: string) => {
    clearConsumedParam();
    setQuery(text);
    if (!text.trim()) setDebouncedQuery("");
    if (shouldResetSubmittedSearch(text, submittedQuery)) {
      setDebouncedQuery("");
      setSubmittedQuery("");
    }
  };
  const flatRows = useMemo<ResultRow[]>(() => {
    if (!results) return [];
    const rows: ResultRow[] = [];
    if (results.tracks.length > 0) {
      rows.push({
        type: "header",
        key: "hdr-tracks",
        title: filter === "videos" ? "Videos" : "Songs & Videos",
        count: results.tracks.length,
      });
      results.tracks.forEach((t, idx) =>
        rows.push({
          type: "track",
          key: `trk-${t.videoId}-${idx}`,
          track: t,
          index: idx,
        }),
      );
    }
    const cardSections: {
      key: string;
      title: string;
      items: MediaCardItem[];
    }[] = [
      { key: "albums", title: "Albums", items: results.albums },
      { key: "artists", title: "Artists", items: results.artists },
      { key: "playlists", title: "Playlists", items: results.playlists },
    ];
    for (const section of cardSections) {
      if (section.items.length === 0) continue;
      rows.push({
        type: "header",
        key: `hdr-${section.key}`,
        title: section.title,
        count: section.items.length,
      });
      chunkItems(section.items, gridCols).forEach((cards, rIdx) =>
        rows.push({
          type: "cardRow",
          key: `row-${section.key}-${rIdx}`,
          cards,
        }),
      );
    }
    return rows;
  }, [filter, gridCols, results]);
  const moodCols = isExpanded ? 3 : 2;
  return (
    <SafeArea edges={["top"]} className="flex-1 bg-background">
      <View className="w-full max-w-5xl flex-1 self-center">
        <ScreenTitle title="Search" />
        <View className="px-4 pb-2">
          <View
            className={cn(
              "min-h-13 flex-row items-center gap-2.5 rounded-full border bg-surface px-4 py-2",
              focused ? "border-primary" : "border-border-strong",
            )}
          >
            <SearchIcon
              size={18}
              color={focused ? tokens.foreground : tokens.secondary}
            />
            <TextInput
              ref={inputRef}
              value={query}
              onFocus={() => setFocused(true)}
              onBlur={() => setFocused(false)}
              onChangeText={handleQueryChange}
              accessibilityLabel="Search songs, artists, albums, and moods"
              onSubmitEditing={() => runSearch(query, filter)}
              returnKeyType="search"
              placeholder="What do you want to hear?"
              placeholderTextColorClassName="accent-muted"
              className="flex-1 py-1 text-body font-medium text-foreground"
            />
            {query.length > 0 ? (
              <PressableScale
                onPress={() => handleQueryChange("")}
                accessibilityRole="button"
                accessibilityLabel="Clear search"
                hitSlop={6}
                containerClassName="h-9 w-9 items-center justify-center rounded-full bg-surface-elevated"
              >
                <X size={14} color={tokens.foreground} />
              </PressableScale>
            ) : null}
          </View>
          {showFilters ? (
            <View className="flex-row flex-wrap gap-2 pt-3">
              {FILTERS.map((f) => (
                <PillChip
                  key={f.key}
                  label={f.label}
                  selected={filter === f.key}
                  onPress={() => {
                    const activeQuery = submittedQuery || query.trim();
                    setFilter(f.key);
                    if (activeQuery) runSearch(activeQuery, f.key);
                  }}
                />
              ))}
            </View>
          ) : null}
        </View>
        {loading ? (
          <View className="gap-3 px-4 pt-4">
            <SkeletonBlock className="h-5 w-36" />
            <SkeletonBlock className="h-16 w-full" />
            <SkeletonBlock className="h-16 w-full" />
            <SkeletonBlock className="h-16 w-full" />
            <View className="flex-row gap-3 pt-2">
              <SkeletonBlock className="h-44 flex-1" />
              <SkeletonBlock className="h-44 flex-1" />
            </View>
          </View>
        ) : isPausedOffline ? (
          <ErrorRetryCard
            title="You are offline"
            message="Connect to the internet to search YouTube Music."
            onRetry={() => void resultsQuery.refetch()}
          />
        ) : results ? (
          flatRows.length === 0 ? (
            <ScrollView
              keyboardDismissMode="on-drag"
              keyboardShouldPersistTaps="handled"
              contentContainerClassName="items-center px-6 py-14"
            >
              <View className="h-14 w-14 items-center justify-center rounded-full border border-border bg-surface">
                <SearchIcon size={24} color={tokens.secondary} />
              </View>
              <Text className="mt-4 text-center text-base font-bold text-foreground">
                No matches for &ldquo;{submittedQuery}&rdquo;
              </Text>
              <Text className="mt-1 text-center text-xs font-medium text-muted">
                Check the spelling, switch filters, or try a quick vibe below.
              </Text>
              {filter !== "all" ? (
                <PressableScale
                  onPress={() => runSearch(submittedQuery, "all")}
                  accessibilityRole="button"
                  accessibilityLabel="Search in all categories"
                  containerClassName="mt-5 min-h-11 justify-center rounded-full bg-primary px-5 py-2.5"
                >
                  <Text className="text-xs font-bold text-primary-foreground">
                    Search in All
                  </Text>
                </PressableScale>
              ) : null}
              <View className="mt-6 flex-row flex-wrap justify-center gap-2">
                {STARTER_VIBES.slice(0, 4).map((vibe) => (
                  <PillChip
                    key={vibe.title}
                    label={vibe.title}
                    onPress={() => runSearch(vibe.title, "all")}
                  />
                ))}
              </View>
            </ScrollView>
          ) : (
            <View className="flex-1">
              {error ? (
                <InlineRetryBanner
                  message="Could not refresh results. Showing saved results."
                  onRetry={() => void resultsQuery.refetch()}
                />
              ) : null}
              <FlashList
                data={flatRows}
                keyExtractor={(item) => item.key}
                keyboardDismissMode="on-drag"
                keyboardShouldPersistTaps="handled"
                contentContainerStyle={{ paddingBottom: 32 }}
                getItemType={(item) => item.type}
                renderItem={({ item }) => {
                  if (item.type === "header")
                    return (
                      <View className="flex-row items-center justify-between px-4 pb-2.5 pt-5">
                        <Text className="text-base font-bold tracking-tight text-foreground">
                          {item.title}
                        </Text>
                        <Text className="font-mono text-caption text-muted">
                          {item.count}
                        </Text>
                      </View>
                    );
                  if (item.type === "track")
                    return (
                      <TrackRow
                        track={item.track}
                        className="mx-2"
                        onPress={() =>
                          void playTrack(item.track, results.tracks, item.index)
                        }
                        onMorePress={setSheetTrack}
                      />
                    );
                  return (
                    <View className="flex-row gap-3 px-4 pb-4">
                      {item.cards.map((card, cIdx) => (
                        <MediaCard
                          key={`${card.id}-${cIdx}`}
                          item={card}
                          cardWidth={gridCardWidth}
                          onPress={() => openMediaCard(card)}
                        />
                      ))}
                      {item.cards.length < gridCols
                        ? Array.from({
                            length: gridCols - item.cards.length,
                          }).map((_, sIdx) => (
                            <View
                              key={`sp-${item.key}-${sIdx}`}
                              style={{ width: gridCardWidth }}
                            />
                          ))
                        : null}
                    </View>
                  );
                }}
              />
            </View>
          )
        ) : error ? (
          <ErrorRetryCard
            title="Search failed"
            message={error.message || "Search failed."}
            onRetry={() => void resultsQuery.refetch()}
          />
        ) : suggestions.length > 0 ? (
          <ScrollView
            keyboardDismissMode="on-drag"
            keyboardShouldPersistTaps="handled"
            contentContainerClassName="px-4 py-2"
          >
            <View className="overflow-hidden rounded-3xl border border-border bg-surface">
              {suggestions.map((s, idx) => (
                <View
                  key={s}
                  className={cn(
                    "flex-row items-center",
                    idx > 0 && "border-t border-border/60",
                  )}
                >
                  <Pressable
                    onPress={() => runSearch(s, filter)}
                    accessibilityRole="button"
                    accessibilityLabel={`Search for ${s}`}
                    className="min-h-12 flex-1 flex-row items-center gap-3 py-3 pl-4 pr-2 active:bg-surface-elevated"
                  >
                    <SearchIcon size={16} color={tokens.secondary} />
                    <Text
                      numberOfLines={1}
                      className="flex-1 text-sm font-medium text-foreground"
                    >
                      {s}
                    </Text>
                  </Pressable>
                  <Pressable
                    onPress={() => fillQuery(s)}
                    accessibilityRole="button"
                    accessibilityLabel={`Use suggestion ${s}`}
                    hitSlop={4}
                    className="h-12 w-12 items-center justify-center active:bg-surface-elevated"
                  >
                    <ArrowUpLeft size={16} color={tokens.secondary} />
                  </Pressable>
                </View>
              ))}
            </View>
          </ScrollView>
        ) : (
          <ScrollView
            keyboardDismissMode="on-drag"
            keyboardShouldPersistTaps="handled"
            contentContainerClassName="gap-6 px-4 pb-8 pt-2"
          >
            {recentSearches.length > 0 ? (
              <View className="gap-2.5">
                <View className="flex-row items-center justify-between px-0.5">
                  <Text className="text-sm font-bold tracking-tight text-foreground">
                    Recent Searches
                  </Text>
                  <Pressable
                    onPress={clearSearchHistory}
                    accessibilityRole="button"
                    accessibilityLabel="Clear recent searches"
                    hitSlop={8}
                    className="min-h-9 justify-center px-1"
                  >
                    <Text className="text-xs font-semibold text-muted">
                      Clear all
                    </Text>
                  </Pressable>
                </View>
                <View className="overflow-hidden rounded-3xl border border-border bg-surface">
                  {recentSearches.map((item, idx) => (
                    <View
                      key={item}
                      className={cn(
                        "flex-row items-center",
                        idx > 0 && "border-t border-border/60",
                      )}
                    >
                      <Pressable
                        onPress={() => runSearch(item, filter)}
                        accessibilityRole="button"
                        accessibilityLabel={`Search again for ${item}`}
                        className="min-h-12 flex-1 flex-row items-center gap-3 py-2.5 pl-4 pr-2 active:bg-surface-elevated"
                      >
                        <Clock size={15} color={tokens.secondary} />
                        <Text
                          numberOfLines={1}
                          className="flex-1 text-sm font-medium text-foreground"
                        >
                          {item}
                        </Text>
                      </Pressable>
                      <Pressable
                        onPress={() => fillQuery(item)}
                        accessibilityRole="button"
                        accessibilityLabel={`Fill search with ${item}`}
                        className="h-12 w-12 items-center justify-center active:bg-surface-elevated"
                      >
                        <ArrowUpLeft size={15} color={tokens.secondary} />
                      </Pressable>
                      <Pressable
                        onPress={() => removeSearchQuery(item)}
                        accessibilityRole="button"
                        accessibilityLabel={`Remove ${item} from recent searches`}
                        className="h-12 w-12 items-center justify-center active:bg-surface-elevated"
                      >
                        <X size={14} color={tokens.secondary} />
                      </Pressable>
                    </View>
                  ))}
                </View>
              </View>
            ) : null}
            <View className="gap-2.5">
              <View className="px-0.5">
                <Text className="text-sm font-bold tracking-tight text-foreground">
                  Browse Moods & Genres
                </Text>
                <Text className="mt-0.5 text-xs font-medium text-muted">
                  Pick a vibe to discover fresh moments
                </Text>
              </View>
              <View className="gap-2.5">
                {moodRows.map((row, rowIdx) => (
                  <View key={`mood-row-${rowIdx}`} className="flex-row gap-2.5">
                    {row.map((mood, colIdx) => (
                      <PressableScale
                        key={`${mood.title}-${rowIdx}-${colIdx}`}
                        scaleTo={0.97}
                        onPress={() => openMood(mood)}
                        accessibilityRole="button"
                        accessibilityLabel={`Browse ${mood.title}`}
                        className="flex-1"
                        containerClassName="min-h-16 flex-row items-center justify-between gap-2 rounded-2xl border border-border bg-surface px-4 py-3.5"
                      >
                        <Text
                          numberOfLines={2}
                          className="flex-1 text-sm font-bold leading-5 tracking-tight text-foreground"
                        >
                          {mood.title}
                        </Text>
                        <ChevronRight size={15} color={tokens.secondary} />
                      </PressableScale>
                    ))}
                    {row.length < moodCols
                      ? Array.from({ length: moodCols - row.length }).map(
                          (_, sIdx) => (
                            <View
                              key={`msp-${rowIdx}-${sIdx}`}
                              className="flex-1"
                            />
                          ),
                        )
                      : null}
                  </View>
                ))}
              </View>
            </View>
          </ScrollView>
        )}
      </View>
      <TrackActionSheet
        track={sheetTrack}
        onClose={() => setSheetTrack(null)}
      />
    </SafeArea>
  );
}
