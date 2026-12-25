import {
  Host,
  ModalBottomSheet,
  type MaterialColors,
  type ModalBottomSheetRef,
} from "@expo/ui/jetpack-compose";
import { type ReactNode, useEffect, useMemo, useRef, useState } from "react";
import { StyleSheet } from "react-native";
import { useUniwind } from "uniwind";
import { useThemeTokens } from "@/theme/tokens";
type HexColor = `#${string}`;
type ThemeTokens = ReturnType<typeof useThemeTokens>;
function useComposeTheme(): {
  colorScheme: "light" | "dark";
  colorOverrides: Partial<MaterialColors>;
} {
  const { theme } = useUniwind();
  const tokens = useThemeTokens();
  const colorScheme = theme === "light" ? "light" : "dark";
  const colorOverrides = useMemo<Partial<MaterialColors>>(
    () => ({
      background: tokens.background as HexColor,
      onBackground: tokens.foreground as HexColor,
      surface: tokens.surface as HexColor,
      onSurface: tokens.foreground as HexColor,
      surfaceVariant: tokens.surfaceElevated as HexColor,
      onSurfaceVariant: tokens.muted as HexColor,
      surfaceContainer: tokens.surface as HexColor,
      surfaceContainerLow: tokens.surface as HexColor,
      surfaceContainerLowest: tokens.background as HexColor,
      surfaceContainerHigh: tokens.surfaceElevated as HexColor,
      surfaceContainerHighest: tokens.surfaceElevated as HexColor,
      primary: tokens.primary as HexColor,
      onPrimary: tokens.primaryForeground as HexColor,
      secondary: tokens.secondary as HexColor,
      onSecondary: tokens.onPrimary as HexColor,
      secondaryContainer: tokens.momentSoft as HexColor,
      onSecondaryContainer: tokens.foreground as HexColor,
      outline: tokens.borderStrong as HexColor,
      outlineVariant: tokens.border as HexColor,
      error: tokens.error as HexColor,
      onError: tokens.onPrimary as HexColor,
    }),
    [tokens],
  );
  return { colorScheme, colorOverrides };
}
export function composeFieldColors(tokens: ThemeTokens) {
  return {
    focusedTextColor: tokens.foreground,
    unfocusedTextColor: tokens.foreground,
    cursorColor: tokens.primary,
    focusedIndicatorColor: tokens.primary,
    unfocusedIndicatorColor: tokens.borderStrong,
    focusedContainerColor: tokens.surfaceElevated,
    unfocusedContainerColor: tokens.surfaceElevated,
    focusedPlaceholderColor: tokens.muted,
    unfocusedPlaceholderColor: tokens.muted,
  };
}
export function composeListColors(tokens: ThemeTokens, selected = false) {
  return {
    containerColor: selected ? tokens.momentSoft : tokens.surface,
    contentColor: tokens.foreground,
    supportingContentColor: tokens.muted,
  };
}
export function composeRadioColors(tokens: ThemeTokens) {
  return {
    selectedColor: tokens.primary,
    unselectedColor: tokens.muted,
  };
}
export function composeSwitchColors(tokens: ThemeTokens) {
  return {
    checkedThumbColor: tokens.primaryForeground,
    checkedTrackColor: tokens.primary,
    uncheckedThumbColor: tokens.muted,
    uncheckedTrackColor: tokens.surfaceElevated,
    uncheckedBorderColor: tokens.border,
  };
}
export function ComposeOverlayHost({ children }: { children: ReactNode }) {
  const { colorScheme, colorOverrides } = useComposeTheme();
  return (
    <Host
      colorScheme={colorScheme}
      colorOverrides={colorOverrides}
      style={StyleSheet.absoluteFill}
      pointerEvents="none"
    >
      {children}
    </Host>
  );
}
export function ComposeInlineHost({ children }: { children: ReactNode }) {
  const { colorScheme, colorOverrides } = useComposeTheme();
  return (
    <Host
      matchContents={{ vertical: true }}
      style={{ width: "100%" }}
      colorScheme={colorScheme}
      colorOverrides={colorOverrides}
    >
      {children}
    </Host>
  );
}
export function ComposeModalSheet({
  visible,
  onDismiss,
  onHidden,
  initialFullyExpanded = false,
  children,
}: {
  visible: boolean;
  onDismiss: () => void;
  onHidden?: () => void;
  initialFullyExpanded?: boolean;
  children: ReactNode;
}) {
  const tokens = useThemeTokens();
  const sheetRef = useRef<ModalBottomSheetRef>(null);
  const onHiddenRef = useRef(onHidden);
  const pendingHiddenRef = useRef(false);
  useEffect(() => {
    onHiddenRef.current = onHidden;
  }, [onHidden]);
  const [sheetState, setSheetState] = useState({
    mounted: visible,
    generation: 0,
  });
  const [prevVisible, setPrevVisible] = useState(visible);
  if (visible !== prevVisible) {
    setPrevVisible(visible);
    if (visible) {
      setSheetState((prev) => ({
        mounted: true,
        generation: prev.mounted ? prev.generation + 1 : prev.generation,
      }));
    }
  }
  useEffect(() => {
    if (visible) {
      pendingHiddenRef.current = false;
      return;
    }
    if (!sheetState.mounted) {
      if (pendingHiddenRef.current) {
        pendingHiddenRef.current = false;
        onHiddenRef.current?.();
      }
      return;
    }
    let cancelled = false;
    const finish = () => {
      if (!cancelled) {
        pendingHiddenRef.current = true;
        setSheetState((prev) => ({ ...prev, mounted: false }));
      }
    };
    if (!sheetRef.current) {
      const t = setTimeout(finish, 0);
      return () => {
        cancelled = true;
        clearTimeout(t);
      };
    }
    void sheetRef.current.hide().then(finish, finish);
    return () => {
      cancelled = true;
    };
  }, [visible, sheetState.mounted]);
  if (!sheetState.mounted) {
    return null;
  }
  return (
    <ComposeOverlayHost>
      <ModalBottomSheet
        key={sheetState.generation}
        ref={sheetRef}
        onDismissRequest={onDismiss}
        initialFullyExpanded={initialFullyExpanded}
        showDragHandle
        containerColor={tokens.surface}
        contentColor={tokens.foreground}
        scrimColor={tokens.scrim}
      >
        {children}
      </ModalBottomSheet>
    </ComposeOverlayHost>
  );
}
