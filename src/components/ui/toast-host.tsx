import { usePathname } from "expo-router";
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Info,
} from "lucide-react-native";
import { useEffect } from "react";
import { Pressable, Text, View } from "react-native";
import Animated, {
  FadeInDown,
  FadeInUp,
  FadeOutDown,
  FadeOutUp,
  useReducedMotion,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useLayoutMetrics } from "@/hooks/use-layout-metrics";
import { EASE_OUT } from "@/lib/motion";
import { usePlayerStore } from "@/stores/use-player-store";
import { type ToastTone, useUiStore } from "@/stores/use-ui-store";
import { useThemeTokens } from "@/theme/tokens";
const TOP_ENTER = FadeInUp.duration(240).easing(EASE_OUT);
const TOP_EXIT = FadeOutUp.duration(180).easing(EASE_OUT);
const BOT_ENTER = FadeInDown.duration(240).easing(EASE_OUT);
const BOT_EXIT = FadeOutDown.duration(180).easing(EASE_OUT);
const TAB_PATHS = new Set(["/", "/explore", "/search", "/library"]);
function ToneIcon({ tone }: { tone: ToastTone }) {
  const tokens = useThemeTokens();
  if (tone === "success")
    return <CheckCircle2 size={16} color={tokens.success} />;
  if (tone === "error") return <AlertCircle size={16} color={tokens.error} />;
  if (tone === "warning")
    return <AlertTriangle size={16} color={tokens.warning} />;
  return (
    <Info size={16} color={tone === "info" ? tokens.info : tokens.primary} />
  );
}
export function ToastHost() {
  const toast = useUiStore((s) => s.toast);
  const dismissToast = useUiStore((s) => s.dismissToast);
  const hasTrack = usePlayerStore((s) => Boolean(s.currentTrack));
  const pathname = usePathname();
  const insets = useSafeAreaInsets();
  const { isExpanded, isLargeFont } = useLayoutMetrics();
  const reduced = useReducedMotion();
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => dismissToast(toast.id), toast.durationMs);
    return () => clearTimeout(timer);
  }, [toast, dismissToast]);
  if (!toast) return null;
  const isPlayer = pathname === "/player";
  const isTab = TAB_PATHS.has(pathname) && !isExpanded;
  const extraFontHeight = isLargeFont ? 24 : 0;
  const bottomOffset =
    insets.bottom +
    (isTab
      ? (hasTrack ? 152 : 82) + extraFontHeight
      : hasTrack
        ? 96 + extraFontHeight
        : 20);
  const entering = reduced ? undefined : isPlayer ? TOP_ENTER : BOT_ENTER;
  const exiting = reduced ? undefined : isPlayer ? TOP_EXIT : BOT_EXIT;
  return (
    <Animated.View
      key={toast.id}
      entering={entering}
      exiting={exiting}
      pointerEvents="box-none"
      style={
        isPlayer
          ? {
              position: "absolute",
              top: insets.top + 68,
              left: 16,
              right: 16,
              zIndex: 100,
            }
          : {
              position: "absolute",
              bottom: bottomOffset,
              left: 16,
              right: 16,
              zIndex: 100,
            }
      }
      className="items-center"
    >
      <Pressable
        onPress={() => dismissToast(toast.id)}
        accessibilityRole="alert"
        accessibilityLiveRegion="polite"
        className="min-h-12 w-full max-w-lg flex-row items-center gap-2.5 rounded-2xl border border-border-strong bg-surface px-4 py-3 shadow-lg active:opacity-90"
      >
        <ToneIcon tone={toast.tone} />
        <Text
          numberOfLines={2}
          className="flex-1 text-body-sm font-medium text-foreground"
        >
          {toast.message}
        </Text>
        {toast.actionLabel && toast.onAction ? (
          <View>
            <Pressable
              hitSlop={8}
              onPress={(e) => {
                e.stopPropagation();
                const action = toast.onAction;
                dismissToast(toast.id);
                action?.();
              }}
              accessibilityRole="button"
              accessibilityLabel={toast.actionLabel}
              className="min-h-9 justify-center rounded-full bg-primary px-3.5 py-1.5 active:opacity-80"
            >
              <Text className="text-xs font-bold text-primary-foreground">
                {toast.actionLabel}
              </Text>
            </Pressable>
          </View>
        ) : null}
      </Pressable>
    </Animated.View>
  );
}
