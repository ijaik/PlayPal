import { useEffect } from "react";
import { useSharedValue, type SharedValue } from "react-native-reanimated";
import { useProgressStore } from "@/stores/use-progress-store";
export function useProgressRatioSharedValue(
  durationSV?: SharedValue<number>,
): SharedValue<number> {
  const ratioSV = useSharedValue(0);
  useEffect(() => {
    const sync = (state: { currentTime: number; duration: number }) => {
      if (durationSV) durationSV.set(state.duration);
      ratioSV.set(
        state.duration > 0
          ? Math.min(1, Math.max(0, state.currentTime / state.duration))
          : 0,
      );
    };
    sync(useProgressStore.getState());
    return useProgressStore.subscribe(sync);
  }, [durationSV, ratioSV]);
  return ratioSV;
}
