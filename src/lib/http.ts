export function createAbortError(message = "Aborted"): Error {
  const err = new Error(message);
  err.name = "AbortError";
  return err;
}
export function createTimeoutError(message = "Timed out"): Error {
  const err = new Error(message);
  err.name = "TimeoutError";
  return err;
}
type FetchWithTimeoutOptions = {
  headers?: Record<string, string>;
  timeoutMs?: number;
  signal?: AbortSignal;
};
export async function fetchWithTimeout(
  url: string,
  options: FetchWithTimeoutOptions = {},
): Promise<{
  response: Response;
  dispose: () => void;
}> {
  const { headers, timeoutMs = 8000, signal } = options;
  if (signal?.aborted) throw createAbortError();
  const controller = new AbortController();
  const timeout = setTimeout(
    () => controller.abort(createTimeoutError()),
    timeoutMs,
  );
  const onUpstreamAbort = () => controller.abort(signal?.reason);
  signal?.addEventListener("abort", onUpstreamAbort, { once: true });
  const dispose = () => {
    clearTimeout(timeout);
    signal?.removeEventListener("abort", onUpstreamAbort);
  };
  try {
    const response = await fetch(url, { headers, signal: controller.signal });
    return { response, dispose };
  } catch (err) {
    dispose();
    throw err;
  }
}
