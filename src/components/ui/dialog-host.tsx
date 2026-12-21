import { AlertDialog, Text, TextButton } from "@expo/ui/jetpack-compose";
import { ComposeOverlayHost } from "@/components/ui/compose-host";
import { useUiStore } from "@/stores/use-ui-store";
import { useThemeTokens } from "@/theme/tokens";
export function DialogHost() {
  const dialog = useUiStore((s) => s.dialog);
  const dismissDialog = useUiStore((s) => s.dismissDialog);
  const tokens = useThemeTokens();
  if (!dialog) return null;
  const handleCancel = () => {
    const cb = dialog.onCancel;
    dismissDialog();
    cb?.();
  };
  const handleConfirm = () => {
    const cb = dialog.onConfirm;
    dismissDialog();
    cb?.();
  };
  return (
    <ComposeOverlayHost>
      <AlertDialog
        onDismissRequest={handleCancel}
        colors={{
          containerColor: tokens.surface,
          titleContentColor: tokens.foreground,
          textContentColor: tokens.muted,
        }}
      >
        <AlertDialog.Title>
          <Text>{dialog.title}</Text>
        </AlertDialog.Title>
        <AlertDialog.Text>
          <Text color={tokens.muted}>{dialog.message}</Text>
        </AlertDialog.Text>
        {dialog.cancelLabel ? (
          <AlertDialog.DismissButton>
            <TextButton
              onClick={handleCancel}
              colors={{ contentColor: tokens.muted }}
            >
              <Text>{dialog.cancelLabel}</Text>
            </TextButton>
          </AlertDialog.DismissButton>
        ) : null}
        <AlertDialog.ConfirmButton>
          <TextButton
            onClick={handleConfirm}
            colors={{
              contentColor: dialog.destructive ? tokens.danger : tokens.primary,
            }}
          >
            <Text style={{ fontWeight: "700" }}>
              {dialog.confirmLabel ?? "OK"}
            </Text>
          </TextButton>
        </AlertDialog.ConfirmButton>
      </AlertDialog>
    </ComposeOverlayHost>
  );
}
