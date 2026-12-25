export type ArtistRef = {
  id?: string;
  name: string;
};
export type Track = {
  videoId: string;
  title: string;
  artists: ArtistRef[];
  artistNames: string;
  album?: { id?: string; name: string };
  durationSec: number;
  durationText: string;
  artworkUrl: string;
  artworkThumbUrl?: string;
};
export type MediaCardItem = {
  id: string;
  kind: "song" | "video" | "album" | "playlist" | "artist";
  title: string;
  subtitle: string;
  artworkUrl: string;
  videoId?: string;
  browseId?: string;
  playlistId?: string;
  track?: Track;
};
export type HomeSection = {
  id: string;
  title: string;
  strapline?: string;
  layout: "carousel" | "tracks";
  items: MediaCardItem[];
};
export type MoodGenreItem = {
  title: string;
  browseId?: string;
  params?: string;
};
export type ExploreData = {
  sections: HomeSection[];
  moods: MoodGenreItem[];
  topButtons: MoodGenreItem[];
};
export type SearchFilter =
  | "all"
  | "songs"
  | "videos"
  | "albums"
  | "artists"
  | "playlists";
export type SearchResults = {
  tracks: Track[];
  albums: MediaCardItem[];
  artists: MediaCardItem[];
  playlists: MediaCardItem[];
};
export type AlbumDetails = {
  browseId: string;
  title: string;
  subtitle: string;
  artworkUrl: string;
  tracks: Track[];
};
export type PlaylistDetails = {
  playlistId: string;
  title: string;
  subtitle: string;
  artworkUrl: string;
  tracks: Track[];
};
export type ArtistDetails = {
  artistId: string;
  name: string;
  subscribers?: string;
  artworkUrl: string;
  topTracks: Track[];
  sections: HomeSection[];
};
export type ResolvedStream = {
  videoId: string;
  url: string;
  mimeType: string;
  clientUsed: string;
  expiresAt: number;
  isOffline: boolean;
  contentLength?: number;
};
export type LyricLine = {
  timeMs: number;
  text: string;
};
export type LyricsResult = {
  videoId: string;
  source: "lrclib" | "ytmusic" | "none";
  synced: boolean;
  lines: LyricLine[];
  plainText: string;
};
export type LocalPlaylist = {
  id: number;
  name: string;
  artworkUrl: string | null;
  trackCount: number;
};
export type SavedCollection = {
  id: string;
  kind: "album" | "playlist";
  title: string;
  subtitle: string;
  artworkUrl: string;
  savedAt: number;
};
export type FollowedArtist = {
  artistId: string;
  name: string;
  subtitle: string;
  artworkUrl: string;
  followedAt: number;
};
export type TrackSortMode = "recent" | "title" | "artist";
export type DownloadRecord = {
  videoId: string;
  localUri: string;
  sizeBytes: number;
  downloadedAt: number;
};
export type StreamQualityPreference = "high" | "medium" | "saver";
export type ThemePreference = "dark" | "light" | "system";
export type RepeatMode = "off" | "all" | "one";
