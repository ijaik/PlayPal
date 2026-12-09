import { CollectionDetailScreen } from '@/components/media/collection-detail-screen';
import { fetchAlbum } from '@/services/ytmusic/api';
export default function AlbumScreen() {
  return (
    <CollectionDetailScreen
      fallbackTitle="Album"
      playLabel="Play"
      unavailableText="Album unavailable."
      showIndex
      fetcher={fetchAlbum}
    />
  );
}
