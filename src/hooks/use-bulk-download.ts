import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { formatTrackCount } from "@/lib/format";
import { useLibraryStore } from "@/stores/use-library-store";
import { useUiStore } from "@/stores/use-ui-store";
import type { Track } from "@/types/music";
export type BulkDownloadProgress = { done: number; total: number };
export function useBulkDownload(tracks: readonly Track[]) {
  const downloadedIds = useLibraryStore((s) => s.downloadedIds);
  const startDownload = useLibraryStore((s) => s.startDownload);
  const showDialog = useUiStore((s) => s.showDialog);
  const showToast = useUiStore((s) => s.showToast);
  const [bulk, setBulk] = useState<BulkDownloadProgress | null>(null);
  const mountedRef = useRef(true);
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);
  const missingDownloads = useMemo(
    () => tracks.filter((track) => !downloadedIds.has(track.videoId)),
    [tracks, downloadedIds],
  );
  const downloadDisabled =
    tracks.length === 0 || missingDownloads.length === 0 || bulk !== null;
  const downloadAll = useCallback(() => {
    if (missingDownloads.length === 0 || bulk !== null) return;
    showDialog({
      title: "Download all?",
      message: `${formatTrackCount(missingDownloads.length)} will be saved to Downloads.`,
      cancelLabel: "Cancel",
      confirmLabel: "Download",
      onConfirm: () => {
        void (async () => {
          const total = missingDownloads.length;
          let failed = 0;
          setBulk({ done: 0, total });
          for (let i = 0; i < total; i++) {
            if (!mountedRef.current) return;
            try {
              const ok = await startDownload(missingDownloads[i]);
              if (!ok) failed += 1;
            } catch {
              failed += 1;
            }
            if (!mountedRef.current) return;
            setBulk({ done: i + 1, total });
          }
          if (!mountedRef.current) return;
          setBulk(null);
          if (failed > 0)
            showToast({
              message: `${failed} of ${total} songs could not be downloaded.`,
              tone: "warning",
            });
          else
            showToast({
              message: `Downloaded ${formatTrackCount(total)}`,
              tone: "success",
            });
        })();
      },
    });
  }, [bulk, missingDownloads, showDialog, showToast, startDownload]);
  return {
    bulk,
    missingCount: missingDownloads.length,
    downloadDisabled,
    downloadAll,
  };
}
