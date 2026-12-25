import { useLocalSearchParams } from "expo-router";
import { CollectionDetailScreen } from "@/screens/collection-detail";
import { albumQueryOptions } from "@/services/ytmusic/queries";
export default function AlbumRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return (
    <CollectionDetailScreen
      queryOptions={albumQueryOptions(id ?? "")}
      collectionKind="album"
      collectionId={id ?? ""}
      fallbackTitle="Album"
      playLabel="Play"
      unavailableText="Album unavailable."
      showIndex
    />
  );
}
