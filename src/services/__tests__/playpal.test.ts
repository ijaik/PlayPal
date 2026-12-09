import { describe, expect, test } from 'bun:test';
import { getMomentAccentForSeed } from '@/lib/moment-palette';
import {
  cleanArtistForLyrics,
  cleanTrackTitleForLyrics,
  parseLrc,
} from '@/services/lyrics/lrcParser';
import {
  enhanceArtworkUrl,
  formatDuration,
  mapAlbumDetails,
  mapHomeSections,
  mapSearch,
  mapToMediaCard,
  mapToTrack,
  parseDurationText,
} from '@/services/ytmusic/mappers';
import {
  computeChunkByteRange,
  extractUrlExpiryMs,
  parseContentRangeTotal,
  pickAudioFormat,
  pickCandidateFormats,
} from '@/services/ytmusic/streamUtils';
describe('PlayPal LRC & Lyrics Cleaning', () => {
  test('parses 2-digit and 3-digit millisecond LRC lines in sorted order', () => {
    const lrc = [
      '[ti:Kesariya]',
      '[00:15.20] Second line',
      '[00:08.50] First line',
      '[01:02.345] Third line',
      '[00:20.00][00:45.10] Chorus repeat',
      '[00:30.00]   ',
    ].join('\n');
    const lines = parseLrc(lrc);
    expect(lines).toEqual([
      { timeMs: 8_500, text: 'First line' },
      { timeMs: 15_200, text: 'Second line' },
      { timeMs: 20_000, text: 'Chorus repeat' },
      { timeMs: 45_100, text: 'Chorus repeat' },
      { timeMs: 62_345, text: 'Third line' },
    ]);
  });
  test('strips noisy YouTube tags from track titles and artists', () => {
    expect(cleanTrackTitleForLyrics('Kesariya (From "Brahmastra") (Official Video)')).toBe(
      'Kesariya'
    );
    expect(cleanTrackTitleForLyrics('Tum Hi Ho [Lyrics] (feat. Arijit)')).toBe('Tum Hi Ho');
    expect(cleanArtistForLyrics('Arijit Singh - Topic')).toBe('Arijit Singh');
    expect(cleanArtistForLyrics('Pritam, Arijit Singh')).toBe('Pritam');
  });
});
describe('Stream Resolver Helpers', () => {
  test('extracts expire timestamp in milliseconds from googlevideo URL', () => {
    const url = 'https://rr1---sn.googlevideo.com/videoplayback?expire=1800000000&itag=140';
    expect(extractUrlExpiryMs(url)).toBe(1_800_000_000_000);
  });
  test('picks best audio/mp4 format by quality preference', () => {
    const formats = [
      { has_audio: false, has_video: true, mime_type: 'video/mp4', bitrate: 1_000_000, url: 'v' },
      { has_audio: true, has_video: false, mime_type: 'audio/mp4', bitrate: 48_000, url: 'low' },
      { has_audio: true, has_video: false, mime_type: 'audio/mp4', bitrate: 128_000, url: 'mid' },
      { has_audio: true, has_video: false, mime_type: 'audio/mp4', bitrate: 256_000, url: 'hi' },
      { has_audio: true, has_video: false, mime_type: 'audio/webm', bitrate: 160_000, url: 'opus' },
    ];
    expect(pickAudioFormat(formats, 'high')?.url).toBe('hi');
    expect(pickAudioFormat(formats, 'medium')?.url).toBe('mid');
    expect(pickAudioFormat(formats, 'saver')?.url).toBe('low');
  });
  test('orders candidate formats for chunked and direct modes and computes byte ranges', () => {
    const adaptive = [
      { has_audio: true, has_video: false, mime_type: 'audio/mp4', bitrate: 128_000, url: 'm4a' },
      { has_audio: true, has_video: false, mime_type: 'audio/webm', bitrate: 160_000, url: 'opus' },
    ];
    const progressive = [
      { has_audio: true, has_video: true, mime_type: 'video/mp4', bitrate: 96_000, url: 'itag18' },
    ];
    const chunkedCandidates = pickCandidateFormats(adaptive, progressive, 'high', false);
    expect(chunkedCandidates.map((c) => c.url)).toEqual(['m4a', 'opus', 'itag18']);
    const directCandidates = pickCandidateFormats(adaptive, progressive, 'high', true);
    expect(directCandidates.map((c) => c.url)).toEqual(['itag18', 'm4a', 'opus']);
    expect(parseContentRangeTotal('bytes 0-524287/4343026')).toBe(4_343_026);
    expect(parseContentRangeTotal(null)).toBe(0);
    expect(computeChunkByteRange(0, 524_288, 4_343_026)).toEqual({ start: 0, end: 524_287 });
    expect(computeChunkByteRange(4_194_304, 524_288, 4_343_026)).toEqual({
      start: 4_194_304,
      end: 4_343_025,
    });
  });
});
describe('YouTube Music Mappers & Branding Helpers', () => {
  test('upgrades thumbnail resolution and formats durations', () => {
    expect(
      enhanceArtworkUrl('https://lh3.googleusercontent.com/abc=w120-h120-l90-rj', 544)
    ).toContain('=w544-h544-l90-rj');
    expect(formatDuration(268)).toBe('4:28');
    expect(formatDuration(3661)).toBe('1:01:01');
    expect(parseDurationText('4:28')).toBe(268);
  });
  test('maps MusicResponsiveListItem and MusicTwoRowItem safely', () => {
    const track = mapToTrack({
      id: 'NJAv_7lHUIU',
      title: 'Kesariya',
      item_type: 'song',
      artists: [{ name: 'Arijit Singh', channel_id: 'UC123' }],
      album: { id: 'MPRE1', name: 'Brahmastra' },
      duration: { text: '4:28', seconds: 268 },
      thumbnail: { contents: [{ url: 'https://lh3.googleusercontent.com/x=w120-h120', width: 120 }] },
    });
    expect(track?.videoId).toBe('NJAv_7lHUIU');
    expect(track?.artistNames).toBe('Arijit Singh');
    expect(track?.artworkUrl).toContain('=w544-h544');
    const card = mapToMediaCard({
      id: 'VLRD123',
      item_type: 'playlist',
      title: { toString: () => '90s Bollywood' },
      subtitle: { toString: () => 'Curated mix' },
      thumbnail: [{ url: 'https://lh3.googleusercontent.com/y=w200-h200', width: 200 }],
      endpoint: { payload: { browseId: 'VLRD123' } },
    });
    expect(card?.kind).toBe('playlist');
    expect(card?.playlistId).toBe('VLRD123');
    const sections = mapHomeSections([
      { type: 'MusicTastebuilderShelf' },
      {
        type: 'MusicCarouselShelf',
        header: { title: { toString: () => 'Quick picks' } },
        contents: [
          {
            id: 'abc123',
            item_type: 'song',
            title: 'Song One',
            artists: [{ name: 'Artist A' }],
            duration: { text: '3:15', seconds: 195 },
            thumbnail: [],
          },
        ],
      },
    ]);
    expect(sections).toHaveLength(1);
    expect(sections[0].layout).toBe('tracks');
    const searchRes = mapSearch({
      songs: {
        contents: [
          { id: 'v1', title: 'Track 1', artists: [{ name: 'A1' }] },
          { id: 'v1', title: 'Track 1 Duplicate', artists: [{ name: 'A1' }] },
        ],
      },
    });
    expect(searchRes.tracks).toHaveLength(1);
    const albumRes = mapAlbumDetails('MPRE1', {
      header: {
        title: { toString: () => 'Test Album' },
        author: { name: 'Pritam', channel_id: 'UC99' },
        thumbnails: [{ url: 'https://lh3.googleusercontent.com/z=w120-h120', width: 120 }],
      },
      contents: [{ id: 'v2', title: 'Track 2' }],
    });
    expect(albumRes.tracks[0].artistNames).toBe('Pritam');
    expect(albumRes.tracks[0].artworkUrl).toContain('=w640-h640');
  });
  test('returns default golden accent when dynamic glow is disabled', () => {
    expect(getMomentAccentForSeed('any-id', false).glow).toBe('#F59E0B');
  });
});
