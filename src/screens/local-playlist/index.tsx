import { FlashList } from "@shopify/flash-list";
import { useQuery } from "@tanstack/react-query";
import { Stack, useLocalSearchParams } from "expo-router";
import { ListMusic, Pencil } from "lucide-react-native";
import { useMemo, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { TrackActionSheet } from "@/components/media/track-action-sheet";
import { TrackRow } from "@/components/media/track-row";
import { CollectionActionsBar } from "@/components/ui/collection-actions-bar";
import { PlaylistPromptDialog } from "@/components/ui/playlist-prompt-dialog";
import { ScreenShell } from "@/components/ui/screen-shell";
import { localPlaylistTracksQueryOptions } from "@/services/ytmusic/queries";
import { useLibraryStore } from "@/stores/use-library-store";
import { usePlayerStore } from "@/stores/use-player-store";
import { useThemeTokens } from "@/theme/tokens";
import type { Track } from "@/types/music";
export default function LocalPlaylistScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const playlistId = Number(id);
  const playlist = useLibraryStore((s) =>
    s.localPlaylists.find((p) => p.id === playlistId),
  );
  const { data: tracks = [] } = useQuery(
    localPlaylistTracksQueryOptions(playlistId),
  );
  const [sheetTrack, setSheetTrack] = useState<Track | null>(null);
  const [renameOpen, setRenameOpen] = useState(false);
  const renamePlaylist = useLibraryStore((s) => s.renamePlaylist);
  const playTrack = usePlayerStore((s) => s.playTrack);
  const playCollection = usePlayerStore((s) => s.playCollection);
  const { foreground, muted } = useThemeTokens();
  const screenOptions = useMemo(
    () => ({ title: playlist?.name ?? "Local Playlist" }),
    [playlist?.name],
  );
  return (
    <ScreenShell>
      <Stack.Screen options={screenOptions} />
      <FlashList
        data={tracks}
        keyExtractor={(track) => track.videoId}
        contentContainerStyle={{ paddingBottom: 48 }}
        ListHeaderComponent={
          <View className="px-4 pb-4 pt-2">
            <View className="flex-row items-center gap-2">
              <Text className="font-sans text-xs text-muted">
                {tracks.length} songs saved on device
              </Text>
              <Pressable
                hitSlop={8}
                onPress={() => setRenameOpen(true)}
                accessibilityRole="button"
                accessibilityLabel="Rename playlist"
                className="h-9 w-9 items-center justify-center rounded-full bg-surface-elevated active:opacity-80"
              >
                <Pencil size={14} color={foreground} />
              </Pressable>
            </View>
            {tracks.length > 0 ? (
              <CollectionActionsBar
                className="mt-4"
                playLabel="Play all"
                playAccessibilityLabel={`Play all songs in ${playlist?.name ?? "playlist"}`}
                shuffleAccessibilityLabel={`Shuffle songs in ${playlist?.name ?? "playlist"}`}
                onPlay={() => void playCollection(tracks, false)}
                onShuffle={() => void playCollection(tracks, true)}
              />
            ) : null}
          </View>
        }
        ListEmptyComponent={
          <View className="items-center px-6 py-16">
            <ListMusic size={34} color={muted} />
            <Text className="mt-3 text-base font-bold text-foreground">
              Playlist is empty
            </Text>
            <Text className="mt-1 text-center font-sans text-xs text-muted">
              Use the menu on any song to add it to this playlist.
            </Text>
          </View>
        }
        renderItem={({ item, index }) => (
          <TrackRow
            track={item}
            className="mx-2"
            onPress={() => void playTrack(item, tracks, index)}
            onMorePress={setSheetTrack}
          />
        )}
      />
      <TrackActionSheet
        track={sheetTrack}
        playlistId={Number.isFinite(playlistId) ? playlistId : undefined}
        onClose={() => setSheetTrack(null)}
      />
      <PlaylistPromptDialog
        visible={renameOpen}
        title="Rename Playlist"
        placeholder="Playlist name..."
        initialValue={playlist?.name ?? ""}
        submitLabel="Save"
        onDismiss={() => setRenameOpen(false)}
        onSubmit={async (nextName) => {
          if (!Number.isFinite(playlistId)) return;
          await renamePlaylist(playlistId, nextName);
          setRenameOpen(false);
        }}
      />
    </ScreenShell>
  );
}
