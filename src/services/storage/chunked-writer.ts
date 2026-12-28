import { fetch as expoFetch } from "expo/fetch";
import { type File, FileMode, type FileHandle } from "expo-file-system";
import { createAbortError } from "@/lib/http";
import {
  computeChunkByteRange,
  hasValidMediaHeader,
  parseContentRangeTotal,
} from "@/services/ytmusic/stream-utils";
import type { ResolvedStream } from "@/types/music";
const CHUNK_TIMEOUT_MS = 30_000;
const DOWNLOAD_CHUNK_SIZE_BYTES = 512 * 1024;
const MAX_STREAM_BYTES = 150 * 1024 * 1024;
export async function writeChunkedStreamToFile(
  stream: ResolvedStream,
  targetFile: File,
  signal?: AbortSignal,
  chunkTimeoutMs = CHUNK_TIMEOUT_MS,
): Promise<number> {
  targetFile.create({ intermediates: true, overwrite: true });
  let handle: FileHandle | null = null;
  let offset = 0;
  let totalBytes = stream.contentLength ?? 0;
  try {
    handle = targetFile.open(FileMode.WriteOnly);
    while (totalBytes === 0 || offset < totalBytes) {
      if (offset >= MAX_STREAM_BYTES)
        throw new Error("Stream exceeded maximum size limit");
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
      let chunkDone = false;
      try {
        const response = await expoFetch(stream.url, {
          credentials: "omit",
          signal: chunkController.signal,
          headers: { Range: `bytes=${start}-${end}` },
        });
        status = response.status;
        if (status === 416 && offset > 0 && totalBytes === 0) {
          void response.body?.cancel()?.catch(() => {});
          break;
        }
        if (!response.ok) {
          void response.body?.cancel()?.catch(() => {});
          const err = new Error(
            `Download chunk failed with status: ${response.status}`,
          );
          (err as Error & { httpStatus?: number }).httpStatus = response.status;
          throw err;
        }
        if (status === 200 && offset > 0) {
          void response.body?.cancel()?.catch(() => {});
          throw new Error("Unexpected 200 response during ranged download");
        }
        const contentRange = response.headers.get("content-range");
        if (status === 206 && contentRange) {
          const startMatch = /^bytes\s+(\d+)-/i.exec(contentRange.trim());
          if (startMatch && Number(startMatch[1]) !== start) {
            void response.body?.cancel()?.catch(() => {});
            throw new Error(
              `Misaligned Content-Range start (${startMatch[1]} != ${start})`,
            );
          }
        }
        const rangeTotal = parseContentRangeTotal(contentRange);
        if (rangeTotal > 0) totalBytes = rangeTotal;
        else if (status === 200) {
          const cl = Number(response.headers.get("content-length") ?? 0);
          if (Number.isFinite(cl) && cl > 0) {
            if (cl > MAX_STREAM_BYTES) {
              void response.body?.cancel()?.catch(() => {});
              throw new Error("Stream exceeded maximum size limit");
            }
            totalBytes = cl;
          }
        }
        if (status === 200 && typeof response.body?.getReader === "function") {
          const reader = response.body.getReader();
          const minHeaderBytes =
            stream.mimeType.includes("webm") || stream.mimeType.includes("opus")
              ? 4
              : 8;
          let headerValidated = offset > 0;
          let headerBuf = new Uint8Array(0);
          try {
            while (true) {
              if (signal?.aborted) {
                void reader.cancel()?.catch(() => {});
                throw createAbortError("Cancelled");
              }
              const { value, done } = await reader.read();
              if (signal?.aborted) {
                void reader.cancel()?.catch(() => {});
                throw createAbortError("Cancelled");
              }
              if (done) break;
              if (!value || value.byteLength === 0) continue;
              if (
                offset + headerBuf.byteLength + value.byteLength >
                MAX_STREAM_BYTES
              ) {
                void reader.cancel()?.catch(() => {});
                throw new Error("Stream exceeded maximum size limit");
              }
              if (!headerValidated) {
                const merged = new Uint8Array(
                  headerBuf.byteLength + value.byteLength,
                );
                merged.set(headerBuf, 0);
                merged.set(value, headerBuf.byteLength);
                headerBuf = merged;
                if (headerBuf.byteLength < minHeaderBytes) continue;
                if (!hasValidMediaHeader(headerBuf, stream.mimeType)) {
                  void reader.cancel()?.catch(() => {});
                  throw new Error("Invalid audio container header");
                }
                await handle.writeBytes(headerBuf);
                offset += headerBuf.byteLength;
                headerBuf = new Uint8Array(0);
                headerValidated = true;
                continue;
              }
              await handle.writeBytes(value);
              offset += value.byteLength;
            }
            if (!headerValidated && headerBuf.byteLength > 0)
              throw new Error("Invalid audio container header");
          } finally {
            reader.releaseLock();
          }
          chunkDone = true;
        } else {
          const bytes = await response.bytes();
          if (bytes.byteLength === 0) break;
          if (offset + bytes.byteLength > MAX_STREAM_BYTES)
            throw new Error("Stream exceeded maximum size limit");
          if (offset === 0 && !hasValidMediaHeader(bytes, stream.mimeType))
            throw new Error("Invalid audio container header");
          await handle.writeBytes(bytes);
          offset += bytes.byteLength;
        }
      } catch (err) {
        if (signal?.aborted) throw createAbortError("Cancelled");
        if (timedOut) throw new Error("Download chunk timed out");
        throw err;
      } finally {
        clearTimeout(timer);
        signal?.removeEventListener("abort", onAbort);
      }
      if (chunkDone || status === 200) break;
    }
    if (totalBytes > 0 && offset < totalBytes)
      throw new Error(
        `Downloaded stream incomplete (${offset}/${totalBytes} bytes)`,
      );
  } finally {
    try {
      handle?.close();
    } catch {}
  }
  return offset;
}
