export type ArtistRef = {
  id?: string;
  name: string;
};
export type AlbumRef = {
  id?: string;
  name: string;
};
export type Track = {
  videoId: string;
  title: string;
  artists: ArtistRef[];
  artistNames: string;
  album?: AlbumRef;
  durationSec: number;
  durationText: string;
  artworkUrl: string;
  artworkThumbUrl?: string;
  isExplicit?: boolean;
  localFileUri?: string;
  isLiked?: boolean;
};
export type MediaCardItem = {
  id: string;
  kind: 'song' | 'video' | 'album' | 'playlist' | 'artist';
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
  layout: 'carousel' | 'tracks';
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
};
export type SearchFilter = 'all' | 'songs' | 'videos' | 'albums' | 'artists' | 'playlists';
export type SearchResults = {
  tracks: Track[];
  albums: MediaCardItem[];
  artists: MediaCardItem[];
  playlists: MediaCardItem[];
  didYouMean?: string;
};
export type AlbumDetails = {
  browseId: string;
  title: string;
  subtitle: string;
  year?: string;
  description?: string;
  artworkUrl: string;
  artist?: ArtistRef;
  tracks: Track[];
};
export type PlaylistDetails = {
  playlistId: string;
  title: string;
  subtitle: string;
  description?: string;
  artworkUrl: string;
  tracks: Track[];
};
export type ArtistDetails = {
  artistId: string;
  name: string;
  subscribers?: string;
  description?: string;
  artworkUrl: string;
  topTracks: Track[];
  sections: HomeSection[];
};
export type ResolvedStream = {
  videoId: string;
  url: string;
  mimeType: string;
  bitrate: number;
  clientUsed: string;
  expiresAt: number;
  isOffline: boolean;
  contentLength?: number;
  headers?: Record<string, string>;
};
export type LyricLine = {
  timeMs: number;
  text: string;
};
export type LyricsResult = {
  videoId: string;
  source: 'lrclib' | 'ytmusic' | 'none';
  synced: boolean;
  lines: LyricLine[];
  plainText: string;
};
export type LocalPlaylist = {
  id: number;
  name: string;
  description: string | null;
  artworkUrl: string | null;
  trackCount: number;
  createdAt: number;
};
export type DownloadRecord = {
  videoId: string;
  localUri: string;
  mimeType: string;
  sizeBytes: number;
  status: 'queued' | 'downloading' | 'completed' | 'failed';
  progress: number;
  downloadedAt: number;
};
export type StreamQualityPreference = 'high' | 'medium' | 'saver';
export type ThemePreference = 'dark' | 'amoled' | 'light' | 'system';
export type RepeatMode = 'off' | 'all' | 'one';
