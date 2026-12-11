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
  pickBestThumbnail,
} from './mappers';
const SEARCH_TYPE_MAP: Record<SearchFilter, 'all' | 'song' | 'video' | 'album' | 'artist' | 'playlist'> = {
  all: 'all',
  songs: 'song',
  videos: 'video',
  albums: 'album',
  artists: 'artist',
  playlists: 'playlist',
};
type YTMusicHomeFeed = Awaited<
  ReturnType<Awaited<ReturnType<typeof getInnertube>>['music']['getHomeFeed']>
>;
let cachedBaseHomeFeed: YTMusicHomeFeed | null = null;
export async function fetchHomeFeed(
  filter?: string | null,
  forceRefresh = false
): Promise<{
  sections: HomeSection[];
  filters: string[];
}> {
  const yt = await getInnertube();
  const baseFeed =
    !cachedBaseHomeFeed || forceRefresh ? await yt.music.getHomeFeed() : cachedBaseHomeFeed;
  cachedBaseHomeFeed = baseFeed;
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
  const data = response.data as {
    header?: { musicHeaderRenderer?: { title?: { runs?: { text?: string }[] } } };
    contents?: {
      singleColumnBrowseResultsRenderer?: {
        tabs?: {
          tabRenderer?: {
            content?: {
              sectionListRenderer?: {
                contents?: unknown[];
              };
            };
          };
        }[];
      };
    };
  };
  const title =
    data.header?.musicHeaderRenderer?.title?.runs?.map((r) => r.text).join('') || 'Browse';
  const rawSections =
    data.contents?.singleColumnBrowseResultsRenderer?.tabs?.[0]?.tabRenderer?.content
      ?.sectionListRenderer?.contents ?? [];
  const sections: HomeSection[] = [];
  for (let i = 0; i < rawSections.length; i++) {
    const shelf = (rawSections[i] as Record<string, unknown>)?.musicCarouselShelfRenderer as
      | {
          header?: {
            musicCarouselShelfBasicHeaderRenderer?: {
              title?: { runs?: { text?: string }[] };
            };
          };
          contents?: {
            musicTwoRowItemRenderer?: {
              title?: { runs?: { text?: string }[] };
              subtitle?: { runs?: { text?: string }[] };
              navigationEndpoint?: { browseEndpoint?: { browseId?: string } };
              thumbnailRenderer?: {
                musicThumbnailRenderer?: { thumbnail?: { thumbnails?: { url?: string }[] } };
              };
            };
          }[];
        }
      | undefined;
    if (!shelf?.contents?.length) continue;
    const shelfTitle =
      shelf.header?.musicCarouselShelfBasicHeaderRenderer?.title?.runs
        ?.map((r) => r.text)
        .join('') || 'Playlists';
    const items = shelf.contents
      .map((entry) => {
        const twoRow = entry.musicTwoRowItemRenderer;
        if (!twoRow) return null;
        const itemTitle = twoRow.title?.runs?.map((r) => r.text).join('').trim();
        const bid = twoRow.navigationEndpoint?.browseEndpoint?.browseId;
        if (!itemTitle || !bid) return null;
        const thumbs = twoRow.thumbnailRenderer?.musicThumbnailRenderer?.thumbnail?.thumbnails;
        return {
          id: bid,
          kind: 'playlist' as const,
          title: itemTitle,
          subtitle: twoRow.subtitle?.runs?.map((r) => r.text).join('') ?? '',
          artworkUrl: pickBestThumbnail(thumbs, 544),
          browseId: bid,
          playlistId: bid.startsWith('VL') ? bid.slice(2) : bid,
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);
    if (items.length > 0) {
      sections.push({
        id: `mood-${i}-${shelfTitle}`,
        title: shelfTitle,
        layout: 'carousel',
        items,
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
  const cleanId = playlistId.startsWith('VL') ? playlistId.slice(2) : playlistId;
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
export async function fetchYtmLyrics(videoId: string): Promise<string | null> {
  try {
    const yt = await getInnertube();
    const shelf = await yt.music.getLyrics(videoId);
    const text = shelf?.description?.toString()?.trim();
    return text || null;
  } catch {
    return null;
  }
}
