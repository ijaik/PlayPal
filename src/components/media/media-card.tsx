import * as Haptics from 'expo-haptics';
import { Disc3, ListMusic, Play, UserRound } from 'lucide-react-native';
import React from 'react';
import { Pressable, Text, View } from 'react-native';

import { ExpoImage } from '@/components/ui/primitives';
import { useThemeColor } from '@/lib/use-theme-color';
import type { MediaCardItem } from '@/types/music';

type MediaCardProps = {
  item: MediaCardItem;
  onPress: () => void;
  widthClassName?: string;
};

export function MediaCard({ item, onPress, widthClassName = 'w-38' }: MediaCardProps) {
  const mutedColor = useThemeColor('--color-muted', '#9396A6');
  const isArtist = item.kind === 'artist';

  const FallbackIcon = isArtist ? UserRound : item.kind === 'playlist' ? ListMusic : Disc3;

  return (
    <Pressable
      onPress={() => {
        void Haptics.selectionAsync();
        onPress();
      }}
      className={`active:opacity-85 ${widthClassName}`}
    >
      <View
        className={`relative aspect-square w-full overflow-hidden border border-border bg-surface-elevated ${
          isArtist ? 'rounded-full' : 'rounded-2xl'
        }`}
      >
        {item.artworkUrl ? (
          <ExpoImage
            source={{ uri: item.artworkUrl }}
            className="h-full w-full"
            contentFit="cover"
            transition={180}
          />
        ) : (
          <View className="h-full w-full items-center justify-center">
            <FallbackIcon size={32} color={mutedColor} />
          </View>
        )}

        {(item.kind === 'song' || item.kind === 'video') && (
          <View className="absolute bottom-2 right-2 h-8 w-8 items-center justify-center rounded-full bg-black/75">
            <Play size={14} color="#FAF6EE" fill="#FAF6EE" />
          </View>
        )}
      </View>

      <Text
        numberOfLines={2}
        className={`mt-2 text-[13px] font-semibold leading-4 text-foreground ${
          isArtist ? 'text-center' : ''
        }`}
      >
        {item.title}
      </Text>
      {item.subtitle ? (
        <Text
          numberOfLines={1}
          className={`mt-0.5 text-xs text-muted ${isArtist ? 'text-center' : ''}`}
        >
          {item.subtitle}
        </Text>
      ) : null}
    </Pressable>
  );
}
