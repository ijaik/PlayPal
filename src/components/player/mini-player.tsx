import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { Music2, Pause, Play, SkipForward } from 'lucide-react-native';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import { ExpoImage } from '@/components/ui/primitives';
import { useThemeColor } from '@/lib/use-theme-color';
import { usePlayerStore } from '@/stores/usePlayerStore';
import { useProgressStore } from '@/stores/useProgressStore';
function MiniPlayerProgress() {
  const currentTime = useProgressStore((s) => s.currentTime);
  const duration = useProgressStore((s) => s.duration);
  const progressPct =
    duration > 0 ? Math.min(100, Math.max(0, (currentTime / duration) * 100)) : 0;
  return (
    <View className="h-[2.5px] w-full bg-border">
      <View className="h-full bg-primary" style={{ width: `${progressPct}%` }} />
    </View>
  );
}
export function MiniPlayer({ compact = false }: { compact?: boolean }) {
  const currentTrack = usePlayerStore((s) => s.currentTrack);
  const isPlaying = usePlayerStore((s) => s.isPlaying);
  const isBuffering = usePlayerStore((s) => s.isBuffering);
  const isResolving = usePlayerStore((s) => s.isResolving);
  const playbackError = usePlayerStore((s) => s.playbackError);
  const togglePlayPause = usePlayerStore((s) => s.togglePlayPause);
  const skipNext = usePlayerStore((s) => s.skipNext);
  const fgColor = useThemeColor('--color-foreground', '#F5F5F2');
  const mutedColor = useThemeColor('--color-muted', '#A3A3A3');
  const primaryFg = useThemeColor('--color-primary-foreground', '#111111');
  if (!currentTrack) {
    return null;
  }
  if (compact) {
    return (
      <View className="items-center gap-2 px-2 pb-2">
        <Pressable
          onPress={() => {
            void Haptics.selectionAsync();
            router.push('/player');
          }}
          accessibilityRole="button"
          accessibilityLabel={`Open player for ${currentTrack.title} by ${currentTrack.artistNames}`}
          className="h-12 w-12 overflow-hidden rounded-xl border border-border bg-surface-elevated"
        >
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
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={isPlaying ? 'Pause' : 'Play'}
          accessibilityState={{ busy: isResolving || isBuffering }}
          onPress={() => {
            void Haptics.selectionAsync();
            togglePlayPause();
          }}
          className="h-11 w-11 items-center justify-center rounded-full bg-primary active:opacity-80"
        >
          {isResolving || isBuffering ? (
            <ActivityIndicator size="small" colorClassName="accent-primary-foreground" />
          ) : isPlaying ? (
            <Pause size={18} color={primaryFg} fill={primaryFg} />
          ) : (
            <Play size={18} color={primaryFg} fill={primaryFg} />
          )}
        </Pressable>
      </View>
    );
  }
  return (
    <View className="mx-2.5 mb-2 overflow-hidden rounded-2xl bg-surface-elevated">
      <MiniPlayerProgress />
      <Pressable
        onPress={() => {
          void Haptics.selectionAsync();
          router.push('/player');
        }}
        accessibilityRole="button"
        accessibilityLabel={`Open player for ${currentTrack.title} by ${currentTrack.artistNames}`}
        className="flex-row items-center gap-3 px-2.5 py-2 active:opacity-90"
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
          <Text numberOfLines={1} className="text-sm font-bold tracking-tight text-foreground">
            {currentTrack.title}
          </Text>
          <Text
            numberOfLines={1}
            className={`mt-0.5 text-xs font-medium ${playbackError ? 'text-danger' : 'text-muted'
              }`}
          >
            {playbackError || currentTrack.artistNames}
          </Text>
        </View>
        <View className="flex-row items-center gap-2">
          <Pressable
            hitSlop={4}
            accessibilityRole="button"
            accessibilityLabel={isPlaying ? 'Pause' : 'Play'}
            accessibilityState={{ busy: isResolving || isBuffering }}
            onPress={(e) => {
              e.stopPropagation();
              void Haptics.selectionAsync();
              togglePlayPause();
            }}
            className="h-11 w-11 items-center justify-center rounded-full bg-primary active:opacity-80"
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
            hitSlop={4}
            accessibilityRole="button"
            accessibilityLabel="Skip to next song"
            onPress={(e) => {
              e.stopPropagation();
              void Haptics.selectionAsync();
              void skipNext();
            }}
            className="h-11 w-11 items-center justify-center rounded-full active:bg-surface"
          >
            <SkipForward size={18} color={fgColor} />
          </Pressable>
        </View>
      </Pressable>
    </View>
  );
}
