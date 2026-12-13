export type FetchWithTimeoutOptions = {
  headers?: Record<string, string>;
  timeoutMs?: number;
  signal?: AbortSignal;
};
export async function fetchWithTimeout(
  url: string,
  options: FetchWithTimeoutOptions = {},
): Promise<{
  response: Response;
  controller: AbortController;
  dispose: () => void;
}> {
  const { headers, timeoutMs = 8000, signal } = options;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  const onUpstreamAbort = () => controller.abort();
  if (signal) {
    if (signal.aborted) {
      controller.abort();
    } else {
      signal.addEventListener("abort", onUpstreamAbort, { once: true });
    }
  }
  const dispose = () => {
    clearTimeout(timeout);
    signal?.removeEventListener("abort", onUpstreamAbort);
  };
  try {
    const response = await fetch(url, { headers, signal: controller.signal });
    return { response, controller, dispose };
  } catch (err) {
    dispose();
    throw err;
  }
}
