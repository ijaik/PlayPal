import "@/global.css";
import { QueryClientProvider } from "@tanstack/react-query";
import { Stack } from "expo-router";
import type { NativeStackHeaderProps } from "expo-router/native-stack";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import { useEffect, useMemo } from "react";
import { GestureHandlerRootView as RNGestureHandlerRootView } from "react-native-gesture-handler";
import { useUniwind, withUniwind } from "uniwind";
import { StackHeader } from "@/components/ui/stack-header";
import { initQueryManagers, queryClient } from "@/lib/query-client";
import { checkAndPromptForUpdate } from "@/services/updates/check-update";
import { useLibraryStore } from "@/stores/use-library-store";
import { usePlayerStore } from "@/stores/use-player-store";
import { ThemeTokensProvider, useThemeTokens } from "@/theme/tokens";
const GestureHandlerRootView = withUniwind(RNGestureHandlerRootView);
void SplashScreen.preventAutoHideAsync();
function renderStackHeader(props: NativeStackHeaderProps) {
  return <StackHeader {...props} />;
}
function RootNavigator() {
  const { theme } = useUniwind();
  const tokens = useThemeTokens();
  const screenOptions = useMemo(
    () => ({
      headerShown: true,
      header: renderStackHeader,
      contentStyle: { backgroundColor: tokens.background },
    }),
    [tokens.background],
  );
  useEffect(() => {
    const timer = setTimeout(() => {
      void checkAndPromptForUpdate({ force: false });
    }, 1800);
    return () => clearTimeout(timer);
  }, []);
  return (
    <QueryClientProvider client={queryClient}>
      <GestureHandlerRootView className="flex-1 bg-background">
        <StatusBar style={theme === "light" ? "dark" : "light"} />
        <Stack activityEnabled={1} screenOptions={screenOptions}>
          <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
          <Stack.Screen
            name="player"
            options={{
              headerShown: false,
              presentation: "modal",
              animation: "slide_from_bottom",
            }}
          />
          <Stack.Screen
            name="settings"
            options={{
              title: "Settings",
              presentation: "modal",
              animation: "slide_from_bottom",
            }}
          />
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
      </GestureHandlerRootView>
    </QueryClientProvider>
  );
}
export default function RootLayout() {
  useEffect(() => {
    void useLibraryStore.getState().hydrate();
    usePlayerStore.getState().init();
    void SplashScreen.hideAsync();
    return initQueryManagers();
  }, []);
  return (
    <ThemeTokensProvider>
      <RootNavigator />
    </ThemeTokensProvider>
  );
}
