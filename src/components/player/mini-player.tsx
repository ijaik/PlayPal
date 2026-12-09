import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { Music2, Pause, Play, SkipForward } from 'lucide-react-native';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import { ExpoImage } from '@/components/ui/primitives';
import { useThemeColor } from '@/lib/use-theme-color';
import { usePlayerStore } from '@/stores/usePlayerStore';
export function MiniPlayer() {
  const currentTrack = usePlayerStore((s) => s.currentTrack);
  const isPlaying = usePlayerStore((s) => s.isPlaying);
  const isBuffering = usePlayerStore((s) => s.isBuffering);
  const isResolving = usePlayerStore((s) => s.isResolving);
  const playbackError = usePlayerStore((s) => s.playbackError);
  const currentTime = usePlayerStore((s) => s.currentTime);
  const duration = usePlayerStore((s) => s.duration);
  const togglePlayPause = usePlayerStore((s) => s.togglePlayPause);
  const skipNext = usePlayerStore((s) => s.skipNext);
  const fgColor = useThemeColor('--color-foreground', '#FAF6EE');
  const mutedColor = useThemeColor('--color-muted', '#9396A6');
  const primaryFg = useThemeColor('--color-primary-foreground', '#0B0B0F');
  if (!currentTrack) {
    return null;
  }
  const progressPct =
    duration > 0 ? Math.min(100, Math.max(0, (currentTime / duration) * 100)) : 0;
  return (
    <View className="mx-3 mb-2 overflow-hidden rounded-2xl border border-border bg-surface-elevated shadow-lg">
      <View className="h-[2.5px] w-full bg-border">
        <View className="h-full bg-primary" style={{ width: `${progressPct}%` }} />
      </View>
      <Pressable
        onPress={() => {
          void Haptics.selectionAsync();
          router.push('/player');
        }}
        className="flex-row items-center gap-3 px-3 py-2.5 active:opacity-90"
      >
        <View className="h-11 w-11 overflow-hidden rounded-xl bg-surface">
          {currentTrack.artworkThumbUrl || currentTrack.artworkUrl ? (
            <ExpoImage
              source={{ uri: currentTrack.artworkThumbUrl || currentTrack.artworkUrl }}
              className="h-full w-full"
              contentFit="cover"
            />
          ) : (
            <View className="h-full w-full items-center justify-center">
              <Music2 size={18} color={mutedColor} />
            </View>
          )}
        </View>
        <View className="flex-1 justify-center">
          <Text numberOfLines={1} className="text-sm font-bold text-foreground">
            {currentTrack.title}
          </Text>
          <Text
            numberOfLines={1}
            className={`mt-0.5 text-xs font-medium ${
              playbackError ? 'text-danger' : 'text-muted'
            }`}
          >
            {playbackError || currentTrack.artistNames}
          </Text>
        </View>
        <View className="flex-row items-center gap-1">
          <Pressable
            hitSlop={10}
            onPress={(e) => {
              e.stopPropagation();
              void Haptics.selectionAsync();
              togglePlayPause();
            }}
            className="h-10 w-10 items-center justify-center rounded-full bg-primary active:opacity-80"
          >
            {isResolving || isBuffering ? (
              <ActivityIndicator size="small" colorClassName="accent-primary-foreground" />
            ) : isPlaying ? (
              <Pause size={18} color={primaryFg} fill={primaryFg} />
            ) : (
              <Play size={18} color={primaryFg} fill={primaryFg} />
            )}
          </Pressable>
          <Pressable
            hitSlop={10}
            onPress={(e) => {
              e.stopPropagation();
              void Haptics.selectionAsync();
              void skipNext();
            }}
            className="h-10 w-10 items-center justify-center rounded-full active:bg-surface"
          >
            <SkipForward size={18} color={fgColor} />
          </Pressable>
        </View>
      </Pressable>
    </View>
  );
}
