export function computePlayerArtworkSize({
  containerWidth,
  containerHeight,
  windowWidth,
  windowHeight,
  verticalPadding,
  maxSize = 340,
}: {
  containerWidth: number;
  containerHeight: number;
  windowWidth: number;
  windowHeight: number;
  verticalPadding: number;
  maxSize?: number;
}): number {
  if (containerWidth > 0 && containerHeight > 0) {
    const availableHeight = Math.max(0, containerHeight - verticalPadding);
    return Math.max(
      0,
      Math.floor(Math.min(maxSize, containerWidth, availableHeight)),
    );
  }
  const estWidth = Math.max(0, windowWidth - 40);
  const estHeight = Math.max(0, Math.round(windowHeight * 0.32));
  return Math.max(0, Math.floor(Math.min(maxSize, estWidth, estHeight)));
}
