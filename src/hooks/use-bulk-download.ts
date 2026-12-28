import { useCallback, useMemo, useState } from "react";
import { warnDev } from "@/lib/dev-warn";
import { formatTrackCount } from "@/lib/format";
import {
  useLibraryStore,
  type BulkDownloadProgress,
} from "@/stores/use-library-store";
import { useUiStore } from "@/stores/use-ui-store";
import type { Track } from "@/types/music";
export type { BulkDownloadProgress };
export function useBulkDownload(
  tracks: readonly Track[],
  options?: { loadAll?: () => Promise<Track[] | null>; unloadedCount?: number },
) {
  const downloadedIds = useLibraryStore((s) => s.downloadedIds);
  const bulk = useLibraryStore((s) => s.bulkDownload);
  const startBulkDownload = useLibraryStore((s) => s.startBulkDownload);
  const showDialog = useUiStore((s) => s.showDialog);
  const showToast = useUiStore((s) => s.showToast);
  const [resolvingAll, setResolvingAll] = useState(false);
  const loadAll = options?.loadAll;
  const unloadedCount = options?.unloadedCount ?? 0;
  const missingDownloads = useMemo(
    () => tracks.filter((track) => !downloadedIds.has(track.videoId)),
    [tracks, downloadedIds],
  );
  const confirmDownload = useCallback(
    (targets: Track[]) => {
      if (targets.length === 0) {
        showToast({
          message: "All songs are already downloaded.",
          tone: "info",
        });
        return;
      }
      showDialog({
        title: "Download all?",
        message: `${formatTrackCount(targets.length)} will be saved to Downloads.`,
        cancelLabel: "Cancel",
        confirmLabel: "Download",
        onConfirm: () => {
          void startBulkDownload(targets);
        },
      });
    },
    [showDialog, showToast, startBulkDownload],
  );
  const hasUnloaded = Boolean(loadAll && unloadedCount > 0);
  const downloadDisabled = hasUnloaded
    ? resolvingAll || bulk !== null
    : tracks.length === 0 || missingDownloads.length === 0 || bulk !== null;
  const downloadAll = useCallback(() => {
    if (bulk !== null || resolvingAll) return;
    if (loadAll && unloadedCount > 0) {
      setResolvingAll(true);
      void loadAll()
        .then((all) => {
          if (!all) return;
          const ids = useLibraryStore.getState().downloadedIds;
          confirmDownload(all.filter((track) => !ids.has(track.videoId)));
        })
        .catch((err) => {
          warnDev("useBulkDownload.loadAll", err);
          showToast({
            message: "Unable to load all songs right now.",
            tone: "error",
          });
        })
        .finally(() => setResolvingAll(false));
      return;
    }
    if (missingDownloads.length === 0) return;
    confirmDownload(missingDownloads);
  }, [
    bulk,
    confirmDownload,
    loadAll,
    missingDownloads,
    resolvingAll,
    showToast,
    unloadedCount,
  ]);
  return {
    bulk,
    missingCount: hasUnloaded ? unloadedCount : missingDownloads.length,
    downloadDisabled,
    downloadAll,
  };
}
