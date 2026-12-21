import { useUiStore } from "@/stores/use-ui-store";
export function confirmClearSongCache({
  clearing,
  onConfirm,
}: {
  clearing: boolean;
  onConfirm: () => void;
}) {
  if (clearing) return;
  useUiStore.getState().showDialog({
    title: "Clear song cache?",
    message: "Cached songs are removed. Downloads, likes and playlists stay.",
    cancelLabel: "Cancel",
    confirmLabel: "Clear",
    destructive: true,
    onConfirm,
  });
}
