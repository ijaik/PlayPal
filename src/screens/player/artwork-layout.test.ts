/// <reference types="bun" />
import { describe, expect, test } from "bun:test";
import { computePlayerArtworkSize } from "./artwork-layout";
describe("computePlayerArtworkSize", () => {
  test("clamps artwork square to available height on compact viewports", () => {
    expect(
      computePlayerArtworkSize({
        containerWidth: 320,
        containerHeight: 260,
        windowWidth: 360,
        windowHeight: 760,
        verticalPadding: 16,
      }),
    ).toBe(244);
  });
  test("caps at maxSize when plenty of space is available", () => {
    expect(
      computePlayerArtworkSize({
        containerWidth: 372,
        containerHeight: 420,
        windowWidth: 412,
        windowHeight: 914,
        verticalPadding: 32,
      }),
    ).toBe(340);
  });
  test("uses conservative pre-layout fallback before onLayout fires", () => {
    expect(
      computePlayerArtworkSize({
        containerWidth: 0,
        containerHeight: 0,
        windowWidth: 360,
        windowHeight: 760,
        verticalPadding: 16,
      }),
    ).toBe(243);
  });
  test("never goes negative on tiny containers", () => {
    expect(
      computePlayerArtworkSize({
        containerWidth: 300,
        containerHeight: 10,
        windowWidth: 360,
        windowHeight: 760,
        verticalPadding: 24,
      }),
    ).toBe(0);
  });
});
