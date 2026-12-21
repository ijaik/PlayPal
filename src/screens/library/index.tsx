import { useQuery } from "@tanstack/react-query";
import { router } from "expo-router";
import {
  Download,
  FolderPlus,
  HardDrive,
  Heart,
  History,
  ListMusic,
  MoreVertical,
} from "lucide-react-native";
import { useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import { PlaylistActionSheet } from "@/components/ui/playlist-action-sheet";
import { PlaylistPromptDialog } from "@/components/ui/playlist-prompt-dialog";
import { PressableScale } from "@/components/ui/pressable-scale";
import { ExpoImage, SafeArea, ScreenTitle } from "@/components/ui/primitives";
import { useLayoutMetrics } from "@/hooks/use-layout-metrics";
import { formatTrackCount } from "@/lib/format";
import { FolderCard } from "@/screens/library/folder-card";
import {
  getCachedTracksCount,
  getHistoryCount,
  getLocalPlaylistTracks,
} from "@/services/storage/database";
import { useLibraryStore } from "@/stores/use-library-store";
import { usePlayerStore } from "@/stores/use-player-store";
import { useUiStore } from "@/stores/use-ui-store";
import { useThemeTokens } from "@/theme/tokens";
import type { LocalPlaylist } from "@/types/music";
type FolderKey = "liked" | "downloads" | "cached" | "history";
export default function LibraryScreen() {
  const [newPlaylistModal, setNewPlaylistModal] = useState(false);
  const [renaming, setRenaming] = useState<LocalPlaylist | null>(null);
  const [menuPlaylist, setMenuPlaylist] = useState<LocalPlaylist | null>(null);
  const likedTracks = useLibraryStore((s) => s.likedTracks);
  const downloadedTracks = useLibraryStore((s) => s.downloadedTracks);
  const localPlaylists = useLibraryStore((s) => s.localPlaylists);
  const recentHistory = useLibraryStore((s) => s.recentHistory);
  const createPlaylist = useLibraryStore((s) => s.createPlaylist);
  const deletePlaylist = useLibraryStore((s) => s.deletePlaylist);
  const renamePlaylist = useLibraryStore((s) => s.renamePlaylist);
  const playCollection = usePlayerStore((s) => s.playCollection);
  const showDialog = useUiStore((s) => s.showDialog);
  const showToast = useUiStore((s) => s.showToast);
  const tokens = useThemeTokens();
  const { isExpanded } = useLayoutMetrics();
  const { data: historyCount = 0 } = useQuery({
    queryKey: ["library", "history", "count", recentHistory.length],
    queryFn: getHistoryCount,
    networkMode: "always",
    staleTime: 60_000,
  });
  const { data: cachedCount = 0 } = useQuery({
    queryKey: ["library", "cached", "count"],
    queryFn: getCachedTracksCount,
    networkMode: "always",
    staleTime: 30_000,
  });
  const openFolder = (folder: FolderKey) => {
    router.push({
      pathname: "/library/[collection]",
      params: { collection: folder },
    });
  };
  const playSavedPlaylist = async (pl: LocalPlaylist, shuffle: boolean) => {
    const tracks = await getLocalPlaylistTracks(pl.id).catch(() => []);
    if (tracks.length === 0) {
      showToast({ message: "This playlist is empty.", tone: "info" });
      return;
    }
    void playCollection(tracks, shuffle);
  };
  const confirmDeletePlaylist = (pl: LocalPlaylist) => {
    showDialog({
      title: "Delete playlist?",
      message: `"${pl.name}" and its saved tracks will be removed from this device.`,
      cancelLabel: "Cancel",
      confirmLabel: "Delete",
      destructive: true,
      onConfirm: () => {
        void deletePlaylist(pl.id).then(() =>
          showToast({ message: `Deleted "${pl.name}"`, tone: "neutral" }),
        );
      },
    });
  };
  const folders = [
    {
      key: "liked" as const,
      label: "Liked",
      subtitle: "Saved",
      count: likedTracks.length,
      icon: <Heart size={20} color={tokens.primary} />,
    },
    {
      key: "downloads" as const,
      label: "Downloads",
      subtitle: "Offline",
      count: downloadedTracks.length,
      icon: <Download size={20} color={tokens.primary} />,
    },
    {
      key: "cached" as const,
      label: "Cached",
      subtitle: "Auto-saved",
      count: cachedCount,
      icon: <HardDrive size={20} color={tokens.primary} />,
    },
    {
      key: "history" as const,
      label: "History",
      subtitle: "Played",
      count: historyCount || recentHistory.length,
      icon: <History size={20} color={tokens.primary} />,
    },
  ];
  const folderRows = isExpanded
    ? [folders]
    : [folders.slice(0, 2), folders.slice(2, 4)];
  return (
    <SafeArea edges={["top"]} className="flex-1 bg-background">
      <View className="w-full max-w-5xl flex-1 self-center">
        <View className="flex-row items-center justify-between pr-4">
          <ScreenTitle title="Library" className="flex-1" />
          <PressableScale
            onPress={() => setNewPlaylistModal(true)}
            accessibilityRole="button"
            accessibilityLabel="Create new local playlist"
            hitSlop={4}
            containerClassName="h-11 flex-row items-center gap-1.5 rounded-full bg-primary px-4"
          >
            <FolderPlus size={15} color={tokens.primaryForeground} />
            <Text className="text-xs font-bold text-primary-foreground">New</Text>
          </PressableScale>
        </View>
        <ScrollView contentContainerClassName="gap-6 px-4 pb-10 pt-2">
          <View className="gap-2.5">
            {folderRows.map((row, rowIndex) => (
              <View key={rowIndex} className="flex-row gap-2.5">
                {row.map((folder) => (
                  <FolderCard
                    key={folder.key}
                    label={folder.label}
                    subtitle={folder.subtitle}
                    count={folder.count}
                    icon={folder.icon}
                    onPress={() => openFolder(folder.key)}
                  />
                ))}
              </View>
            ))}
          </View>
          <View>
            <View className="mb-2.5 flex-row items-center justify-between">
              <Text className="text-lg font-bold tracking-tight text-foreground">
                Playlists
              </Text>
              <Text className="font-mono text-xs text-muted">
                {localPlaylists.length}
              </Text>
            </View>
            <View className="gap-2">
              {localPlaylists.map((pl) => (
                <Pressable
                  key={pl.id}
                  onPress={() =>
                    router.push({
                      pathname: "/local-playlist/[id]",
                      params: { id: String(pl.id) },
                    })
                  }
                  onLongPress={() => setMenuPlaylist(pl)}
                  accessibilityRole="button"
                  accessibilityLabel={`Open playlist ${pl.name}, ${formatTrackCount(pl.trackCount)}`}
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
                        <ListMusic size={22} color={tokens.primary} />
                      </View>
                    )}
                  </View>
                  <View className="flex-1">
                    <Text
                      numberOfLines={1}
                      className="text-base font-bold text-foreground"
                    >
                      {pl.name}
                    </Text>
                    <Text className="mt-0.5 text-xs font-medium text-muted">
                      {formatTrackCount(pl.trackCount)}
                    </Text>
                  </View>
                  <Pressable
                    hitSlop={6}
                    accessibilityRole="button"
                    accessibilityLabel={`Options for playlist ${pl.name}`}
                    onPress={(e) => {
                      e.stopPropagation();
                      setMenuPlaylist(pl);
                    }}
                    className="h-11 w-11 items-center justify-center rounded-full active:bg-surface-elevated"
                  >
                    <MoreVertical size={18} color={tokens.secondary} />
                  </Pressable>
                </Pressable>
              ))}
              {localPlaylists.length === 0 ? (
                <View className="items-center rounded-3xl border border-dashed border-border px-6 py-10">
                  <ListMusic size={30} color={tokens.secondary} />
                  <Text className="mt-2.5 text-sm font-bold text-foreground">
                    No playlists yet
                  </Text>
                  <Text className="mt-1 text-center text-xs font-medium text-muted">
                    Make a playlist for a drive, a mood, or a late night.
                  </Text>
                  <PressableScale
                    onPress={() => setNewPlaylistModal(true)}
                    accessibilityRole="button"
                    accessibilityLabel="Create playlist"
                    containerClassName="mt-4 min-h-11 justify-center rounded-full bg-primary px-5 py-2.5"
                  >
                    <Text className="text-xs font-bold text-primary-foreground">
                      Create Playlist
                    </Text>
                  </PressableScale>
                </View>
              ) : null}
            </View>
          </View>
        </ScrollView>
      </View>
      <PlaylistActionSheet
        playlist={menuPlaylist}
        onClose={() => setMenuPlaylist(null)}
        onPlay={(pl) => void playSavedPlaylist(pl, false)}
        onShuffle={(pl) => void playSavedPlaylist(pl, true)}
        onRename={(pl) => setRenaming(pl)}
        onDelete={confirmDeletePlaylist}
      />
      <PlaylistPromptDialog
        visible={newPlaylistModal}
        title="New Local Playlist"
        description="Stored privately on your device."
        placeholder="Late Night Chai, Monsoon Drive..."
        submitLabel="Create"
        onDismiss={() => setNewPlaylistModal(false)}
        onSubmit={async (name) => {
          await createPlaylist(name);
          setNewPlaylistModal(false);
          showToast({ message: `Created "${name}"`, tone: "success" });
        }}
      />
      <PlaylistPromptDialog
        visible={renaming !== null}
        title="Rename Playlist"
        placeholder="Playlist name..."
        initialValue={renaming?.name ?? ""}
        submitLabel="Save"
        onDismiss={() => setRenaming(null)}
        onSubmit={async (nextName) => {
          if (!renaming) return;
          await renamePlaylist(renaming.id, nextName);
          setRenaming(null);
          showToast({ message: "Playlist renamed", tone: "success" });
        }}
      />
    </SafeArea>
  );
}
