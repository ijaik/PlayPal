import "@/lib/polyfills";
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
import { Stack } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import { useEffect } from "react";
import { GestureHandlerRootView as RNGestureHandlerRootView } from "react-native-gesture-handler";
import { useUniwind, withUniwind } from "uniwind";
import { InnerTubeHost } from "@/components/streaming/inner-tube-host";
import { useLibraryStore } from "@/stores/useLibraryStore";
import { usePlayerStore } from "@/stores/usePlayerStore";
const GestureHandlerRootView = withUniwind(RNGestureHandlerRootView);
void SplashScreen.preventAutoHideAsync();
export default function RootLayout() {
  const { theme } = useUniwind();
  const [fontsLoaded, fontError] = useFonts({
    PlusJakartaSans_400Regular,
    PlusJakartaSans_500Medium,
    PlusJakartaSans_600SemiBold,
    PlusJakartaSans_700Bold,
    PlusJakartaSans_800ExtraBold,
    JetBrainsMono_400Regular,
  });
  useEffect(() => {
    void useLibraryStore.getState().hydrate();
    usePlayerStore.getState().init();
  }, []);
  useEffect(() => {
    if (fontsLoaded || fontError) {
      void SplashScreen.hideAsync();
    }
  }, [fontsLoaded, fontError]);
  useEffect(() => {
    const timer = setTimeout(() => {
      void SplashScreen.hideAsync();
    }, 1500);
    return () => clearTimeout(timer);
  }, []);
  return (
    <GestureHandlerRootView className="flex-1 bg-background">
      <StatusBar style={theme === "light" ? "dark" : "light"} />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: "transparent" },
        }}
      >
        <Stack.Screen name="(tabs)" />
        <Stack.Screen
          name="player"
          options={{
            presentation: "modal",
            animation: "slide_from_bottom",
          }}
        />
        <Stack.Screen
          name="settings"
          options={{
            presentation: "modal",
            animation: "slide_from_bottom",
          }}
        />
        <Stack.Screen name="album/[id]" />
        <Stack.Screen name="playlist/[id]" />
        <Stack.Screen name="artist/[id]" />
        <Stack.Screen name="local-playlist/[id]" />
        <Stack.Screen name="library/[collection]" />
        <Stack.Screen name="mood" />
      </Stack>
      <InnerTubeHost />
    </GestureHandlerRootView>
  );
}
