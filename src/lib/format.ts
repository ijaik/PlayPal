export function formatTrackCount(count: number, noun = "song"): string {
  return `${count} ${count === 1 ? noun : `${noun}s`}`;
}
export function chunkItems<T>(items: readonly T[], size: number): T[][] {
  if (size <= 0) return [];
  const chunks: T[][] = [];
  for (let i = 0; i < items.length; i += size)
    chunks.push(items.slice(i, i + size));
  return chunks;
}
