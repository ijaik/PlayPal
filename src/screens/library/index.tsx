import { useQuery } from "@tanstack/react-query";
import { router } from "expo-router";
import {
  Download,
  FolderPlus,
  HardDrive,
  Heart,
  History,
  ListMusic,
  Pencil,
  Trash2,
} from "lucide-react-native";
import { useState } from "react";
import { Alert, Pressable, ScrollView, Text, View } from "react-native";
import { PlaylistPromptDialog } from "@/components/ui/playlist-prompt-dialog";
import { ExpoImage, SafeArea, ScreenTitle } from "@/components/ui/primitives";
import { useLayoutMetrics } from "@/hooks/use-layout-metrics";
import { FolderCard } from "@/screens/library/folder-card";
import {
  getCachedTracksCount,
  getCachedTracksPage,
  getHistoryCount,
} from "@/services/storage/database";
import { useLibraryStore } from "@/stores/use-library-store";
import { useThemeTokens } from "@/theme/tokens";
type FolderKey = "liked" | "downloads" | "cached" | "history";
export default function LibraryScreen() {
  const [newPlaylistModal, setNewPlaylistModal] = useState(false);
  const [renaming, setRenaming] = useState<{ id: number; name: string } | null>(
    null,
  );
  const likedTracks = useLibraryStore((s) => s.likedTracks);
  const downloadedTracks = useLibraryStore((s) => s.downloadedTracks);
  const localPlaylists = useLibraryStore((s) => s.localPlaylists);
  const recentHistory = useLibraryStore((s) => s.recentHistory);
  const createPlaylist = useLibraryStore((s) => s.createPlaylist);
  const deletePlaylist = useLibraryStore((s) => s.deletePlaylist);
  const renamePlaylist = useLibraryStore((s) => s.renamePlaylist);
  const tokens = useThemeTokens();
  const { isExpanded } = useLayoutMetrics();
  const { data: historyCount = 0 } = useQuery({
    queryKey: ["library", "history", "count", recentHistory.length],
    queryFn: getHistoryCount,
    networkMode: "always",
    staleTime: 60_000,
  });
  const { data: cachedSummary = { count: 0, preview: [] } } = useQuery({
    queryKey: ["library", "cached", "summary"],
    queryFn: async () => {
      const [count, preview] = await Promise.all([
        getCachedTracksCount(),
        getCachedTracksPage(4, 0),
      ]);
      return { count, preview };
    },
    networkMode: "always",
    staleTime: 30_000,
  });
  const openFolder = (folder: FolderKey) => {
    router.push({
      pathname: "/library/[collection]",
      params: { collection: folder },
    });
  };
  const folders = [
    {
      key: "liked" as const,
      label: "Liked",
      count: likedTracks.length,
      tracks: likedTracks,
      icon: <Heart size={30} color={tokens.primary} />,
    },
    {
      key: "downloads" as const,
      label: "Downloads",
      count: downloadedTracks.length,
      tracks: downloadedTracks,
      icon: <Download size={30} color={tokens.primary} />,
    },
    {
      key: "cached" as const,
      label: "Cached",
      count: cachedSummary.count,
      tracks: cachedSummary.preview,
      icon: <HardDrive size={30} color={tokens.primary} />,
    },
    {
      key: "history" as const,
      label: "History",
      count: historyCount || recentHistory.length,
      tracks: recentHistory,
      icon: <History size={30} color={tokens.primary} />,
    },
  ];
  const folderRows = isExpanded
    ? [folders]
    : [folders.slice(0, 2), folders.slice(2, 4)];
  return (
    <SafeArea edges={["top"]} className="flex-1 bg-background">
      <View className="flex-row items-center justify-between pr-3">
        <ScreenTitle
          eyebrow="Your Collection"
          title="Library"
          className="flex-1"
        />
        <Pressable
          onPress={() => setNewPlaylistModal(true)}
          accessibilityRole="button"
          accessibilityLabel="Create new local playlist"
          hitSlop={4}
          className="h-11 flex-row items-center gap-1.5 rounded-full bg-primary px-4 active:opacity-80"
        >
          <FolderPlus size={15} color={tokens.primaryForeground} />
          <Text className="text-xs font-bold text-primary-foreground">New</Text>
        </Pressable>
      </View>
      <ScrollView contentContainerClassName="gap-5 px-4 pb-10 pt-2">
        <View className="gap-2.5">
          {folderRows.map((row, rowIndex) => (
            <View key={rowIndex} className="flex-row gap-2.5">
              {row.map((folder) => (
                <FolderCard
                  key={folder.key}
                  label={folder.label}
                  count={folder.count}
                  tracks={folder.tracks}
                  icon={folder.icon}
                  onPress={() => openFolder(folder.key)}
                />
              ))}
            </View>
          ))}
        </View>
        <View>
          <View className="mb-2 flex-row items-end justify-between">
            <View>
              <Text className="text-caption font-semibold uppercase tracking-widest text-primary">
                Yours
              </Text>
              <Text className="text-lg font-bold text-foreground">
                Playlists
              </Text>
            </View>
            <Text className="text-xs text-muted">{localPlaylists.length}</Text>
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
                accessibilityRole="button"
                accessibilityLabel={`Open playlist ${pl.name}, ${pl.trackCount} tracks`}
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
                  <Text className="text-xs text-muted">
                    {pl.trackCount} tracks
                  </Text>
                </View>
                <Pressable
                  hitSlop={8}
                  accessibilityRole="button"
                  accessibilityLabel={`Rename playlist ${pl.name}`}
                  onPress={() => setRenaming({ id: pl.id, name: pl.name })}
                  className="h-11 w-11 items-center justify-center rounded-full active:bg-surface-elevated"
                >
                  <Pencil size={15} color={tokens.muted} />
                </Pressable>
                <Pressable
                  hitSlop={8}
                  accessibilityRole="button"
                  accessibilityLabel={`Delete playlist ${pl.name}`}
                  onPress={() =>
                    Alert.alert(
                      "Delete playlist?",
                      `"${pl.name}" and its saved tracks will be removed from this device.`,
                      [
                        { text: "Cancel", style: "cancel" },
                        {
                          text: "Delete",
                          style: "destructive",
                          onPress: () => void deletePlaylist(pl.id),
                        },
                      ],
                    )
                  }
                  className="h-11 w-11 items-center justify-center rounded-full active:bg-surface-elevated"
                >
                  <Trash2 size={16} color={tokens.danger} />
                </Pressable>
              </Pressable>
            ))}
            {localPlaylists.length === 0 ? (
              <View className="items-center rounded-3xl border border-dashed border-border py-10">
                <ListMusic size={30} color={tokens.muted} />
                <Text className="mt-2 text-sm font-bold text-foreground">
                  No playlists yet
                </Text>
                <Text className="mt-1 px-8 text-center text-xs text-muted">
                  Make a playlist for a drive, a mood, or a late night.
                </Text>
              </View>
            ) : null}
          </View>
        </View>
      </ScrollView>
      <PlaylistPromptDialog
        visible={newPlaylistModal}
        title="New Local Playlist"
        description="Stored privately on your device."
        placeholder="Late Night Chai, Monsoon Drive..."
        submitLabel="Create"
        onDismiss={() => setNewPlaylistModal(false)}
        onSubmit={async (name) => {
          try {
            await createPlaylist(name);
            setNewPlaylistModal(false);
          } catch {
            Alert.alert(
              "Playlist Error",
              "Unable to create playlist right now.",
            );
          }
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
        }}
      />
    </SafeArea>
  );
}
