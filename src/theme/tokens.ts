import {
  createContext,
  createElement,
  useContext,
  useMemo,
  type ReactNode,
} from "react";
import { useCSSVariable } from "uniwind";
export const lightSteelPalette = {
  bright_snow: {
    DEFAULT: "#F8F9FA",
    100: "#29323A",
    200: "#536475",
    300: "#8496A8",
    400: "#BFC8D1",
    500: "#F8F9FA",
    600: "#FAFBFC",
    700: "#FBFCFC",
    800: "#FDFDFD",
    900: "#FEFEFE",
  },
  platinum: {
    DEFAULT: "#E9ECEF",
    100: "#282F37",
    200: "#505F6E",
    300: "#7C8EA0",
    400: "#B3BEC8",
    500: "#E9ECEF",
    600: "#EEF1F3",
    700: "#F3F4F6",
    800: "#F7F8F9",
    900: "#FBFBFC",
  },
  alabaster_grey: {
    DEFAULT: "#DEE2E6",
    100: "#272D34",
    200: "#4E5B67",
    300: "#788899",
    400: "#ABB6C0",
    500: "#DEE2E6",
    600: "#E5E9EC",
    700: "#ECEEF1",
    800: "#F2F4F5",
    900: "#F9F9FA",
  },
  pale_slate: {
    DEFAULT: "#CED4DA",
    100: "#242A30",
    200: "#495561",
    300: "#6D7F91",
    400: "#9DA9B5",
    500: "#CED4DA",
    600: "#D7DCE1",
    700: "#E1E5E9",
    800: "#EBEEF0",
    900: "#F5F6F8",
  },
  steel_slate: {
    DEFAULT: "#ADB5BD",
    100: "#202428",
    200: "#404850",
    300: "#616D79",
    400: "#85919D",
    500: "#ADB5BD",
    600: "#BDC4CA",
    700: "#CED3D8",
    800: "#DEE1E5",
    900: "#EFF0F2",
  },
  slate_grey: {
    DEFAULT: "#6C757D",
    100: "#161819",
    200: "#2C2F32",
    300: "#41474B",
    400: "#575E64",
    500: "#6C757D",
    600: "#899199",
    700: "#A7ADB2",
    800: "#C4C8CC",
    900: "#E2E4E5",
  },
  iron_grey: {
    DEFAULT: "#495057",
    100: "#0E1011",
    200: "#1D2022",
    300: "#2B2F34",
    400: "#3A3F45",
    500: "#495057",
    600: "#68727D",
    700: "#8C959F",
    800: "#B2B9BF",
    900: "#D9DCDF",
  },
  gunmetal: {
    DEFAULT: "#343A40",
    100: "#0B0C0D",
    200: "#15171A",
    300: "#202327",
    400: "#2A2F34",
    500: "#343A40",
    600: "#58626C",
    700: "#7D8995",
    800: "#A9B0B8",
    900: "#D4D8DC",
  },
  shadow_grey: {
    DEFAULT: "#212529",
    100: "#070808",
    200: "#0E0F11",
    300: "#141719",
    400: "#1B1F22",
    500: "#212529",
    600: "#49525B",
    700: "#6F7D8B",
    800: "#9FA8B2",
    900: "#CFD4D8",
  },
} as const;
export const lightColors = {
  primary: lightSteelPalette.gunmetal.DEFAULT,
  secondary: lightSteelPalette.slate_grey.DEFAULT,
  accent: lightSteelPalette.gunmetal.DEFAULT,
  background: lightSteelPalette.bright_snow.DEFAULT,
  surface: lightSteelPalette.bright_snow.DEFAULT,
  surfaceElevated: lightSteelPalette.platinum.DEFAULT,
  textPrimary: lightSteelPalette.shadow_grey.DEFAULT,
  textSecondary: lightSteelPalette.iron_grey.DEFAULT,
  border: lightSteelPalette.pale_slate.DEFAULT,
  borderStrong: lightSteelPalette.steel_slate.DEFAULT,
  onPrimary: lightSteelPalette.bright_snow.DEFAULT,
  success: "#287A50",
  error: "#C23D3D",
  warning: "#A16A20",
  info: "#3E719E",
} as const;
export const darkColors = {
  primary: lightSteelPalette.bright_snow.DEFAULT,
  secondary: lightSteelPalette.steel_slate.DEFAULT,
  accent: lightSteelPalette.bright_snow.DEFAULT,
  background: lightSteelPalette.shadow_grey.DEFAULT,
  surface: lightSteelPalette.gunmetal.DEFAULT,
  surfaceElevated: lightSteelPalette.iron_grey.DEFAULT,
  textPrimary: lightSteelPalette.bright_snow.DEFAULT,
  textSecondary: lightSteelPalette.steel_slate.DEFAULT,
  border: lightSteelPalette.iron_grey.DEFAULT,
  borderStrong: lightSteelPalette.slate_grey.DEFAULT,
  onPrimary: lightSteelPalette.shadow_grey.DEFAULT,
  success: "#70C995",
  error: "#F07878",
  warning: "#E3B568",
  info: "#82B6DE",
} as const;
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
  textPrimary: string;
  secondary: string;
  muted: string;
  textSecondary: string;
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
const FALLBACK_DARK_TOKENS: ThemeTokens = {
  background: darkColors.background,
  surface: darkColors.surface,
  surfaceElevated: darkColors.surfaceElevated,
  foreground: darkColors.textPrimary,
  textPrimary: darkColors.textPrimary,
  secondary: darkColors.secondary,
  muted: darkColors.textSecondary,
  textSecondary: darkColors.textSecondary,
  border: darkColors.border,
  borderStrong: darkColors.borderStrong,
  primary: darkColors.primary,
  primaryForeground: darkColors.onPrimary,
  onPrimary: darkColors.onPrimary,
  accent: darkColors.accent,
  momentSoft: lightSteelPalette.iron_grey.DEFAULT,
  danger: darkColors.error,
  error: darkColors.error,
  success: darkColors.success,
  warning: darkColors.warning,
  info: darkColors.info,
  scrim: "rgba(33, 37, 41, 0.72)",
  onMedia: lightSteelPalette.bright_snow.DEFAULT,
};
function asColor(value: string | number | undefined, fallback: string): string {
  return typeof value === "string" ? value : fallback;
}
function buildThemeTokens(values: (string | number | undefined)[]): ThemeTokens {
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
    textPrimary: foreground,
    secondary: asColor(values[4], FALLBACK_DARK_TOKENS.secondary),
    muted,
    textSecondary: muted,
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
  return createElement(ThemeTokensContext.Provider, { value: tokens }, children);
}
export function useThemeTokens(): ThemeTokens {
  return useContext(ThemeTokensContext) ?? FALLBACK_DARK_TOKENS;
}
