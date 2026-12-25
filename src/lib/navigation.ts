import { router } from "expo-router";
import { Share } from "react-native";
import { buildYouTubeMusicUrl } from "@/services/ytmusic/mappers";
import { usePlayerStore } from "@/stores/use-player-store";
import type { MediaCardItem, Track } from "@/types/music";
export function goBackOrHome(): void {
  if (router.canGoBack()) router.back();
  else router.replace("/(tabs)");
}
export async function shareTrack(track: Track): Promise<void> {
  const url = buildYouTubeMusicUrl(track.videoId);
  const message = track.artistNames
    ? `${track.title} — ${track.artistNames}\n${url}`
    : `${track.title}\n${url}`;
  await Share.share({ title: track.title, message });
}
export function openMediaCard(
  item: MediaCardItem,
  siblingTracks: Track[] = [],
): void {
  if (item.track) {
    const idx = siblingTracks.findIndex(
      (t) => t.videoId === item.track?.videoId,
    );
    void usePlayerStore
      .getState()
      .playTrack(
        item.track,
        siblingTracks.length > 0 ? siblingTracks : [item.track],
        Math.max(0, idx),
      );
    return;
  }
  if (item.kind === "album" && item.browseId) {
    router.push({ pathname: "/album/[id]", params: { id: item.browseId } });
    return;
  }
  if (item.kind === "playlist" && (item.playlistId || item.browseId)) {
    const id = item.playlistId ?? item.browseId;
    if (id) router.push({ pathname: "/playlist/[id]", params: { id } });
    return;
  }
  if (item.kind === "artist" && item.browseId) {
    router.push({ pathname: "/artist/[id]", params: { id: item.browseId } });
  }
}
export function openMoodBrowse(
  browseId: string,
  title: string,
  params?: string,
): void {
  router.push({
    pathname: "/mood",
    params: { browseId, params: params ?? "", title },
  });
}
