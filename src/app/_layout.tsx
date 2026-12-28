import "@/global.css";
import { QueryClientProvider } from "@tanstack/react-query";
import { Stack } from "expo-router";
import type { NativeStackHeaderProps } from "expo-router/native-stack";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import { useEffect, useMemo } from "react";
import { GestureHandlerRootView as RNGestureHandlerRootView } from "react-native-gesture-handler";
import { useReducedMotion } from "react-native-reanimated";
import { useUniwind, withUniwind } from "uniwind";
import { DialogHost } from "@/components/ui/dialog-host";
import { StackHeader } from "@/components/ui/stack-header";
import { ToastHost } from "@/components/ui/toast-host";
import { warnDev } from "@/lib/dev-warn";
import { initQueryManagers, queryClient } from "@/lib/query-client";
import { checkAndPromptForUpdate } from "@/services/updates/check-update";
import { useLibraryStore } from "@/stores/use-library-store";
import { usePlayerStore } from "@/stores/use-player-store";
import { ThemeTokensProvider, useThemeTokens } from "@/theme/tokens";
const UPDATE_CHECK_DELAY_MS = 1800;
const GestureHandlerRootView = withUniwind(RNGestureHandlerRootView);
void SplashScreen.preventAutoHideAsync();
function renderStackHeader(props: NativeStackHeaderProps) {
  return <StackHeader {...props} />;
}
function RootNavigator() {
  const { theme } = useUniwind();
  const tokens = useThemeTokens();
  const reduced = useReducedMotion();
  const screenOptions = useMemo(
    () => ({
      headerShown: true,
      header: renderStackHeader,
      animation: (reduced ? "fade" : "slide_from_right") as
        | "fade"
        | "slide_from_right",
      contentStyle: { backgroundColor: tokens.background },
    }),
    [reduced, tokens.background],
  );
  useEffect(() => {
    const timer = setTimeout(() => {
      void checkAndPromptForUpdate({ force: false });
    }, UPDATE_CHECK_DELAY_MS);
    return () => clearTimeout(timer);
  }, []);
  return (
    <QueryClientProvider client={queryClient}>
      <GestureHandlerRootView className="flex-1 bg-background">
        <StatusBar style={theme === "light" ? "dark" : "light"} />
        <Stack activityEnabled screenOptions={screenOptions}>
          <Stack.Screen
            name="(tabs)"
            options={{ headerShown: false, animation: "none" }}
          />
          <Stack.Screen
            name="player"
            options={{
              headerShown: false,
              presentation: "transparentModal",
              animation: "none",
              contentStyle: { backgroundColor: "transparent" },
            }}
          />
          <Stack.Screen name="settings" options={{ title: "Settings" }} />
          <Stack.Screen name="album/[id]" options={{ title: "Album" }} />
          <Stack.Screen name="playlist/[id]" options={{ title: "Playlist" }} />
          <Stack.Screen name="artist/[id]" options={{ title: "Artist" }} />
          <Stack.Screen
            name="local-playlist/[id]"
            options={{ title: "Local Playlist" }}
          />
          <Stack.Screen
            name="library/[collection]"
            options={{ title: "Collection" }}
          />
          <Stack.Screen name="mood" options={{ title: "Mood & Genre" }} />
        </Stack>
        <DialogHost />
        <ToastHost />
      </GestureHandlerRootView>
    </QueryClientProvider>
  );
}
export default function RootLayout() {
  useEffect(() => {
    void useLibraryStore
      .getState()
      .hydrate()
      .catch((err) => warnDev("rootLayout.hydrate", err))
      .finally(
        () =>
          void SplashScreen.hideAsync().catch((err) =>
            warnDev("splashScreen.hide", err),
          ),
      );
    usePlayerStore.getState().init();
    return initQueryManagers((offline) => {
      if (!offline && usePlayerStore.getState().offlineNotice)
        usePlayerStore.getState().clearOfflineNotice();
    });
  }, []);
  return (
    <ThemeTokensProvider>
      <RootNavigator />
    </ThemeTokensProvider>
  );
}
