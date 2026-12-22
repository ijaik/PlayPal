import { useCallback, useMemo } from "react";
import { formatTrackCount } from "@/lib/format";
import { useLibraryStore } from "@/stores/use-library-store";
import { useUiStore } from "@/stores/use-ui-store";
import type { Track } from "@/types/music";
export type BulkDownloadProgress = { done: number; total: number };
export function useBulkDownload(tracks: readonly Track[]) {
  const downloadedIds = useLibraryStore((s) => s.downloadedIds);
  const bulk = useLibraryStore((s) => s.bulkDownload);
  const startBulkDownload = useLibraryStore((s) => s.startBulkDownload);
  const showDialog = useUiStore((s) => s.showDialog);
  const missingDownloads = useMemo(
    () => tracks.filter((track) => !downloadedIds.has(track.videoId)),
    [tracks, downloadedIds],
  );
  const downloadDisabled =
    tracks.length === 0 || missingDownloads.length === 0 || bulk !== null;
  const downloadAll = useCallback(() => {
    if (missingDownloads.length === 0 || bulk !== null) return;
    const targets = [...missingDownloads];
    showDialog({
      title: "Download all?",
      message: `${formatTrackCount(targets.length)} will be saved to Downloads.`,
      cancelLabel: "Cancel",
      confirmLabel: "Download",
      onConfirm: () => {
        void startBulkDownload(targets);
      },
    });
  }, [bulk, missingDownloads, showDialog, startBulkDownload]);
  return {
    bulk,
    missingCount: missingDownloads.length,
    downloadDisabled,
    downloadAll,
  };
}
