import { fetch as expoFetch } from "expo/fetch";
import { type File, FileMode, type FileHandle } from "expo-file-system";
import { createAbortError } from "@/lib/http";
import {
  computeChunkByteRange,
  hasValidMediaHeader,
  parseContentRangeTotal,
} from "@/services/ytmusic/stream-utils";
import type { ResolvedStream } from "@/types/music";
export const CHUNK_TIMEOUT_MS = 30_000;
const DOWNLOAD_CHUNK_SIZE_BYTES = 512 * 1024;
export async function writeChunkedStreamToFile(
  stream: ResolvedStream,
  targetFile: File,
  onProgress?: (progress: number) => void,
  signal?: AbortSignal,
  chunkTimeoutMs = CHUNK_TIMEOUT_MS,
): Promise<number> {
  targetFile.create({ intermediates: true, overwrite: true });
  let handle: FileHandle | null = null;
  let offset = 0;
  let totalBytes = stream.contentLength ?? 0;
  let lastReported = 0;
  try {
    handle = targetFile.open(FileMode.WriteOnly);
    while (totalBytes === 0 || offset < totalBytes) {
      if (signal?.aborted) throw createAbortError("Cancelled");
      const { start, end } = computeChunkByteRange(
        offset,
        DOWNLOAD_CHUNK_SIZE_BYTES,
        totalBytes,
      );
      const chunkController = new AbortController();
      let timedOut = false;
      const onAbort = () => chunkController.abort();
      signal?.addEventListener("abort", onAbort, { once: true });
      const timer = setTimeout(() => {
        timedOut = true;
        chunkController.abort();
      }, chunkTimeoutMs);
      let status = 0;
      let bytes: Uint8Array;
      try {
        const response = await expoFetch(stream.url, {
          credentials: "omit",
          signal: chunkController.signal,
          headers: { Range: `bytes=${start}-${end}` },
        });
        status = response.status;
        if (!response.ok) {
          const err = new Error(`Download chunk failed with status: ${response.status}`);
          (err as Error & { httpStatus?: number }).httpStatus = response.status;
          throw err;
        }
        const rangeTotal = parseContentRangeTotal(response.headers.get("content-range"));
        if (rangeTotal > 0) totalBytes = rangeTotal;
        else if (response.status === 200) {
          const cl = Number(response.headers.get("content-length") ?? 0);
          if (Number.isFinite(cl) && cl > 0) totalBytes = cl;
        }
        bytes = await response.bytes();
      } catch (err) {
        if (signal?.aborted) throw createAbortError("Cancelled");
        if (timedOut) throw new Error("Download chunk timed out");
        throw err;
      } finally {
        clearTimeout(timer);
        signal?.removeEventListener("abort", onAbort);
      }
      if (bytes.byteLength === 0) break;
      if (offset === 0 && !hasValidMediaHeader(bytes, stream.mimeType))
        throw new Error("Invalid audio container header");
      await handle.writeBytes(bytes);
      offset += bytes.byteLength;
      if (onProgress) {
        const ratio =
          totalBytes > 0
            ? Math.min(0.99, Math.max(0.05, offset / totalBytes))
            : Math.min(0.95, 0.08 + offset / (8 * 1024 * 1024));
        if (ratio - lastReported >= 0.04) {
          lastReported = ratio;
          onProgress(ratio);
        }
      }
      if (status === 200) break;
      if (totalBytes === 0 && bytes.byteLength < end - start + 1) break;
    }
    if (totalBytes > 0 && offset < totalBytes)
      throw new Error(`Downloaded stream incomplete (${offset}/${totalBytes} bytes)`);
  } finally {
    try {
      handle?.close();
    } catch {}
  }
  return targetFile.exists ? (targetFile.size ?? offset) : offset;
}
