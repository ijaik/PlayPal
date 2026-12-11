import * as Haptics from 'expo-haptics';
import { Tabs } from 'expo-router';
import { Compass, Home, Library, Search } from 'lucide-react-native';
import { Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MiniPlayer } from '@/components/player/mini-player';
import { useThemeColor } from '@/lib/use-theme-color';
import { type ComponentProps } from 'react';
type PlayPalTabBarProps = Parameters<
  NonNullable<ComponentProps<typeof Tabs>['tabBar']>
>[0];
const TAB_CONFIG = [
  { name: 'index', label: 'Home', Icon: Home },
  { name: 'explore', label: 'Explore', Icon: Compass },
  { name: 'search', label: 'Search', Icon: Search },
  { name: 'library', label: 'Library', Icon: Library },
] as const;
function PlayPalTabBar({ state, navigateToTab }: PlayPalTabBarProps) {
  const insets = useSafeAreaInsets();
  const primaryColor = useThemeColor('--color-primary', '#F59E0B');
  const mutedColor = useThemeColor('--color-muted', '#9396A6');
  return (
    <View
      className="bg-background"
      style={{ paddingBottom: Math.max(insets.bottom, 8) }}
    >
      <MiniPlayer />
      <View className="flex-row items-center border-t border-border bg-surface px-2 pt-2">
        {state.routes.map((route, index) => {
          const isFocused = state.index === index;
          const cfg = TAB_CONFIG.find((t) => t.name === route.name) ?? TAB_CONFIG[0];
          const IconComponent = cfg.Icon;
          const onPress = () => {
            if (!isFocused) {
              void Haptics.selectionAsync();
              navigateToTab(route.key);
            }
          };
          return (
            <Pressable
              key={route.key}
              onPress={onPress}
              className="flex-1 items-center justify-center py-1 active:opacity-75"
            >
              <View className="mb-1 h-8 min-w-14 items-center justify-center overflow-hidden rounded-2xl px-4">
                {isFocused ? (
                  <View className="absolute inset-0 rounded-2xl bg-moment-soft" />
                ) : null}
                <IconComponent
                  size={20}
                  color={isFocused ? primaryColor : mutedColor}
                  strokeWidth={isFocused ? 2.4 : 1.9}
                />
              </View>
              <Text
                numberOfLines={1}
                className={`w-full text-center text-[11px] font-semibold ${
                  isFocused ? 'text-primary' : 'text-muted'
                }`}
              >
                {cfg.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}
export default function TabsLayout() {
  return (
    <Tabs
      screenOptions={{ headerShown: false }}
      tabBar={(props) => <PlayPalTabBar {...props} />}
    >
      <Tabs.Screen name="index" />
      <Tabs.Screen name="explore" />
      <Tabs.Screen name="search" />
      <Tabs.Screen name="library" />
    </Tabs>
  );
}
