import {
  Host,
  ModalBottomSheet,
  type MaterialColors,
  type ModalBottomSheetRef,
  type PaddingValuesRecord,
} from "@expo/ui/jetpack-compose";
import { type ModifierConfig } from "@expo/ui/jetpack-compose/modifiers";
import { type ReactNode, useEffect, useMemo, useRef, useState } from "react";
import { StyleSheet } from "react-native";
import { useUniwind } from "uniwind";
import { useThemeTokens } from "@/theme/tokens";
type HexColor = `#${string}`;
function asRgbaHex(color: string, fallback: HexColor): HexColor {
  return color.startsWith("#") ? (color as HexColor) : fallback;
}
export function useComposeTheme(): {
  colorScheme: "light" | "dark";
  colorOverrides: Partial<MaterialColors>;
} {
  const { theme } = useUniwind();
  const tokens = useThemeTokens();
  const colorScheme = theme === "light" ? "light" : "dark";
  const colorOverrides = useMemo<Partial<MaterialColors>>(
    () => ({
      background: asRgbaHex(tokens.background, "#111111"),
      onBackground: asRgbaHex(tokens.foreground, "#F5F5F2"),
      surface: asRgbaHex(tokens.surface, "#1C1C1C"),
      onSurface: asRgbaHex(tokens.foreground, "#F5F5F2"),
      surfaceVariant: asRgbaHex(tokens.surfaceElevated, "#282828"),
      onSurfaceVariant: asRgbaHex(tokens.muted, "#A3A3A3"),
      surfaceContainer: asRgbaHex(tokens.surface, "#1C1C1C"),
      surfaceContainerLow: asRgbaHex(tokens.surface, "#1C1C1C"),
      surfaceContainerLowest: asRgbaHex(tokens.background, "#111111"),
      surfaceContainerHigh: asRgbaHex(tokens.surfaceElevated, "#282828"),
      surfaceContainerHighest: asRgbaHex(tokens.surfaceElevated, "#282828"),
      primary: asRgbaHex(tokens.primary, "#F0F0ED"),
      onPrimary: asRgbaHex(tokens.primaryForeground, "#111111"),
      secondary: asRgbaHex(tokens.muted, "#A3A3A3"),
      onSecondary: asRgbaHex(tokens.primaryForeground, "#111111"),
      secondaryContainer: asRgbaHex(tokens.momentSoft, "#282828"),
      onSecondaryContainer: asRgbaHex(tokens.foreground, "#F5F5F2"),
      outline: asRgbaHex(tokens.border, "#343434"),
      outlineVariant: asRgbaHex(tokens.border, "#343434"),
      error: asRgbaHex(tokens.danger, "#F07878"),
      onError: asRgbaHex(tokens.primaryForeground, "#111111"),
    }),
    [tokens],
  );
  return { colorScheme, colorOverrides };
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
  skipPartiallyExpanded = true,
  showDragHandle = true,
  contentWindowInsets,
  modifiers,
  children,
}: {
  visible: boolean;
  onDismiss: () => void;
  skipPartiallyExpanded?: boolean;
  showDragHandle?: boolean;
  contentWindowInsets?: PaddingValuesRecord;
  modifiers?: ModifierConfig[];
  children: ReactNode;
}) {
  const tokens = useThemeTokens();
  const sheetRef = useRef<ModalBottomSheetRef>(null);
  const [mounted, setMounted] = useState(visible);
  if (visible && !mounted) {
    setMounted(true);
  }
  useEffect(() => {
    if (visible || !mounted) {
      return;
    }
    let cancelled = false;
    if (!sheetRef.current) {
      const t = setTimeout(() => {
        if (!cancelled) setMounted(false);
      }, 0);
      return () => {
        cancelled = true;
        clearTimeout(t);
      };
    }
    void sheetRef.current.hide().then(() => {
      if (!cancelled) setMounted(false);
    });
    return () => {
      cancelled = true;
    };
  }, [visible, mounted]);
  if (!mounted) {
    return null;
  }
  return (
    <ComposeOverlayHost>
      <ModalBottomSheet
        ref={sheetRef}
        onDismissRequest={onDismiss}
        skipPartiallyExpanded={skipPartiallyExpanded}
        showDragHandle={showDragHandle}
        containerColor={tokens.surface}
        contentColor={tokens.foreground}
        scrimColor={tokens.scrim}
        contentWindowInsets={contentWindowInsets}
        modifiers={modifiers}
      >
        {children}
      </ModalBottomSheet>
    </ComposeOverlayHost>
  );
}
