import { Column, HorizontalDivider, Text } from "@expo/ui/jetpack-compose";
import { fillMaxWidth, padding } from "@expo/ui/jetpack-compose/modifiers";
import { Pencil, Play, Shuffle, Trash2 } from "lucide-react-native";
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
  if (!playlist) return null;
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
            {playlist.name}
          </Text>
          <Text color={tokens.muted} style={{ typography: "bodySmall" }}>
            {formatTrackCount(playlist.trackCount)}
          </Text>
        </Column>
        <HorizontalDivider color={tokens.border} />
        {onPlay && playlist.trackCount > 0 ? (
          <SheetActionRow
            icon={<Play size={20} color={tokens.foreground} />}
            label="Play Playlist"
            textColor={tokens.foreground}
            surfaceColor={tokens.surface}
            onPress={() => {
              onClose();
              onPlay(playlist);
            }}
          />
        ) : null}
        {onShuffle && playlist.trackCount > 0 ? (
          <SheetActionRow
            icon={<Shuffle size={20} color={tokens.foreground} />}
            label="Shuffle Playlist"
            textColor={tokens.foreground}
            surfaceColor={tokens.surface}
            onPress={() => {
              onClose();
              onShuffle(playlist);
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
            onRename(playlist);
          }}
        />
        <SheetActionRow
          icon={<Trash2 size={20} color={tokens.danger} />}
          label="Delete Playlist"
          textColor={tokens.danger}
          surfaceColor={tokens.surface}
          onPress={() => {
            onClose();
            onDelete(playlist);
          }}
        />
      </Column>
    </ComposeModalSheet>
  );
}
