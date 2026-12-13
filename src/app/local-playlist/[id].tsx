import { FlashList } from "@shopify/flash-list";
import * as Haptics from "expo-haptics";
import { ListMusic, Pencil, Play, Shuffle } from "lucide-react-native";
import { useEffect, useState } from "react";
import {
  KeyboardAvoidingView,
  Modal,
  Pressable,
  Text,
  TextInput,
  View,
} from "react-native";
import { TrackActionSheet } from "@/components/media/track-action-sheet";
import { TrackRow } from "@/components/media/track-row";
import { DetailScaffold } from "@/components/ui/detail-scaffold";
import { useThemeColor } from "@/lib/use-theme-color";
import { getLocalPlaylistTracks } from "@/services/storage/database";
import { useLibraryStore } from "@/stores/useLibraryStore";
import { usePlayerStore } from "@/stores/usePlayerStore";
import type { Track } from "@/types/music";
import { useLocalSearchParams } from "expo-router";
export default function LocalPlaylistScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const playlistId = Number(id);
  const playlist = useLibraryStore((s) =>
    s.localPlaylists.find((p) => p.id === playlistId),
  );
  const [tracks, setTracks] = useState<Track[]>([]);
  const [sheetTrack, setSheetTrack] = useState<Track | null>(null);
  const [renameOpen, setRenameOpen] = useState(false);
  const [renameValue, setRenameValue] = useState("");
  const renamePlaylist = useLibraryStore((s) => s.renamePlaylist);
  const playTrack = usePlayerStore((s) => s.playTrack);
  const playCollection = usePlayerStore((s) => s.playCollection);
  const fgColor = useThemeColor("--color-foreground", "#F5F5F2");
  const mutedColor = useThemeColor("--color-muted", "#A3A3A3");
  const primaryFg = useThemeColor("--color-primary-foreground", "#111111");
  useEffect(() => {
    if (!Number.isFinite(playlistId)) return;
    void getLocalPlaylistTracks(playlistId).then(setTracks);
  }, [playlistId, playlist?.trackCount]);
  return (
    <DetailScaffold title={playlist?.name ?? "Local Playlist"}>
      <FlashList
        data={tracks}
        keyExtractor={(track, idx) => `${track.videoId}-${idx}`}
        contentContainerStyle={{ paddingBottom: 48 }}
        ListHeaderComponent={
          <View className="px-4 pb-4 pt-2">
            <View className="flex-row items-center gap-2">
              <Text className="text-xs text-muted">
                {tracks.length} songs saved on device
              </Text>
              <Pressable
                hitSlop={8}
                onPress={() => {
                  setRenameValue(playlist?.name ?? "");
                  setRenameOpen(true);
                }}
                accessibilityRole="button"
                accessibilityLabel="Rename playlist"
                className="h-9 w-9 items-center justify-center rounded-full bg-surface-elevated active:opacity-80"
              >
                <Pencil size={14} color={fgColor} />
              </Pressable>
            </View>
            {tracks.length > 0 ? (
              <View className="mt-4 flex-row gap-3">
                <Pressable
                  onPress={() => void playCollection(tracks, false)}
                  accessibilityRole="button"
                  accessibilityLabel={`Play all songs in ${playlist?.name ?? "playlist"}`}
                  className="min-h-12 flex-row items-center gap-2 rounded-full bg-primary px-6 py-3 active:opacity-85"
                >
                  <Play size={16} color={primaryFg} fill={primaryFg} />
                  <Text className="text-xs font-bold text-primary-foreground">
                    Play all
                  </Text>
                </Pressable>
                <Pressable
                  onPress={() => void playCollection(tracks, true)}
                  accessibilityRole="button"
                  accessibilityLabel={`Shuffle songs in ${playlist?.name ?? "playlist"}`}
                  className="min-h-12 flex-row items-center gap-2 rounded-full border border-border bg-surface px-5 py-3 active:bg-surface-elevated"
                >
                  <Shuffle size={16} color={fgColor} />
                  <Text className="text-xs font-bold text-foreground">
                    Shuffle
                  </Text>
                </Pressable>
              </View>
            ) : null}
          </View>
        }
        ListEmptyComponent={
          <View className="items-center px-6 py-16">
            <ListMusic size={34} color={mutedColor} />
            <Text className="mt-3 text-base font-bold text-foreground">
              Playlist is empty
            </Text>
            <Text className="mt-1 text-center text-xs text-muted">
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
        onClose={() => setSheetTrack(null)}
      />
      <Modal
        visible={renameOpen}
        transparent
        animationType="fade"
        statusBarTranslucent
        onRequestClose={() => setRenameOpen(false)}
      >
        <KeyboardAvoidingView behavior="height" className="flex-1">
          <Pressable
            onPress={() => setRenameOpen(false)}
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
                value={renameValue}
                onChangeText={setRenameValue}
                accessibilityLabel="Playlist name"
                className="mt-4 rounded-xl border border-border bg-surface-elevated px-3.5 py-3 text-sm text-foreground"
              />
              <View className="mt-4 flex-row justify-end gap-2">
                <Pressable
                  onPress={() => setRenameOpen(false)}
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
                    if (!renameValue.trim() || !Number.isFinite(playlistId))
                      return;
                    await renamePlaylist(playlistId, renameValue);
                    void Haptics.selectionAsync();
                    setRenameOpen(false);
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
    </DetailScaffold>
  );
}
