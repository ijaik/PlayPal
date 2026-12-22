import {
  QueryClient,
  focusManager,
  onlineManager,
} from "@tanstack/react-query";
import { AppState, type AppStateStatus } from "react-native";
import { isDeviceOffline, subscribeNetworkState } from "@/lib/network";
export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 1000 * 60 * 5,
      gcTime: 1000 * 60 * 30,
      retry: 1,
      refetchOnReconnect: true,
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
    void isDeviceOffline().then((offline) => {
      setOnline(!offline);
      onNetworkChange?.(offline);
    });
    return subscribeNetworkState((offline) => {
      setOnline(!offline);
      onNetworkChange?.(offline);
    });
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
