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
export async function isDeviceOffline(): Promise<boolean> {
  try {
    const state = await Network.getNetworkStateAsync();
    return stateIsOffline(state);
  } catch {
    return false;
  }
}
export function subscribeNetworkState(
  listener: (offline: boolean) => void,
): () => void {
  const sub = Network.addNetworkStateListener((state) => {
    listener(stateIsOffline(state));
  });
  return () => sub.remove();
}
const ERROR_CHAIN_MAX_DEPTH = 4;
const ERROR_CODES = [
  "ERR_NETWORK_OFFLINE",
  "ERR_RECAPTCHA_429",
  "ERR_CONTENT_UNAVAILABLE",
  "ERR_EXTRACTION_FAILED",
] as const;
function matchErrorCode(text: string): string | null {
  for (const code of ERROR_CODES) if (text.includes(code)) return code;
  return null;
}
function findInErrorChain<T>(
  err: unknown,
  match: (node: unknown) => T | null,
): T | null {
  let current: unknown = err;
  for (let depth = 0; depth < ERROR_CHAIN_MAX_DEPTH && current; depth++) {
    const found = match(current);
    if (found !== null) return found;
    current =
      typeof current === "object"
        ? (current as { cause?: unknown }).cause
        : null;
  }
  return null;
}
export function getErrorCode(err: unknown): string | null {
  return findInErrorChain(err, (current) => {
    if (current instanceof OfflineNetworkError) return "ERR_NETWORK_OFFLINE";
    if (typeof current === "string") return matchErrorCode(current);
    if (typeof current === "object" && current) {
      const record = current as { code?: unknown; message?: unknown };
      if (typeof record.code === "string" && record.code.startsWith("ERR_"))
        return record.code;
      if (typeof record.message === "string")
        return matchErrorCode(record.message);
    }
    return null;
  });
}
export function isNetworkError(err: unknown): boolean {
  return Boolean(
    findInErrorChain(err, (current) => {
      if (current instanceof OfflineNetworkError) return true;
      if (typeof current === "string")
        return NETWORK_ERROR_RE.test(current) ? true : null;
      if (typeof current === "object" && current) {
        const record = current as { code?: unknown; message?: unknown };
        if (record.code === "ERR_NETWORK_OFFLINE") return true;
        if (
          typeof record.message === "string" &&
          NETWORK_ERROR_RE.test(record.message)
        )
          return true;
      }
      return null;
    }),
  );
}
export function toUserPlaybackError(err: unknown, offline = false): string {
  if (offline || isNetworkError(err)) return OFFLINE_STREAM_MESSAGE;
  const code = getErrorCode(err);
  const raw =
    typeof err === "string"
      ? err
      : err instanceof Error
        ? err.message
        : typeof err === "object" &&
            err !== null &&
            typeof (err as { message?: unknown }).message === "string"
          ? (err as { message: string }).message
          : "";
  if (code === "ERR_RECAPTCHA_429")
    return "YouTube rate-limited requests (429). Wait a moment or try switching networks.";
  if (code === "ERR_CONTENT_UNAVAILABLE")
    return "This song is unavailable or restricted on YouTube Music.";
  if (code === "ERR_EXTRACTION_FAILED") {
    const status = /\b(403|429)\b/.exec(raw)?.[1];
    return `Stream failed to load${status ? ` (${status})` : ""}. Please try again in a moment.`;
  }
  const cleaned = raw.trim();
  if (!cleaned || NATIVE_WRAPPER_RE.test(cleaned))
    return "Unable to stream this track.";
  return cleaned;
}
