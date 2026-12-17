import { describe, expect, mock, test } from "bun:test";
import fs from "node:fs";
import path from "node:path";
mock.module("uniwind", () => ({
  useCSSVariable: () => [],
}));
const { darkColors, lightColors, lightSteelPalette } = await import("./tokens");
function extractVariantVars(css: string, variant: "light" | "dark"): Map<string, string> {
  const match = css.match(new RegExp(`@variant\\s+${variant}\\s*\\{([\\s\\S]*?)\\}`, "m"));
  if (!match) {
    throw new Error(`Missing @variant ${variant} block in global.css`);
  }
  const vars = new Map<string, string>();
  for (const lineMatch of match[1].matchAll(/(--color-[a-z-]+)\s*:\s*([^;]+);/g)) {
    vars.set(lineMatch[1], lineMatch[2].trim());
  }
  return vars;
}
describe("Light Steel theme tokens", () => {
  test("lightColors and darkColors match PRODUCT.md Light Steel values", () => {
    expect(lightColors).toEqual({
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
    });
    expect(darkColors).toEqual({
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
    });
  });
  test("global.css light and dark variants define identical CSS variables matching Light Steel", () => {
    const css = fs.readFileSync(path.resolve(import.meta.dir, "../global.css"), "utf8");
    const lightVars = extractVariantVars(css, "light");
    const darkVars = extractVariantVars(css, "dark");
    expect([...lightVars.keys()].sort()).toEqual([...darkVars.keys()].sort());
    expect(lightVars.get("--color-background")).toBe(lightColors.background);
    expect(lightVars.get("--color-surface")).toBe(lightColors.surface);
    expect(lightVars.get("--color-surface-elevated")).toBe(lightColors.surfaceElevated);
    expect(lightVars.get("--color-foreground")).toBe(lightColors.textPrimary);
    expect(lightVars.get("--color-secondary")).toBe(lightColors.secondary);
    expect(lightVars.get("--color-muted")).toBe(lightColors.textSecondary);
    expect(lightVars.get("--color-border")).toBe(lightColors.border);
    expect(lightVars.get("--color-border-strong")).toBe(lightColors.borderStrong);
    expect(lightVars.get("--color-primary")).toBe(lightColors.primary);
    expect(lightVars.get("--color-primary-foreground")).toBe(lightColors.onPrimary);
    expect(lightVars.get("--color-accent")).toBe(lightColors.accent);
    expect(lightVars.get("--color-success")).toBe(lightColors.success);
    expect(lightVars.get("--color-danger")).toBe(lightColors.error);
    expect(lightVars.get("--color-warning")).toBe(lightColors.warning);
    expect(lightVars.get("--color-info")).toBe(lightColors.info);
    expect(darkVars.get("--color-background")).toBe(darkColors.background);
    expect(darkVars.get("--color-surface")).toBe(darkColors.surface);
    expect(darkVars.get("--color-surface-elevated")).toBe(darkColors.surfaceElevated);
    expect(darkVars.get("--color-foreground")).toBe(darkColors.textPrimary);
    expect(darkVars.get("--color-secondary")).toBe(darkColors.secondary);
    expect(darkVars.get("--color-muted")).toBe(darkColors.textSecondary);
    expect(darkVars.get("--color-border")).toBe(darkColors.border);
    expect(darkVars.get("--color-border-strong")).toBe(darkColors.borderStrong);
    expect(darkVars.get("--color-primary")).toBe(darkColors.primary);
    expect(darkVars.get("--color-primary-foreground")).toBe(darkColors.onPrimary);
    expect(darkVars.get("--color-accent")).toBe(darkColors.accent);
    expect(darkVars.get("--color-success")).toBe(darkColors.success);
    expect(darkVars.get("--color-danger")).toBe(darkColors.error);
    expect(darkVars.get("--color-warning")).toBe(darkColors.warning);
    expect(darkVars.get("--color-info")).toBe(darkColors.info);
  });
});
