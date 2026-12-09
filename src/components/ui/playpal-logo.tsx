import React from 'react';
import { Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { useCSSVariable } from 'uniwind';

type PlayPalLogoProps = {
  size?: number;
  color?: string;
  noteColor?: string;
  className?: string;
};

/**
 * Vector rendition of PlayPal's hand-cradling-a-musical-note mark ("Play a moment").
 */
export function PlayPalLogo({
  size = 32,
  color,
  noteColor,
  className,
}: PlayPalLogoProps) {
  const foreground = useCSSVariable('--color-foreground');
  const primary = useCSSVariable('--color-primary');

  const handStroke = color ?? (typeof foreground === 'string' ? foreground : '#FAF6EE');
  const noteStroke = noteColor ?? color ?? (typeof primary === 'string' ? primary : '#F59E0B');

  return (
    <View className={`items-center justify-center ${className ?? ''}`}>
      <Svg width={size} height={size} viewBox="0 0 64 64" fill="none">
        {/* Musical eighth note floating above palm */}
        <Path
          d="M36 22.5C36 26.2 31.8 29.2 27.2 29.2C23.6 29.2 21 27 21 24C21 20.4 25.1 17.5 29.8 17.5C33.4 17.5 36 19.3 36 22.5ZM36 22.5V8.5C36 8.5 42.5 11.5 45.2 16C46.5 18.2 46.2 20.6 45 22.2"
          stroke={noteStroke}
          strokeWidth={4.4}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {/* Open cradling hand ("Pal" holding the moment) */}
        <Path
          d="M19.5 57V50.5C15.5 46.8 11.2 39.2 10.2 28.8C9.9 25.6 12.1 24 14.3 24.4C16.5 24.8 17.8 27.2 18.2 30.2C18.8 34.4 21.8 36.8 26.5 37.2L41.8 38C43.6 38.1 45 36.7 45 34.9V26.2C45 24.1 46.6 22.5 48.6 22.5C50.7 22.5 52.3 24.1 52.3 26.2V42.5C52.3 48.4 47.7 53 42.2 53.6V57"
          stroke={handStroke}
          strokeWidth={4.4}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {/* Inner palm / thumb fold */}
        <Path
          d="M34.5 49.5L42.2 53.6"
          stroke={handStroke}
          strokeWidth={4.4}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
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
        <View className="flex-row items-baseline">
          <Text className={`font-extrabold tracking-tight text-foreground ${titleSizeClass}`}>
            Play
          </Text>
          <Text className={`font-extrabold tracking-tight text-primary ${titleSizeClass}`}>
            Pal
          </Text>
        </View>
        {showTagline ? (
          <Text className="text-[11px] font-medium tracking-wide text-muted">
            PLAY A MOMENT
          </Text>
        ) : null}
      </View>
    </View>
  );
}
