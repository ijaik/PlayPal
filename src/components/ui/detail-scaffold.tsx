import { type ReactNode } from 'react';
import { View } from 'react-native';
import { MiniPlayer } from '@/components/player/mini-player';
import { SafeArea, ScreenHeader } from '@/components/ui/primitives';
export function DetailScaffold({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <SafeArea edges={['top', 'bottom']} className="flex-1 bg-background">
      <ScreenHeader title={title} />
      <View className="flex-1">{children}</View>
      <MiniPlayer />
    </SafeArea>
  );
}
