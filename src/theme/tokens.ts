import {
  createContext,
  createElement,
  useContext,
  useMemo,
  type ReactNode,
} from "react";
import { useCSSVariable } from "uniwind";
const COLOR_VAR_NAMES: string[] = [
  "--color-background",
  "--color-surface",
  "--color-surface-elevated",
  "--color-foreground",
  "--color-muted",
  "--color-border",
  "--color-primary",
  "--color-primary-foreground",
  "--color-moment",
  "--color-moment-soft",
  "--color-danger",
  "--color-success",
  "--color-warning",
  "--color-info",
  "--color-scrim",
  "--color-media-badge",
  "--color-on-media",
];
export type ThemeTokens = {
  background: string;
  surface: string;
  surfaceElevated: string;
  foreground: string;
  muted: string;
  border: string;
  primary: string;
  primaryForeground: string;
  moment: string;
  momentSoft: string;
  danger: string;
  success: string;
  warning: string;
  info: string;
  scrim: string;
  mediaBadge: string;
  onMedia: string;
};
const FALLBACK_DARK_TOKENS: ThemeTokens = {
  background: "#111111",
  surface: "#1c1c1c",
  surfaceElevated: "#282828",
  foreground: "#f5f5f2",
  muted: "#a3a3a3",
  border: "#343434",
  primary: "#f0f0ed",
  primaryForeground: "#111111",
  moment: "#f0f0ed",
  momentSoft: "#282828",
  danger: "#f07878",
  success: "#70c995",
  warning: "#e3b568",
  info: "#82b6de",
  scrim: "rgba(0, 0, 0, 0.7)",
  mediaBadge: "rgba(0, 0, 0, 0.8)",
  onMedia: "#ffffff",
};
function asColor(value: string | number | undefined, fallback: string): string {
  return typeof value === "string" ? value : fallback;
}
function buildThemeTokens(values: (string | number | undefined)[]): ThemeTokens {
  return {
    background: asColor(values[0], FALLBACK_DARK_TOKENS.background),
    surface: asColor(values[1], FALLBACK_DARK_TOKENS.surface),
    surfaceElevated: asColor(values[2], FALLBACK_DARK_TOKENS.surfaceElevated),
    foreground: asColor(values[3], FALLBACK_DARK_TOKENS.foreground),
    muted: asColor(values[4], FALLBACK_DARK_TOKENS.muted),
    border: asColor(values[5], FALLBACK_DARK_TOKENS.border),
    primary: asColor(values[6], FALLBACK_DARK_TOKENS.primary),
    primaryForeground: asColor(values[7], FALLBACK_DARK_TOKENS.primaryForeground),
    moment: asColor(values[8], FALLBACK_DARK_TOKENS.moment),
    momentSoft: asColor(values[9], FALLBACK_DARK_TOKENS.momentSoft),
    danger: asColor(values[10], FALLBACK_DARK_TOKENS.danger),
    success: asColor(values[11], FALLBACK_DARK_TOKENS.success),
    warning: asColor(values[12], FALLBACK_DARK_TOKENS.warning),
    info: asColor(values[13], FALLBACK_DARK_TOKENS.info),
    scrim: asColor(values[14], FALLBACK_DARK_TOKENS.scrim),
    mediaBadge: asColor(values[15], FALLBACK_DARK_TOKENS.mediaBadge),
    onMedia: asColor(values[16], FALLBACK_DARK_TOKENS.onMedia),
  };
}
const ThemeTokensContext = createContext<ThemeTokens | null>(null);
export function ThemeTokensProvider({ children }: { children: ReactNode }) {
  const values = useCSSVariable(COLOR_VAR_NAMES);
  const tokens = useMemo(() => buildThemeTokens(values), [values]);
  return createElement(ThemeTokensContext.Provider, { value: tokens }, children);
}
export function useThemeTokens(): ThemeTokens {
  return useContext(ThemeTokensContext) ?? FALLBACK_DARK_TOKENS;
}
