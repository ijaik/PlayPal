import { router } from 'expo-router';
import { usePlayerStore } from '@/stores/usePlayerStore';
import type { MediaCardItem, Track } from '@/types/music';
export function openMediaCard(item: MediaCardItem, siblingTracks: Track[] = []): void {
  if (item.track) {
    const idx = siblingTracks.findIndex((t) => t.videoId === item.track?.videoId);
    void usePlayerStore
      .getState()
      .playTrack(item.track, siblingTracks.length > 0 ? siblingTracks : [item.track], Math.max(0, idx));
    return;
  }
  if (item.kind === 'album' && item.browseId) {
    router.push({ pathname: '/album/[id]', params: { id: item.browseId } });
    return;
  }
  if (item.kind === 'playlist' && (item.playlistId || item.browseId)) {
    router.push({
      pathname: '/playlist/[id]',
      params: { id: item.playlistId ?? item.browseId ?? item.id },
    });
    return;
  }
  if (item.kind === 'artist' && item.browseId) {
    router.push({ pathname: '/artist/[id]', params: { id: item.browseId } });
  }
}
