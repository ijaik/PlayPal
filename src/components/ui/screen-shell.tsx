import type { ReactNode } from "react";
import { View } from "react-native";
import { MiniPlayer } from "@/components/player/mini-player";
import { SafeArea } from "@/components/ui/primitives";
export function ScreenShell({ children }: { children: ReactNode }) {
  return (
    <SafeArea
      edges={["bottom", "left", "right"]}
      className="flex-1 bg-background"
    >
      <View className="flex-1">{children}</View>
      <MiniPlayer />
    </SafeArea>
  );
}
