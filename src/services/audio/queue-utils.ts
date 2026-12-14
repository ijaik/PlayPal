import type { RepeatMode, ResolvedStream, Track } from '@/types/music';
export type PlayInterruptionMode = 'doNotMixPersistent' | 'mixWithOthers';
export function shouldRetryPlayInMixMode(input: {
  pendingPlay: boolean;
  interruptionMode: PlayInterruptionMode;
  playing: boolean;
  isBuffering: boolean;
  isLoaded: boolean;
  didJustFinish: boolean;
}): boolean {
  return (
    input.pendingPlay &&
    input.interruptionMode === 'doNotMixPersistent' &&
    input.isLoaded &&
    !input.playing &&
    !input.isBuffering &&
    !input.didJustFinish
  );
}
export function isPreResolvedStreamFresh(
  resolved: ResolvedStream | undefined,
  nowMs = Date.now(),
  safetyBufferMs = 5 * 60 * 1000
): resolved is ResolvedStream {
  if (!resolved) return false;
  return resolved.isOffline || resolved.expiresAt - safetyBufferMs > nowMs;
}
export function buildUpcomingItems(
  queue: Track[],
  index: number,
  repeatMode: RepeatMode,
  count = 2
): { track: Track; queueIndex: number }[] {
  if (queue.length === 0 || count <= 0) return [];
  const items: { track: Track; queueIndex: number }[] = [];
  for (let step = 1; step <= count; step++) {
    const rawIdx = index + step;
    if (rawIdx < queue.length) {
      items.push({ track: queue[rawIdx], queueIndex: rawIdx });
    } else if (repeatMode === 'all' && queue.length > 1) {
      const wrapped = rawIdx % queue.length;
      if (wrapped !== index) {
        items.push({ track: queue[wrapped], queueIndex: wrapped });
      }
    }
  }
  return items;
}
export function computeEdgeAutoScrollDelta(
  fingerY: number,
  listHeight: number,
  scrollY: number,
  maxScroll: number,
  dtSec: number
): number {
  'worklet';
  if (listHeight <= 0 || maxScroll <= 0 || dtSec <= 0) return 0;
  const maxSpeed = 520;
  const clampedDt = Math.min(0.05, dtSec);
  const edgeZone = Math.min(84, listHeight * 0.22);
  if (edgeZone <= 0) return 0;
  if (fingerY < edgeZone && scrollY > 0) {
    const intensity = Math.min(1, Math.max(0, (edgeZone - fingerY) / edgeZone));
    return Math.max(-scrollY, -maxSpeed * intensity * clampedDt);
  }
  const bottomThreshold = listHeight - edgeZone;
  if (fingerY > bottomThreshold && scrollY < maxScroll) {
    const intensity = Math.min(1, Math.max(0, (fingerY - bottomThreshold) / edgeZone));
    return Math.min(maxScroll - scrollY, maxSpeed * intensity * clampedDt);
  }
  return 0;
}
export function computeTargetQueueIndex(
  scrollY: number,
  dragViewportY: number,
  rowHeight: number,
  queueLength: number
): number {
  'worklet';
  if (queueLength <= 1 || rowHeight <= 0) return 0;
  const centerY = scrollY + dragViewportY + rowHeight * 0.5;
  return Math.min(queueLength - 1, Math.max(0, Math.floor(centerY / rowHeight)));
}
export function applyQueueReorder(
  queue: Track[],
  queueIndex: number,
  fromIndex: number,
  toIndex: number
): { queue: Track[]; queueIndex: number } {
  if (
    fromIndex === toIndex ||
    fromIndex < 0 ||
    toIndex < 0 ||
    fromIndex >= queue.length ||
    toIndex >= queue.length
  ) {
    return { queue, queueIndex };
  }
  const nextQueue = [...queue];
  const [moved] = nextQueue.splice(fromIndex, 1);
  nextQueue.splice(toIndex, 0, moved);
  let nextIndex = queueIndex;
  if (fromIndex === queueIndex) {
    nextIndex = toIndex;
  } else if (fromIndex < queueIndex && toIndex >= queueIndex) {
    nextIndex = queueIndex - 1;
  } else if (fromIndex > queueIndex && toIndex <= queueIndex) {
    nextIndex = queueIndex + 1;
  }
  return { queue: nextQueue, queueIndex: nextIndex };
}
