import { Text, View } from "react-native";
import Svg, { Ellipse, G, Path } from "react-native-svg";
import { cn } from "@/lib/cn";
import { useThemeTokens } from "@/theme/tokens";
type PlayPalLogoProps = {
  size?: number;
  color?: string;
  noteColor?: string;
  className?: string;
};
export function PlayPalLogo({
  size = 34,
  color,
  noteColor,
  className,
}: PlayPalLogoProps) {
  const { foreground } = useThemeTokens();
  const handStroke = color ?? foreground;
  const noteStroke = noteColor ?? handStroke;
  return (
    <View className={cn("shrink-0 items-center justify-center", className)}>
      <Svg width={size} height={size} viewBox="0 0 1024 1024" fill="none">
        <G
          transform="translate(512 512) scale(0.84) translate(-512 -512)"
          fill="none"
          strokeWidth={46}
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <G stroke={handStroke}>
            <Path d="M 359 856 C 349 780 313 722 271 654 C 229 586 221 502 221 396 C 221 346 271 338 289 386 C 319 466 359 568 441 598 C 501 620 605 616 701 616" />
            <Path d="M 701 678 L 701 516 C 701 462 753 456 769 510 C 793 591 811 672 797 736 C 785 790 737 806 649 756" />
            <Path d="M 683 773 L 683 856" />
          </G>
          <G stroke={noteStroke}>
            <Ellipse
              cx={533}
              cy={464}
              rx={92}
              ry={66}
              transform="rotate(-24 533 464)"
            />
            <Path d="M 621.2 446.7 L 621.2 174 C 621.2 162 631 159 640 166 C 692 206 751 254 751 320 C 751 344 745 366 733 384" />
          </G>
        </G>
      </Svg>
    </View>
  );
}
type PlayPalWordmarkProps = {
  size?: "sm" | "md" | "lg";
  showTagline?: boolean;
  className?: string;
};
export function PlayPalWordmark({
  size = "md",
  showTagline = false,
  className,
}: PlayPalWordmarkProps) {
  const logoSize = size === "lg" ? 58 : size === "sm" ? 38 : 48;
  const titleSizeClass =
    size === "lg" ? "text-2xl" : size === "sm" ? "text-lg" : "text-xl";
  return (
    <View className={cn("min-w-0 flex-row items-center", className)}>
      <PlayPalLogo size={logoSize} />
      <View className="min-w-0 shrink">
        <Text
          numberOfLines={1}
          className={cn(
            "font-extrabold leading-tight tracking-tight text-foreground",
            titleSizeClass,
          )}
        >
          Play<Text className="text-primary">Pal</Text>
        </Text>
        {showTagline ? (
          <Text
            numberOfLines={1}
            className="text-micro font-semibold leading-4 tracking-wide text-muted"
          >
            PLAY YOUR MOMENT
          </Text>
        ) : null}
      </View>
    </View>
  );
}
