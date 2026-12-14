import type { Innertube } from 'youtubei.js/react-native';
import { PlayPalInnertubeCache } from './cache';
let innertubePromise: Promise<Innertube> | null = null;
const playerCache = new PlayPalInnertubeCache();
export async function getInnertube(): Promise<Innertube> {
  if (!innertubePromise) {
    innertubePromise = (async () => {
      await import('@/lib/polyfills');
      const { Innertube: InnertubeClient, Parser } = await import('youtubei.js/react-native');
      Parser.setParserErrorHandler(() => {});
      return InnertubeClient.create({
        cache: playerCache,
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
