import { usePanGesture } from "react-native-gesture-handler";
import {
  useReducedMotion,
  withSpring,
  type SharedValue,
} from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";
import { project, rubberband, SPRING_SNAP } from "@/lib/motion";
export function useHorizontalSkipGesture({
  dragX,
  maxDrag,
  projectedThreshold,
  distanceThreshold,
  failOffsetY,
  onSkipNext,
  onSkipPrev,
}: {
  dragX: SharedValue<number>;
  maxDrag: number;
  projectedThreshold: number;
  distanceThreshold: number;
  failOffsetY: number;
  onSkipNext: () => void;
  onSkipPrev: () => void;
}) {
  const reduced = useReducedMotion();
  return usePanGesture({
    maxPointers: 1,
    activeOffsetX: [-18, 18],
    failOffsetY: [-failOffsetY, failOffsetY],
    onUpdate: (e) => {
      if (!reduced) dragX.set(rubberband(e.translationX, maxDrag, 0.5));
    },
    onDeactivate: (e) => {
      const projected = e.translationX + project(e.velocityX, 0.99);
      dragX.set(
        reduced ? 0 : withSpring(0, { ...SPRING_SNAP, velocity: e.velocityX }),
      );
      if (e.canceled) return;
      if (
        projected < -projectedThreshold ||
        e.translationX < -distanceThreshold
      )
        scheduleOnRN(onSkipNext);
      else if (
        projected > projectedThreshold ||
        e.translationX > distanceThreshold
      )
        scheduleOnRN(onSkipPrev);
    },
  });
}
