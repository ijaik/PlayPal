import { requireOptionalNativeModule, type EventSubscription } from "expo";
import type { NativeModule as ExpoNativeModule } from "expo-modules-core/types";
export type NativeExtractedStream = {
  url: string;
  mimeType: string;
  bitrate: number;
  itag: number;
  contentLength: number | null;
  isAudioOnly: boolean;
  isOriginalTrack: boolean;
  deliveryMethod: "PROGRESSIVE_HTTP" | "HLS";
  audioTrackId: string | null;
};
export type AudioEnvironmentEvent = {
  callActive: boolean;
  externalMediaActive: boolean;
};
type NewPipeExtractorEvents = {
  onAudioEnvironmentChanged: (event: AudioEnvironmentEvent) => void;
};
declare class NewPipeExtractorNativeModule extends ExpoNativeModule<NewPipeExtractorEvents> {
  isCallAudioActive(): boolean;
  isExternalMediaActive(): boolean;
  acquireTransitionWakeLock(durationMs: number): void;
  releaseTransitionWakeLock(): void;
  extractAudioStreams(videoId: string): Promise<NativeExtractedStream[]>;
}
const NativeModule =
  requireOptionalNativeModule<NewPipeExtractorNativeModule>("NewPipeExtractor");
export function isNewPipeExtractorAvailable(): boolean {
  return NativeModule !== null;
}
export function isCallAudioActive(): boolean {
  try {
    return NativeModule?.isCallAudioActive() ?? false;
  } catch {
    return false;
  }
}
export function isExternalMediaActive(): boolean {
  try {
    return NativeModule?.isExternalMediaActive() ?? false;
  } catch {
    return false;
  }
}
export function acquireTransitionWakeLock(durationMs = 12_000): void {
  try {
    NativeModule?.acquireTransitionWakeLock(durationMs);
  } catch {}
}
export function releaseTransitionWakeLock(): void {
  try {
    NativeModule?.releaseTransitionWakeLock();
  } catch {}
}
export function addAudioEnvironmentListener(
  listener: (event: AudioEnvironmentEvent) => void,
): EventSubscription | null {
  try {
    return (
      NativeModule?.addListener("onAudioEnvironmentChanged", listener) ?? null
    );
  } catch {
    return null;
  }
}
export async function extractAudioStreams(
  videoId: string,
): Promise<NativeExtractedStream[]> {
  if (!NativeModule) {
    throw new Error(
      "NewPipeExtractor native module is unavailable. Run PlayPal using an Android development or release build instead of Expo Go.",
    );
  }
  return NativeModule.extractAudioStreams(videoId);
}
