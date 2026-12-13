export type InnerTubeStream = {
  url: string;
  mimeType: string;
  bitrate: number;
  expiresAt: number;
};
export type InnerTubeHostHandle = {
  request: (videoId: string) => Promise<InnerTubeStream | null>;
};
const VIDEO_ID_PATTERN = /^[A-Za-z0-9_-]{11}$/;
let activeHost: InnerTubeHostHandle | null = null;
let warm = false;
export function setInnerTubeHost(host: InnerTubeHostHandle | null): void {
  activeHost = host;
  if (!host) warm = false;
}
export function setInnerTubeWarm(value: boolean): void {
  warm = value;
}
export function isInnerTubeWarm(): boolean {
  return warm;
}
export function isInnerTubeReady(): boolean {
  return activeHost !== null;
}
function isSafeStream(
  stream: InnerTubeStream | null,
): stream is InnerTubeStream {
  if (!stream) return false;
  if (!stream.url.startsWith("https://")) return false;
  if (!/^audio\//.test(stream.mimeType)) return false;
  return Number.isFinite(stream.expiresAt) && stream.expiresAt > Date.now();
}
export async function resolveWithInnerTube(
  videoId: string,
): Promise<InnerTubeStream | null> {
  if (!activeHost || !warm || !VIDEO_ID_PATTERN.test(videoId)) return null;
  try {
    const stream = await activeHost.request(videoId);
    return isSafeStream(stream) ? stream : null;
  } catch {
    return null;
  }
}
