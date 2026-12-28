import type {
  AlbumDetails,
  ArtistDetails,
  ArtistRef,
  ExploreData,
  HomeSection,
  MediaCardItem,
  MoodGenreItem,
  PlaylistDetails,
  SearchResults,
  Track,
} from "@/types/music";
interface ThumbnailLike {
  url?: string;
  width?: number;
  height?: number;
}
interface TextLike {
  toString(): string;
}
interface ArtistLike {
  name?: string;
  channel_id?: string;
  endpoint?: EndpointLike;
}
interface AlbumLike {
  id?: string;
  name?: string;
}
interface EndpointLike {
  payload?: {
    videoId?: string;
    browseId?: string;
    playlistId?: string;
    params?: string;
  };
}
interface ListItemLike {
  type?: string;
  id?: string;
  title?: string | TextLike;
  name?: string;
  item_type?: string;
  subtitle?: TextLike;
  duration?: { text?: string; seconds?: number };
  artists?: ArtistLike[];
  authors?: ArtistLike[];
  author?: ArtistLike | string;
  album?: AlbumLike;
  thumbnail?: { contents?: ThumbnailLike[] } | ThumbnailLike[] | null;
  thumbnails?: ThumbnailLike[];
  endpoint?: EndpointLike;
  video_id?: string;
  views?: string;
  year?: string;
  item_count?: string | null;
  subscribers?: string;
}
export function enhanceArtworkUrl(url: string | undefined, size = 544): string {
  if (!url) {
    return "";
  }
  const normalized = url.startsWith("//") ? `https:${url}` : url;
  if (
    normalized.includes("googleusercontent.com") ||
    normalized.includes("ggpht.com")
  ) {
    return normalized
      .replace(/=w\d+-h\d+[^&\s]*/i, `=w${size}-h${size}-l90-rj`)
      .replace(/=s\d+[^&\s]*/i, `=s${size}-c`);
  }
  if (
    normalized.includes("i.ytimg.com") &&
    normalized.includes("/hqdefault.jpg")
  ) {
    return normalized.replace("/hqdefault.jpg", "/sddefault.jpg");
  }
  return normalized;
}
export function buildYouTubeMusicUrl(videoId: string): string {
  return `https://music.youtube.com/watch?v=${encodeURIComponent(videoId)}`;
}
function pickBestRawThumbnailUrl(
  thumbs: ThumbnailLike[] | { contents?: ThumbnailLike[] } | null | undefined,
): string {
  const list = Array.isArray(thumbs) ? thumbs : (thumbs?.contents ?? []);
  if (list.length === 0) {
    return "";
  }
  let best: ThumbnailLike | undefined;
  for (const thumb of list) {
    if (!best || (thumb.width ?? 0) > (best.width ?? 0)) {
      best = thumb;
    }
  }
  return best?.url ?? "";
}
function pickBestThumbnail(
  thumbs: ThumbnailLike[] | { contents?: ThumbnailLike[] } | null | undefined,
  targetSize = 544,
): string {
  return enhanceArtworkUrl(pickBestRawThumbnailUrl(thumbs), targetSize);
}
export function formatDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) {
    return "0:00";
  }
  const total = Math.floor(seconds);
  const hrs = Math.floor(total / 3600);
  const mins = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  }
  return `${mins}:${String(secs).padStart(2, "0")}`;
}
export function parseDurationText(text?: string): number {
  if (!text) return 0;
  const rawParts = text.trim().split(":");
  if (rawParts.some((p) => !/^\d+$/.test(p))) return 0;
  const parts = rawParts.map((n) => Number(n));
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  return 0;
}
function extractArtists(item: ListItemLike): ArtistRef[] {
  const raw =
    item.artists ??
    item.authors ??
    (typeof item.author === "object" ? [item.author] : []);
  const seen = new Set<string>();
  const mapped: ArtistRef[] = [];
  for (const a of raw) {
    const name = a?.name?.trim();
    if (!name) continue;
    const id = a?.channel_id ?? a?.endpoint?.payload?.browseId;
    const key = id ?? name.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    mapped.push({ id, name });
  }
  if (mapped.length > 0) {
    return mapped;
  }
  if (typeof item.author === "string" && item.author.trim()) {
    return [{ name: item.author.trim() }];
  }
  const subtitleText = item.subtitle?.toString()?.trim();
  if (subtitleText) {
    const firstChunk = subtitleText.split("•")[0]?.trim();
    if (
      firstChunk &&
      !/^(song|video|album|playlist|artist|\d+:\d+)/i.test(firstChunk)
    ) {
      return [{ name: firstChunk }];
    }
  }
  return [{ name: "Unknown Artist" }];
}
export function mapToTrack(raw: unknown): Track | null {
  const item = raw as ListItemLike | null | undefined;
  if (!item) return null;
  const videoId = item.video_id ?? item.id ?? item.endpoint?.payload?.videoId;
  const title =
    (typeof item.title === "string" ? item.title : item.title?.toString()) ??
    item.name;
  if (!videoId || !title) {
    return null;
  }
  const artists = extractArtists(item);
  const durationSec =
    item.duration?.seconds ?? parseDurationText(item.duration?.text);
  const durationText = item.duration?.text ?? formatDuration(durationSec);
  const rawThumbs = item.thumbnails ?? item.thumbnail;
  const bestThumbUrl = pickBestRawThumbnailUrl(rawThumbs);
  const artworkUrl = enhanceArtworkUrl(bestThumbUrl, 544);
  const artworkThumbUrl = enhanceArtworkUrl(bestThumbUrl, 180) || artworkUrl;
  return {
    videoId,
    title: title.trim(),
    artists,
    artistNames: artists.map((a) => a.name).join(", "),
    album: item.album?.name
      ? { id: item.album.id, name: item.album.name }
      : undefined,
    durationSec,
    durationText,
    artworkUrl,
    artworkThumbUrl,
  };
}
export function mapToMediaCard(raw: unknown): MediaCardItem | null {
  const item = raw as ListItemLike | null | undefined;
  if (!item) return null;
  const title =
    (typeof item.title === "string"
      ? item.title
      : item.title?.toString()
    )?.trim() ?? item.name?.trim();
  if (!title) return null;
  const itemType = (item.item_type ?? "").toLowerCase();
  const browseId = item.endpoint?.payload?.browseId;
  const playlistId = item.endpoint?.payload?.playlistId;
  const videoId =
    item.video_id ??
    item.endpoint?.payload?.videoId ??
    (itemType === "song" || itemType === "video" ? item.id : undefined);
  let kind: MediaCardItem["kind"] = "song";
  if (itemType === "album") kind = "album";
  else if (itemType === "playlist" || playlistId || browseId?.startsWith("VL"))
    kind = "playlist";
  else if (
    itemType === "artist" ||
    itemType === "library_artist" ||
    browseId?.startsWith("UC")
  )
    kind = "artist";
  else if (itemType === "video") kind = "video";
  else if (!videoId && browseId) kind = "album";
  const track =
    kind === "song" || kind === "video"
      ? (mapToTrack(item) ?? undefined)
      : undefined;
  const rawThumbs = item.thumbnails ?? item.thumbnail;
  const artworkUrl = track?.artworkUrl || pickBestThumbnail(rawThumbs, 544);
  const subtitle =
    item.subtitle?.toString()?.trim() ||
    track?.artistNames ||
    (item.artists
      ?.map((a) => a.name)
      .filter(Boolean)
      .join(", ") ??
      "");
  const id = videoId ?? browseId ?? playlistId ?? item.id ?? title;
  return {
    id,
    kind,
    title,
    subtitle,
    artworkUrl,
    videoId,
    browseId:
      browseId ?? (kind === "album" || kind === "artist" ? item.id : undefined),
    playlistId: playlistId ?? (kind === "playlist" ? item.id : undefined),
    track,
  };
}
export function isNavButtonSection(
  contents: unknown[],
  requireText = false,
): boolean {
  const navButtons = contents.filter(
    (c) =>
      Boolean(c) &&
      typeof c === "object" &&
      (c as { type?: string; button_text?: string }).type ===
        "MusicNavigationButton" &&
      (!requireText || Boolean((c as { button_text?: string }).button_text)),
  );
  return navButtons.length > 0 && navButtons.length >= contents.length / 2;
}
export function stripPlaylistPrefix(playlistId: string): string {
  const trimmed = playlistId.trim();
  return trimmed.startsWith("VL") ? trimmed.slice(2) : trimmed;
}
function resolveSectionLayout(
  title: string,
  items: MediaCardItem[],
): HomeSection["layout"] {
  const trackRatio =
    items.filter((it) => it.kind === "song" || it.kind === "video").length /
    items.length;
  return /quick picks/i.test(title) || trackRatio > 0.75 ? "tracks" : "carousel";
}
function joinHeaderSubtitles(header?: {
  subtitle?: TextLike;
  second_subtitle?: TextLike;
}): string {
  return [header?.subtitle?.toString()?.trim(), header?.second_subtitle?.toString()?.trim()]
    .filter(Boolean)
    .join(" • ");
}
export function mapHomeSections(
  rawSections: unknown[] | undefined,
): HomeSection[] {
  if (!Array.isArray(rawSections)) return [];
  const sections: HomeSection[] = [];
  for (let i = 0; i < rawSections.length; i++) {
    const sec = rawSections[i] as {
      type?: string;
      header?: { title?: TextLike | string; strapline?: TextLike };
      title?: TextLike | string;
      contents?: unknown[];
      items?: unknown[];
    } | null;
    if (!sec) continue;
    const contents = Array.isArray(sec.contents)
      ? sec.contents
      : Array.isArray(sec.items)
        ? sec.items
        : [];
    if (contents.length === 0) {
      continue;
    }
    const rawTitle = sec.header?.title ?? sec.title;
    const title =
      typeof rawTitle === "string"
        ? rawTitle.trim()
        : rawTitle?.toString()?.trim();
    if (!title) continue;
    const items = contents
      .map(mapToMediaCard)
      .filter((x): x is MediaCardItem => x !== null);
    if (items.length === 0) continue;
    sections.push({
      id: `${i}-${title}`,
      title,
      strapline: sec.header?.strapline?.toString()?.trim(),
      layout: resolveSectionLayout(title, items),
      items,
    });
  }
  return sections;
}
export function mapExplore(rawExplore: {
  top_buttons?: { button_text?: string; endpoint?: EndpointLike }[];
  sections?: unknown[];
}): ExploreData {
  const moods: MoodGenreItem[] = [];
  const sections: HomeSection[] = [];
  const topButtons: MoodGenreItem[] = (rawExplore.top_buttons ?? [])
    .filter((btn) => Boolean(btn?.button_text))
    .map((btn) => ({
      title: btn.button_text!.trim(),
      browseId: btn.endpoint?.payload?.browseId,
      params: btn.endpoint?.payload?.params,
    }));
  for (let i = 0; i < (rawExplore.sections ?? []).length; i++) {
    const sec = rawExplore.sections![i] as {
      header?: { title?: TextLike };
      contents?: {
        type?: string;
        button_text?: string;
        endpoint?: EndpointLike;
      }[];
    };
    const title = sec?.header?.title?.toString()?.trim();
    const contents = sec?.contents ?? [];
    if (isNavButtonSection(contents, true)) {
      for (const btn of contents) {
        if (btn.button_text) {
          moods.push({
            title: btn.button_text,
            browseId: btn.endpoint?.payload?.browseId,
            params: btn.endpoint?.payload?.params,
          });
        }
      }
      continue;
    }
    if (title && contents.length > 0) {
      const items = contents
        .map(mapToMediaCard)
        .filter((x): x is MediaCardItem => x !== null);
      if (items.length > 0)
        sections.push({
          id: `explore-${i}-${title}`,
          title,
          layout: resolveSectionLayout(title, items),
          items,
        });
    }
  }
  return { sections, moods, topButtons };
}
export function mapSearch(rawSearch: {
  songs?: { contents?: unknown[] };
  videos?: { contents?: unknown[] };
  albums?: { contents?: unknown[] };
  artists?: { contents?: unknown[] };
  playlists?: { contents?: unknown[] };
  contents?: {
    type?: string;
    title?: TextLike;
    contents?: unknown[];
    on_tap?: EndpointLike;
    subtitle?: TextLike;
    thumbnail?: { contents?: ThumbnailLike[] } | null;
  }[];
}): SearchResults {
  const tracks: Track[] = [];
  const albums: MediaCardItem[] = [];
  const artists: MediaCardItem[] = [];
  const playlists: MediaCardItem[] = [];
  const seenTrackIds = new Set<string>();
  const seenAlbumIds = new Set<string>();
  const seenArtistIds = new Set<string>();
  const seenPlaylistIds = new Set<string>();
  const pushTrack = (t: Track | null) => {
    if (t && !seenTrackIds.has(t.videoId)) {
      seenTrackIds.add(t.videoId);
      tracks.push(t);
    }
  };
  const pushCard = (
    card: MediaCardItem | null,
    list: MediaCardItem[],
    seen: Set<string>,
    prepend = false,
  ) => {
    if (!card) return;
    if (card.track) {
      pushTrack(card.track);
      return;
    }
    if (seen.has(card.id)) return;
    seen.add(card.id);
    if (prepend) list.unshift(card);
    else list.push(card);
  };
  for (const item of rawSearch.songs?.contents ?? []) {
    pushTrack(mapToTrack(item));
  }
  for (const item of rawSearch.videos?.contents ?? []) {
    pushTrack(mapToTrack(item));
  }
  for (const item of rawSearch.albums?.contents ?? []) {
    pushCard(mapToMediaCard(item), albums, seenAlbumIds);
  }
  for (const item of rawSearch.artists?.contents ?? []) {
    pushCard(mapToMediaCard(item), artists, seenArtistIds);
  }
  for (const item of rawSearch.playlists?.contents ?? []) {
    pushCard(mapToMediaCard(item), playlists, seenPlaylistIds);
  }
  for (const shelf of rawSearch.contents ?? []) {
    if (shelf.type === "MusicCardShelf") {
      const topCard = mapToMediaCard({
        title: shelf.title,
        subtitle: shelf.subtitle,
        thumbnail: shelf.thumbnail,
        endpoint: shelf.on_tap,
      });
      if (topCard?.track) pushTrack(topCard.track);
      else if (topCard?.kind === "artist")
        pushCard(topCard, artists, seenArtistIds, true);
      else if (topCard?.kind === "album")
        pushCard(topCard, albums, seenAlbumIds, true);
      else if (topCard?.kind === "playlist")
        pushCard(topCard, playlists, seenPlaylistIds, true);
    }
    for (const item of shelf.contents ?? []) {
      const card = mapToMediaCard(item);
      if (!card) continue;
      if (card.track) pushTrack(card.track);
      else if (card.kind === "album") pushCard(card, albums, seenAlbumIds);
      else if (card.kind === "artist") pushCard(card, artists, seenArtistIds);
      else if (card.kind === "playlist")
        pushCard(card, playlists, seenPlaylistIds);
    }
  }
  return {
    tracks,
    albums,
    artists,
    playlists,
  };
}
export function mapAlbumDetails(
  browseId: string,
  raw: {
    header?: {
      title?: TextLike;
      subtitle?: TextLike;
      second_subtitle?: TextLike;
      thumbnail?: { contents?: ThumbnailLike[] } | null;
      thumbnails?: ThumbnailLike[];
      author?: ArtistLike;
    };
    contents?: unknown[];
  },
): AlbumDetails {
  const artworkUrl = pickBestThumbnail(
    raw.header?.thumbnails ?? raw.header?.thumbnail,
    640,
  );
  const albumTitle = raw.header?.title?.toString()?.trim() || "Album";
  const fallbackArtist = raw.header?.author?.name
    ? { id: raw.header.author.channel_id, name: raw.header.author.name }
    : null;
  const tracks: Track[] = [];
  for (const item of raw.contents ?? []) {
    const t = mapToTrack(item);
    if (!t) continue;
    const useFallback = t.artists[0]?.name === "Unknown Artist" && fallbackArtist;
    tracks.push({
      ...t,
      artworkUrl: t.artworkUrl || artworkUrl,
      artworkThumbUrl: t.artworkThumbUrl || artworkUrl,
      album: t.album ?? { id: browseId, name: albumTitle },
      artists: useFallback ? [fallbackArtist] : t.artists,
      artistNames: useFallback ? fallbackArtist.name : t.artistNames,
    });
  }
  return {
    browseId,
    title: albumTitle,
    subtitle: joinHeaderSubtitles(raw.header),
    artworkUrl,
    tracks,
  };
}
export function mapPlaylistDetails(
  playlistId: string,
  raw: {
    header?: {
      title?: TextLike;
      subtitle?: TextLike;
      second_subtitle?: TextLike;
      thumbnail?: { contents?: ThumbnailLike[] } | null;
      thumbnails?: ThumbnailLike[];
    };
    items?: unknown[];
    contents?: unknown[];
  },
): PlaylistDetails {
  const artworkUrl = pickBestThumbnail(
    raw.header?.thumbnails ?? raw.header?.thumbnail,
    640,
  );
  const rawItems = raw.items ?? raw.contents ?? [];
  const tracks = rawItems.map(mapToTrack).filter((t): t is Track => t !== null);
  return {
    playlistId,
    title: raw.header?.title?.toString()?.trim() || "Playlist",
    subtitle: joinHeaderSubtitles(raw.header),
    artworkUrl: artworkUrl || tracks[0]?.artworkUrl || "",
    tracks,
  };
}
export function mapArtistDetails(
  artistId: string,
  raw: {
    header?: {
      title?: TextLike;
      thumbnail?: { contents?: ThumbnailLike[] } | ThumbnailLike[] | null;
      thumbnails?: ThumbnailLike[];
      foreground_thumbnail?: ThumbnailLike[];
      subscription_button?: { subscriber_count?: TextLike };
    };
    sections?: unknown[];
  },
): ArtistDetails {
  const rawThumb =
    raw.header?.foreground_thumbnail ??
    raw.header?.thumbnails ??
    raw.header?.thumbnail;
  const artworkUrl = pickBestThumbnail(rawThumb, 640);
  const topTracks: Track[] = [];
  const sections: HomeSection[] = [];
  for (let i = 0; i < (raw.sections ?? []).length; i++) {
    const sec = raw.sections![i] as {
      type?: string;
      header?: { title?: TextLike };
      title?: TextLike;
      contents?: unknown[];
    };
    const title =
      sec.header?.title?.toString()?.trim() ??
      sec.title?.toString()?.trim() ??
      "Music";
    const contents = sec.contents ?? [];
    if (sec.type === "MusicShelf" && topTracks.length === 0) {
      for (const item of contents) {
        const track = mapToTrack(item);
        if (track) topTracks.push(track);
      }
      continue;
    }
    const cards = contents
      .map(mapToMediaCard)
      .filter((c): c is MediaCardItem => c !== null);
    if (cards.length > 0) {
      sections.push({
        id: `artist-${i}-${title}`,
        title,
        layout: "carousel",
        items: cards,
      });
    }
  }
  return {
    artistId,
    name: raw.header?.title?.toString()?.trim() || "Artist",
    subscribers: raw.header?.subscription_button?.subscriber_count?.toString(),
    artworkUrl,
    topTracks,
    sections,
  };
}
