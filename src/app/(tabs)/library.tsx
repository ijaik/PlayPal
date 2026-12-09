import { FlashList } from '@shopify/flash-list';
import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import {
  CheckCircle2,
  Clock,
  FolderPlus,
  Heart,
  ListMusic,
  Play,
  Shuffle,
  Trash2,
} from 'lucide-react-native';
import { useState } from 'react';
import {
  Alert,
  Modal,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';
import { TrackActionSheet } from '@/components/media/track-action-sheet';
import { TrackRow } from '@/components/media/track-row';
import { ExpoImage, PillChip, SafeArea } from '@/components/ui/primitives';
import { useThemeColor } from '@/lib/use-theme-color';
import { useLibraryStore } from '@/stores/useLibraryStore';
import { usePlayerStore } from '@/stores/usePlayerStore';
import type { Track } from '@/types/music';
type LibraryTab = 'liked' | 'downloads' | 'playlists' | 'history';
function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 MB';
  const mb = bytes / (1024 * 1024);
  if (mb < 1) return `${Math.round(bytes / 1024)} KB`;
  return `${mb.toFixed(1)} MB`;
}
export default function LibraryScreen() {
  const [activeTab, setActiveTab] = useState<LibraryTab>('liked');
  const [newPlaylistModal, setNewPlaylistModal] = useState(false);
  const [playlistTitle, setPlaylistTitle] = useState('');
  const [sheetTrack, setSheetTrack] = useState<Track | null>(null);
  const likedTracks = useLibraryStore((s) => s.likedTracks);
  const downloadedTracks = useLibraryStore((s) => s.downloadedTracks);
  const localPlaylists = useLibraryStore((s) => s.localPlaylists);
  const recentHistory = useLibraryStore((s) => s.recentHistory);
  const createPlaylist = useLibraryStore((s) => s.createPlaylist);
  const deletePlaylist = useLibraryStore((s) => s.deletePlaylist);
  const playTrack = usePlayerStore((s) => s.playTrack);
  const playCollection = usePlayerStore((s) => s.playCollection);
  const primaryColor = useThemeColor('--color-primary', '#F59E0B');
  const primaryFg = useThemeColor('--color-primary-foreground', '#0B0B0F');
  const mutedColor = useThemeColor('--color-muted', '#9396A6');
  const dangerColor = useThemeColor('--color-danger', '#EF4444');
  const fgColor = useThemeColor('--color-foreground', '#FAF6EE');
  const totalDownloadBytes = downloadedTracks.reduce(
    (sum, item) => sum + (item.download.sizeBytes || 0),
    0
  );
  const activeTrackList: Track[] =
    activeTab === 'liked'
      ? likedTracks
      : activeTab === 'downloads'
        ? downloadedTracks
        : activeTab === 'history'
          ? recentHistory
          : [];
  return (
    <SafeArea edges={['top']} className="flex-1 bg-background">
      <View className="flex-row items-center justify-between px-4 pb-2 pt-3">
        <View>
          <Text className="text-xs font-bold uppercase tracking-widest text-primary">
            Your Collection
          </Text>
          <Text className="text-2xl font-extrabold tracking-tight text-foreground">
            Library
          </Text>
        </View>
        <Pressable
          onPress={() => setNewPlaylistModal(true)}
          className="flex-row items-center gap-1.5 rounded-full border border-border bg-surface px-3.5 py-2 active:bg-surface-elevated"
        >
          <FolderPlus size={15} color={primaryColor} />
          <Text className="text-xs font-bold text-foreground">New Playlist</Text>
        </Pressable>
      </View>
      <View>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerClassName="gap-2 px-4 py-2"
        >
          <PillChip
            label={`Liked (${likedTracks.length})`}
            selected={activeTab === 'liked'}
            icon={<Heart size={13} color={activeTab === 'liked' ? primaryFg : primaryColor} />}
            onPress={() => setActiveTab('liked')}
          />
          <PillChip
            label={`Downloads (${downloadedTracks.length})`}
            selected={activeTab === 'downloads'}
            icon={
              <CheckCircle2
                size={13}
                color={activeTab === 'downloads' ? primaryFg : primaryColor}
              />
            }
            onPress={() => setActiveTab('downloads')}
          />
          <PillChip
            label={`Playlists (${localPlaylists.length})`}
            selected={activeTab === 'playlists'}
            icon={
              <ListMusic
                size={13}
                color={activeTab === 'playlists' ? primaryFg : primaryColor}
              />
            }
            onPress={() => setActiveTab('playlists')}
          />
          <PillChip
            label="History"
            selected={activeTab === 'history'}
            icon={<Clock size={13} color={activeTab === 'history' ? primaryFg : primaryColor} />}
            onPress={() => setActiveTab('history')}
          />
        </ScrollView>
      </View>
      {activeTab !== 'playlists' && activeTrackList.length > 0 ? (
        <View className="flex-row items-center justify-between px-4 py-2">
          <Text className="text-xs font-medium text-muted">
            {activeTab === 'downloads'
              ? `${downloadedTracks.length} offline • ${formatBytes(totalDownloadBytes)}`
              : `${activeTrackList.length} songs`}
          </Text>
          <View className="flex-row gap-2">
            <Pressable
              onPress={() => void playCollection(activeTrackList, true)}
              className="flex-row items-center gap-1.5 rounded-full border border-border bg-surface px-3.5 py-1.5 active:bg-surface-elevated"
            >
              <Shuffle size={13} color={fgColor} />
              <Text className="text-xs font-semibold text-foreground">Shuffle</Text>
            </Pressable>
            <Pressable
              onPress={() => void playCollection(activeTrackList, false)}
              className="flex-row items-center gap-1.5 rounded-full bg-primary px-3.5 py-1.5 active:opacity-85"
            >
              <Play size={13} color={primaryFg} fill={primaryFg} />
              <Text className="text-xs font-bold text-primary-foreground">Play all</Text>
            </Pressable>
          </View>
        </View>
      ) : null}
      {activeTab === 'playlists' ? (
        <ScrollView contentContainerClassName="gap-2.5 px-4 pb-8 pt-2">
          {localPlaylists.map((pl) => (
            <Pressable
              key={pl.id}
              onPress={() =>
                router.push({ pathname: '/local-playlist/[id]', params: { id: String(pl.id) } })
              }
              className="flex-row items-center gap-3 rounded-2xl border border-border bg-surface p-3 active:bg-surface-elevated"
            >
              <View className="h-14 w-14 overflow-hidden rounded-xl bg-surface-elevated">
                {pl.artworkUrl ? (
                  <ExpoImage
                    source={{ uri: pl.artworkUrl }}
                    className="h-full w-full"
                    contentFit="cover"
                  />
                ) : (
                  <View className="h-full w-full items-center justify-center">
                    <ListMusic size={22} color={primaryColor} />
                  </View>
                )}
              </View>
              <View className="flex-1">
                <Text className="text-base font-bold text-foreground">{pl.name}</Text>
                <Text className="text-xs text-muted">{pl.trackCount} tracks</Text>
              </View>
              <Pressable
                hitSlop={8}
                onPress={() => void deletePlaylist(pl.id)}
                className="h-9 w-9 items-center justify-center rounded-full active:bg-surface-elevated"
              >
                <Trash2 size={16} color={dangerColor} />
              </Pressable>
            </Pressable>
          ))}
          {localPlaylists.length === 0 ? (
            <View className="items-center py-16">
              <ListMusic size={34} color={mutedColor} />
              <Text className="mt-3 text-base font-bold text-foreground">No playlists yet</Text>
              <Text className="mt-1 text-center text-xs text-muted">
                Create a local playlist to organize your favorite moments offline or online.
              </Text>
            </View>
          ) : null}
        </ScrollView>
      ) : activeTrackList.length === 0 ? (
        <View className="flex-1 items-center justify-center px-6">
          <Heart size={32} color={mutedColor} />
          <Text className="mt-3 text-base font-bold text-foreground">Nothing saved here yet</Text>
          <Text className="mt-1 text-center text-xs text-muted">
            {activeTab === 'downloads'
              ? 'Tap the menu on any song to download it for offline playback.'
              : 'Tap the heart on any song while listening to save it here.'}
          </Text>
        </View>
      ) : (
        <FlashList
          data={activeTrackList}
          keyExtractor={(item, idx) => `${activeTab}-${item.videoId}-${idx}`}
          contentContainerStyle={{ paddingHorizontal: 8, paddingBottom: 24 }}
          renderItem={({ item, index }) => (
            <TrackRow
              track={item}
              onPress={() => void playTrack(item, activeTrackList, index)}
              onMorePress={setSheetTrack}
            />
          )}
        />
      )}
      <Modal
        visible={newPlaylistModal}
        transparent
        animationType="fade"
        statusBarTranslucent
        onRequestClose={() => setNewPlaylistModal(false)}
      >
        <Pressable
          onPress={() => setNewPlaylistModal(false)}
          className="flex-1 items-center justify-center bg-black/65 px-6"
        >
          <Pressable
            onPress={(e) => e.stopPropagation()}
            className="w-full rounded-3xl border border-border bg-surface p-5"
          >
            <Text className="text-lg font-bold text-foreground">New Local Playlist</Text>
            <Text className="mt-1 text-xs text-muted">
              Stored privately on your device inside PlayPal.
            </Text>
            <TextInput
              value={playlistTitle}
              onChangeText={setPlaylistTitle}
              placeholder="Late Night Chai, Monsoon Drive..."
              placeholderTextColorClassName="accent-muted"
              className="mt-4 rounded-xl border border-border bg-surface-elevated px-3.5 py-3 text-sm text-foreground"
            />
            <View className="mt-4 flex-row justify-end gap-2">
              <Pressable
                onPress={() => setNewPlaylistModal(false)}
                className="rounded-full px-4 py-2.5"
              >
                <Text className="text-xs font-semibold text-muted">Cancel</Text>
              </Pressable>
              <Pressable
                onPress={async () => {
                  if (!playlistTitle.trim()) return;
                  try {
                    await createPlaylist(playlistTitle);
                    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
                    setPlaylistTitle('');
                    setNewPlaylistModal(false);
                  } catch {
                    Alert.alert('Playlist Error', 'Unable to create playlist right now.');
                  }
                }}
                className="rounded-full bg-primary px-5 py-2.5 active:opacity-85"
              >
                <Text className="text-xs font-bold text-primary-foreground">Create</Text>
              </Pressable>
            </View>
          </Pressable>
        </Pressable>
      </Modal>
      <TrackActionSheet track={sheetTrack} onClose={() => setSheetTrack(null)} />
    </SafeArea>
  );
}
