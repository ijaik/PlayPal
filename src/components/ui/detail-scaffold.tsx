import { type ReactNode } from 'react';
import { View } from 'react-native';
import { MiniPlayer } from '@/components/player/mini-player';
import { SafeArea, ScreenHeader } from '@/components/ui/primitives';
import { usePlayerStore } from '@/stores/usePlayerStore';
export function DetailScaffold({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  const hasTrack = usePlayerStore((s) => Boolean(s.currentTrack));
  return (
    <SafeArea edges={hasTrack ? ['top', 'bottom'] : ['top']} className="flex-1 bg-background">
      <ScreenHeader title={title} />
      <View className="flex-1">{children}</View>
      <MiniPlayer />
    </SafeArea>
  );
}
