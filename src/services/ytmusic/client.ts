import '@/lib/polyfills';
import { Innertube } from 'youtubei.js/react-native';
import { PlayPalInnertubeCache } from './cache';
import { configureYouTubeEvaluator } from './evaluator';
let innertubePromise: Promise<Innertube> | null = null;
const playerCache = new PlayPalInnertubeCache();
export async function getInnertube(): Promise<Innertube> {
  if (!innertubePromise) {
    configureYouTubeEvaluator();
    innertubePromise = Innertube.create({
      cache: playerCache,
      generate_session_locally: true,
      retrieve_player: true,
    }).catch((err) => {
      innertubePromise = null;
      throw err;
    });
  }
  return innertubePromise;
}
