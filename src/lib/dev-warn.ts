export function warnDev(context: string, err: unknown): void {
  if (typeof __DEV__ !== "undefined" && __DEV__)
    console.warn(`[PlayPal] ${context}`, err);
}
