import { FlashList } from '@shopify/flash-list';
import { router, useLocalSearchParams } from 'expo-router';
import { ArrowUpLeft, Clock, Search as SearchIcon, X } from 'lucide-react-native';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Keyboard,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';

import { MediaCard } from '@/components/media/media-card';
import { TrackActionSheet } from '@/components/media/track-action-sheet';
import { TrackRow } from '@/components/media/track-row';
import { PillChip, SafeArea } from '@/components/ui/primitives';
import { useThemeColor } from '@/lib/use-theme-color';
import { fetchSearchSuggestions, searchMusic } from '@/services/ytmusic/api';
import { useLibraryStore } from '@/stores/useLibraryStore';
import { usePlayerStore } from '@/stores/usePlayerStore';
import type { MediaCardItem, SearchFilter, SearchResults, Track } from '@/types/music';

const FILTERS: { key: SearchFilter; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'songs', label: 'Songs' },
  { key: 'albums', label: 'Albums' },
  { key: 'artists', label: 'Artists' },
  { key: 'playlists', label: 'Playlists' },
  { key: 'videos', label: 'Videos' },
];

type ResultRow =
  | { type: 'header'; key: string; title: string }
  | { type: 'track'; key: string; track: Track; index: number }
  | { type: 'cards'; key: string; cards: MediaCardItem[] };

export default function SearchScreen() {
  const params = useLocalSearchParams<{ q?: string }>();
  const [query, setQuery] = useState('');
  const [submittedQuery, setSubmittedQuery] = useState('');
  const [filter, setFilter] = useState<SearchFilter>('all');
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [results, setResults] = useState<SearchResults | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sheetTrack, setSheetTrack] = useState<Track | null>(null);

  const recentSearches = useLibraryStore((s) => s.recentSearches);
  const addSearchQuery = useLibraryStore((s) => s.addSearchQuery);
  const removeSearchQuery = useLibraryStore((s) => s.removeSearchQuery);
  const clearSearchHistory = useLibraryStore((s) => s.clearSearchHistory);
  const playTrack = usePlayerStore((s) => s.playTrack);

  const mutedColor = useThemeColor('--color-muted', '#9396A6');
  const fgColor = useThemeColor('--color-foreground', '#FAF6EE');

  const suggestTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const executeSearch = useCallback(
    async (text: string, activeFilter: SearchFilter) => {
      const cleaned = text.trim();
      if (!cleaned) return;
      Keyboard.dismiss();
      setSuggestions([]);
      setSubmittedQuery(cleaned);
      setLoading(true);
      setError(null);
      addSearchQuery(cleaned);
      try {
        const res = await searchMusic(cleaned, activeFilter);
        setResults(res);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Search failed.');
      } finally {
        setLoading(false);
      }
    },
    [addSearchQuery]
  );

  // Trigger search asynchronously when navigated with ?q=...
  useEffect(() => {
    const incoming = params.q?.trim();
    if (!incoming || incoming === submittedQuery) return;
    let active = true;
    void searchMusic(incoming, filter)
      .then((res) => {
        if (!active) return;
        setQuery(incoming);
        setSubmittedQuery(incoming);
        setResults(res);
        setSuggestions([]);
        setError(null);
        addSearchQuery(incoming);
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Search failed.');
      });
    return () => {
      active = false;
    };
  }, [params.q, filter, submittedQuery, addSearchQuery]);

  const handleQueryChange = (text: string) => {
    setQuery(text);
    if (!text.trim()) {
      setSuggestions([]);
      setResults(null);
      setSubmittedQuery('');
      return;
    }
    if (suggestTimer.current) clearTimeout(suggestTimer.current);
    suggestTimer.current = setTimeout(() => {
      void (async () => {
        try {
          const list = await fetchSearchSuggestions(text);
          setSuggestions(list);
        } catch {
          // ignore suggestion errors
        }
      })();
    }, 220);
  };

  const handleCardPress = (card: MediaCardItem) => {
    if (card.kind === 'album' && card.browseId) {
      router.push({ pathname: '/album/[id]', params: { id: card.browseId } });
    } else if (card.kind === 'playlist' && (card.playlistId || card.browseId)) {
      router.push({
        pathname: '/playlist/[id]',
        params: { id: card.playlistId ?? card.browseId ?? card.id },
      });
    } else if (card.kind === 'artist' && card.browseId) {
      router.push({ pathname: '/artist/[id]', params: { id: card.browseId } });
    }
  };

  const flatRows: ResultRow[] = [];
  if (results) {
    if (results.tracks.length > 0) {
      flatRows.push({ type: 'header', key: 'hdr-tracks', title: 'Songs & Videos' });
      results.tracks.forEach((t, idx) => {
        flatRows.push({ type: 'track', key: `trk-${t.videoId}-${idx}`, track: t, index: idx });
      });
    }
    if (results.albums.length > 0) {
      flatRows.push({ type: 'header', key: 'hdr-albums', title: 'Albums' });
      flatRows.push({ type: 'cards', key: 'cards-albums', cards: results.albums });
    }
    if (results.artists.length > 0) {
      flatRows.push({ type: 'header', key: 'hdr-artists', title: 'Artists' });
      flatRows.push({ type: 'cards', key: 'cards-artists', cards: results.artists });
    }
    if (results.playlists.length > 0) {
      flatRows.push({ type: 'header', key: 'hdr-playlists', title: 'Playlists' });
      flatRows.push({ type: 'cards', key: 'cards-playlists', cards: results.playlists });
    }
  }

  return (
    <SafeArea edges={['top']} className="flex-1 bg-background">
      {/* Search Box */}
      <View className="px-4 pb-2 pt-3">
        <View className="flex-row items-center gap-2.5 rounded-2xl border border-border bg-surface px-3.5 py-2.5">
          <SearchIcon size={18} color={mutedColor} />
          <TextInput
            value={query}
            onChangeText={handleQueryChange}
            onSubmitEditing={() => void executeSearch(query, filter)}
            returnKeyType="search"
            placeholder="Songs, artists, albums, moods..."
            placeholderTextColorClassName="accent-muted"
            className="flex-1 py-0.5 text-[15px] font-medium text-foreground"
          />
          {query.length > 0 ? (
            <Pressable
              onPress={() => handleQueryChange('')}
              className="h-7 w-7 items-center justify-center rounded-full bg-surface-elevated"
            >
              <X size={14} color={fgColor} />
            </Pressable>
          ) : null}
        </View>

        {/* Filter Pills */}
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
                setFilter(f.key);
                if (submittedQuery || query.trim()) {
                  void executeSearch(submittedQuery || query, f.key);
                }
              }}
            />
          ))}
        </ScrollView>
      </View>

      {/* Live Loading */}
      {loading ? (
        <View className="flex-1 items-center justify-center gap-3">
          <ActivityIndicator size="large" colorClassName="accent-primary" />
          <Text className="text-xs font-medium text-muted">Searching YouTube Music...</Text>
        </View>
      ) : results ? (
        flatRows.length === 0 ? (
          <View className="flex-1 items-center justify-center px-6">
            <Text className="text-base font-bold text-foreground">No matches found</Text>
            <Text className="mt-1 text-center text-xs text-muted">
              Try another song title, artist name, or switch the filter tab above.
            </Text>
          </View>
        ) : (
          <FlashList
            data={flatRows}
            keyExtractor={(item) => item.key}
            contentContainerStyle={{ paddingBottom: 24, paddingHorizontal: 8 }}
            getItemType={(item) => item.type}
            renderItem={({ item }) => {
              if (item.type === 'header') {
                return (
                  <Text className="px-3 pb-2 pt-4 text-sm font-bold uppercase tracking-wider text-primary">
                    {item.title}
                  </Text>
                );
              }
              if (item.type === 'track') {
                return (
                  <TrackRow
                    track={item.track}
                    onPress={() => void playTrack(item.track, results.tracks, item.index)}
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
                      onPress={() => handleCardPress(card)}
                    />
                  ))}
                </ScrollView>
              );
            }}
          />
        )
      ) : error ? (
        <View className="m-4 rounded-2xl border border-border bg-surface p-4">
          <Text className="text-sm font-bold text-danger">Search Error</Text>
          <Text className="mt-1 text-xs text-muted">{error}</Text>
        </View>
      ) : suggestions.length > 0 ? (
        <ScrollView contentContainerClassName="px-4 py-2">
          {suggestions.map((s) => (
            <Pressable
              key={s}
              onPress={() => {
                setQuery(s);
                void executeSearch(s, filter);
              }}
              className="flex-row items-center justify-between border-b border-border/50 py-3.5 active:bg-surface-elevated"
            >
              <View className="flex-1 flex-row items-center gap-3">
                <SearchIcon size={16} color={mutedColor} />
                <Text numberOfLines={1} className="flex-1 text-sm font-medium text-foreground">
                  {s}
                </Text>
              </View>
              <ArrowUpLeft size={16} color={mutedColor} />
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
                <Pressable onPress={clearSearchHistory}>
                  <Text className="text-xs font-semibold text-primary">Clear</Text>
                </Pressable>
              </View>
              {recentSearches.map((item) => (
                <View
                  key={item}
                  className="flex-row items-center justify-between border-b border-border/40 py-2.5"
                >
                  <Pressable
                    onPress={() => {
                      setQuery(item);
                      void executeSearch(item, filter);
                    }}
                    className="flex-1 flex-row items-center gap-3 py-1"
                  >
                    <Clock size={15} color={mutedColor} />
                    <Text className="text-sm font-medium text-foreground">{item}</Text>
                  </Pressable>
                  <Pressable onPress={() => removeSearchQuery(item)} hitSlop={8} className="p-1">
                    <X size={14} color={mutedColor} />
                  </Pressable>
                </View>
              ))}
            </View>
          ) : (
            <View className="items-center py-16">
              <SearchIcon size={32} color={mutedColor} />
              <Text className="mt-3 text-base font-bold text-foreground">
                Find your next moment
              </Text>
              <Text className="mt-1 text-center text-xs text-muted">
                Search millions of YouTube Music songs, albums, and artists.
              </Text>
            </View>
          )}
        </ScrollView>
      )}

      <TrackActionSheet track={sheetTrack} onClose={() => setSheetTrack(null)} />
    </SafeArea>
  );
}
