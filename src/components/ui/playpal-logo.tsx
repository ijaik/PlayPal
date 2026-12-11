import { useId } from 'react';
import { Text, View } from 'react-native';
import Svg, { Defs, Ellipse, G, LinearGradient, Path, Stop } from 'react-native-svg';
import { useCSSVariable } from 'uniwind';
type PlayPalLogoProps = {
  size?: number;
  color?: string;
  noteColor?: string;
  className?: string;
};
export function PlayPalLogo({
  size = 32,
  color,
  noteColor,
  className,
}: PlayPalLogoProps) {
  const gradId = `playpalNoteGrad-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const foreground = useCSSVariable('--color-foreground');
  const handStroke = color ?? (typeof foreground === 'string' ? foreground : '#F6F3FF');
  const noteStroke = noteColor ?? `url(#${gradId})`;
  return (
    <View className={`items-center justify-center ${className ?? ''}`}>
      <Svg width={size} height={size} viewBox="0 0 1024 1024" fill="none">
        <Defs>
          <LinearGradient id={gradId} x1="15%" y1="0%" x2="85%" y2="100%">
            <Stop offset="0%" stopColor="#FFC266" />
            <Stop offset="52%" stopColor="#FF5E7E" />
            <Stop offset="100%" stopColor="#9B5CFF" />
          </LinearGradient>
        </Defs>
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
            <Ellipse cx={533} cy={464} rx={92} ry={66} transform="rotate(-24 533 464)" />
            <Path d="M 621.2 446.7 L 621.2 174 C 621.2 162 631 159 640 166 C 692 206 751 254 751 320 C 751 344 745 366 733 384" />
          </G>
        </G>
      </Svg>
    </View>
  );
}
type PlayPalWordmarkProps = {
  size?: 'sm' | 'md' | 'lg';
  showTagline?: boolean;
  className?: string;
};
export function PlayPalWordmark({
  size = 'md',
  showTagline = false,
  className,
}: PlayPalWordmarkProps) {
  const logoSize = size === 'lg' ? 38 : size === 'sm' ? 24 : 30;
  const titleSizeClass =
    size === 'lg' ? 'text-2xl' : size === 'sm' ? 'text-base' : 'text-xl';
  return (
    <View className={`flex-row items-center gap-2.5 ${className ?? ''}`}>
      <PlayPalLogo size={logoSize} />
      <View>
        <Text className={`font-extrabold tracking-tight text-foreground ${titleSizeClass}`}>
          Play<Text className="text-primary">Pal</Text>
        </Text>
        {showTagline ? (
          <Text className="text-[11px] font-medium tracking-wide text-muted">
            PLAY A MOMENT
          </Text>
        ) : null}
      </View>
    </View>
  );
}
