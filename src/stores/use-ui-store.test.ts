import { beforeEach, describe, expect, test } from "bun:test";
import { useUiStore } from "./use-ui-store";
describe("useUiStore", () => {
  beforeEach(() => {
    useUiStore.setState({ dialog: null, toast: null });
  });
  test("opens and dismisses branded dialogs", () => {
    useUiStore.getState().showDialog({ title: "Clear?", message: "Confirm" });
    expect(useUiStore.getState().dialog?.title).toBe("Clear?");
    useUiStore.getState().dismissDialog();
    expect(useUiStore.getState().dialog).toBeNull();
  });
  test("ignores stale toast dismissal ids", () => {
    useUiStore.getState().showToast({ message: "First" });
    const firstId = useUiStore.getState().toast?.id;
    useUiStore.getState().showToast({ message: "Second", tone: "success" });
    useUiStore.getState().dismissToast(firstId);
    expect(useUiStore.getState().toast?.message).toBe("Second");
    useUiStore.getState().dismissToast(useUiStore.getState().toast?.id);
    expect(useUiStore.getState().toast).toBeNull();
  });
});
