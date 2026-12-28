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
const WEBM_HEADER_BYTES = 4;
const MP4_HEADER_BYTES = 8;
export class ChunkStreamError extends Error {
  readonly httpStatus?: number;
  readonly invalidHeader: boolean;
  constructor(
    message: string,
    options?: { httpStatus?: number; invalidHeader?: boolean },
  ) {
    super(message);
    this.name = "ChunkStreamError";
    this.httpStatus = options?.httpStatus;
    this.invalidHeader = Boolean(options?.invalidHeader);
  }
}
function cancelBody(
  body: { cancel?: () => Promise<unknown> } | null | undefined,
): void {
  void body?.cancel?.()?.catch(() => {});
}
function throwIfAborted(signal?: AbortSignal): void {
  if (signal?.aborted) throw createAbortError("Cancelled");
}
async function readStreaming200Response(
  body: {
    getReader(): {
      read(): Promise<{ value?: Uint8Array; done: boolean }>;
      cancel(): Promise<unknown>;
      releaseLock(): void;
    };
  },
  stream: ResolvedStream,
  handle: FileHandle,
  startOffset: number,
  signal?: AbortSignal,
): Promise<number> {
  const reader = body.getReader();
  const minHeaderBytes =
    stream.mimeType.includes("webm") || stream.mimeType.includes("opus")
      ? WEBM_HEADER_BYTES
      : MP4_HEADER_BYTES;
  let offset = startOffset;
  let headerValidated = offset > 0;
  let headerBuf = new Uint8Array(0);
  const assertActive = () => {
    if (!signal?.aborted) return;
    cancelBody(reader);
    throw createAbortError("Cancelled");
  };
  try {
    while (true) {
      assertActive();
      const { value, done } = await reader.read();
      assertActive();
      if (done) break;
      if (!value || value.byteLength === 0) continue;
      if (offset + headerBuf.byteLength + value.byteLength > MAX_STREAM_BYTES) {
        cancelBody(reader);
        throw new ChunkStreamError("Stream exceeded maximum size limit");
      }
      if (!headerValidated) {
        const merged = new Uint8Array(headerBuf.byteLength + value.byteLength);
        merged.set(headerBuf, 0);
        merged.set(value, headerBuf.byteLength);
        headerBuf = merged;
        if (headerBuf.byteLength < minHeaderBytes) continue;
        if (!hasValidMediaHeader(headerBuf, stream.mimeType)) {
          cancelBody(reader);
          throw new ChunkStreamError("Invalid audio container header", {
            invalidHeader: true,
          });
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
      throw new ChunkStreamError("Invalid audio container header", {
        invalidHeader: true,
      });
    return offset;
  } finally {
    reader.releaseLock();
  }
}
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
        throw new ChunkStreamError("Stream exceeded maximum size limit");
      throwIfAborted(signal);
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
          cancelBody(response.body);
          break;
        }
        if (!response.ok) {
          cancelBody(response.body);
          throw new ChunkStreamError(
            `Download chunk failed with status: ${response.status}`,
            { httpStatus: response.status },
          );
        }
        if (status === 204) {
          cancelBody(response.body);
          break;
        }
        if (status === 200 && offset > 0) {
          cancelBody(response.body);
          throw new ChunkStreamError(
            "Unexpected 200 response during ranged download",
          );
        }
        const contentRange = response.headers.get("content-range");
        if (status === 206 && contentRange) {
          const startMatch = /^bytes\s+(\d+)-/i.exec(contentRange.trim());
          if (startMatch && Number(startMatch[1]) !== start) {
            cancelBody(response.body);
            throw new ChunkStreamError(
              `Misaligned Content-Range start (${startMatch[1]} != ${start})`,
            );
          }
        }
        const rangeTotal = parseContentRangeTotal(contentRange);
        if (rangeTotal > 0) totalBytes = rangeTotal;
        else if (status === 200) {
          const contentLength = Number(
            response.headers.get("content-length") ?? 0,
          );
          if (Number.isFinite(contentLength) && contentLength > 0) {
            if (contentLength > MAX_STREAM_BYTES) {
              cancelBody(response.body);
              throw new ChunkStreamError("Stream exceeded maximum size limit");
            }
            totalBytes = contentLength;
          }
        }
        if (status === 200 && typeof response.body?.getReader === "function") {
          offset = await readStreaming200Response(
            response.body!,
            stream,
            handle,
            offset,
            signal,
          );
          chunkDone = true;
        } else {
          const bytes = await response.bytes();
          if (bytes.byteLength === 0) break;
          if (offset + bytes.byteLength > MAX_STREAM_BYTES)
            throw new ChunkStreamError("Stream exceeded maximum size limit");
          if (offset === 0 && !hasValidMediaHeader(bytes, stream.mimeType))
            throw new ChunkStreamError("Invalid audio container header", {
              invalidHeader: true,
            });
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
      throw new ChunkStreamError(
        `Downloaded stream incomplete (${offset}/${totalBytes} bytes)`,
      );
  } finally {
    try {
      handle?.close();
    } catch {}
  }
  return offset;
}
