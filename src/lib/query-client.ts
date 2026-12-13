import { QueryClient, focusManager, onlineManager } from "@tanstack/react-query";
import * as Network from "expo-network";
import { AppState, type AppStateStatus } from "react-native";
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
export function initQueryManagers(): () => void {
  if (managersInitialized) {
    return () => {};
  }
  managersInitialized = true;
  onlineManager.setEventListener((setOnline) => {
    void Network.getNetworkStateAsync()
      .then((state) => {
        if (typeof state.isConnected === "boolean") {
          setOnline(state.isConnected);
        }
      })
      .catch(() => {});
    const sub = Network.addNetworkStateListener((state) => {
      if (typeof state.isConnected === "boolean") {
        setOnline(state.isConnected);
      }
    });
    return () => sub.remove();
  });
  const onAppStateChange = (status: AppStateStatus) => {
    focusManager.setFocused(status === "active");
  };
  const appStateSub = AppState.addEventListener("change", onAppStateChange);
  return () => {
    appStateSub.remove();
    managersInitialized = false;
  };
}
