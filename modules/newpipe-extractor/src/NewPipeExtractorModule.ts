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
  audioTrackId: string | null;
};
declare class NewPipeExtractorNativeModule extends ExpoNativeModule {
  extractAudioStreams(videoId: string): Promise<NativeExtractedStream[]>;
}
const NativeModule =
  requireOptionalNativeModule<NewPipeExtractorNativeModule>("NewPipeExtractor");
export function isNewPipeExtractorAvailable(): boolean {
  return NativeModule !== null;
}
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
