import { warnDev } from "@/lib/dev-warn";
import { createAbortError } from "@/lib/http";
import { getErrorCode, isNetworkError } from "@/lib/network";
import type {
  AlbumDetails,
  ArtistDetails,
  ExploreData,
  HomeSection,
  PlaylistDetails,
  SearchFilter,
  SearchResults,
  Track,
} from "@/types/music";
import { getInnertube, getParser } from "./client";
import {
  isNavButtonSection,
  mapAlbumDetails,
  mapArtistDetails,
  mapExplore,
  mapHomeSections,
  mapPlaylistDetails,
  mapSearch,
  mapToTrack,
  stripPlaylistPrefix,
} from "./mappers";
export const CHARTS_BROWSE_ID = "FEmusic_charts";
export const NEW_RELEASES_BROWSE_ID = "FEmusic_new_releases";
const SEARCH_TYPE_MAP: Record<
  SearchFilter,
  "all" | "song" | "video" | "album" | "artist" | "playlist"
> = {
  all: "all",
  songs: "song",
  videos: "video",
  albums: "album",
  artists: "artist",
  playlists: "playlist",
};
const BASE_HOME_FEED_TTL_MS = 5 * 60 * 1000;
type YTMusicHomeFeed = Awaited<
  ReturnType<Awaited<ReturnType<typeof getInnertube>>["music"]["getHomeFeed"]>
>;
let cachedBaseHomeFeed: YTMusicHomeFeed | null = null;
let cachedBaseHomeFeedAt = 0;
function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
function nodeTitle(node: unknown): string {
  if (!node || typeof node !== "object") return "";
  const record = node as Record<string, unknown>;
  const title = record.title;
  if (typeof title === "string" && title.trim()) return title.trim();
  if (
    title &&
    typeof (title as { toString?: unknown }).toString === "function" &&
    (title as { toString: unknown }).toString !== Object.prototype.toString
  ) {
    const text = String(title).trim();
    if (text) return text;
  }
  const header = record.header;
  if (header) return nodeTitle(header);
  return "";
}
function unwrapParsedNode(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== "object") return null;
  const wrapper = value as {
    is_node?: boolean;
    is_array?: boolean;
    item?: () => unknown;
    array?: () => unknown[];
  };
  if (
    typeof wrapper.is_node === "boolean" &&
    typeof wrapper.item === "function" &&
    typeof wrapper.array === "function"
  ) {
    try {
      if (wrapper.is_node) {
        const item = wrapper.item();
        return item && typeof item === "object"
          ? (item as Record<string, unknown>)
          : null;
      }
      if (wrapper.is_array) {
        const item = wrapper.array()[0];
        return item && typeof item === "object"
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
  if (
    typeof wrapper.is_array === "boolean" &&
    typeof wrapper.array === "function"
  ) {
    try {
      return wrapper.is_array ? wrapper.array() : null;
    } catch {
      return null;
    }
  }
  return null;
}
let inflightBaseHomeFeed: Promise<YTMusicHomeFeed> | null = null;
async function loadHomeFeed(
  filter: string | null | undefined,
  forceRefresh: boolean,
): Promise<{
  sections: HomeSection[];
  filters: string[];
}> {
  const yt = await getInnertube();
  const now = Date.now();
  const needsFresh =
    !cachedBaseHomeFeed ||
    forceRefresh ||
    now - cachedBaseHomeFeedAt > BASE_HOME_FEED_TTL_MS;
  let baseFeed = cachedBaseHomeFeed;
  if (needsFresh || !baseFeed) {
    if (!inflightBaseHomeFeed || forceRefresh) {
      const pending = yt.music
        .getHomeFeed()
        .then((feed) => {
          if (inflightBaseHomeFeed === pending) {
            cachedBaseHomeFeed = feed;
            cachedBaseHomeFeedAt = Date.now();
          }
          return feed;
        })
        .finally(() => {
          if (inflightBaseHomeFeed === pending) inflightBaseHomeFeed = null;
        });
      inflightBaseHomeFeed = pending;
    }
    baseFeed = await inflightBaseHomeFeed;
  }
  let filters = baseFeed.filters ?? [];
  let activeFeed = baseFeed;
  if (filter && filters.includes(filter)) {
    try {
      activeFeed = await baseFeed.applyFilter(filter);
    } catch (err) {
      if (isNetworkError(err) || getErrorCode(err) === "ERR_RECAPTCHA_429")
        throw err;
      cachedBaseHomeFeed = null;
      cachedBaseHomeFeedAt = 0;
      baseFeed = await yt.music.getHomeFeed();
      cachedBaseHomeFeed = baseFeed;
      cachedBaseHomeFeedAt = Date.now();
      filters = baseFeed.filters ?? [];
      activeFeed = filters.includes(filter)
        ? await baseFeed.applyFilter(filter)
        : baseFeed;
    }
  }
  return {
    sections: mapHomeSections(activeFeed.sections as unknown[]),
    filters,
  };
}
export function fetchHomeFeed(filter?: string | null) {
  return loadHomeFeed(filter, false);
}
export function refreshHomeFeed(filter?: string | null) {
  return loadHomeFeed(filter, true);
}
export async function fetchExplore(): Promise<ExploreData> {
  const yt = await getInnertube();
  const explore = await yt.music.getExplore();
  return mapExplore(explore as unknown as Parameters<typeof mapExplore>[0]);
}
function unwrapBrowseListNode(parsed: {
  contents?: unknown;
}): Record<string, unknown> | null {
  const root = unwrapParsedNode(parsed.contents);
  const tabs = Array.isArray(root?.tabs) ? (root.tabs as unknown[]) : [];
  const tab = tabs.length > 0 ? unwrapParsedNode(tabs[0]) : null;
  const tabContent = tab ? unwrapParsedNode(tab.content) : null;
  return tabContent ?? root;
}
function extractRawBrowseSections(parsed: { contents?: unknown }): unknown[] {
  const direct = unwrapParsedArray(parsed.contents);
  if (direct && direct.length > 0) return direct;
  const listNode = unwrapBrowseListNode(parsed);
  return (
    unwrapParsedArray(listNode?.contents) ??
    unwrapParsedArray(listNode?.items) ??
    (Array.isArray(listNode?.contents) ? (listNode.contents as unknown[]) : [])
  );
}
function extractSelectedChartRegion(parsed: { contents?: unknown }): string {
  const listNode = unwrapBrowseListNode(parsed);
  const headerNode = unwrapParsedNode(listNode?.header);
  const subheaders = [
    ...(unwrapParsedArray(headerNode?.sub_menu_items) ?? []),
    ...(unwrapParsedArray(headerNode?.items) ?? []),
    ...(unwrapParsedArray(listNode?.subheaders) ?? []),
  ];
  const walk = (node: unknown, depth = 0): string => {
    if (!node || typeof node !== "object" || depth > 5) return "";
    if (Array.isArray(node)) {
      for (const item of node) {
        const found = walk(item, depth + 1);
        if (found) return found;
      }
      return "";
    }
    const rec = node as Record<string, unknown>;
    if (rec.selected === true) {
      const text = nodeTitle(rec);
      if (text) return text;
    }
    for (const key of [
      "sub_menu_items",
      "items",
      "buttons",
      "dropdown_items",
      "menu",
      "content",
    ]) {
      if (rec[key]) {
        const found = walk(rec[key], depth + 1);
        if (found) return found;
      }
    }
    return "";
  };
  return walk(subheaders) || walk(headerNode);
}
async function parseBrowseResponse({
  data,
  idPrefix,
  fallbackTitle,
  straplineOverride,
}: {
  data: unknown;
  idPrefix: string;
  fallbackTitle: string;
  straplineOverride?: string;
}): Promise<{
  title: string;
  sections: HomeSection[];
  selectedRegion: string;
}> {
  const Parser = await getParser();
  const parsed = Parser.parseResponse(
    data as Parameters<typeof Parser.parseResponse>[0],
  ) as unknown as {
    header?: unknown;
    contents?: unknown;
  };
  const header = unwrapParsedNode(parsed.header);
  const title = nodeTitle(header) || fallbackTitle;
  const selectedRegion = extractSelectedChartRegion(parsed);
  const rawSections = extractRawBrowseSections(parsed);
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
    if (isNavButtonSection(contents)) continue;
    const sectionTitle = nodeTitle(section) || title || "Playlists";
    const mapped = mapHomeSections([
      {
        header: {
          title: sectionTitle,
          strapline: straplineOverride
            ? { toString: () => straplineOverride }
            : (
                section.header as
                  | { strapline?: { toString(): string } }
                  | undefined
              )?.strapline,
        },
        contents,
      },
    ]);
    for (const mappedSection of mapped) {
      sections.push({
        ...mappedSection,
        id: `${idPrefix}-${i}-${mappedSection.title}`,
      });
    }
  }
  return { title, sections, selectedRegion };
}
async function resolveMoodCategoryTarget(
  yt: Awaited<ReturnType<typeof getInnertube>>,
  labelPattern: RegExp,
): Promise<{ browseId: string; params?: string } | null> {
  const response = await yt.actions.execute("/browse", {
    browseId: "FEmusic_moods_and_genres",
    client: "YTMUSIC",
  });
  const Parser = await getParser();
  const parsed = Parser.parseResponse(
    response.data as Parameters<typeof Parser.parseResponse>[0],
  ) as unknown as { contents?: unknown };
  const rawSections = extractRawBrowseSections(parsed);
  for (const rawSection of rawSections) {
    const sec = rawSection as {
      contents?: unknown[];
      items?: unknown[];
    } | null;
    const items = Array.isArray(sec?.contents)
      ? sec.contents
      : Array.isArray(sec?.items)
        ? sec.items
        : [];
    for (const item of items) {
      const btn = item as {
        button_text?: string;
        endpoint?: { payload?: { browseId?: string; params?: string } };
      };
      if (
        btn?.button_text &&
        labelPattern.test(btn.button_text.trim()) &&
        btn.endpoint?.payload?.browseId
      ) {
        return {
          browseId: btn.endpoint.payload.browseId,
          params: btn.endpoint.payload.params,
        };
      }
    }
  }
  return null;
}
function sectionSignature(sections: HomeSection[]): string {
  return sections
    .slice(0, 2)
    .map(
      (s) =>
        `${s.title}:${s.items
          .slice(0, 3)
          .map((it) => it.id)
          .join(",")}`,
    )
    .join("|");
}
async function fetchChartsBrowse(
  yt: Awaited<ReturnType<typeof getInnertube>>,
): Promise<{ title: string; sections: HomeSection[] }> {
  const [globalRes, localRes] = await Promise.allSettled([
    yt.actions.execute("/browse", {
      browseId: CHARTS_BROWSE_ID,
      formData: { selectedValues: ["ZZ"] },
      client: "YTMUSIC",
    }),
    yt.actions.execute("/browse", {
      browseId: CHARTS_BROWSE_ID,
      client: "YTMUSIC",
    }),
  ]);
  const globalParsed =
    globalRes.status === "fulfilled"
      ? await parseBrowseResponse({
          data: globalRes.value.data,
          idPrefix: "charts-global",
          fallbackTitle: "Charts",
          straplineOverride: "Global Charts",
        })
      : null;
  const localRawParsed =
    localRes.status === "fulfilled"
      ? await parseBrowseResponse({
          data: localRes.value.data,
          idPrefix: "charts-local",
          fallbackTitle: "Charts",
        })
      : null;
  const localLabel =
    localRawParsed?.selectedRegion &&
    !/^global$/i.test(localRawParsed.selectedRegion)
      ? `${localRawParsed.selectedRegion} Charts`
      : "Local Charts";
  const localSections = (localRawParsed?.sections ?? []).map((sec) => ({
    ...sec,
    strapline: localLabel,
  }));
  const globalSections = globalParsed?.sections ?? [];
  const isDuplicateLocal =
    Boolean(
      localRawParsed?.selectedRegion &&
      /^global$/i.test(localRawParsed.selectedRegion),
    ) ||
    (globalSections.length > 0 &&
      localSections.length > 0 &&
      sectionSignature(globalSections) === sectionSignature(localSections));
  const sections = isDuplicateLocal
    ? globalSections
    : [...globalSections, ...localSections];
  if (
    sections.length === 0 &&
    globalRes.status === "rejected" &&
    localRes.status === "rejected"
  ) {
    throw globalRes.reason;
  }
  return { title: "Charts", sections };
}
export async function fetchMoodPlaylistOrBrowse(
  browseId: string,
  params?: string,
  title?: string,
): Promise<{
  title: string;
  sections: HomeSection[];
}> {
  const yt = await getInnertube();
  if (browseId === CHARTS_BROWSE_ID) return fetchChartsBrowse(yt);
  let targetBrowseId = browseId;
  let targetParams = params;
  const trimmedTitle = title?.trim();
  if (
    browseId === "FEmusic_moods_and_genres_category" &&
    !params &&
    trimmedTitle
  ) {
    const resolved = await resolveMoodCategoryTarget(
      yt,
      new RegExp(`^${escapeRegExp(trimmedTitle)}$`, "i"),
    );
    if (resolved) {
      targetBrowseId = resolved.browseId;
      targetParams = resolved.params;
    }
  }
  const response = await yt.actions.execute("/browse", {
    browseId: targetBrowseId,
    params: targetParams,
    client: "YTMUSIC",
  });
  const parsed = await parseBrowseResponse({
    data: response.data,
    idPrefix: "browse",
    fallbackTitle: "Browse",
  });
  return { title: parsed.title, sections: parsed.sections };
}
export async function fetchSearchSuggestions(
  query: string,
  signal?: AbortSignal,
): Promise<string[]> {
  const trimmed = query.trim();
  if (!trimmed || signal?.aborted) return [];
  const yt = await getInnertube();
  if (signal?.aborted) throw createAbortError();
  const sections = await yt.music.getSearchSuggestions(trimmed);
  if (signal?.aborted) throw createAbortError();
  const suggestions: string[] = [];
  const seen = new Set<string>();
  for (const section of sections) {
    for (const item of section.contents ?? []) {
      const maybeSugg = item as {
        suggestion?: { toString(): string };
        title?: { toString(): string };
      };
      const text = (
        maybeSugg.suggestion?.toString() ??
        maybeSugg.title?.toString() ??
        ""
      ).trim();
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
  filter: SearchFilter = "all",
  signal?: AbortSignal,
): Promise<SearchResults> {
  if (signal?.aborted) throw createAbortError();
  const yt = await getInnertube();
  if (signal?.aborted) throw createAbortError();
  const res = await yt.music.search(query.trim(), {
    type: SEARCH_TYPE_MAP[filter],
  });
  if (signal?.aborted) throw createAbortError();
  return mapSearch(res as unknown as Parameters<typeof mapSearch>[0]);
}
export async function fetchAlbum(browseId: string): Promise<AlbumDetails> {
  const yt = await getInnertube();
  const album = await yt.music.getAlbum(browseId);
  return mapAlbumDetails(
    browseId,
    album as unknown as Parameters<typeof mapAlbumDetails>[1],
  );
}
export async function fetchPlaylist(
  playlistId: string,
): Promise<PlaylistDetails> {
  const yt = await getInnertube();
  const cleanId = stripPlaylistPrefix(playlistId);
  const playlist = await yt.music.getPlaylist(cleanId);
  return mapPlaylistDetails(
    cleanId,
    playlist as unknown as Parameters<typeof mapPlaylistDetails>[1],
  );
}
export async function fetchArtist(artistId: string): Promise<ArtistDetails> {
  const yt = await getInnertube();
  const artist = await yt.music.getArtist(artistId);
  return mapArtistDetails(
    artistId,
    artist as unknown as Parameters<typeof mapArtistDetails>[1],
  );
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
  if (signal?.aborted) throw createAbortError();
  try {
    const yt = await getInnertube();
    if (signal?.aborted) throw createAbortError();
    const shelf = await yt.music.getLyrics(videoId);
    if (signal?.aborted) throw createAbortError();
    const text = shelf?.description?.toString()?.trim();
    return text || null;
  } catch (err) {
    if (signal?.aborted || (err instanceof Error && err.name === "AbortError"))
      throw err;
    warnDev("fetchYtmLyrics", err);
    return null;
  }
}
