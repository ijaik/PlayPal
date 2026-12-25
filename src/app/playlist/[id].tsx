import { useLocalSearchParams } from "expo-router";
import { CollectionDetailScreen } from "@/screens/collection-detail";
import { playlistQueryOptions } from "@/services/ytmusic/queries";
export default function PlaylistRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return (
    <CollectionDetailScreen
      queryOptions={playlistQueryOptions(id ?? "")}
      collectionKind="playlist"
      collectionId={id ?? ""}
      fallbackTitle="Playlist"
      playLabel="Play all"
      unavailableText="Playlist unavailable."
    />
  );
}
