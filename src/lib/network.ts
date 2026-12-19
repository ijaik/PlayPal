import * as Network from "expo-network";
export const OFFLINE_STREAM_MESSAGE =
  "You are offline. Connect to the internet to stream.";
export const OFFLINE_SKIPPED_MESSAGE =
  "You are offline. Playing next saved song.";
export const OFFLINE_LIBRARY_FALLBACK_MESSAGE =
  "You are offline. Playing from your saved songs.";
export const OFFLINE_NO_SAVED_MESSAGE =
  "You are offline. Connect to the internet to play more songs.";
export const OFFLINE_TRACK_UNAVAILABLE_MESSAGE =
  "You are offline. This song is not saved on your device.";
const NETWORK_ERROR_RE =
  /ERR_NETWORK_OFFLINE|UnknownHostException|ConnectException|NoRouteToHostException|SocketTimeoutException|SocketException|SSLException|Network is unreachable|Unable to resolve host|Failed to connect|Network request failed|Software caused connection abort|Connection reset|ERR_INTERNET_DISCONNECTED|ENOTFOUND|ECONNREFUSED|ETIMEDOUT|HttpDataSource|Failed to fetch|you are offline/i;
const NATIVE_WRAPPER_RE = /Call to function '[^']+' has been rejected[\s\S]*/i;
let cachedOffline: boolean | null = null;
function stateIsOffline(state: Network.NetworkState): boolean {
  return state.isConnected === false || state.isInternetReachable === false;
}
export class OfflineNetworkError extends Error {
  readonly code = "ERR_NETWORK_OFFLINE";
  constructor(message = OFFLINE_STREAM_MESSAGE) {
    super(message);
    this.name = "OfflineNetworkError";
  }
}
export function isCachedOffline(): boolean {
  return cachedOffline === true;
}
export async function isDeviceOffline(): Promise<boolean> {
  try {
    const state = await Network.getNetworkStateAsync();
    const offline = stateIsOffline(state);
    cachedOffline = offline;
    return offline;
  } catch {
    return false;
  }
}
export function subscribeNetworkState(
  listener: (offline: boolean) => void,
): () => void {
  if (typeof Network.addNetworkStateListener !== "function") {
    return () => {};
  }
  const sub = Network.addNetworkStateListener((state) => {
    const offline = stateIsOffline(state);
    cachedOffline = offline;
    listener(offline);
  });
  return () => sub.remove();
}
export function isNetworkError(err: unknown): boolean {
  let current: unknown = err;
  for (let depth = 0; depth < 4 && current; depth++) {
    if (current instanceof OfflineNetworkError) return true;
    if (typeof current === "string") {
      return NETWORK_ERROR_RE.test(current);
    }
    if (typeof current === "object") {
      const record = current as {
        code?: unknown;
        message?: unknown;
        cause?: unknown;
      };
      if (record.code === "ERR_NETWORK_OFFLINE") return true;
      if (
        typeof record.message === "string" &&
        NETWORK_ERROR_RE.test(record.message)
      ) {
        return true;
      }
      current = record.cause;
      continue;
    }
    break;
  }
  return false;
}
export function toUserPlaybackError(err: unknown, offline = false): string {
  if (offline || isNetworkError(err)) {
    return OFFLINE_STREAM_MESSAGE;
  }
  const raw =
    typeof err === "string" ? err : err instanceof Error ? err.message : "";
  const cleaned = raw.trim();
  if (!cleaned || NATIVE_WRAPPER_RE.test(cleaned)) {
    return "Unable to stream this track.";
  }
  return cleaned;
}
