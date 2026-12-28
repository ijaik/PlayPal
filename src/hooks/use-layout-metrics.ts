import { useWindowDimensions } from "react-native";
export const SIDE_RAIL_WIDTH = 88;
export function useLayoutMetrics() {
  const { width, height, fontScale } = useWindowDimensions();
  const isExpanded = width >= 600;
  const isWide = width >= 840;
  const isLargeFont = fontScale > 1.15;
  const cardWidth = isWide ? 176 : isExpanded ? 164 : 152;
  const recentCols = isLargeFont ? 1 : isWide ? 4 : isExpanded ? 3 : 2;
  return {
    width,
    height,
    fontScale,
    isExpanded,
    isWide,
    isLargeFont,
    cardWidth,
    recentCols,
  };
}
