import { CollectionDetailScreen } from '@/components/media/collection-detail-screen';
import { fetchPlaylist } from '@/services/ytmusic/api';
export default function PlaylistScreen() {
  return (
    <CollectionDetailScreen
      fallbackTitle="Playlist"
      playLabel="Play all"
      unavailableText="Playlist unavailable."
      fetcher={fetchPlaylist}
    />
  );
}
