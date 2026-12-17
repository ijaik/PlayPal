import type { NativeStackHeaderProps } from "expo-router/native-stack";
import { ArrowLeft } from "lucide-react-native";
import { Pressable, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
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
  return (
    <View
      className="border-b border-border bg-surface"
      style={{
        paddingTop: insets.top,
        paddingLeft: insets.left,
        paddingRight: insets.right,
      }}
    >
      <View className="h-14 flex-row items-center gap-2 px-2">
        {back ? (
          <Pressable
            onPress={() => navigation.goBack()}
            hitSlop={6}
            accessibilityRole="button"
            accessibilityLabel={
              back.title ? `Go back to ${back.title}` : "Go back"
            }
            className="h-11 w-11 items-center justify-center rounded-full active:bg-surface-elevated"
          >
            <ArrowLeft size={22} color={foreground} />
          </Pressable>
        ) : null}
        <Text
          numberOfLines={1}
          className={cn(
            "flex-1 pr-3 text-card font-bold text-foreground",
            !back && "pl-3",
          )}
        >
          {title}
        </Text>
      </View>
    </View>
  );
}
