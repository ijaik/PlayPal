import { useCSSVariable } from "uniwind";
const COLOR_VAR_NAMES = [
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
] as const;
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
function asColor(value: string | number | undefined, fallback: string): string {
  return typeof value === "string" ? value : fallback;
}
export function useThemeTokens(): ThemeTokens {
  const values = useCSSVariable([...COLOR_VAR_NAMES]);
  return {
    background: asColor(values[0], "#111111"),
    surface: asColor(values[1], "#1c1c1c"),
    surfaceElevated: asColor(values[2], "#282828"),
    foreground: asColor(values[3], "#f5f5f2"),
    muted: asColor(values[4], "#a3a3a3"),
    border: asColor(values[5], "#343434"),
    primary: asColor(values[6], "#f0f0ed"),
    primaryForeground: asColor(values[7], "#111111"),
    moment: asColor(values[8], "#f0f0ed"),
    momentSoft: asColor(values[9], "#282828"),
    danger: asColor(values[10], "#f07878"),
    success: asColor(values[11], "#70c995"),
    warning: asColor(values[12], "#e3b568"),
    info: asColor(values[13], "#82b6de"),
    scrim: asColor(values[14], "rgba(0, 0, 0, 0.7)"),
    mediaBadge: asColor(values[15], "rgba(0, 0, 0, 0.8)"),
    onMedia: asColor(values[16], "#ffffff"),
  };
}
