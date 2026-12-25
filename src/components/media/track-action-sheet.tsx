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
import { useCallback, useEffect, useRef, useState } from "react";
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
import { getLocalDownloadUri } from "@/services/storage/database";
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
export function TrackActionSheet(props: TrackActionSheetProps) {
  const { onClose, track } = props;
  const [activeTrack, setActiveTrack] = useState<Track | null>(track);
  const [lastVideoId, setLastVideoId] = useState<string | undefined>(
    track?.videoId,
  );
  const pendingNavRef = useRef<(() => void) | null>(null);
  if (track?.videoId !== lastVideoId) {
    setLastVideoId(track?.videoId);
    if (track) setActiveTrack(track);
  } else if (track && track !== activeTrack) {
    setActiveTrack(track);
  }
  useEffect(() => {
    if (track) pendingNavRef.current = null;
  }, [track]);
  const handleNavigate = useCallback(
    (navigate: () => void) => {
      pendingNavRef.current = navigate;
      onClose();
    },
    [onClose],
  );
  const handleHidden = useCallback(() => {
    setActiveTrack(null);
    const navigate = pendingNavRef.current;
    pendingNavRef.current = null;
    navigate?.();
  }, []);
  if (!activeTrack) return null;
  return (
    <TrackActionSheetBody
      {...props}
      visible={Boolean(track)}
      activeTrack={activeTrack}
      onHidden={handleHidden}
      onNavigate={handleNavigate}
    />
  );
}
function TrackActionSheetBody({
  visible,
  activeTrack,
  onHidden,
  onNavigate,
  onClose,
  onOpenSleepTimer,
  sleepTimerActive = false,
  onBeforeNavigate,
  playlistId,
  queueContext,
}: TrackActionSheetProps & {
  visible: boolean;
  activeTrack: Track;
  onHidden: () => void;
  onNavigate: (navigate: () => void) => void;
}) {
  const [view, setView] = useState<"actions" | "playlists" | "artists">(
    "actions",
  );
  const [lastVideoId, setLastVideoId] = useState<string>(activeTrack.videoId);
  const newPlaylistState = useNativeState("");
  const submittingRef = useRef(false);
  const sessionRef = useRef(0);
  const [submitting, setSubmitting] = useState(false);
  const [inlineError, setInlineError] = useState<string | null>(null);
  const [cachedVideoId, setCachedVideoId] = useState<string | null>(null);
  const [downloadedUri, setDownloadedUri] = useState<{
    videoId: string;
    uri: string;
  } | null>(null);
  if (activeTrack.videoId !== lastVideoId) {
    setLastVideoId(activeTrack.videoId);
    setView("actions");
    setSubmitting(false);
    setInlineError(null);
    setCachedVideoId(null);
    setDownloadedUri(null);
  }
  const isLiked = useLibraryStore((s) => s.likedIds.has(activeTrack.videoId));
  const localPlaylists = useLibraryStore((s) => s.localPlaylists);
  const isDownloaded = useLibraryStore((s) =>
    s.downloadedIds.has(activeTrack.videoId),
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
    if (!visible) return;
    let active = true;
    void getCachedEntry(activeTrack.videoId)
      .then((entry) => {
        if (active) setCachedVideoId(entry ? activeTrack.videoId : null);
      })
      .catch(() => {
        if (active) setCachedVideoId(null);
      });
    void getLocalDownloadUri(activeTrack.videoId)
      .then((uri) => {
        if (active)
          setDownloadedUri(uri ? { videoId: activeTrack.videoId, uri } : null);
      })
      .catch(() => {
        if (active) setDownloadedUri(null);
      });
    return () => {
      active = false;
    };
  }, [visible, activeTrack.videoId]);
  const isCached = cachedVideoId === activeTrack.videoId;
  const linkedArtists = activeTrack.artists.filter(
    (a): a is { id: string; name: string } => Boolean(a.id),
  );
  const runPlaylistMutation = async (
    work: () => Promise<string>,
    fallbackError: string,
  ) => {
    if (submittingRef.current) return;
    const currentSession = sessionRef.current;
    submittingRef.current = true;
    setSubmitting(true);
    setInlineError(null);
    try {
      const successMessage = await work();
      if (currentSession === sessionRef.current) onClose();
      showToast({ message: successMessage, tone: "success" });
    } catch {
      if (currentSession === sessionRef.current) setInlineError(fallbackError);
    } finally {
      submittingRef.current = false;
      if (currentSession === sessionRef.current) setSubmitting(false);
    }
  };
  const handleCreateAndAdd = () => {
    const trimmed = newPlaylistState.get().trim();
    if (!trimmed) {
      setInlineError("Enter a playlist name.");
      return;
    }
    void runPlaylistMutation(async () => {
      const id = await createPlaylist(trimmed);
      await addToPlaylist(id, activeTrack);
      return `Saved to "${trimmed}"`;
    }, "Unable to save track to playlist.");
  };
  const handleAddExisting = (targetPlaylistId: number, name: string) => {
    void runPlaylistMutation(async () => {
      await addToPlaylist(targetPlaylistId, activeTrack);
      return `Added to "${name}"`;
    }, "Unable to add track to playlist.");
  };
  return (
    <ComposeModalSheet
      visible={visible}
      onDismiss={onClose}
      onHidden={onHidden}
      initialFullyExpanded
    >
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
                recyclingKey={activeTrack.videoId}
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
              onPress={onClose}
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
                keyboardActions={{ onDone: handleCreateAndAdd }}
                colors={composeFieldColors(tokens)}
                modifiers={[weight(1)]}
              >
                <OutlinedTextField.Placeholder>
                  <Text color={tokens.muted}>New playlist name...</Text>
                </OutlinedTextField.Placeholder>
              </OutlinedTextField>
              <Button
                enabled={!submitting}
                onClick={handleCreateAndAdd}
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
            {inlineError ? (
              <Text color={tokens.error} style={{ typography: "bodySmall" }}>
                {inlineError}
              </Text>
            ) : null}
            {localPlaylists.map((pl) => (
              <PlaylistRow
                key={pl.id}
                name={pl.name}
                trackCount={pl.trackCount}
                enabled={!submitting}
                containerColor={tokens.surfaceElevated}
                contentColor={tokens.foreground}
                mutedColor={tokens.muted}
                onPress={() => handleAddExisting(pl.id, pl.name)}
              />
            ))}
            <TextButton
              enabled={!submitting}
              onClick={() => {
                setInlineError(null);
                setView("actions");
              }}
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
                onPress={() =>
                  onNavigate(() => {
                    onBeforeNavigate?.();
                    router.push({
                      pathname: "/artist/[id]",
                      params: { id: artist.id },
                    });
                  })
                }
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
                onClose();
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
                onClose();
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
                onClose();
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
                onClose();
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
                        onClose();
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
                        onClose();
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
                      onClose();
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
                      onClose();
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
                setInlineError(null);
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
                  onClose();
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
                onClose();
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
                  onClose();
                  onOpenSleepTimer();
                }}
              />
            ) : null}
            {isDownloaded ? (
              <SheetActionRow
                icon={<Trash2 size={20} color={tokens.danger} />}
                label="Remove Offline Download"
                textColor={tokens.danger}
                surfaceColor={tokens.surface}
                onPress={() => {
                  onClose();
                  void deleteDownload(
                    activeTrack.videoId,
                    downloadedUri?.videoId === activeTrack.videoId
                      ? downloadedUri.uri
                      : undefined,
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
                  onClose();
                  showToast({
                    message: "Downloading for offline...",
                    tone: "info",
                  });
                  void startDownload(activeTrack).then((result) => {
                    if (result.ok && !result.skipped) {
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
                  onClose();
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
                  onNavigate(() => {
                    onBeforeNavigate?.();
                    router.push({
                      pathname: "/artist/[id]",
                      params: { id },
                    });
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
                  if (!id) return;
                  onNavigate(() => {
                    onBeforeNavigate?.();
                    router.push({
                      pathname: "/album/[id]",
                      params: { id },
                    });
                  });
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
