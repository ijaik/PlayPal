import {
  Button,
  Column,
  HorizontalDivider,
  ListItem,
  OutlinedTextField,
  RNHostView,
  Row,
  Text,
  TextButton,
  useNativeState,
} from "@expo/ui/jetpack-compose";
import {
  clickable,
  fillMaxWidth,
  padding,
  paddingAll,
  scrollDismissesKeyboard,
  verticalScroll,
  weight,
} from "@expo/ui/jetpack-compose/modifiers";
import { router } from "expo-router";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpToLine,
  ChevronRight,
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
} from "lucide-react-native";
import { useEffect, useRef, useState } from "react";
import { Pressable, View } from "react-native";
import {
  ComposeModalSheet,
  composeFieldColors,
} from "@/components/ui/compose-host";
import { ExpoImage } from "@/components/ui/primitives";
import { SheetActionRow } from "@/components/ui/sheet-action-row";
import { formatTrackCount } from "@/lib/format";
import { shareTrack } from "@/lib/navigation";
import { getCachedEntry } from "@/services/storage/audio-cache";
import { useLibraryStore } from "@/stores/use-library-store";
import { usePlayerStore } from "@/stores/use-player-store";
import { useUiStore } from "@/stores/use-ui-store";
import { useThemeTokens } from "@/theme/tokens";
import type { Track } from "@/types/music";
export type QueueSheetContext = {
  index: number;
  length: number;
  isCurrent: boolean;
  onReorder: (from: number, to: number) => void;
  onRemove: (index: number) => void;
};
type TrackActionSheetProps = {
  track: Track | null;
  onClose: () => void;
  onOpenSleepTimer?: () => void;
  sleepTimerActive?: boolean;
  onBeforeNavigate?: () => void;
  playlistId?: number;
  queueContext?: QueueSheetContext;
};
export function TrackActionSheet({
  track,
  onClose,
  onOpenSleepTimer,
  sleepTimerActive = false,
  onBeforeNavigate,
  playlistId,
  queueContext,
}: TrackActionSheetProps) {
  const [activeTrack, setActiveTrack] = useState<Track | null>(track);
  const [lastTrack, setLastTrack] = useState<Track | null>(track);
  const [view, setView] = useState<"actions" | "playlists" | "artists">(
    "actions",
  );
  const newPlaylistState = useNativeState("");
  const submittingRef = useRef(false);
  const sessionRef = useRef(0);
  const [submitting, setSubmitting] = useState(false);
  const [cachedVideoId, setCachedVideoId] = useState<string | null>(null);
  if (track !== lastTrack) {
    setLastTrack(track);
    if (track) {
      setActiveTrack(track);
      setView("actions");
      setSubmitting(false);
      setCachedVideoId(null);
    }
  }
  const isLiked = useLibraryStore((s) =>
    activeTrack ? s.likedIds.has(activeTrack.videoId) : false,
  );
  const localPlaylists = useLibraryStore((s) => s.localPlaylists);
  const downloaded = useLibraryStore((s) =>
    activeTrack
      ? s.downloadedTracks.find((d) => d.videoId === activeTrack.videoId)
      : undefined,
  );
  const toggleLike = useLibraryStore((s) => s.toggleLike);
  const startDownload = useLibraryStore((s) => s.startDownload);
  const deleteDownload = useLibraryStore((s) => s.deleteDownload);
  const removeCachedTrack = useLibraryStore((s) => s.removeCachedTrack);
  const createPlaylist = useLibraryStore((s) => s.createPlaylist);
  const addToPlaylist = useLibraryStore((s) => s.addToPlaylist);
  const removeFromPlaylist = useLibraryStore((s) => s.removeFromPlaylist);
  const playNext = usePlayerStore((s) => s.playNext);
  const addToQueue = usePlayerStore((s) => s.addToQueue);
  const startRadioFromTrack = usePlayerStore((s) => s.startRadioFromTrack);
  const showToast = useUiStore((s) => s.showToast);
  const tokens = useThemeTokens();
  useEffect(() => {
    sessionRef.current++;
    if (!track) return;
    let active = true;
    void getCachedEntry(track.videoId)
      .then((entry) => {
        if (active) setCachedVideoId(entry ? track.videoId : null);
      })
      .catch(() => {
        if (active) setCachedVideoId(null);
      });
    return () => {
      active = false;
    };
  }, [track]);
  const isCached = Boolean(track && cachedVideoId === activeTrack?.videoId);
  const closeAll = () => {
    onClose();
  };
  if (!activeTrack) return null;
  const linkedArtists = activeTrack.artists.filter(
    (a): a is { id: string; name: string } => Boolean(a.id),
  );
  const handleCreateAndAdd = async () => {
    if (submittingRef.current) return;
    const trimmed = newPlaylistState.get().trim();
    if (!trimmed) return;
    const currentSession = sessionRef.current;
    submittingRef.current = true;
    setSubmitting(true);
    try {
      const id = await createPlaylist(trimmed);
      await addToPlaylist(id, activeTrack);
      if (currentSession === sessionRef.current) closeAll();
      showToast({ message: `Saved to "${trimmed}"`, tone: "success" });
    } catch {
      showToast({
        message: "Unable to save track to playlist.",
        tone: "error",
      });
    } finally {
      submittingRef.current = false;
      if (currentSession === sessionRef.current) setSubmitting(false);
    }
  };
  const handleAddExisting = async (targetPlaylistId: number, name: string) => {
    if (submittingRef.current) return;
    const currentSession = sessionRef.current;
    submittingRef.current = true;
    setSubmitting(true);
    try {
      await addToPlaylist(targetPlaylistId, activeTrack);
      if (currentSession === sessionRef.current) closeAll();
      showToast({ message: `Added to "${name}"`, tone: "success" });
    } catch {
      showToast({ message: "Unable to add track to playlist.", tone: "error" });
    } finally {
      submittingRef.current = false;
      if (currentSession === sessionRef.current) setSubmitting(false);
    }
  };
  return (
    <ComposeModalSheet visible={Boolean(track)} onDismiss={closeAll}>
      <Column modifiers={[fillMaxWidth(), padding(0, 0, 0, 12)]}>
        <Row
          horizontalArrangement={{ spacedBy: 12 }}
          verticalAlignment="center"
          modifiers={[fillMaxWidth(), padding(16, 0, 16, 14)]}
        >
          <RNHostView matchContents>
            <View className="h-12 w-12 overflow-hidden rounded-xl bg-surface-elevated">
              <ExpoImage
                source={{
                  uri: activeTrack.artworkThumbUrl || activeTrack.artworkUrl,
                }}
                className="h-full w-full"
                contentFit="cover"
              />
            </View>
          </RNHostView>
          <Column modifiers={[weight(1)]}>
            <Text
              color={tokens.foreground}
              maxLines={1}
              overflow="ellipsis"
              style={{ typography: "titleMedium", fontWeight: "700" }}
            >
              {activeTrack.title}
            </Text>
            <Text
              color={tokens.muted}
              maxLines={1}
              overflow="ellipsis"
              style={{ typography: "bodySmall" }}
            >
              {activeTrack.artistNames}
            </Text>
          </Column>
          <RNHostView matchContents>
            <Pressable
              onPress={closeAll}
              accessibilityRole="button"
              accessibilityLabel="Close song options"
              hitSlop={4}
              className="h-10 w-10 items-center justify-center rounded-full bg-surface-elevated active:opacity-75"
            >
              <X size={16} color={tokens.secondary} />
            </Pressable>
          </RNHostView>
        </Row>
        <HorizontalDivider color={tokens.border} />
        {view === "playlists" ? (
          <Column
            verticalArrangement={{ spacedBy: 12 }}
            modifiers={[
              fillMaxWidth(),
              paddingAll(16),
              scrollDismissesKeyboard(),
              verticalScroll(),
            ]}
          >
            <Text
              color={tokens.foreground}
              style={{ typography: "titleSmall", fontWeight: "700" }}
            >
              Add to Local Playlist
            </Text>
            <Row
              horizontalArrangement={{ spacedBy: 8 }}
              verticalAlignment="center"
              modifiers={[fillMaxWidth()]}
            >
              <OutlinedTextField
                value={newPlaylistState}
                singleLine
                keyboardOptions={{ imeAction: "done" }}
                keyboardActions={{ onDone: () => void handleCreateAndAdd() }}
                colors={composeFieldColors(tokens)}
                modifiers={[weight(1)]}
              >
                <OutlinedTextField.Placeholder>
                  <Text color={tokens.muted}>New playlist name...</Text>
                </OutlinedTextField.Placeholder>
              </OutlinedTextField>
              <Button
                enabled={!submitting}
                onClick={() => void handleCreateAndAdd()}
                colors={{
                  containerColor: tokens.primary,
                  contentColor: tokens.primaryForeground,
                }}
              >
                <Text style={{ fontWeight: "700" }}>
                  {submitting ? "Saving..." : "Create"}
                </Text>
              </Button>
            </Row>
            {localPlaylists.map((pl) => (
              <PlaylistRow
                key={pl.id}
                name={pl.name}
                trackCount={pl.trackCount}
                enabled={!submitting}
                containerColor={tokens.surfaceElevated}
                contentColor={tokens.foreground}
                mutedColor={tokens.muted}
                onPress={() => {
                  void handleAddExisting(pl.id, pl.name);
                }}
              />
            ))}
            <TextButton
              enabled={!submitting}
              onClick={() => setView("actions")}
              colors={{ contentColor: tokens.secondary }}
              modifiers={[fillMaxWidth()]}
            >
              <Text>Back to actions</Text>
            </TextButton>
          </Column>
        ) : view === "artists" ? (
          <Column
            verticalArrangement={{ spacedBy: 4 }}
            modifiers={[fillMaxWidth(), padding(0, 8, 0, 8), verticalScroll()]}
          >
            {linkedArtists.map((artist) => (
              <SheetActionRow
                key={artist.id}
                icon={<UserRound size={20} color={tokens.secondary} />}
                label={artist.name}
                textColor={tokens.foreground}
                surfaceColor={tokens.surface}
                onPress={() => {
                  closeAll();
                  onBeforeNavigate?.();
                  router.push({
                    pathname: "/artist/[id]",
                    params: { id: artist.id },
                  });
                }}
              />
            ))}
            <TextButton
              onClick={() => setView("actions")}
              colors={{ contentColor: tokens.secondary }}
              modifiers={[fillMaxWidth()]}
            >
              <Text>Back to actions</Text>
            </TextButton>
          </Column>
        ) : (
          <Column modifiers={[fillMaxWidth(), verticalScroll()]}>
            <SheetActionRow
              icon={
                <Heart
                  size={20}
                  color={isLiked ? tokens.primary : tokens.foreground}
                  fill={isLiked ? tokens.primary : "transparent"}
                />
              }
              label={isLiked ? "Remove from Liked Songs" : "Like Moment"}
              textColor={tokens.foreground}
              surfaceColor={tokens.surface}
              onPress={() => {
                closeAll();
                void toggleLike(activeTrack)
                  .then((liked) =>
                    showToast({
                      message: liked
                        ? "Saved to Liked Songs"
                        : "Removed from Liked Songs",
                      tone: "neutral",
                    }),
                  )
                  .catch(() =>
                    showToast({
                      message: "Unable to update like.",
                      tone: "error",
                    }),
                  );
              }}
            />
            <SheetActionRow
              icon={<ListPlus size={20} color={tokens.foreground} />}
              label="Play Next"
              textColor={tokens.foreground}
              surfaceColor={tokens.surface}
              onPress={() => {
                playNext(activeTrack);
                closeAll();
                showToast({ message: "Playing next", tone: "neutral" });
              }}
            />
            <SheetActionRow
              icon={<ListEnd size={20} color={tokens.foreground} />}
              label="Add to Queue"
              textColor={tokens.foreground}
              surfaceColor={tokens.surface}
              onPress={() => {
                addToQueue(activeTrack);
                closeAll();
                showToast({ message: "Added to queue", tone: "neutral" });
              }}
            />
            <SheetActionRow
              icon={<Radio size={20} color={tokens.primary} />}
              label="Start Moment Radio"
              textColor={tokens.foreground}
              surfaceColor={tokens.surface}
              onPress={() => {
                void startRadioFromTrack(activeTrack);
                closeAll();
              }}
            />
            {queueContext ? (
              <>
                <HorizontalDivider color={tokens.border} />
                {queueContext.index > 0 ? (
                  <>
                    <SheetActionRow
                      icon={
                        <ArrowUpToLine size={20} color={tokens.foreground} />
                      }
                      label="Move to Top of Queue"
                      textColor={tokens.foreground}
                      surfaceColor={tokens.surface}
                      onPress={() => {
                        queueContext.onReorder(queueContext.index, 0);
                        closeAll();
                      }}
                    />
                    <SheetActionRow
                      icon={<ArrowUp size={20} color={tokens.foreground} />}
                      label="Move Up"
                      textColor={tokens.foreground}
                      surfaceColor={tokens.surface}
                      onPress={() => {
                        queueContext.onReorder(
                          queueContext.index,
                          queueContext.index - 1,
                        );
                        closeAll();
                      }}
                    />
                  </>
                ) : null}
                {queueContext.index < queueContext.length - 1 ? (
                  <SheetActionRow
                    icon={<ArrowDown size={20} color={tokens.foreground} />}
                    label="Move Down"
                    textColor={tokens.foreground}
                    surfaceColor={tokens.surface}
                    onPress={() => {
                      queueContext.onReorder(
                        queueContext.index,
                        queueContext.index + 1,
                      );
                      closeAll();
                    }}
                  />
                ) : null}
                {!queueContext.isCurrent ? (
                  <SheetActionRow
                    icon={<Trash2 size={20} color={tokens.danger} />}
                    label="Remove from Queue"
                    textColor={tokens.danger}
                    surfaceColor={tokens.surface}
                    onPress={() => {
                      queueContext.onRemove(queueContext.index);
                      closeAll();
                    }}
                  />
                ) : null}
              </>
            ) : null}
            <HorizontalDivider color={tokens.border} />
            <SheetActionRow
              icon={<Plus size={20} color={tokens.foreground} />}
              label="Add to Playlist"
              textColor={tokens.foreground}
              surfaceColor={tokens.surface}
              onPress={() => {
                newPlaylistState.set("");
                setView("playlists");
              }}
            />
            {typeof playlistId === "number" && Number.isFinite(playlistId) ? (
              <SheetActionRow
                icon={<Trash2 size={20} color={tokens.danger} />}
                label="Remove from this Playlist"
                textColor={tokens.danger}
                surfaceColor={tokens.surface}
                onPress={() => {
                  closeAll();
                  void removeFromPlaylist(
                    playlistId,
                    activeTrack.videoId,
                  ).catch(() =>
                    showToast({
                      message: "Unable to remove from playlist.",
                      tone: "error",
                    }),
                  );
                }}
              />
            ) : null}
            <SheetActionRow
              icon={<Share2 size={20} color={tokens.foreground} />}
              label="Share Song"
              textColor={tokens.foreground}
              surfaceColor={tokens.surface}
              onPress={() => {
                closeAll();
                void shareTrack(activeTrack).catch(() => {});
              }}
            />
            {onOpenSleepTimer ? (
              <SheetActionRow
                icon={
                  <Moon
                    size={20}
                    color={
                      sleepTimerActive ? tokens.primary : tokens.foreground
                    }
                  />
                }
                label={
                  sleepTimerActive ? "Sleep Timer (Active)" : "Sleep Timer"
                }
                textColor={tokens.foreground}
                surfaceColor={tokens.surface}
                onPress={() => {
                  closeAll();
                  onOpenSleepTimer();
                }}
              />
            ) : null}
            {downloaded ? (
              <SheetActionRow
                icon={<Trash2 size={20} color={tokens.danger} />}
                label="Remove Offline Download"
                textColor={tokens.danger}
                surfaceColor={tokens.surface}
                onPress={() => {
                  closeAll();
                  void deleteDownload(
                    activeTrack.videoId,
                    downloaded.download.localUri,
                  )
                    .then(() =>
                      showToast({
                        message: "Removed offline download",
                        tone: "neutral",
                      }),
                    )
                    .catch(() =>
                      showToast({
                        message: "Unable to remove download.",
                        tone: "error",
                      }),
                    );
                }}
              />
            ) : (
              <SheetActionRow
                icon={<Download size={20} color={tokens.foreground} />}
                label="Download for Offline"
                textColor={tokens.foreground}
                surfaceColor={tokens.surface}
                onPress={() => {
                  closeAll();
                  showToast({
                    message: "Downloading for offline...",
                    tone: "info",
                  });
                  void startDownload(activeTrack).then((result) => {
                    if (result.ok) {
                      showToast({
                        message: "Downloaded for offline",
                        tone: "success",
                      });
                      return;
                    }
                    if (result.error)
                      showToast({ message: result.error, tone: "error" });
                  });
                }}
              />
            )}
            {isCached ? (
              <SheetActionRow
                icon={<Trash2 size={20} color={tokens.danger} />}
                label="Remove from Cache"
                textColor={tokens.danger}
                surfaceColor={tokens.surface}
                onPress={() => {
                  closeAll();
                  void removeCachedTrack(activeTrack.videoId)
                    .then(() =>
                      showToast({
                        message: "Removed from cache",
                        tone: "neutral",
                      }),
                    )
                    .catch(() =>
                      showToast({
                        message: "Unable to remove from cache.",
                        tone: "error",
                      }),
                    );
                }}
              />
            ) : null}
            {linkedArtists.length > 0 || activeTrack.album?.id ? (
              <HorizontalDivider color={tokens.border} />
            ) : null}
            {linkedArtists.length === 1 ? (
              <SheetActionRow
                icon={<UserRound size={20} color={tokens.secondary} />}
                label={`Go to Artist (${linkedArtists[0].name})`}
                textColor={tokens.foreground}
                surfaceColor={tokens.surface}
                onPress={() => {
                  const id = linkedArtists[0].id;
                  closeAll();
                  onBeforeNavigate?.();
                  router.push({
                    pathname: "/artist/[id]",
                    params: { id },
                  });
                }}
              />
            ) : linkedArtists.length > 1 ? (
              <SheetActionRow
                icon={<UserRound size={20} color={tokens.secondary} />}
                label="Go to Artist"
                trailing={
                  <Row
                    horizontalArrangement={{ spacedBy: 4 }}
                    verticalAlignment="center"
                  >
                    <Text
                      color={tokens.muted}
                      style={{ typography: "labelMedium" }}
                    >
                      {`${linkedArtists.length} artists`}
                    </Text>
                    <RNHostView matchContents>
                      <ChevronRight size={16} color={tokens.secondary} />
                    </RNHostView>
                  </Row>
                }
                textColor={tokens.foreground}
                surfaceColor={tokens.surface}
                onPress={() => setView("artists")}
              />
            ) : null}
            {activeTrack.album?.id ? (
              <SheetActionRow
                icon={<Disc3 size={20} color={tokens.secondary} />}
                label={`Go to Album (${activeTrack.album.name})`}
                textColor={tokens.foreground}
                surfaceColor={tokens.surface}
                onPress={() => {
                  const id = activeTrack.album?.id;
                  closeAll();
                  if (id) {
                    onBeforeNavigate?.();
                    router.push({
                      pathname: "/album/[id]",
                      params: { id },
                    });
                  }
                }}
              />
            ) : null}
          </Column>
        )}
      </Column>
    </ComposeModalSheet>
  );
}
function PlaylistRow({
  name,
  trackCount,
  enabled,
  containerColor,
  contentColor,
  mutedColor,
  onPress,
}: {
  name: string;
  trackCount: number;
  enabled: boolean;
  containerColor: string;
  contentColor: string;
  mutedColor: string;
  onPress: () => void;
}) {
  return (
    <ListItem
      colors={{
        containerColor,
        contentColor,
        supportingContentColor: mutedColor,
      }}
      modifiers={
        enabled ? [fillMaxWidth(), clickable(onPress)] : [fillMaxWidth()]
      }
    >
      <ListItem.HeadlineContent>
        <Text style={{ fontWeight: "600" }}>{name}</Text>
      </ListItem.HeadlineContent>
      <ListItem.TrailingContent>
        <Text color={mutedColor} style={{ typography: "labelMedium" }}>
          {formatTrackCount(trackCount)}
        </Text>
      </ListItem.TrailingContent>
    </ListItem>
  );
}
