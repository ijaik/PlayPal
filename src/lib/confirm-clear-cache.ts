import { useLibraryStore } from "@/stores/use-library-store";
import { useUiStore } from "@/stores/use-ui-store";
import type { LocalPlaylist } from "@/types/music";
export function confirmClearSongCache({
  clearing,
  setClearing,
}: {
  clearing: boolean;
  setClearing: (next: boolean) => void;
}) {
  if (clearing) return;
  const { showDialog, showToast } = useUiStore.getState();
  showDialog({
    title: "Clear song cache?",
    message: "Cached songs are removed. Downloads, likes and playlists stay.",
    cancelLabel: "Cancel",
    confirmLabel: "Clear",
    destructive: true,
    onConfirm: () => {
      setClearing(true);
      void useLibraryStore
        .getState()
        .clearCache()
        .then(() =>
          showToast({ message: "Song cache cleared", tone: "success" }),
        )
        .catch(() =>
          showToast({
            message: "Unable to clear song cache right now.",
            tone: "error",
          }),
        )
        .finally(() => setClearing(false));
    },
  });
}
export function confirmDeleteLocalPlaylist(
  playlist: LocalPlaylist,
  onDeleted?: () => void,
) {
  const { showDialog, showToast } = useUiStore.getState();
  showDialog({
    title: "Delete playlist?",
    message: `"${playlist.name}" and its saved tracks will be removed from this device.`,
    cancelLabel: "Cancel",
    confirmLabel: "Delete",
    destructive: true,
    onConfirm: () => {
      void useLibraryStore
        .getState()
        .deletePlaylist(playlist.id)
        .then(() => {
          showToast({ message: `Deleted "${playlist.name}"`, tone: "neutral" });
          onDeleted?.();
        })
        .catch(() =>
          showToast({
            message: "Unable to delete playlist right now.",
            tone: "error",
          }),
        );
    },
  });
}
