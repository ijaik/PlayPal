import type { Innertube, Parser as YTMParser } from "youtubei.js/react-native";
import { PlayPalInnertubeCache } from "./cache";
let innertubePromise: Promise<Innertube> | null = null;
let parserRef: typeof YTMParser | null = null;
const sessionCache = new PlayPalInnertubeCache();
export async function getInnertube(): Promise<Innertube> {
  if (!innertubePromise) {
    innertubePromise = (async () => {
      const { Innertube: InnertubeClient, Parser } =
        await import("youtubei.js/react-native");
      Parser.setParserErrorHandler(() => {});
      parserRef = Parser;
      return InnertubeClient.create({
        cache: sessionCache,
        generate_session_locally: false,
        retrieve_player: false,
      });
    })().catch((err) => {
      innertubePromise = null;
      throw err;
    });
  }
  return innertubePromise;
}
export async function getParser(): Promise<typeof YTMParser> {
  if (!parserRef) await getInnertube();
  return parserRef!;
}
export function resetInnertubeSession(): void {
  innertubePromise = null;
  parserRef = null;
  sessionCache.clear();
}
