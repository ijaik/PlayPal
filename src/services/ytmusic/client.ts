import '@/lib/polyfills';
import { Innertube, Parser } from 'youtubei.js/react-native';
import { PlayPalInnertubeCache } from './cache';
let innertubePromise: Promise<Innertube> | null = null;
const playerCache = new PlayPalInnertubeCache();
export async function getInnertube(): Promise<Innertube> {
  if (!innertubePromise) {
    Parser.setParserErrorHandler(() => {});
    innertubePromise = Innertube.create({
      cache: playerCache,
      generate_session_locally: false,
      retrieve_player: false,
    }).catch((err) => {
      innertubePromise = null;
      throw err;
    });
  }
  return innertubePromise;
}
