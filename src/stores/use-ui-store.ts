import { create } from "zustand";
export type ToastTone = "neutral" | "success" | "error" | "warning" | "info";
export type DialogConfig = {
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  destructive?: boolean;
  onConfirm?: () => void;
  onCancel?: () => void;
};
export type ToastItem = {
  id: number;
  message: string;
  tone: ToastTone;
  actionLabel?: string;
  onAction?: () => void;
  durationMs: number;
};
type UiState = {
  dialog: DialogConfig | null;
  toast: ToastItem | null;
  showDialog: (config: DialogConfig) => void;
  dismissDialog: () => void;
  showToast: (
    input: Omit<ToastItem, "id" | "durationMs" | "tone"> & {
      tone?: ToastTone;
      durationMs?: number;
    },
  ) => void;
  dismissToast: (id?: number) => void;
};
const ACTION_TOAST_DURATION_MS = 4200;
const DEFAULT_TOAST_DURATION_MS = 2800;
let nextToastId = 1;
export const useUiStore = create<UiState>((set) => ({
  dialog: null,
  toast: null,
  showDialog: (dialog) => set({ dialog }),
  dismissDialog: () => set({ dialog: null }),
  showToast: ({
    message,
    tone = "neutral",
    actionLabel,
    onAction,
    durationMs = actionLabel
      ? ACTION_TOAST_DURATION_MS
      : DEFAULT_TOAST_DURATION_MS,
  }) =>
    set({
      toast: {
        id: nextToastId++,
        message,
        tone,
        actionLabel,
        onAction,
        durationMs,
      },
    }),
  dismissToast: (id) =>
    set((state) =>
      !state.toast || (id !== undefined && state.toast.id !== id)
        ? state
        : { toast: null },
    ),
}));
