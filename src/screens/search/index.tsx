import { FlashList } from "@shopify/flash-list";
import { useQuery } from "@tanstack/react-query";
import { useLocalSearchParams, useRouter } from "expo-router";
import {
  ArrowUpLeft,
  Clock,
  Search as SearchIcon,
  X,
} from "lucide-react-native";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Keyboard,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from "react-native";
import { MediaCard } from "@/components/media/media-card";
import { TrackActionSheet } from "@/components/media/track-action-sheet";
import { TrackRow } from "@/components/media/track-row";
import { ErrorRetryCard, PillChip, SafeArea } from "@/components/ui/primitives";
import { useLayoutMetrics } from "@/hooks/use-layout-metrics";
import { openMediaCard } from "@/lib/navigation";
import {
  searchMusicQueryOptions,
  searchSuggestionsQueryOptions,
} from "@/services/ytmusic/queries";
import { useLibraryStore } from "@/stores/use-library-store";
import { usePlayerStore } from "@/stores/use-player-store";
import { useThemeTokens } from "@/theme/tokens";
import type { MediaCardItem, SearchFilter, Track } from "@/types/music";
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
type ResultRow =
  | { type: "header"; key: string; title: string }
  | { type: "track"; key: string; track: Track; index: number }
  | { type: "cards"; key: string; cards: MediaCardItem[] };
export default function SearchScreen() {
  const params = useLocalSearchParams<{ q?: string }>();
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [submittedQuery, setSubmittedQuery] = useState("");
  const [filter, setFilter] = useState<SearchFilter>("all");
  const [sheetTrack, setSheetTrack] = useState<Track | null>(null);
  const recentSearches = useLibraryStore((s) => s.recentSearches);
  const addSearchQuery = useLibraryStore((s) => s.addSearchQuery);
  const removeSearchQuery = useLibraryStore((s) => s.removeSearchQuery);
  const clearSearchHistory = useLibraryStore((s) => s.clearSearchHistory);
  const playTrack = usePlayerStore((s) => s.playTrack);
  const { secondary, foreground } = useThemeTokens();
  const { cardWidth } = useLayoutMetrics();
  const lastConsumedParam = useRef<string | undefined>(undefined);
  const clearConsumedParam = useCallback(() => {
    lastConsumedParam.current = undefined;
    if (params.q) {
      router.setParams({ q: "" });
    }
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
    if (!trimmed || trimmed === submittedQuery) {
      return;
    }
    const timer = setTimeout(() => {
      setDebouncedQuery(trimmed);
    }, 220);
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
  const resultsQuery = useQuery(searchMusicQueryOptions(submittedQuery, filter));
  const suggestions = activeDebounced ? (suggestionsQuery.data ?? []) : [];
  const results = submittedQuery ? resultsQuery.data : undefined;
  const loading = Boolean(submittedQuery) && resultsQuery.isPending;
  const error = submittedQuery ? resultsQuery.error : null;
  const handleQueryChange = (text: string) => {
    clearConsumedParam();
    setQuery(text);
    if (shouldResetSubmittedSearch(text, submittedQuery)) {
      setDebouncedQuery("");
      setSubmittedQuery("");
    }
  };
  const flatRows = useMemo<ResultRow[]>(() => {
    if (!results) return [];
    const rows: ResultRow[] = [];
    if (results.tracks.length > 0) {
      rows.push({ type: "header", key: "hdr-tracks", title: "Songs & Videos" });
      results.tracks.forEach((t, idx) => {
        rows.push({
          type: "track",
          key: `trk-${t.videoId}-${idx}`,
          track: t,
          index: idx,
        });
      });
    }
    if (results.albums.length > 0) {
      rows.push({ type: "header", key: "hdr-albums", title: "Albums" });
      rows.push({
        type: "cards",
        key: "cards-albums",
        cards: results.albums,
      });
    }
    if (results.artists.length > 0) {
      rows.push({ type: "header", key: "hdr-artists", title: "Artists" });
      rows.push({
        type: "cards",
        key: "cards-artists",
        cards: results.artists,
      });
    }
    if (results.playlists.length > 0) {
      rows.push({ type: "header", key: "hdr-playlists", title: "Playlists" });
      rows.push({
        type: "cards",
        key: "cards-playlists",
        cards: results.playlists,
      });
    }
    return rows;
  }, [results]);
  return (
    <SafeArea edges={["top"]} className="flex-1 bg-background">
      <View className="flex-1">
        <View className="px-4 pb-2 pt-3">
          <View className="flex-row items-center gap-2.5 rounded-2xl border border-border-strong bg-surface px-3.5 py-2.5">
            <SearchIcon size={18} color={secondary} />
            <TextInput
              value={query}
              onChangeText={handleQueryChange}
              accessibilityLabel="Search songs, artists, albums, and moods"
              onSubmitEditing={() => runSearch(query, filter)}
              returnKeyType="search"
              placeholder="Songs, artists, albums, moods..."
              placeholderTextColorClassName="accent-muted"
              className="flex-1 py-0.5 text-body font-medium text-foreground"
            />
            {query.length > 0 ? (
              <Pressable
                onPress={() => handleQueryChange("")}
                accessibilityRole="button"
                accessibilityLabel="Clear search"
                hitSlop={4}
                className="h-11 w-11 items-center justify-center rounded-full bg-surface-elevated"
              >
                <X size={14} color={foreground} />
              </Pressable>
            ) : null}
          </View>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerClassName="gap-2 pt-2.5"
          >
            {FILTERS.map((f) => (
              <PillChip
                key={f.key}
                label={f.label}
                selected={filter === f.key}
                onPress={() => {
                  const activeQuery = submittedQuery || query.trim();
                  setFilter(f.key);
                  if (activeQuery) {
                    runSearch(activeQuery, f.key);
                  }
                }}
              />
            ))}
          </ScrollView>
        </View>
        {loading ? (
          <View className="flex-1 items-center justify-center gap-3">
            <ActivityIndicator size="large" colorClassName="accent-primary" />
            <Text className="text-xs font-medium text-muted">
              Searching YouTube Music...
            </Text>
          </View>
        ) : results ? (
          flatRows.length === 0 ? (
            <View className="flex-1 items-center justify-center px-6">
              <View className="h-14 w-14 items-center justify-center rounded-full bg-surface-elevated">
                <SearchIcon size={24} color={secondary} />
              </View>
              <Text className="mt-3 text-base font-bold text-foreground">
                No matches found
              </Text>
              <Text className="mt-1 text-center font-sans text-xs text-muted">
                Try another song title, artist name, or switch the filter above.
              </Text>
            </View>
          ) : (
            <FlashList
              data={flatRows}
              keyExtractor={(item) => item.key}
              contentContainerStyle={{
                paddingBottom: 24,
                paddingHorizontal: 8,
              }}
              getItemType={(item) => item.type}
              renderItem={({ item }) => {
                if (item.type === "header") {
                  return (
                    <Text className="px-3 pb-2 pt-4 text-sm font-bold uppercase tracking-wider text-primary">
                      {item.title}
                    </Text>
                  );
                }
                if (item.type === "track") {
                  return (
                    <TrackRow
                      track={item.track}
                      onPress={() =>
                        void playTrack(item.track, results.tracks, item.index)
                      }
                      onMorePress={setSheetTrack}
                    />
                  );
                }
                return (
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerClassName="gap-3.5 px-3 py-1"
                  >
                    {item.cards.map((card, cIdx) => (
                      <MediaCard
                        key={`${card.id}-${cIdx}`}
                        item={card}
                        cardWidth={cardWidth}
                        onPress={() => openMediaCard(card)}
                      />
                    ))}
                  </ScrollView>
                );
              }}
            />
          )
        ) : error ? (
          <ErrorRetryCard
            title="Search failed"
            message={error.message || "Search failed."}
            onRetry={() => void resultsQuery.refetch()}
          />
        ) : suggestions.length > 0 ? (
          <ScrollView contentContainerClassName="px-4 py-2">
            {suggestions.map((s) => (
              <Pressable
                key={s}
                onPress={() => runSearch(s, filter)}
                accessibilityRole="button"
                accessibilityLabel={`Search for ${s}`}
                className="min-h-12 flex-row items-center justify-between border-b border-border/50 py-3.5 active:bg-surface-elevated"
              >
                <View className="flex-1 flex-row items-center gap-3">
                  <SearchIcon size={16} color={secondary} />
                  <Text
                    numberOfLines={1}
                    className="flex-1 text-sm font-medium text-foreground"
                  >
                    {s}
                  </Text>
                </View>
                <ArrowUpLeft size={16} color={secondary} />
              </Pressable>
            ))}
          </ScrollView>
        ) : (
          <ScrollView contentContainerClassName="px-4 py-3">
            {recentSearches.length > 0 ? (
              <View>
                <View className="mb-2 flex-row items-center justify-between">
                  <Text className="text-xs font-bold uppercase tracking-wider text-muted">
                    Recent Searches
                  </Text>
                  <Pressable
                    onPress={clearSearchHistory}
                    accessibilityRole="button"
                    accessibilityLabel="Clear recent searches"
                    hitSlop={8}
                    className="min-h-11 justify-center"
                  >
                    <Text className="text-xs font-semibold text-primary">
                      Clear
                    </Text>
                  </Pressable>
                </View>
                {recentSearches.map((item) => (
                  <View
                    key={item}
                    className="flex-row items-center justify-between border-b border-border/40 py-2.5"
                  >
                    <Pressable
                      onPress={() => runSearch(item, filter)}
                      accessibilityRole="button"
                      accessibilityLabel={`Search again for ${item}`}
                      className="min-h-11 flex-1 flex-row items-center gap-3 py-1"
                    >
                      <Clock size={15} color={secondary} />
                      <Text className="text-sm font-medium text-foreground">
                        {item}
                      </Text>
                    </Pressable>
                    <Pressable
                      onPress={() => removeSearchQuery(item)}
                      accessibilityRole="button"
                      accessibilityLabel={`Remove ${item} from recent searches`}
                      hitSlop={8}
                      className="h-11 w-11 items-center justify-center"
                    >
                      <X size={14} color={secondary} />
                    </Pressable>
                  </View>
                ))}
              </View>
            ) : (
              <View className="items-center pb-10 pt-16">
                <View className="h-16 w-16 items-center justify-center rounded-full bg-surface-elevated">
                  <SearchIcon size={28} color={secondary} />
                </View>
                <Text className="mt-3 text-base font-bold text-foreground">
                  Find your next moment
                </Text>
                <Text className="mt-1 text-center font-sans text-xs text-muted">
                  Search millions of YouTube Music songs, albums, and artists.
                </Text>
              </View>
            )}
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
