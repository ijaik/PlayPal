import Svg, { Defs, LinearGradient, Rect, Stop } from "react-native-svg";
import { View } from "react-native";
export function FadeEdgeMask({
  edge,
  color,
  height = 28,
}: {
  edge: "top" | "bottom";
  color: string;
  height?: number;
}) {
  const gradId = `fade-${edge}`;
  return (
    <View
      pointerEvents="none"
      style={{
        position: "absolute",
        left: 0,
        right: 0,
        height,
        top: edge === "top" ? 0 : undefined,
        bottom: edge === "bottom" ? 0 : undefined,
        zIndex: 10,
      }}
    >
      <Svg width="100%" height="100%" preserveAspectRatio="none">
        <Defs>
          <LinearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
            <Stop
              offset="0"
              stopColor={color}
              stopOpacity={edge === "top" ? 1 : 0}
            />
            <Stop
              offset="1"
              stopColor={color}
              stopOpacity={edge === "top" ? 0 : 1}
            />
          </LinearGradient>
        </Defs>
        <Rect x="0" y="0" width="100%" height="100%" fill={`url(#${gradId})`} />
      </Svg>
    </View>
  );
}
