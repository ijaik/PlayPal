import { describe, expect, mock, test } from "bun:test";
import fs from "node:fs";
import path from "node:path";
mock.module("uniwind", () => ({
  useCSSVariable: () => [],
}));
const lightSteelPalette = {
  bright_snow: "#F8F9FA",
  platinum: "#E9ECEF",
  pale_slate: "#CED4DA",
  steel_slate: "#ADB5BD",
  slate_grey: "#6C757D",
  iron_grey: "#495057",
  gunmetal: "#343A40",
  shadow_grey: "#212529",
} as const;
const lightColors = {
  primary: lightSteelPalette.gunmetal,
  secondary: lightSteelPalette.slate_grey,
  accent: lightSteelPalette.gunmetal,
  background: lightSteelPalette.bright_snow,
  surface: lightSteelPalette.bright_snow,
  surfaceElevated: lightSteelPalette.platinum,
  textPrimary: lightSteelPalette.shadow_grey,
  textSecondary: lightSteelPalette.iron_grey,
  border: lightSteelPalette.pale_slate,
  borderStrong: lightSteelPalette.steel_slate,
  onPrimary: lightSteelPalette.bright_snow,
  success: "#287A50",
  error: "#C23D3D",
  warning: "#A16A20",
  info: "#3E719E",
} as const;
const darkColors = {
  primary: lightSteelPalette.bright_snow,
  secondary: lightSteelPalette.steel_slate,
  accent: lightSteelPalette.bright_snow,
  background: lightSteelPalette.shadow_grey,
  surface: lightSteelPalette.gunmetal,
  surfaceElevated: lightSteelPalette.iron_grey,
  textPrimary: lightSteelPalette.bright_snow,
  textSecondary: lightSteelPalette.steel_slate,
  border: lightSteelPalette.iron_grey,
  borderStrong: lightSteelPalette.slate_grey,
  onPrimary: lightSteelPalette.shadow_grey,
  success: "#70C995",
  error: "#F07878",
  warning: "#E3B568",
  info: "#82B6DE",
} as const;
const { FALLBACK_DARK_TOKENS } = await import("./tokens");
function extractVariantVars(
  css: string,
  variant: "light" | "dark",
): Map<string, string> {
  const match = css.match(
    new RegExp(`@variant\\s+${variant}\\s*\\{([\\s\\S]*?)\\}`, "m"),
  );
  if (!match) {
    throw new Error(`Missing @variant ${variant} block in global.css`);
  }
  const vars = new Map<string, string>();
  for (const lineMatch of match[1].matchAll(
    /(--color-[a-z-]+)\s*:\s*([^;]+);/g,
  )) {
    vars.set(lineMatch[1], lineMatch[2].trim());
  }
  return vars;
}
describe("Light Steel theme tokens", () => {
  test("fallback dark tokens match PRODUCT.md Light Steel values", () => {
    expect(FALLBACK_DARK_TOKENS.background).toBe(darkColors.background);
    expect(FALLBACK_DARK_TOKENS.surface).toBe(darkColors.surface);
    expect(FALLBACK_DARK_TOKENS.primary).toBe(darkColors.primary);
    expect(FALLBACK_DARK_TOKENS.onPrimary).toBe(darkColors.onPrimary);
    expect(FALLBACK_DARK_TOKENS.danger).toBe(darkColors.error);
  });
  test("global.css light and dark variants define identical CSS variables matching Light Steel", () => {
    const css = fs.readFileSync(
      path.resolve(import.meta.dir, "../global.css"),
      "utf8",
    );
    const lightVars = extractVariantVars(css, "light");
    const darkVars = extractVariantVars(css, "dark");
    expect([...lightVars.keys()].sort()).toEqual([...darkVars.keys()].sort());
    expect(lightVars.get("--color-background")).toBe(lightColors.background);
    expect(lightVars.get("--color-surface")).toBe(lightColors.surface);
    expect(lightVars.get("--color-surface-elevated")).toBe(
      lightColors.surfaceElevated,
    );
    expect(lightVars.get("--color-foreground")).toBe(lightColors.textPrimary);
    expect(lightVars.get("--color-secondary")).toBe(lightColors.secondary);
    expect(lightVars.get("--color-muted")).toBe(lightColors.textSecondary);
    expect(lightVars.get("--color-border")).toBe(lightColors.border);
    expect(lightVars.get("--color-border-strong")).toBe(
      lightColors.borderStrong,
    );
    expect(lightVars.get("--color-primary")).toBe(lightColors.primary);
    expect(lightVars.get("--color-primary-foreground")).toBe(
      lightColors.onPrimary,
    );
    expect(lightVars.get("--color-accent")).toBe(lightColors.accent);
    expect(lightVars.get("--color-success")).toBe(lightColors.success);
    expect(lightVars.get("--color-danger")).toBe(lightColors.error);
    expect(lightVars.get("--color-warning")).toBe(lightColors.warning);
    expect(lightVars.get("--color-info")).toBe(lightColors.info);
    expect(darkVars.get("--color-background")).toBe(darkColors.background);
    expect(darkVars.get("--color-surface")).toBe(darkColors.surface);
    expect(darkVars.get("--color-surface-elevated")).toBe(
      darkColors.surfaceElevated,
    );
    expect(darkVars.get("--color-foreground")).toBe(darkColors.textPrimary);
    expect(darkVars.get("--color-secondary")).toBe(darkColors.secondary);
    expect(darkVars.get("--color-muted")).toBe(darkColors.textSecondary);
    expect(darkVars.get("--color-border")).toBe(darkColors.border);
    expect(darkVars.get("--color-border-strong")).toBe(darkColors.borderStrong);
    expect(darkVars.get("--color-primary")).toBe(darkColors.primary);
    expect(darkVars.get("--color-primary-foreground")).toBe(
      darkColors.onPrimary,
    );
    expect(darkVars.get("--color-accent")).toBe(darkColors.accent);
    expect(darkVars.get("--color-success")).toBe(darkColors.success);
    expect(darkVars.get("--color-danger")).toBe(darkColors.error);
    expect(darkVars.get("--color-warning")).toBe(darkColors.warning);
    expect(darkVars.get("--color-info")).toBe(darkColors.info);
  });
});
