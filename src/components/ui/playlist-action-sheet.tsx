import { Column, HorizontalDivider, Text } from "@expo/ui/jetpack-compose";
import { fillMaxWidth, padding } from "@expo/ui/jetpack-compose/modifiers";
import { Pencil, Play, Shuffle, Trash2 } from "lucide-react-native";
import { useState } from "react";
import { ComposeModalSheet } from "@/components/ui/compose-host";
import { SheetActionRow } from "@/components/ui/sheet-action-row";
import { formatTrackCount } from "@/lib/format";
import { useThemeTokens } from "@/theme/tokens";
import type { LocalPlaylist } from "@/types/music";
export function PlaylistActionSheet({
  playlist,
  onClose,
  onPlay,
  onShuffle,
  onRename,
  onDelete,
}: {
  playlist: LocalPlaylist | null;
  onClose: () => void;
  onPlay?: (playlist: LocalPlaylist) => void;
  onShuffle?: (playlist: LocalPlaylist) => void;
  onRename: (playlist: LocalPlaylist) => void;
  onDelete: (playlist: LocalPlaylist) => void;
}) {
  const tokens = useThemeTokens();
  const [activePlaylist, setActivePlaylist] = useState<LocalPlaylist | null>(
    playlist,
  );
  const [lastPlaylist, setLastPlaylist] = useState<LocalPlaylist | null>(
    playlist,
  );
  if (playlist !== lastPlaylist) {
    setLastPlaylist(playlist);
    if (playlist) setActivePlaylist(playlist);
  }
  if (!activePlaylist) return null;
  return (
    <ComposeModalSheet visible={Boolean(playlist)} onDismiss={onClose}>
      <Column modifiers={[fillMaxWidth(), padding(0, 0, 0, 12)]}>
        <Column modifiers={[fillMaxWidth(), padding(20, 0, 20, 14)]}>
          <Text
            color={tokens.foreground}
            maxLines={1}
            overflow="ellipsis"
            style={{ typography: "titleMedium", fontWeight: "700" }}
          >
            {activePlaylist.name}
          </Text>
          <Text color={tokens.muted} style={{ typography: "bodySmall" }}>
            {formatTrackCount(activePlaylist.trackCount)}
          </Text>
        </Column>
        <HorizontalDivider color={tokens.border} />
        {onPlay && activePlaylist.trackCount > 0 ? (
          <SheetActionRow
            icon={<Play size={20} color={tokens.foreground} />}
            label="Play Playlist"
            textColor={tokens.foreground}
            surfaceColor={tokens.surface}
            onPress={() => {
              onClose();
              onPlay(activePlaylist);
            }}
          />
        ) : null}
        {onShuffle && activePlaylist.trackCount > 0 ? (
          <SheetActionRow
            icon={<Shuffle size={20} color={tokens.foreground} />}
            label="Shuffle Playlist"
            textColor={tokens.foreground}
            surfaceColor={tokens.surface}
            onPress={() => {
              onClose();
              onShuffle(activePlaylist);
            }}
          />
        ) : null}
        <SheetActionRow
          icon={<Pencil size={20} color={tokens.foreground} />}
          label="Rename Playlist"
          textColor={tokens.foreground}
          surfaceColor={tokens.surface}
          onPress={() => {
            onClose();
            onRename(activePlaylist);
          }}
        />
        <SheetActionRow
          icon={<Trash2 size={20} color={tokens.danger} />}
          label="Delete Playlist"
          textColor={tokens.danger}
          surfaceColor={tokens.surface}
          onPress={() => {
            onClose();
            onDelete(activePlaylist);
          }}
        />
      </Column>
    </ComposeModalSheet>
  );
}
