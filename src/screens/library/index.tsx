import { FlashList } from "@shopify/flash-list";
import { useQuery } from "@tanstack/react-query";
import { router } from "expo-router";
import {
  Disc3,
  Download,
  FolderPlus,
  HardDrive,
  Heart,
  History,
  ListMusic,
  UserRound,
} from "lucide-react-native";
import { useMemo, useState } from "react";
import { Text, View } from "react-native";
import { LibraryItemRow } from "@/components/ui/library-item-row";
import { PlaylistActionSheet } from "@/components/ui/playlist-action-sheet";
import {
  PlaylistPromptDialog,
  RenamePlaylistDialog,
} from "@/components/ui/playlist-prompt-dialog";
import { PressableScale } from "@/components/ui/pressable-scale";
import { SafeArea, ScreenTitle } from "@/components/ui/primitives";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { useLayoutMetrics } from "@/hooks/use-layout-metrics";
import { confirmDeleteLocalPlaylist } from "@/lib/confirm-clear-cache";
import { formatTrackCount } from "@/lib/format";
import { libraryKeys } from "@/lib/query-client";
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
import type {
  FollowedArtist,
  LocalPlaylist,
  SavedCollection,
} from "@/types/music";
type FolderKey = "liked" | "downloads" | "cached" | "history";
type LibraryTab = "playlists" | "albums" | "artists";
const LIBRARY_TABS = [
  { key: "playlists" as const, label: "Playlists" },
  { key: "albums" as const, label: "Albums" },
  { key: "artists" as const, label: "Artists" },
];
function RowGap() {
  return <View className="h-2" />;
}
type LibraryListRow =
  | { kind: "local"; key: string; pl: LocalPlaylist }
  | { kind: "savedPlaylist"; key: string; item: SavedCollection }
  | { kind: "savedAlbum"; key: string; item: SavedCollection }
  | { kind: "artist"; key: string; artist: FollowedArtist };
export default function LibraryScreen() {
  const [tab, setTab] = useState<LibraryTab>("playlists");
  const [newPlaylistModal, setNewPlaylistModal] = useState(false);
  const [renaming, setRenaming] = useState<LocalPlaylist | null>(null);
  const [menuPlaylist, setMenuPlaylist] = useState<LocalPlaylist | null>(null);
  const hydrated = useLibraryStore((s) => s.hydrated);
  const likedCount = useLibraryStore((s) => s.likedCount);
  const downloadedCount = useLibraryStore((s) => s.downloadedCount);
  const localPlaylists = useLibraryStore((s) => s.localPlaylists);
  const savedCollections = useLibraryStore((s) => s.savedCollections);
  const followedArtists = useLibraryStore((s) => s.followedArtists);
  const createPlaylist = useLibraryStore((s) => s.createPlaylist);
  const toggleSaveCollection = useLibraryStore((s) => s.toggleSaveCollection);
  const toggleFollowArtist = useLibraryStore((s) => s.toggleFollowArtist);
  const playCollection = usePlayerStore((s) => s.playCollection);
  const showDialog = useUiStore((s) => s.showDialog);
  const showToast = useUiStore((s) => s.showToast);
  const tokens = useThemeTokens();
  const { isExpanded } = useLayoutMetrics();
  const { data: historyCount = 0 } = useQuery({
    queryKey: libraryKeys.historyCount,
    queryFn: getHistoryCount,
    networkMode: "always",
    staleTime: 60_000,
  });
  const { data: cachedCount = 0 } = useQuery({
    queryKey: libraryKeys.cachedCount,
    queryFn: getCachedTracksCount,
    networkMode: "always",
    staleTime: 30_000,
  });
  const savedPlaylists = useMemo(
    () => savedCollections.filter((c) => c.kind === "playlist"),
    [savedCollections],
  );
  const savedAlbums = useMemo(
    () => savedCollections.filter((c) => c.kind === "album"),
    [savedCollections],
  );
  const openFolder = (folder: FolderKey) => {
    router.push({
      pathname: "/library/[collection]",
      params: { collection: folder },
    });
  };
  const playSavedPlaylist = async (pl: LocalPlaylist, shuffle: boolean) => {
    try {
      const tracks = await getLocalPlaylistTracks(pl.id);
      if (tracks.length === 0) {
        showToast({ message: "This playlist is empty.", tone: "info" });
        return;
      }
      void playCollection(tracks, shuffle);
    } catch {
      showToast({
        message: "Unable to load playlist right now.",
        tone: "error",
      });
    }
  };
  const confirmRemoveSaved = (item: SavedCollection) => {
    showDialog({
      title: `Remove ${item.kind === "album" ? "album" : "playlist"}?`,
      message: `"${item.title}" will be removed from your Library.`,
      cancelLabel: "Cancel",
      confirmLabel: "Remove",
      destructive: true,
      onConfirm: () => {
        void toggleSaveCollection({
          id: item.id,
          kind: item.kind,
          title: item.title,
          subtitle: item.subtitle,
          artworkUrl: item.artworkUrl,
        })
          .then(() =>
            showToast({ message: "Removed from Library", tone: "neutral" }),
          )
          .catch(() =>
            showToast({
              message: "Unable to update Library right now.",
              tone: "error",
            }),
          );
      },
    });
  };
  const confirmUnfollowArtist = (artist: FollowedArtist) => {
    showDialog({
      title: "Unfollow artist?",
      message: `${artist.name} will be removed from your Library.`,
      cancelLabel: "Cancel",
      confirmLabel: "Unfollow",
      destructive: true,
      onConfirm: () => {
        void toggleFollowArtist({
          artistId: artist.artistId,
          name: artist.name,
          subtitle: artist.subtitle,
          artworkUrl: artist.artworkUrl,
        })
          .then(() =>
            showToast({
              message: `Unfollowed ${artist.name}`,
              tone: "neutral",
            }),
          )
          .catch(() =>
            showToast({
              message: "Unable to update followed artists right now.",
              tone: "error",
            }),
          );
      },
    });
  };
  const folders = [
    {
      key: "liked" as const,
      label: "Liked",
      subtitle: "Saved",
      count: likedCount,
      icon: <Heart size={20} color={tokens.primary} />,
    },
    {
      key: "downloads" as const,
      label: "Downloads",
      subtitle: "Offline",
      count: downloadedCount,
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
      count: historyCount,
      icon: <History size={20} color={tokens.primary} />,
    },
  ];
  const folderRows = isExpanded
    ? [folders]
    : [folders.slice(0, 2), folders.slice(2, 4)];
  const activeCount =
    tab === "playlists"
      ? localPlaylists.length + savedPlaylists.length
      : tab === "albums"
        ? savedAlbums.length
        : followedArtists.length;
  const listItems = useMemo<LibraryListRow[]>(() => {
    if (tab === "playlists") {
      return [
        ...localPlaylists.map((pl) => ({
          kind: "local" as const,
          key: `local-${pl.id}`,
          pl,
        })),
        ...savedPlaylists.map((pl) => ({
          kind: "savedPlaylist" as const,
          key: `yt-${pl.id}`,
          item: pl,
        })),
      ];
    }
    if (tab === "albums") {
      return savedAlbums.map((album) => ({
        kind: "savedAlbum" as const,
        key: `album-${album.id}`,
        item: album,
      }));
    }
    return followedArtists.map((artist) => ({
      kind: "artist" as const,
      key: `artist-${artist.artistId}`,
      artist,
    }));
  }, [followedArtists, localPlaylists, savedAlbums, savedPlaylists, tab]);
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
            <Text className="text-xs font-bold text-primary-foreground">
              New
            </Text>
          </PressableScale>
        </View>
        <FlashList
          data={listItems}
          getItemType={(row) => row.kind}
          keyExtractor={(row) => row.key}
          contentContainerStyle={{
            paddingHorizontal: 16,
            paddingBottom: 40,
            paddingTop: 8,
          }}
          ItemSeparatorComponent={RowGap}
          ListHeaderComponent={
            <View className="gap-6 pb-3">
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
              <View className="flex-row items-center justify-between gap-3">
                <SegmentedControl
                  items={LIBRARY_TABS}
                  value={tab}
                  onChange={setTab}
                />
                <Text className="font-mono text-xs text-muted">
                  {activeCount}
                </Text>
              </View>
            </View>
          }
          renderItem={({ item: row }) => {
            if (row.kind === "local") {
              const pl = row.pl;
              return (
                <LibraryItemRow
                  title={pl.name}
                  subtitle={formatTrackCount(pl.trackCount)}
                  artworkUrl={pl.artworkUrl}
                  recyclingKey={`local-${pl.id}`}
                  placeholderIcon={
                    <ListMusic size={22} color={tokens.primary} />
                  }
                  accessibilityLabel={`Open playlist ${pl.name}, ${formatTrackCount(pl.trackCount)}`}
                  moreAccessibilityLabel={`Options for playlist ${pl.name}`}
                  onPress={() =>
                    router.push({
                      pathname: "/local-playlist/[id]",
                      params: { id: String(pl.id) },
                    })
                  }
                  onLongPress={() => setMenuPlaylist(pl)}
                  onMorePress={() => setMenuPlaylist(pl)}
                />
              );
            }
            if (row.kind === "savedPlaylist") {
              const pl = row.item;
              return (
                <LibraryItemRow
                  title={pl.title}
                  subtitle={pl.subtitle || "YouTube Music"}
                  badge="YouTube"
                  artworkUrl={pl.artworkUrl}
                  recyclingKey={`yt-${pl.id}`}
                  placeholderIcon={
                    <ListMusic size={22} color={tokens.primary} />
                  }
                  accessibilityLabel={`Open saved playlist ${pl.title}`}
                  moreAccessibilityLabel={`Remove ${pl.title} from Library`}
                  onPress={() =>
                    router.push({
                      pathname: "/playlist/[id]",
                      params: { id: pl.id },
                    })
                  }
                  onLongPress={() => confirmRemoveSaved(pl)}
                  onMorePress={() => confirmRemoveSaved(pl)}
                />
              );
            }
            if (row.kind === "savedAlbum") {
              const album = row.item;
              return (
                <LibraryItemRow
                  title={album.title}
                  subtitle={album.subtitle || "Album"}
                  artworkUrl={album.artworkUrl}
                  recyclingKey={`album-${album.id}`}
                  placeholderIcon={<Disc3 size={22} color={tokens.primary} />}
                  accessibilityLabel={`Open saved album ${album.title}`}
                  moreAccessibilityLabel={`Remove ${album.title} from Library`}
                  onPress={() =>
                    router.push({
                      pathname: "/album/[id]",
                      params: { id: album.id },
                    })
                  }
                  onLongPress={() => confirmRemoveSaved(album)}
                  onMorePress={() => confirmRemoveSaved(album)}
                />
              );
            }
            const artist = row.artist;
            return (
              <LibraryItemRow
                title={artist.name}
                subtitle={artist.subtitle || "Artist"}
                artworkUrl={artist.artworkUrl}
                recyclingKey={`artist-${artist.artistId}`}
                circular
                placeholderIcon={<UserRound size={22} color={tokens.primary} />}
                accessibilityLabel={`Open artist ${artist.name}`}
                moreAccessibilityLabel={`Unfollow ${artist.name}`}
                onPress={() =>
                  router.push({
                    pathname: "/artist/[id]",
                    params: { id: artist.artistId },
                  })
                }
                onLongPress={() => confirmUnfollowArtist(artist)}
                onMorePress={() => confirmUnfollowArtist(artist)}
              />
            );
          }}
          ListEmptyComponent={
            hydrated ? (
              tab === "playlists" ? (
                <View className="items-center rounded-3xl border border-dashed border-border px-6 py-10">
                  <ListMusic size={30} color={tokens.secondary} />
                  <Text className="mt-2.5 text-sm font-bold text-foreground">
                    No playlists yet
                  </Text>
                  <Text className="mt-1 text-center text-xs font-medium text-muted">
                    Create a local playlist or save one from YouTube Music.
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
              ) : tab === "albums" ? (
                <View className="items-center rounded-3xl border border-dashed border-border px-6 py-10">
                  <Disc3 size={30} color={tokens.secondary} />
                  <Text className="mt-2.5 text-sm font-bold text-foreground">
                    No saved albums yet
                  </Text>
                  <Text className="mt-1 text-center text-xs font-medium text-muted">
                    Tap Save on any album page to keep it here.
                  </Text>
                </View>
              ) : (
                <View className="items-center rounded-3xl border border-dashed border-border px-6 py-10">
                  <UserRound size={30} color={tokens.secondary} />
                  <Text className="mt-2.5 text-sm font-bold text-foreground">
                    No followed artists yet
                  </Text>
                  <Text className="mt-1 text-center text-xs font-medium text-muted">
                    Tap Follow on any artist page to keep them close.
                  </Text>
                </View>
              )
            ) : null
          }
        />
      </View>
      <PlaylistActionSheet
        playlist={menuPlaylist}
        onClose={() => setMenuPlaylist(null)}
        onPlay={(pl) => void playSavedPlaylist(pl, false)}
        onShuffle={(pl) => void playSavedPlaylist(pl, true)}
        onRename={(pl) => setRenaming(pl)}
        onDelete={confirmDeleteLocalPlaylist}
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
      <RenamePlaylistDialog
        playlist={renaming}
        onDismiss={() => setRenaming(null)}
      />
    </SafeArea>
  );
}
