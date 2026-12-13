import * as Haptics from "expo-haptics";
import { router } from "expo-router";
import {
  ChevronRight,
  Download,
  FolderPlus,
  Heart,
  History,
  ListMusic,
  Pencil,
  Trash2,
} from "lucide-react-native";
import { useEffect, useState } from "react";
import {
  Alert,
  KeyboardAvoidingView,
  Modal,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from "react-native";
import { useReducedMotion } from "react-native-reanimated";
import { ExpoImage, SafeArea, ScreenTitle } from "@/components/ui/primitives";
import { getHistoryCount } from "@/services/storage/database";
import { useThemeColor } from "@/lib/use-theme-color";
import { useLibraryStore } from "@/stores/useLibraryStore";
import type { Track } from "@/types/music";
type FolderKey = "liked" | "downloads" | "history";
function FolderCard({
  label,
  count,
  tracks,
  onPress,
  icon,
}: {
  label: string;
  count: number;
  tracks: Track[];
  onPress: () => void;
  icon: React.ReactNode;
}) {
  const primaryColor = useThemeColor("--color-primary", "#F0F0ED");
  const covers = tracks
    .map((track) => track.artworkThumbUrl || track.artworkUrl)
    .filter((uri): uri is string => Boolean(uri))
    .slice(0, 4);
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`Open ${label}, ${count} songs`}
      className="flex-1 overflow-hidden rounded-3xl bg-surface p-2.5 active:bg-surface-elevated"
    >
      <View className="h-24 w-full overflow-hidden rounded-2xl bg-surface-elevated">
        {covers.length > 0 ? (
          <View className="h-full w-full flex-row flex-wrap">
            {covers.map((uri, idx) => (
              <ExpoImage
                key={`${uri}-${idx}`}
                source={{ uri }}
                className="h-1/2 w-1/2"
                contentFit="cover"
              />
            ))}
          </View>
        ) : (
          <View className="h-full w-full items-center justify-center">
            {icon}
          </View>
        )}
      </View>
      <View className="mt-2 flex-row items-center justify-between">
        <View className="flex-1">
          <Text
            numberOfLines={1}
            className="text-[13px] font-extrabold text-foreground"
          >
            {label}
          </Text>
          <Text className="text-[10px] text-muted">{count} songs</Text>
        </View>
        <ChevronRight size={14} color={primaryColor} />
      </View>
    </Pressable>
  );
}
export default function LibraryScreen() {
  const [newPlaylistModal, setNewPlaylistModal] = useState(false);
  const [playlistTitle, setPlaylistTitle] = useState("");
  const [renaming, setRenaming] = useState<{ id: number; name: string } | null>(
    null,
  );
  const [historyCount, setHistoryCount] = useState(0);
  const likedTracks = useLibraryStore((s) => s.likedTracks);
  const downloadedTracks = useLibraryStore((s) => s.downloadedTracks);
  const localPlaylists = useLibraryStore((s) => s.localPlaylists);
  const recentHistory = useLibraryStore((s) => s.recentHistory);
  const createPlaylist = useLibraryStore((s) => s.createPlaylist);
  const deletePlaylist = useLibraryStore((s) => s.deletePlaylist);
  const renamePlaylist = useLibraryStore((s) => s.renamePlaylist);
  const primaryColor = useThemeColor("--color-primary", "#F0F0ED");
  const primaryFg = useThemeColor("--color-primary-foreground", "#111111");
  const mutedColor = useThemeColor("--color-muted", "#A3A3A3");
  const dangerColor = useThemeColor("--color-danger", "#F07878");
  const reducedMotion = useReducedMotion();
  useEffect(() => {
    let active = true;
    void getHistoryCount().then((count) => {
      if (active) setHistoryCount(count);
    });
    return () => {
      active = false;
    };
  }, [recentHistory.length]);
  const openFolder = (folder: FolderKey) => {
    void Haptics.selectionAsync();
    router.push({
      pathname: "/library/[collection]",
      params: { collection: folder },
    });
  };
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
          <FolderPlus size={15} color={primaryFg} />
          <Text className="text-xs font-bold text-primary-foreground">New</Text>
        </Pressable>
      </View>
      <ScrollView contentContainerClassName="gap-5 px-4 pb-10 pt-2">
        <View className="flex-row gap-2.5">
          <FolderCard
            label="Liked"
            count={likedTracks.length}
            tracks={likedTracks}
            icon={<Heart size={30} color={primaryColor} />}
            onPress={() => openFolder("liked")}
          />
          <FolderCard
            label="Downloads"
            count={downloadedTracks.length}
            tracks={downloadedTracks}
            icon={<Download size={30} color={primaryColor} />}
            onPress={() => openFolder("downloads")}
          />
          <FolderCard
            label="History"
            count={historyCount || recentHistory.length}
            tracks={recentHistory}
            icon={<History size={30} color={primaryColor} />}
            onPress={() => openFolder("history")}
          />
        </View>
        <View>
          <View className="mb-2 flex-row items-end justify-between">
            <View>
              <Text className="text-[11px] font-semibold uppercase tracking-widest text-primary">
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
                      <ListMusic size={22} color={primaryColor} />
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
                  <Pencil size={15} color={mutedColor} />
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
                  <Trash2 size={16} color={dangerColor} />
                </Pressable>
              </Pressable>
            ))}
            {localPlaylists.length === 0 ? (
              <View className="items-center rounded-3xl border border-dashed border-border py-10">
                <ListMusic size={30} color={mutedColor} />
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
      <Modal
        visible={newPlaylistModal}
        transparent
        animationType={reducedMotion ? "none" : "fade"}
        statusBarTranslucent
        onRequestClose={() => setNewPlaylistModal(false)}
      >
        <KeyboardAvoidingView behavior="height" className="flex-1">
          <Pressable
            onPress={() => setNewPlaylistModal(false)}
            className="flex-1 items-center justify-center bg-scrim px-6"
          >
            <Pressable
              onPress={(e) => e.stopPropagation()}
              className="w-full rounded-3xl border border-border bg-surface p-5"
            >
              <Text className="text-lg font-bold text-foreground">
                New Local Playlist
              </Text>
              <Text className="mt-1 text-xs text-muted">
                Stored privately on your device.
              </Text>
              <TextInput
                value={playlistTitle}
                onChangeText={setPlaylistTitle}
                accessibilityLabel="New playlist name"
                placeholder="Late Night Chai, Monsoon Drive..."
                placeholderTextColorClassName="accent-muted"
                className="mt-4 rounded-xl border border-border bg-surface-elevated px-3.5 py-3 text-sm text-foreground"
              />
              <View className="mt-4 flex-row justify-end gap-2">
                <Pressable
                  onPress={() => setNewPlaylistModal(false)}
                  accessibilityRole="button"
                  accessibilityLabel="Cancel new playlist"
                  className="min-h-11 justify-center rounded-full px-4 py-2.5"
                >
                  <Text className="text-xs font-semibold text-muted">
                    Cancel
                  </Text>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Create playlist"
                  onPress={async () => {
                    if (!playlistTitle.trim()) return;
                    try {
                      await createPlaylist(playlistTitle);
                      void Haptics.notificationAsync(
                        Haptics.NotificationFeedbackType.Success,
                      );
                      setPlaylistTitle("");
                      setNewPlaylistModal(false);
                    } catch {
                      Alert.alert(
                        "Playlist Error",
                        "Unable to create playlist right now.",
                      );
                    }
                  }}
                  className="min-h-11 justify-center rounded-full bg-primary px-5 py-2.5 active:opacity-85"
                >
                  <Text className="text-xs font-bold text-primary-foreground">
                    Create
                  </Text>
                </Pressable>
              </View>
            </Pressable>
          </Pressable>
        </KeyboardAvoidingView>
      </Modal>
      <Modal
        visible={renaming !== null}
        transparent
        animationType={reducedMotion ? "none" : "fade"}
        statusBarTranslucent
        onRequestClose={() => setRenaming(null)}
      >
        <KeyboardAvoidingView behavior="height" className="flex-1">
          <Pressable
            onPress={() => setRenaming(null)}
            className="flex-1 items-center justify-center bg-scrim px-6"
          >
            <Pressable
              onPress={(e) => e.stopPropagation()}
              className="w-full rounded-3xl border border-border bg-surface p-5"
            >
              <Text className="text-lg font-bold text-foreground">
                Rename Playlist
              </Text>
              <TextInput
                value={renaming?.name ?? ""}
                onChangeText={(name) =>
                  setRenaming((prev) => (prev ? { ...prev, name } : prev))
                }
                accessibilityLabel="Playlist name"
                className="mt-4 rounded-xl border border-border bg-surface-elevated px-3.5 py-3 text-sm text-foreground"
              />
              <View className="mt-4 flex-row justify-end gap-2">
                <Pressable
                  onPress={() => setRenaming(null)}
                  accessibilityRole="button"
                  accessibilityLabel="Cancel rename"
                  className="min-h-11 justify-center rounded-full px-4 py-2.5"
                >
                  <Text className="text-xs font-semibold text-muted">
                    Cancel
                  </Text>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Save playlist name"
                  onPress={async () => {
                    if (!renaming || !renaming.name.trim()) return;
                    await renamePlaylist(renaming.id, renaming.name);
                    setRenaming(null);
                    void Haptics.selectionAsync();
                  }}
                  className="min-h-11 justify-center rounded-full bg-primary px-5 py-2.5 active:opacity-85"
                >
                  <Text className="text-xs font-bold text-primary-foreground">
                    Save
                  </Text>
                </Pressable>
              </View>
            </Pressable>
          </Pressable>
        </KeyboardAvoidingView>
      </Modal>
    </SafeArea>
  );
}
