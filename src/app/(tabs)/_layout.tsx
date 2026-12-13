import * as Haptics from "expo-haptics";
import { Tabs } from "expo-router";
import { Compass, Home, Library, Search } from "lucide-react-native";
import { Pressable, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { MiniPlayer } from "@/components/player/mini-player";
import { useLayoutMetrics } from "@/lib/use-layout-metrics";
import { useThemeColor } from "@/lib/use-theme-color";
import { type ComponentProps } from "react";
type PlayPalTabBarProps = Parameters<
  NonNullable<ComponentProps<typeof Tabs>["tabBar"]>
>[0];
const TAB_CONFIG = [
  { name: "index", label: "Home", Icon: Home },
  { name: "explore", label: "Explore", Icon: Compass },
  { name: "search", label: "Search", Icon: Search },
  { name: "library", label: "Library", Icon: Library },
] as const;
function PlayPalTabBar({ state, navigateToTab }: PlayPalTabBarProps) {
  const insets = useSafeAreaInsets();
  const { isExpanded } = useLayoutMetrics();
  const primaryColor = useThemeColor("--color-primary", "#F0F0ED");
  const mutedColor = useThemeColor("--color-muted", "#A3A3A3");
  const routes = state.routes.map((route, index) => {
    const cfg = TAB_CONFIG.find((t) => t.name === route.name) ?? TAB_CONFIG[0];
    return {
      key: route.key,
      isFocused: state.index === index,
      label: cfg.label,
      Icon: cfg.Icon,
      onPress: () => {
        if (state.index === index) return;
        void Haptics.selectionAsync();
        navigateToTab(route.key);
      },
    };
  });
  if (isExpanded) {
    return (
      <View
        className="border-r border-border bg-surface"
        style={{
          width: 88,
          paddingTop: Math.max(insets.top, 10),
          paddingBottom: Math.max(insets.bottom, 10),
          paddingHorizontal: 8,
        }}
      >
        <View className="flex-1 gap-1 pt-2">
          {routes.map(({ key, isFocused, label, Icon, onPress }) => (
            <Pressable
              key={key}
              onPress={onPress}
              accessibilityRole="tab"
              accessibilityLabel={label}
              accessibilityState={{ selected: isFocused }}
              className={`items-center gap-1 py-2.5 active:opacity-70 ${
                isFocused ? "bg-moment-soft" : ""
              }`}
              style={{ borderRadius: 16 }}
            >
              <Icon
                size={22}
                color={isFocused ? primaryColor : mutedColor}
                strokeWidth={isFocused ? 2.3 : 1.8}
              />
              <Text
                numberOfLines={1}
                className={`text-[11px] font-bold leading-4 ${isFocused ? "text-primary" : "text-muted"}`}
              >
                {label}
              </Text>
            </Pressable>
          ))}
        </View>
        <MiniPlayer compact />
      </View>
    );
  }
  return (
    <View className="bg-background">
      <MiniPlayer />
      <View
        className="flex-row items-center border-t border-border bg-surface px-1 pt-1.5"
        style={{ paddingBottom: Math.max(insets.bottom, 6) }}
      >
        {routes.map(({ key, isFocused, label, Icon, onPress }) => (
          <Pressable
            key={key}
            onPress={onPress}
            accessibilityRole="tab"
            accessibilityLabel={label}
            accessibilityState={{ selected: isFocused }}
            className="min-h-12 flex-1 items-center justify-center gap-0.5 py-1 active:opacity-70"
          >
            <View
              className={`h-7 min-w-12 items-center justify-center px-3.5 ${
                isFocused ? "bg-moment-soft" : ""
              }`}
              style={{ borderRadius: 999 }}
            >
              <Icon
                size={20}
                color={isFocused ? primaryColor : mutedColor}
                strokeWidth={isFocused ? 2.3 : 1.8}
              />
            </View>
            <Text
              numberOfLines={1}
              className={`text-[11px] font-bold leading-4 ${isFocused ? "text-primary" : "text-muted"}`}
            >
              {label}
            </Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}
export default function TabsLayout() {
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
      }}
      tabBar={(props) => <PlayPalTabBar {...props} />}
    >
      <Tabs.Screen name="index" />
      <Tabs.Screen name="explore" />
      <Tabs.Screen name="search" />
      <Tabs.Screen name="library" />
    </Tabs>
  );
}
