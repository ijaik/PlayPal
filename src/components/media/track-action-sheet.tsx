import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import {
  Disc3,
  Download,
  Heart,
  ListEnd,
  ListPlus,
  Moon,
  Plus,
  Radio,
  Share2,
  Trash2,
  UserRound,
  X,
} from 'lucide-react-native';
import { type ReactNode, useState } from 'react';
import { Alert, Modal, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { ExpoImage } from '@/components/ui/primitives';
import { shareTrack } from '@/lib/navigation';
import { useThemeColor } from '@/lib/use-theme-color';
import { useLibraryStore } from '@/stores/useLibraryStore';
import { usePlayerStore } from '@/stores/usePlayerStore';
import type { Track } from '@/types/music';
type TrackActionSheetProps = {
  track: Track | null;
  onClose: () => void;
  onOpenSleepTimer?: () => void;
  sleepTimerActive?: boolean;
  onBeforeNavigate?: () => void;
};
export function TrackActionSheet({
  track,
  onClose,
  onOpenSleepTimer,
  sleepTimerActive = false,
  onBeforeNavigate,
}: TrackActionSheetProps) {
  const [playlistMode, setPlaylistMode] = useState(false);
  const [newPlaylistName, setNewPlaylistName] = useState('');
  const isLiked = useLibraryStore((s) => (track ? s.likedIds.has(track.videoId) : false));
  const localPlaylists = useLibraryStore((s) => s.localPlaylists);
  const downloaded = useLibraryStore((s) =>
    track ? s.downloadedTracks.find((d) => d.videoId === track.videoId) : undefined
  );
  const toggleLike = useLibraryStore((s) => s.toggleLike);
  const startDownload = useLibraryStore((s) => s.startDownload);
  const deleteDownload = useLibraryStore((s) => s.deleteDownload);
  const createPlaylist = useLibraryStore((s) => s.createPlaylist);
  const addToPlaylist = useLibraryStore((s) => s.addToPlaylist);
  const playNext = usePlayerStore((s) => s.playNext);
  const addToQueue = usePlayerStore((s) => s.addToQueue);
  const startRadioFromTrack = usePlayerStore((s) => s.startRadioFromTrack);
  const fgColor = useThemeColor('--color-foreground', '#FAF6EE');
  const primaryColor = useThemeColor('--color-primary', '#F59E0B');
  const primaryFg = useThemeColor('--color-primary-foreground', '#0B0B0F');
  const mutedColor = useThemeColor('--color-muted', '#9396A6');
  const dangerColor = useThemeColor('--color-danger', '#EF4444');
  if (!track) return null;
  const linkedArtists = track.artists.filter(
    (a): a is { id: string; name: string } => Boolean(a.id)
  );
  const closeAll = () => {
    setPlaylistMode(false);
    setNewPlaylistName('');
    onClose();
  };
  return (
    <Modal
      visible={Boolean(track)}
      transparent
      animationType="slide"
      statusBarTranslucent
      onRequestClose={closeAll}
    >
      <Pressable onPress={closeAll} className="flex-1 justify-end bg-black/65">
        <Pressable
          onPress={(e) => e.stopPropagation()}
          className="max-h-[82%] rounded-t-3xl border-t border-border bg-surface px-4 pb-8 pt-3"
        >
          <View className="mb-3 h-1 w-10 self-center rounded-full bg-border" />
          <View className="mb-4 flex-row items-center gap-3 border-b border-border pb-3.5">
            <ExpoImage
              source={{ uri: track.artworkThumbUrl || track.artworkUrl }}
              className="h-12 w-12 rounded-xl bg-surface-elevated"
              contentFit="cover"
            />
            <View className="flex-1">
              <Text numberOfLines={1} className="text-base font-bold text-foreground">
                {track.title}
              </Text>
              <Text numberOfLines={1} className="text-xs text-muted">
                {track.artistNames}
              </Text>
            </View>
            <Pressable
              onPress={closeAll}
              className="h-8 w-8 items-center justify-center rounded-full bg-surface-elevated"
            >
              <X size={16} color={mutedColor} />
            </Pressable>
          </View>
          {playlistMode ? (
            <View className="gap-3">
              <Text className="text-sm font-bold text-foreground">Add to Local Playlist</Text>
              <View className="flex-row items-center gap-2">
                <TextInput
                  value={newPlaylistName}
                  onChangeText={setNewPlaylistName}
                  placeholder="New playlist name..."
                  placeholderTextColorClassName="accent-muted"
                  className="flex-1 rounded-xl border border-border bg-surface-elevated px-3.5 py-2.5 text-sm text-foreground"
                />
                <Pressable
                  onPress={async () => {
                    if (!newPlaylistName.trim()) return;
                    try {
                      const id = await createPlaylist(newPlaylistName);
                      await addToPlaylist(id, track);
                      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
                      closeAll();
                    } catch {
                      Alert.alert('Playlist Error', 'Unable to save track to playlist.');
                    }
                  }}
                  className="flex-row items-center gap-1 rounded-xl bg-primary px-3.5 py-2.5 active:opacity-80"
                >
                  <Plus size={16} color={primaryFg} />
                  <Text className="text-xs font-bold text-primary-foreground">Create</Text>
                </Pressable>
              </View>
              <ScrollView className="max-h-60" contentContainerClassName="gap-1.5">
                {localPlaylists.map((pl) => (
                  <Pressable
                    key={pl.id}
                    onPress={async () => {
                      try {
                        await addToPlaylist(pl.id, track);
                        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
                        closeAll();
                      } catch {
                        Alert.alert('Playlist Error', 'Unable to add track to playlist.');
                      }
                    }}
                    className="flex-row items-center justify-between rounded-xl bg-surface-elevated px-3.5 py-3 active:opacity-80"
                  >
                    <Text className="text-sm font-semibold text-foreground">{pl.name}</Text>
                    <Text className="text-xs text-muted">{pl.trackCount} songs</Text>
                  </Pressable>
                ))}
              </ScrollView>
              <Pressable onPress={() => setPlaylistMode(false)} className="items-center py-2">
                <Text className="text-xs font-semibold text-muted">Back to actions</Text>
              </Pressable>
            </View>
          ) : (
            <ScrollView showsVerticalScrollIndicator={false}>
              <SheetAction
                icon={
                  <Heart
                    size={20}
                    color={isLiked ? primaryColor : fgColor}
                    fill={isLiked ? primaryColor : 'transparent'}
                  />
                }
                label={isLiked ? 'Remove from Liked Songs' : 'Like Moment'}
                onPress={() => {
                  void toggleLike(track);
                  void Haptics.selectionAsync();
                  closeAll();
                }}
              />
              <SheetAction
                icon={<ListPlus size={20} color={fgColor} />}
                label="Play Next"
                onPress={() => {
                  playNext(track);
                  void Haptics.selectionAsync();
                  closeAll();
                }}
              />
              <SheetAction
                icon={<ListEnd size={20} color={fgColor} />}
                label="Add to Queue"
                onPress={() => {
                  addToQueue(track);
                  void Haptics.selectionAsync();
                  closeAll();
                }}
              />
              <SheetAction
                icon={<Radio size={20} color={primaryColor} />}
                label="Start Moment Radio"
                onPress={() => {
                  void startRadioFromTrack(track);
                  closeAll();
                }}
              />
              <SheetAction
                icon={<Plus size={20} color={fgColor} />}
                label="Add to Playlist"
                onPress={() => setPlaylistMode(true)}
              />
              <SheetAction
                icon={<Share2 size={20} color={fgColor} />}
                label="Share Song"
                onPress={() => {
                  void Haptics.selectionAsync();
                  closeAll();
                  void shareTrack(track).catch(() => {});
                }}
              />
              {onOpenSleepTimer ? (
                <SheetAction
                  icon={<Moon size={20} color={sleepTimerActive ? primaryColor : fgColor} />}
                  label={sleepTimerActive ? 'Sleep Timer (Active)' : 'Sleep Timer'}
                  onPress={() => {
                    closeAll();
                    onOpenSleepTimer();
                  }}
                />
              ) : null}
              {downloaded ? (
                <SheetAction
                  icon={<Trash2 size={20} color={dangerColor} />}
                  label="Remove Offline Download"
                  danger
                  onPress={() => {
                    void deleteDownload(track.videoId, downloaded.download.localUri);
                    closeAll();
                  }}
                />
              ) : (
                <SheetAction
                  icon={<Download size={20} color={fgColor} />}
                  label="Download for Offline"
                  onPress={() => {
                    closeAll();
                    void startDownload(track).then((ok) => {
                      if (!ok) {
                        const message = useLibraryStore.getState().downloadError;
                        if (message) {
                          Alert.alert('Download Failed', message);
                          useLibraryStore.getState().clearDownloadError();
                        }
                      }
                    });
                  }}
                />
              )}
              {linkedArtists.map((artist) => (
                <SheetAction
                  key={artist.id}
                  icon={<UserRound size={20} color={mutedColor} />}
                  label={`Go to Artist (${artist.name})`}
                  onPress={() => {
                    closeAll();
                    onBeforeNavigate?.();
                    router.push({ pathname: '/artist/[id]', params: { id: artist.id } });
                  }}
                />
              ))}
              {track.album?.id ? (
                <SheetAction
                  icon={<Disc3 size={20} color={mutedColor} />}
                  label={`Go to Album (${track.album.name})`}
                  onPress={() => {
                    const id = track.album?.id;
                    closeAll();
                    if (id) {
                      onBeforeNavigate?.();
                      router.push({ pathname: '/album/[id]', params: { id } });
                    }
                  }}
                />
              ) : null}
            </ScrollView>
          )}
        </Pressable>
      </Pressable>
    </Modal>
  );
}
function SheetAction({
  icon,
  label,
  onPress,
  danger = false,
}: {
  icon: ReactNode;
  label: string;
  onPress: () => void;
  danger?: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
      className="flex-row items-center gap-3.5 rounded-xl px-3 py-3.5 active:bg-surface-elevated"
    >
      {icon}
      <Text
        className={`text-[15px] font-medium ${danger ? 'text-danger' : 'text-foreground'}`}
      >
        {label}
      </Text>
    </Pressable>
  );
}
