import { describe, expect, mock, test } from "bun:test";
mock.module("lucide-react-native", () => ({ Mic2: () => null }));
mock.module("react-native", () => ({
  ActivityIndicator: () => null,
  FlatList: () => null,
  Pressable: () => null,
  ScrollView: () => null,
  Text: () => null,
  View: () => null,
}));
mock.module("react-native-reanimated", () => ({
  useReducedMotion: () => false,
}));
mock.module("@/components/ui/fade-edge-mask", () => ({
  FadeEdgeMask: () => null,
}));
mock.module("@/components/ui/pressable-scale", () => ({
  PressableScale: () => null,
}));
mock.module("@/stores/use-progress-store", () => ({
  useProgressStore: () => 0,
}));
mock.module("@/theme/tokens", () => ({
  useThemeTokens: () => ({}),
}));
const { findActiveLyricIndex } = await import("./lyrics-pane");
describe("findActiveLyricIndex", () => {
  const lines = [{ timeMs: 1000 }, { timeMs: 4000 }, { timeMs: 9000 }];
  test("handles empty, pre-first, exact, between, and past-last timestamps", () => {
    expect(findActiveLyricIndex([], 5)).toBe(-1);
    expect(findActiveLyricIndex(lines, 0.5)).toBe(-1);
    expect(findActiveLyricIndex(lines, 1)).toBe(0);
    expect(findActiveLyricIndex(lines, 3.9)).toBe(0);
    expect(findActiveLyricIndex(lines, 4)).toBe(1);
    expect(findActiveLyricIndex(lines, 7.5)).toBe(1);
    expect(findActiveLyricIndex(lines, 20)).toBe(2);
  });
});
