import type { ReactNode } from "react";
import { View } from "react-native";
import { MiniPlayer } from "@/components/player/mini-player";
import { SafeArea } from "@/components/ui/primitives";
import { cn } from "@/lib/cn";
export function ScreenShell({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <SafeArea
      edges={["bottom"]}
      className={cn("flex-1 bg-background", className)}
    >
      <View className="flex-1">{children}</View>
      <MiniPlayer />
    </SafeArea>
  );
}
