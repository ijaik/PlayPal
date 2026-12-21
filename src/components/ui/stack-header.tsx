import type { NativeStackHeaderProps } from "expo-router/native-stack";
import { ArrowLeft } from "lucide-react-native";
import { Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { PressableScale } from "@/components/ui/pressable-scale";
import { cn } from "@/lib/cn";
import { useThemeTokens } from "@/theme/tokens";
export function StackHeader({
  back,
  options,
  route,
  navigation,
}: NativeStackHeaderProps) {
  const insets = useSafeAreaInsets();
  const { foreground } = useThemeTokens();
  const title = typeof options.title === "string" ? options.title : route.name;
  const headerRight = options.headerRight?.({
    canGoBack: Boolean(back),
    tintColor: foreground,
  });
  return (
    <View
      className="border-b border-border bg-background"
      style={{
        paddingTop: insets.top,
        paddingLeft: insets.left,
        paddingRight: insets.right,
      }}
    >
      <View className="h-14 flex-row items-center gap-2 px-2">
        {back ? (
          <PressableScale
            onPress={() => navigation.goBack()}
            hitSlop={6}
            accessibilityRole="button"
            accessibilityLabel={
              back.title ? `Go back to ${back.title}` : "Go back"
            }
            containerClassName="h-11 w-11 items-center justify-center rounded-full"
          >
            <ArrowLeft size={22} color={foreground} />
          </PressableScale>
        ) : null}
        <Text
          numberOfLines={1}
          className={cn(
            "flex-1 pr-2 text-card font-bold tracking-tight text-foreground",
            !back && "pl-3",
          )}
        >
          {title}
        </Text>
        {headerRight ? <View className="pr-1">{headerRight}</View> : null}
      </View>
    </View>
  );
}
