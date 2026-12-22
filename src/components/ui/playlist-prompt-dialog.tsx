import {
  AlertDialog,
  Column,
  OutlinedTextField,
  Text,
  TextButton,
  useNativeState,
} from "@expo/ui/jetpack-compose";
import { fillMaxWidth } from "@expo/ui/jetpack-compose/modifiers";
import { useRef, useState } from "react";
import {
  ComposeOverlayHost,
  composeFieldColors,
} from "@/components/ui/compose-host";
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
  const latestRef = useRef(initialValue);
  const submittingRef = useRef(false);
  const [submitting, setSubmitting] = useState(false);
  const handleSave = async (raw = latestRef.current) => {
    if (submittingRef.current) return;
    const cleaned = raw.trim();
    if (!cleaned) return;
    submittingRef.current = true;
    setSubmitting(true);
    try {
      await onSubmit(cleaned);
    } catch {
      useUiStore.getState().showToast({
        message: "Unable to save playlist right now.",
        tone: "error",
      });
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  };
  return (
    <ComposeOverlayHost>
      <AlertDialog
        onDismissRequest={submitting ? () => {} : onDismiss}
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
            modifiers={[fillMaxWidth()]}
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
              onValueChange={(val) => {
                latestRef.current = val;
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
