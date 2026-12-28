import { useLibraryStore } from "@/stores/use-library-store";
import { useUiStore } from "@/stores/use-ui-store";
import type { MediaCardItem, Track } from "@/types/music";
export function extractTracks(items: readonly MediaCardItem[]): Track[] {
  return items
    .map((item) => item.track)
    .filter((track): track is Track => Boolean(track));
}
export function toggleLikeWithToast(track: Track): void {
  void useLibraryStore
    .getState()
    .toggleLike(track)
    .catch(() =>
      useUiStore.getState().showToast({
        message: "Unable to update like.",
        tone: "error",
      }),
    );
}
export async function startDownloadWithToast(
  track: Track,
  onError?: (message: string) => void,
): Promise<void> {
  const { showToast } = useUiStore.getState();
  showToast({ message: "Downloading for offline...", tone: "info" });
  const result = await useLibraryStore.getState().startDownload(track);
  if (result.ok && !result.skipped)
    showToast({ message: "Downloaded for offline", tone: "success" });
  else if (!result.ok) {
    const message = result.error ?? "Unable to download track.";
    if (onError) onError(message);
    else showToast({ message, tone: "error" });
  }
}
