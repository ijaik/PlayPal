import "@/global.css";
import { JetBrainsMono_400Regular } from "@expo-google-fonts/jetbrains-mono";
import {
  PlusJakartaSans_400Regular,
  PlusJakartaSans_500Medium,
  PlusJakartaSans_600SemiBold,
  PlusJakartaSans_700Bold,
  PlusJakartaSans_800ExtraBold,
  useFonts,
} from "@expo-google-fonts/plus-jakarta-sans";
import { QueryClientProvider } from "@tanstack/react-query";
import { Stack } from "expo-router";
import type { NativeStackHeaderProps } from "expo-router/native-stack";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import { useEffect, useMemo, useState } from "react";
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
  const [fontTimedOut, setFontTimedOut] = useState(false);
  const [fontsLoaded, fontError] = useFonts({
    PlusJakartaSans_400Regular,
    PlusJakartaSans_500Medium,
    PlusJakartaSans_600SemiBold,
    PlusJakartaSans_700Bold,
    PlusJakartaSans_800ExtraBold,
    JetBrainsMono_400Regular,
  });
  const fontsReady = fontsLoaded || Boolean(fontError) || fontTimedOut;
  useEffect(() => {
    void useLibraryStore.getState().hydrate();
    usePlayerStore.getState().init();
    return initQueryManagers();
  }, []);
  useEffect(() => {
    if (fontsReady) {
      void SplashScreen.hideAsync();
    }
  }, [fontsReady]);
  useEffect(() => {
    const timer = setTimeout(() => {
      setFontTimedOut(true);
    }, 1500);
    return () => clearTimeout(timer);
  }, []);
  if (!fontsReady) return null;
  return (
    <ThemeTokensProvider>
      <RootNavigator />
    </ThemeTokensProvider>
  );
}
