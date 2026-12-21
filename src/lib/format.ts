export function formatTrackCount(count: number, noun = "song"): string {
  return `${count} ${count === 1 ? noun : `${noun}s`}`;
}
