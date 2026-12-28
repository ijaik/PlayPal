import {
  QueryClient,
  focusManager,
  onlineManager,
} from "@tanstack/react-query";
import { AppState, type AppStateStatus } from "react-native";
import { isDeviceOffline, subscribeNetworkState } from "@/lib/network";
export const libraryKeys = {
  liked: ["library", "liked"] as const,
  downloads: ["library", "downloads"] as const,
  cached: ["library", "cached"] as const,
  cachedCount: ["library", "cached", "count"] as const,
  cachedUsage: ["library", "cached", "usage"] as const,
  history: ["library", "history"] as const,
  historyCount: ["library", "history", "count"] as const,
};
export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 1000 * 60 * 5,
      gcTime: 1000 * 60 * 30,
      retry: 1,
    },
  },
});
let managersInitialized = false;
export function initQueryManagers(
  onNetworkChange?: (offline: boolean) => void,
): () => void {
  if (managersInitialized) return () => {};
  managersInitialized = true;
  onlineManager.setEventListener((setOnline) => {
    let active = true;
    let receivedEvent = false;
    void isDeviceOffline().then((offline) => {
      if (!active || receivedEvent) return;
      setOnline(!offline);
      onNetworkChange?.(offline);
    });
    const unsub = subscribeNetworkState((offline) => {
      if (!active) return;
      receivedEvent = true;
      setOnline(!offline);
      onNetworkChange?.(offline);
    });
    return () => {
      active = false;
      unsub();
    };
  });
  const onAppStateChange = (status: AppStateStatus) => {
    focusManager.setFocused(status === "active");
  };
  const appStateSub = AppState.addEventListener("change", onAppStateChange);
  return () => {
    appStateSub.remove();
    onlineManager.setEventListener(() => undefined);
    managersInitialized = false;
  };
}
