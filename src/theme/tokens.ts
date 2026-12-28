import {
  createContext,
  createElement,
  use,
  useMemo,
  type ReactNode,
} from "react";
import { useCSSVariable } from "uniwind";
const COLOR_VAR_NAMES: string[] = [
  "--color-background",
  "--color-surface",
  "--color-surface-elevated",
  "--color-foreground",
  "--color-secondary",
  "--color-muted",
  "--color-border",
  "--color-border-strong",
  "--color-primary",
  "--color-primary-foreground",
  "--color-accent",
  "--color-moment-soft",
  "--color-danger",
  "--color-success",
  "--color-warning",
  "--color-info",
  "--color-scrim",
  "--color-on-media",
];
type ThemeTokens = {
  background: string;
  surface: string;
  surfaceElevated: string;
  foreground: string;
  secondary: string;
  muted: string;
  border: string;
  borderStrong: string;
  primary: string;
  primaryForeground: string;
  onPrimary: string;
  accent: string;
  momentSoft: string;
  danger: string;
  error: string;
  success: string;
  warning: string;
  info: string;
  scrim: string;
  onMedia: string;
};
export const FALLBACK_DARK_TOKENS: ThemeTokens = {
  background: "#212529",
  surface: "#343A40",
  surfaceElevated: "#495057",
  foreground: "#F8F9FA",
  secondary: "#ADB5BD",
  muted: "#ADB5BD",
  border: "#495057",
  borderStrong: "#6C757D",
  primary: "#F8F9FA",
  primaryForeground: "#212529",
  onPrimary: "#212529",
  accent: "#F8F9FA",
  momentSoft: "#495057",
  danger: "#F07878",
  error: "#F07878",
  success: "#70C995",
  warning: "#E3B568",
  info: "#82B6DE",
  scrim: "rgba(33, 37, 41, 0.72)",
  onMedia: "#F8F9FA",
};
function asColor(value: string | number | undefined, fallback: string): string {
  return typeof value === "string" ? value : fallback;
}
function buildThemeTokens(
  values: (string | number | undefined)[],
): ThemeTokens {
  const foreground = asColor(values[3], FALLBACK_DARK_TOKENS.foreground);
  const muted = asColor(values[5], FALLBACK_DARK_TOKENS.muted);
  const primaryForeground = asColor(
    values[9],
    FALLBACK_DARK_TOKENS.primaryForeground,
  );
  const danger = asColor(values[12], FALLBACK_DARK_TOKENS.danger);
  return {
    background: asColor(values[0], FALLBACK_DARK_TOKENS.background),
    surface: asColor(values[1], FALLBACK_DARK_TOKENS.surface),
    surfaceElevated: asColor(values[2], FALLBACK_DARK_TOKENS.surfaceElevated),
    foreground,
    secondary: asColor(values[4], FALLBACK_DARK_TOKENS.secondary),
    muted,
    border: asColor(values[6], FALLBACK_DARK_TOKENS.border),
    borderStrong: asColor(values[7], FALLBACK_DARK_TOKENS.borderStrong),
    primary: asColor(values[8], FALLBACK_DARK_TOKENS.primary),
    primaryForeground,
    onPrimary: primaryForeground,
    accent: asColor(values[10], FALLBACK_DARK_TOKENS.accent),
    momentSoft: asColor(values[11], FALLBACK_DARK_TOKENS.momentSoft),
    danger,
    error: danger,
    success: asColor(values[13], FALLBACK_DARK_TOKENS.success),
    warning: asColor(values[14], FALLBACK_DARK_TOKENS.warning),
    info: asColor(values[15], FALLBACK_DARK_TOKENS.info),
    scrim: asColor(values[16], FALLBACK_DARK_TOKENS.scrim),
    onMedia: asColor(values[17], FALLBACK_DARK_TOKENS.onMedia),
  };
}
const ThemeTokensContext = createContext<ThemeTokens | null>(null);
export function ThemeTokensProvider({ children }: { children: ReactNode }) {
  const values = useCSSVariable(COLOR_VAR_NAMES);
  const tokens = useMemo(() => buildThemeTokens(values), [values]);
  return createElement(ThemeTokensContext, { value: tokens }, children);
}
export function useThemeTokens(): ThemeTokens {
  return use(ThemeTokensContext) ?? FALLBACK_DARK_TOKENS;
}
