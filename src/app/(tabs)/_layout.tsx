import { Tabs, router } from "expo-router";
import { Compass, Home, Library, Search, Settings } from "lucide-react-native";
import { type ComponentProps, type ReactNode, useMemo } from "react";
import { Pressable, Text, View } from "react-native";
import { useReducedMotion } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { MiniPlayer } from "@/components/player/mini-player";
import { PressableScale } from "@/components/ui/pressable-scale";
import { SafeArea } from "@/components/ui/primitives";
import { SIDE_RAIL_WIDTH, useLayoutMetrics } from "@/hooks/use-layout-metrics";
import { cn } from "@/lib/cn";
import { usePlayerStore } from "@/stores/use-player-store";
import { useThemeTokens } from "@/theme/tokens";
type PlayPalTabBarProps = Parameters<
  NonNullable<ComponentProps<typeof Tabs>["tabBar"]>
>[0];
const TAB_CONFIG = [
  { name: "index", label: "Home", Icon: Home },
  { name: "explore", label: "Explore", Icon: Compass },
  { name: "search", label: "Search", Icon: Search },
  { name: "library", label: "Library", Icon: Library },
] as const;
function TabBarButton({
  label,
  focused,
  onPress,
  Icon,
  primary,
  secondary,
  expanded,
}: {
  label: string;
  focused: boolean;
  onPress: () => void;
  Icon: (typeof TAB_CONFIG)[number]["Icon"];
  primary: string;
  secondary: string;
  expanded: boolean;
}) {
  const icon = (
    <Icon
      size={expanded ? 22 : 20}
      color={focused ? primary : secondary}
      strokeWidth={focused ? 2.3 : 1.8}
    />
  );
  if (expanded) {
    return (
      <Pressable
        onPress={onPress}
        accessibilityRole="tab"
        accessibilityLabel={label}
        accessibilityState={{ selected: focused }}
        collapsable={false}
        className={cn(
          "items-center gap-1 overflow-hidden rounded-2xl py-2.5 active:opacity-70",
          focused ? "bg-moment-soft" : "bg-transparent",
        )}
      >
        {icon}
        <Text
          className={cn(
            "w-full text-center text-caption font-bold leading-4",
            focused ? "text-primary" : "text-muted",
          )}
        >
          {label}
        </Text>
      </Pressable>
    );
  }
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="tab"
      accessibilityLabel={label}
      accessibilityState={{ selected: focused }}
      className="min-h-12 flex-1 items-center justify-center gap-0.5 py-1 active:opacity-70"
    >
      <View
        collapsable={false}
        className={cn(
          "h-7 min-w-12 items-center justify-center overflow-hidden rounded-full px-3.5",
          focused ? "bg-moment-soft" : "bg-transparent",
        )}
      >
        {icon}
      </View>
      <Text
        className={cn(
          "w-full text-center text-caption font-bold leading-4",
          focused ? "text-primary" : "text-muted",
        )}
      >
        {label}
      </Text>
    </Pressable>
  );
}
function SettingsRailButton({ primary }: { primary: string }) {
  return (
    <PressableScale
      onPress={() => router.push("/settings")}
      accessibilityRole="button"
      accessibilityLabel="Open settings"
      containerClassName="h-12 w-12 items-center justify-center rounded-full border border-border bg-background"
    >
      <Settings size={19} color={primary} />
    </PressableScale>
  );
}
function PlayPalTabBar({ state, navigateToTab }: PlayPalTabBarProps) {
  const insets = useSafeAreaInsets();
  const { isExpanded } = useLayoutMetrics();
  const hasTrack = usePlayerStore((s) => Boolean(s.currentTrack));
  const { primary, secondary } = useThemeTokens();
  const routes = state.routes.map((route, index) => {
    const cfg = TAB_CONFIG.find((t) => t.name === route.name) ?? TAB_CONFIG[0];
    return {
      key: route.key,
      isFocused: state.index === index,
      label: cfg.label,
      Icon: cfg.Icon,
      onPress: () => {
        if (state.index === index) return;
        navigateToTab(route.key);
      },
    };
  });
  if (isExpanded) {
    return (
      <View
        className="border-r border-border bg-surface"
        style={{
          width: SIDE_RAIL_WIDTH + insets.left,
          paddingTop: Math.max(insets.top, 12),
          paddingBottom: hasTrack ? 0 : Math.max(insets.bottom, 12),
          paddingLeft: Math.max(insets.left, 8),
          paddingRight: 8,
        }}
      >
        <View className="flex-1 gap-1.5">
          {routes.map(({ key, isFocused, label, Icon, onPress }) => (
            <TabBarButton
              key={key}
              label={label}
              focused={isFocused}
              onPress={onPress}
              Icon={Icon}
              primary={primary}
              secondary={secondary}
              expanded
            />
          ))}
        </View>
        {!hasTrack ? (
          <View className="items-center pt-2">
            <SettingsRailButton primary={primary} />
          </View>
        ) : null}
      </View>
    );
  }
  return (
    <View className="bg-background">
      <MiniPlayer />
      <View
        className="flex-row items-center border-t border-border bg-surface px-1 pt-1.5"
        style={{ paddingBottom: Math.max(insets.bottom + 10, 16) }}
      >
        {routes.map(({ key, isFocused, label, Icon, onPress }) => (
          <TabBarButton
            key={key}
            label={label}
            focused={isFocused}
            onPress={onPress}
            Icon={Icon}
            primary={primary}
            secondary={secondary}
            expanded={false}
          />
        ))}
      </View>
    </View>
  );
}
function TabScreenFrame({ children }: { children: ReactNode }) {
  const { isExpanded } = useLayoutMetrics();
  const hasTrack = usePlayerStore((s) => Boolean(s.currentTrack));
  return (
    <SafeArea
      edges={isExpanded ? (hasTrack ? ["right"] : ["bottom", "right"]) : []}
      className="flex-1 bg-background"
    >
      <View className="flex-1">{children}</View>
    </SafeArea>
  );
}
function renderTabScreenLayout({ children }: { children: ReactNode }) {
  return <TabScreenFrame>{children}</TabScreenFrame>;
}
function renderTabBar(props: PlayPalTabBarProps) {
  return <PlayPalTabBar {...props} />;
}
export default function TabsLayout() {
  const { isExpanded } = useLayoutMetrics();
  const insets = useSafeAreaInsets();
  const reduced = useReducedMotion();
  const { primary } = useThemeTokens();
  const hasTrack = usePlayerStore((s) => Boolean(s.currentTrack));
  const screenOptions = useMemo(
    () => ({
      headerShown: false,
      animation: (reduced ? "none" : "shift") as "none" | "shift",
      tabBarPosition: (isExpanded ? "left" : "bottom") as "left" | "bottom",
    }),
    [isExpanded, reduced],
  );
  return (
    <View className="flex-1 bg-background">
      <Tabs
        activityEnabled
        screenOptions={screenOptions}
        screenLayout={renderTabScreenLayout}
        tabBar={renderTabBar}
      >
        <Tabs.Screen name="index" />
        <Tabs.Screen name="explore" />
        <Tabs.Screen name="search" />
        <Tabs.Screen name="library" />
      </Tabs>
      {isExpanded && hasTrack ? (
        <View className="flex-row items-end">
          <View
            className="items-center justify-end self-stretch border-r border-border bg-surface pt-2"
            style={{
              width: SIDE_RAIL_WIDTH + insets.left,
              paddingBottom: Math.max(insets.bottom, 12),
              paddingLeft: Math.max(insets.left, 8),
              paddingRight: 8,
            }}
          >
            <SettingsRailButton primary={primary} />
          </View>
          <View
            className="flex-1"
            style={{
              paddingBottom: insets.bottom,
              paddingRight: insets.right,
            }}
          >
            <MiniPlayer />
          </View>
        </View>
      ) : null}
    </View>
  );
}
