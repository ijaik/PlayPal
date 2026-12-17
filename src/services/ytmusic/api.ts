import type {
  AlbumDetails,
  ArtistDetails,
  ExploreData,
  HomeSection,
  PlaylistDetails,
  SearchFilter,
  SearchResults,
  Track,
} from '@/types/music';
import { getInnertube } from './client';
import {
  mapAlbumDetails,
  mapArtistDetails,
  mapExplore,
  mapHomeSections,
  mapPlaylistDetails,
  mapSearch,
  mapToTrack,
} from './mappers';
const SEARCH_TYPE_MAP: Record<SearchFilter, 'all' | 'song' | 'video' | 'album' | 'artist' | 'playlist'> = {
  all: 'all',
  songs: 'song',
  videos: 'video',
  albums: 'album',
  artists: 'artist',
  playlists: 'playlist',
};
const BASE_HOME_FEED_TTL_MS = 5 * 60 * 1000;
type YTMusicHomeFeed = Awaited<
  ReturnType<Awaited<ReturnType<typeof getInnertube>>['music']['getHomeFeed']>
>;
let cachedBaseHomeFeed: YTMusicHomeFeed | null = null;
let cachedBaseHomeFeedAt = 0;
export function stripPlaylistPrefix(playlistId: string): string {
  const trimmed = playlistId.trim();
  return trimmed.startsWith('VL') ? trimmed.slice(2) : trimmed;
}
function nodeTitle(node: unknown): string {
  if (!node || typeof node !== 'object') return '';
  const record = node as Record<string, unknown>;
  const title = record.title;
  if (typeof title === 'string' && title.trim()) return title.trim();
  if (title && typeof (title as { toString?: unknown }).toString === 'function') {
    const text = String(title).trim();
    if (text) return text;
  }
  const header = record.header;
  if (header) return nodeTitle(header);
  return '';
}
function unwrapParsedNode(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== 'object') return null;
  const wrapper = value as {
    is_node?: boolean;
    is_array?: boolean;
    item?: () => unknown;
    array?: () => unknown[];
  };
  if (
    typeof wrapper.is_node === 'boolean' &&
    typeof wrapper.item === 'function' &&
    typeof wrapper.array === 'function'
  ) {
    try {
      if (wrapper.is_node) {
        const item = wrapper.item();
        return item && typeof item === 'object'
          ? (item as Record<string, unknown>)
          : null;
      }
      if (wrapper.is_array) {
        const item = wrapper.array()[0];
        return item && typeof item === 'object'
          ? (item as Record<string, unknown>)
          : null;
      }
      return null;
    } catch {
      return null;
    }
  }
  return value as Record<string, unknown>;
}
function unwrapParsedArray(value: unknown): unknown[] | null {
  if (!value || typeof value !== "object") return null;
  if (Array.isArray(value)) return value;
  const wrapper = value as {
    is_array?: boolean;
    array?: () => unknown[];
  };
  if (typeof wrapper.is_array === "boolean" && typeof wrapper.array === "function") {
    try {
      return wrapper.is_array ? wrapper.array() : null;
    } catch {
      return null;
    }
  }
  return null;
}
export async function fetchHomeFeed(
  filter?: string | null,
  forceRefresh = false
): Promise<{
  sections: HomeSection[];
  filters: string[];
}> {
  const yt = await getInnertube();
  const now = Date.now();
  const baseFeed =
    !cachedBaseHomeFeed ||
    forceRefresh ||
    now - cachedBaseHomeFeedAt > BASE_HOME_FEED_TTL_MS
      ? await yt.music.getHomeFeed()
      : cachedBaseHomeFeed;
  if (baseFeed !== cachedBaseHomeFeed) {
    cachedBaseHomeFeed = baseFeed;
    cachedBaseHomeFeedAt = now;
  }
  const activeFeed =
    filter && baseFeed.filters.includes(filter) ? await baseFeed.applyFilter(filter) : baseFeed;
  return {
    sections: mapHomeSections(activeFeed.sections as unknown[]),
    filters: baseFeed.filters ?? [],
  };
}
export async function fetchExplore(): Promise<ExploreData> {
  const yt = await getInnertube();
  const explore = await yt.music.getExplore();
  return mapExplore(explore as unknown as Parameters<typeof mapExplore>[0]);
}
export async function fetchMoodPlaylistOrBrowse(browseId: string, params?: string): Promise<{
  title: string;
  sections: HomeSection[];
}> {
  const yt = await getInnertube();
  const response = await yt.actions.execute('/browse', {
    browseId,
    params,
    client: 'YTMUSIC',
  });
  await import('@/lib/polyfills');
  const { Parser } = await import('youtubei.js/react-native');
  const parsed = Parser.parseResponse(
    response.data as Parameters<typeof Parser.parseResponse>[0],
  ) as unknown as {
    header?: unknown;
    contents?: unknown;
  };
  const header = unwrapParsedNode(parsed.header);
  const title = nodeTitle(header) || 'Browse';
  let rawSections: unknown[] = unwrapParsedArray(parsed.contents) ?? [];
  if (rawSections.length === 0) {
    const root = unwrapParsedNode(parsed.contents);
    const tabs = Array.isArray(root?.tabs) ? (root.tabs as unknown[]) : [];
    const tab =
      tabs.length > 0 ? unwrapParsedNode(tabs[0]) : null;
    const tabContent = tab ? unwrapParsedNode(tab.content) : null;
    const listNode = tabContent ?? root;
    rawSections =
      unwrapParsedArray(listNode?.contents) ??
      unwrapParsedArray(listNode?.items) ??
      (Array.isArray(listNode?.contents)
        ? (listNode.contents as unknown[])
        : []);
  }
  const sections: HomeSection[] = [];
  for (let i = 0; i < rawSections.length; i++) {
    const section = rawSections[i] as Record<string, unknown> | null;
    if (!section) continue;
    const contents = Array.isArray(section.contents)
      ? section.contents
      : Array.isArray(section.items)
        ? section.items
        : [];
    if (contents.length === 0) continue;
    const sectionTitle = nodeTitle(section) || title || 'Playlists';
    const mapped = mapHomeSections([
      {
        header: { title: sectionTitle },
        contents,
      },
    ]);
    for (const mappedSection of mapped) {
      sections.push({
        ...mappedSection,
        id: `mood-${i}-${mappedSection.title}`,
      });
    }
  }
  return { title, sections };
}
export async function fetchSearchSuggestions(query: string): Promise<string[]> {
  const trimmed = query.trim();
  if (!trimmed) return [];
  const yt = await getInnertube();
  const sections = await yt.music.getSearchSuggestions(trimmed);
  const suggestions: string[] = [];
  const seen = new Set<string>();
  for (const section of sections) {
    for (const item of section.contents ?? []) {
      const maybeSugg = item as { suggestion?: { toString(): string }; title?: { toString(): string } };
      const text = (maybeSugg.suggestion?.toString() ?? maybeSugg.title?.toString() ?? '').trim();
      if (text && !seen.has(text.toLowerCase())) {
        seen.add(text.toLowerCase());
        suggestions.push(text);
      }
    }
  }
  return suggestions.slice(0, 10);
}
export async function searchMusic(
  query: string,
  filter: SearchFilter = 'all'
): Promise<SearchResults> {
  const yt = await getInnertube();
  const res = await yt.music.search(query.trim(), {
    type: SEARCH_TYPE_MAP[filter],
  });
  return mapSearch(res as unknown as Parameters<typeof mapSearch>[0]);
}
export async function fetchAlbum(browseId: string): Promise<AlbumDetails> {
  const yt = await getInnertube();
  const album = await yt.music.getAlbum(browseId);
  return mapAlbumDetails(browseId, album as unknown as Parameters<typeof mapAlbumDetails>[1]);
}
export async function fetchPlaylist(playlistId: string): Promise<PlaylistDetails> {
  const yt = await getInnertube();
  const cleanId = stripPlaylistPrefix(playlistId);
  const playlist = await yt.music.getPlaylist(cleanId);
  return mapPlaylistDetails(
    cleanId,
    playlist as unknown as Parameters<typeof mapPlaylistDetails>[1]
  );
}
export async function fetchArtist(artistId: string): Promise<ArtistDetails> {
  const yt = await getInnertube();
  const artist = await yt.music.getArtist(artistId);
  return mapArtistDetails(artistId, artist as unknown as Parameters<typeof mapArtistDetails>[1]);
}
export async function fetchUpNextRadio(videoId: string): Promise<Track[]> {
  const yt = await getInnertube();
  const panel = await yt.music.getUpNext(videoId, true);
  const tracks: Track[] = [];
  const seen = new Set<string>();
  for (const item of panel.contents ?? []) {
    const mapped = mapToTrack(item);
    if (mapped && !seen.has(mapped.videoId)) {
      seen.add(mapped.videoId);
      tracks.push(mapped);
    }
  }
  return tracks;
}
export async function fetchYtmLyrics(
  videoId: string,
  signal?: AbortSignal,
): Promise<string | null> {
  if (signal?.aborted) {
    const err = new Error('Aborted');
    err.name = 'AbortError';
    throw err;
  }
  try {
    const yt = await getInnertube();
    const shelf = await yt.music.getLyrics(videoId);
    if (signal?.aborted) {
      const err = new Error('Aborted');
      err.name = 'AbortError';
      throw err;
    }
    const text = shelf?.description?.toString()?.trim();
    return text || null;
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      throw err;
    }
    return null;
  }
}
