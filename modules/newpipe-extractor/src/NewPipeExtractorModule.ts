import { requireOptionalNativeModule } from "expo";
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
};
declare class NewPipeExtractorNativeModule extends ExpoNativeModule {
  extractAudioStreams(videoId: string): Promise<NativeExtractedStream[]>;
  resetExtractor(): Promise<void>;
}
const NativeModule =
  requireOptionalNativeModule<NewPipeExtractorNativeModule>("NewPipeExtractor");
export async function extractAudioStreams(
  videoId: string,
): Promise<NativeExtractedStream[]> {
  if (!NativeModule) {
    throw new Error(
      "NewPipeExtractor native module is unavailable. Run PlayPal using an Android development or release build.",
    );
  }
  return NativeModule.extractAudioStreams(videoId);
}
export async function resetExtractor(): Promise<void> {
  if (!NativeModule) return;
  await NativeModule.resetExtractor();
}
