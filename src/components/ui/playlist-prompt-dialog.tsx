import {
  AlertDialog,
  Column,
  OutlinedTextField,
  Text,
  TextButton,
  useNativeState,
} from "@expo/ui/jetpack-compose";
import {
  fillMaxWidth,
  verticalScroll,
} from "@expo/ui/jetpack-compose/modifiers";
import { useRef, useState } from "react";
import {
  ComposeOverlayHost,
  composeFieldColors,
} from "@/components/ui/compose-host";
import { useLibraryStore } from "@/stores/use-library-store";
import { useUiStore } from "@/stores/use-ui-store";
import { useThemeTokens } from "@/theme/tokens";
type PlaylistPromptDialogProps = {
  visible: boolean;
  title: string;
  description?: string;
  placeholder?: string;
  initialValue?: string;
  submitLabel: string;
  onDismiss: () => void;
  onSubmit: (name: string) => Promise<void> | void;
};
function PromptDialogBody({
  title,
  description,
  placeholder,
  initialValue = "",
  submitLabel,
  onDismiss,
  onSubmit,
}: Omit<PlaylistPromptDialogProps, "visible">) {
  const tokens = useThemeTokens();
  const valueState = useNativeState(initialValue);
  const submittingRef = useRef(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const handleSave = async (raw = valueState.get()) => {
    if (submittingRef.current) return;
    const cleaned = raw.trim();
    if (!cleaned) {
      setError("Enter a playlist name.");
      return;
    }
    setError("");
    submittingRef.current = true;
    setSubmitting(true);
    try {
      await onSubmit(cleaned);
    } catch (err) {
      setError(
        err instanceof Error && err.message
          ? err.message
          : "Unable to save playlist right now.",
      );
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  };
  return (
    <ComposeOverlayHost>
      <AlertDialog
        onDismissRequest={submitting ? () => {} : onDismiss}
        properties={{
          dismissOnBackPress: !submitting,
          dismissOnClickOutside: !submitting,
        }}
        colors={{
          containerColor: tokens.surface,
          titleContentColor: tokens.foreground,
          textContentColor: tokens.muted,
        }}
      >
        <AlertDialog.Title>
          <Text>{title}</Text>
        </AlertDialog.Title>
        <AlertDialog.Text>
          <Column
            verticalArrangement={{ spacedBy: 12 }}
            modifiers={[fillMaxWidth(), verticalScroll()]}
          >
            {description ? (
              <Text color={tokens.muted} style={{ typography: "bodySmall" }}>
                {description}
              </Text>
            ) : null}
            <OutlinedTextField
              value={valueState}
              singleLine
              autoFocus
              keyboardOptions={{ imeAction: "done" }}
              keyboardActions={{
                onDone: (val) => {
                  void handleSave(val);
                },
              }}
              onValueChange={() => {
                if (error) setError("");
              }}
              colors={composeFieldColors(tokens)}
              modifiers={[fillMaxWidth()]}
            >
              {placeholder ? (
                <OutlinedTextField.Placeholder>
                  <Text color={tokens.muted}>{placeholder}</Text>
                </OutlinedTextField.Placeholder>
              ) : null}
            </OutlinedTextField>
            {error ? (
              <Text color={tokens.danger} style={{ typography: "bodySmall" }}>
                {error}
              </Text>
            ) : null}
          </Column>
        </AlertDialog.Text>
        <AlertDialog.DismissButton>
          <TextButton
            enabled={!submitting}
            onClick={onDismiss}
            colors={{ contentColor: tokens.muted }}
          >
            <Text>Cancel</Text>
          </TextButton>
        </AlertDialog.DismissButton>
        <AlertDialog.ConfirmButton>
          <TextButton
            enabled={!submitting}
            onClick={() => {
              void handleSave();
            }}
            colors={{ contentColor: tokens.primary }}
          >
            <Text style={{ fontWeight: "700" }}>{submitLabel}</Text>
          </TextButton>
        </AlertDialog.ConfirmButton>
      </AlertDialog>
    </ComposeOverlayHost>
  );
}
export function PlaylistPromptDialog({
  visible,
  initialValue = "",
  title,
  ...rest
}: PlaylistPromptDialogProps) {
  if (!visible) return null;
  return (
    <PromptDialogBody
      key={`${title}:${initialValue}`}
      title={title}
      initialValue={initialValue}
      {...rest}
    />
  );
}
export function RenamePlaylistDialog({
  playlist,
  onDismiss,
}: {
  playlist: { id: number; name: string } | null;
  onDismiss: () => void;
}) {
  const renamePlaylist = useLibraryStore((s) => s.renamePlaylist);
  const showToast = useUiStore((s) => s.showToast);
  return (
    <PlaylistPromptDialog
      visible={playlist !== null}
      title="Rename Playlist"
      placeholder="Playlist name..."
      initialValue={playlist?.name ?? ""}
      submitLabel="Save"
      onDismiss={onDismiss}
      onSubmit={async (nextName) => {
        if (!playlist) return;
        await renamePlaylist(playlist.id, nextName);
        onDismiss();
        showToast({ message: "Playlist renamed", tone: "success" });
      }}
    />
  );
}
