import { FlashList } from "@shopify/flash-list";
import { useQuery } from "@tanstack/react-query";
import { Stack, useLocalSearchParams } from "expo-router";
import { ListMusic, MoreVertical } from "lucide-react-native";
import { useMemo, useState } from "react";
import { Text, View } from "react-native";
import { TrackActionSheet } from "@/components/media/track-action-sheet";
import { TrackRow } from "@/components/media/track-row";
import { PlaylistActionSheet } from "@/components/ui/playlist-action-sheet";
import { PlaylistPromptDialog } from "@/components/ui/playlist-prompt-dialog";
import { PressableScale } from "@/components/ui/pressable-scale";
import { ExpoImage } from "@/components/ui/primitives";
import { ScreenShell } from "@/components/ui/screen-shell";
import {
  sortTracks,
  TrackCollectionHeader,
  type TrackSortMode,
} from "@/components/ui/track-collection-header";
import { useBulkDownload } from "@/hooks/use-bulk-download";
import { confirmDeleteLocalPlaylist } from "@/lib/confirm-clear-cache";
import { goBackOrHome } from "@/lib/navigation";
import { localPlaylistTracksQueryOptions } from "@/services/ytmusic/queries";
import { useLibraryStore } from "@/stores/use-library-store";
import { usePlayerStore } from "@/stores/use-player-store";
import { useUiStore } from "@/stores/use-ui-store";
import { useThemeTokens } from "@/theme/tokens";
import type { LocalPlaylist, Track } from "@/types/music";
export default function LocalPlaylistScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const playlistId = Number(id);
  const isValidId = Number.isInteger(playlistId) && playlistId > 0;
  const playlist = useLibraryStore((s) =>
    isValidId ? s.localPlaylists.find((p) => p.id === playlistId) : undefined,
  );
  const { data: tracks = [], isPending } = useQuery(
    localPlaylistTracksQueryOptions(isValidId ? playlistId : -1),
  );
  const [sortMode, setSortMode] = useState<TrackSortMode>("recent");
  const [sheetTrack, setSheetTrack] = useState<Track | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [renameOpen, setRenameOpen] = useState(false);
  const renamePlaylist = useLibraryStore((s) => s.renamePlaylist);
  const playTrack = usePlayerStore((s) => s.playTrack);
  const playCollection = usePlayerStore((s) => s.playCollection);
  const showToast = useUiStore((s) => s.showToast);
  const { foreground, muted } = useThemeTokens();
  const sortedTracks = useMemo(
    () => sortTracks(tracks, sortMode),
    [tracks, sortMode],
  );
  const { bulk, missingCount, downloadDisabled, downloadAll } =
    useBulkDownload(sortedTracks);
  const coverUri = playlist?.artworkUrl || tracks[0]?.artworkUrl || "";
  const screenOptions = useMemo(
    () => ({
      title: playlist?.name ?? "Local Playlist",
      headerRight: playlist
        ? () => (
            <PressableScale
              hitSlop={6}
              onPress={() => setMenuOpen(true)}
              accessibilityRole="button"
              accessibilityLabel={`Options for ${playlist.name}`}
              containerClassName="h-11 w-11 items-center justify-center rounded-full"
            >
              <MoreVertical size={20} color={foreground} />
            </PressableScale>
          )
        : undefined,
    }),
    [foreground, playlist],
  );
  const handleDelete = (pl: LocalPlaylist) =>
    confirmDeleteLocalPlaylist(pl, goBackOrHome);
  if (!isValidId) {
    return (
      <ScreenShell>
        <Stack.Screen options={{ title: "Local Playlist" }} />
        <View className="flex-1 items-center justify-center px-6">
          <ListMusic size={34} color={muted} />
          <Text className="mt-3 text-base font-bold text-foreground">
            Playlist not found
          </Text>
          <PressableScale
            onPress={goBackOrHome}
            accessibilityRole="button"
            accessibilityLabel="Go back"
            containerClassName="mt-5 min-h-11 justify-center rounded-full bg-primary px-5 py-2.5"
          >
            <Text className="text-xs font-bold text-primary-foreground">
              Go back
            </Text>
          </PressableScale>
        </View>
      </ScreenShell>
    );
  }
  return (
    <ScreenShell>
      <Stack.Screen options={screenOptions} />
      <FlashList
        data={sortedTracks}
        keyExtractor={(track) => track.videoId}
        contentContainerStyle={{ paddingBottom: 48 }}
        ListHeaderComponent={
          <View className="w-full max-w-5xl self-center px-4 pb-3 pt-4">
            <View className="items-center pb-4">
              <View className="h-44 w-44 items-center justify-center overflow-hidden rounded-3xl border border-border bg-surface-elevated">
                {coverUri ? (
                  <ExpoImage
                    source={{ uri: coverUri }}
                    className="h-full w-full"
                    contentFit="cover"
                  />
                ) : (
                  <ListMusic size={44} color={muted} />
                )}
              </View>
              <Text
                numberOfLines={2}
                className="mt-4 px-2 text-center text-heading font-extrabold tracking-tight text-foreground"
              >
                {playlist?.name ?? "Local Playlist"}
              </Text>
            </View>
            <TrackCollectionHeader
              trackCount={sortedTracks.length}
              metaSuffix="On this device"
              sortMode={sortMode}
              onSortChange={setSortMode}
              onPlay={() => void playCollection(sortedTracks, false)}
              onShuffle={() => void playCollection(sortedTracks, true)}
              playAccessibilityLabel={`Play all songs in ${playlist?.name ?? "playlist"}`}
              shuffleAccessibilityLabel={`Shuffle songs in ${playlist?.name ?? "playlist"}`}
              showDownloadAll
              missingCount={missingCount}
              downloadDisabled={downloadDisabled}
              bulk={bulk}
              onDownloadAll={downloadAll}
            />
          </View>
        }
        ListEmptyComponent={
          isPending ? null : (
            <View className="items-center px-6 py-12">
              <ListMusic size={34} color={muted} />
              <Text className="mt-3 text-base font-bold text-foreground">
                Playlist is empty
              </Text>
              <Text className="mt-1 text-center text-xs font-medium text-muted">
                Use the menu on any song to add it to this playlist.
              </Text>
            </View>
          )
        }
        renderItem={({ item, index }) => (
          <View className="w-full max-w-5xl self-center">
            <TrackRow
              track={item}
              className="mx-2"
              onPress={() => void playTrack(item, sortedTracks, index)}
              onMorePress={setSheetTrack}
            />
          </View>
        )}
      />
      <TrackActionSheet
        track={sheetTrack}
        playlistId={isValidId ? playlistId : undefined}
        onClose={() => setSheetTrack(null)}
      />
      <PlaylistActionSheet
        playlist={menuOpen ? (playlist ?? null) : null}
        onClose={() => setMenuOpen(false)}
        onPlay={
          sortedTracks.length > 0
            ? () => void playCollection(sortedTracks, false)
            : undefined
        }
        onShuffle={
          sortedTracks.length > 0
            ? () => void playCollection(sortedTracks, true)
            : undefined
        }
        onRename={() => setRenameOpen(true)}
        onDelete={handleDelete}
      />
      <PlaylistPromptDialog
        visible={renameOpen}
        title="Rename Playlist"
        placeholder="Playlist name..."
        initialValue={playlist?.name ?? ""}
        submitLabel="Save"
        onDismiss={() => setRenameOpen(false)}
        onSubmit={async (nextName) => {
          if (!isValidId) return;
          await renamePlaylist(playlistId, nextName);
          setRenameOpen(false);
          showToast({ message: "Playlist renamed", tone: "success" });
        }}
      />
    </ScreenShell>
  );
}
