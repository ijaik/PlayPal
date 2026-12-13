import * as Haptics from "expo-haptics";
import { router } from "expo-router";
import {
  Check,
  HardDrive,
  Info,
  Moon,
  Palette,
  Radio,
  Trash2,
  Volume2,
  X,
} from "lucide-react-native";
import { useEffect, useState } from "react";
import { Alert, Pressable, ScrollView, Switch, Text, View } from "react-native";
import { PlayPalWordmark } from "@/components/ui/playpal-logo";
import { SafeArea } from "@/components/ui/primitives";
import { isExpoGoClient } from "@/lib/runtime";
import { useThemeColor } from "@/lib/use-theme-color";
import { getAudioCacheUsage } from "@/services/storage/audioCache";
import { clearAllCaches } from "@/services/storage/downloads";
import { useLibraryStore } from "@/stores/useLibraryStore";
import type { StreamQualityPreference, ThemePreference } from "@/types/music";
function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return "0 MB";
  const mb = bytes / (1024 * 1024);
  if (mb < 1) return `${Math.round(bytes / 1024)} KB`;
  return `${mb.toFixed(1)} MB`;
}
const THEMES: { key: ThemePreference; label: string; desc: string }[] = [
  {
    key: "system",
    label: "Follow System Theme",
    desc: "Matches your Android light or dark mode",
  },
  {
    key: "light",
    label: "Light Theme",
    desc: "Chalk canvas with carbon ink",
  },
  {
    key: "dark",
    label: "Dark Theme",
    desc: "Obsidian canvas with chalk ink",
  },
];
const QUALITIES: {
  key: StreamQualityPreference;
  label: string;
  desc: string;
}[] = [
  {
    key: "high",
    label: "High Quality",
    desc: "Best available AAC/Opus audio bitrate",
  },
  {
    key: "medium",
    label: "Balanced",
    desc: "Target ~128 kbps for smooth streaming",
  },
  {
    key: "saver",
    label: "Data Saver",
    desc: "Lowest mobile data footprint (~48–64 kbps)",
  },
];
export default function SettingsScreen() {
  const theme = useLibraryStore((s) => s.theme);
  const quality = useLibraryStore((s) => s.quality);
  const autoRadio = useLibraryStore((s) => s.autoRadio);
  const cacheSongs = useLibraryStore((s) => s.cacheSongs);
  const playbackEngine = useLibraryStore((s) => s.playbackEngine);
  const setTheme = useLibraryStore((s) => s.setTheme);
  const setQuality = useLibraryStore((s) => s.setQuality);
  const setAutoRadio = useLibraryStore((s) => s.setAutoRadio);
  const setCacheSongs = useLibraryStore((s) => s.setCacheSongs);
  const setPlaybackEngine = useLibraryStore((s) => s.setPlaybackEngine);
  const [cacheBytes, setCacheBytes] = useState(0);
  const [cacheFiles, setCacheFiles] = useState(0);
  const [clearing, setClearing] = useState(false);
  const fgColor = useThemeColor("--color-foreground", "#F5F5F2");
  const primaryColor = useThemeColor("--color-primary", "#F0F0ED");
  const dangerColor = useThemeColor("--color-danger", "#F07878");
  useEffect(() => {
    let active = true;
    void getAudioCacheUsage().then((usage) => {
      if (!active) return;
      setCacheBytes(usage.bytes);
      setCacheFiles(usage.files);
    });
    return () => {
      active = false;
    };
  }, [clearing]);
  return (
    <SafeArea edges={["top", "bottom"]} className="flex-1 bg-background">
      <View className="flex-row items-center justify-between border-b border-border px-4 py-3.5">
        <Text className="text-lg font-extrabold text-foreground">
          PlayPal Settings
        </Text>
        <Pressable
          onPress={() => router.back()}
          accessibilityRole="button"
          accessibilityLabel="Close settings"
          hitSlop={8}
          className="h-11 w-11 items-center justify-center rounded-full bg-surface-elevated"
        >
          <X size={18} color={fgColor} />
        </Pressable>
      </View>
      <ScrollView contentContainerClassName="gap-6 px-4 pb-10 pt-4">
        <View>
          <View className="mb-2.5 flex-row items-center gap-2">
            <Palette size={16} color={primaryColor} />
            <Text className="text-xs font-bold uppercase tracking-widest text-primary">
              Appearance
            </Text>
          </View>
          <View className="gap-2">
            {THEMES.map((item) => {
              const selected = theme === item.key;
              return (
                <Pressable
                  key={item.key}
                  onPress={() => {
                    void Haptics.selectionAsync();
                    setTheme(item.key);
                  }}
                  accessibilityRole="radio"
                  accessibilityLabel={`${item.label}. ${item.desc}`}
                  accessibilityState={{ checked: selected }}
                  className={`min-h-14 flex-row items-center justify-between rounded-2xl border px-4 py-3.5 ${
                    selected
                      ? "border-primary bg-moment-soft/60"
                      : "border-border bg-surface"
                  }`}
                >
                  <View className="flex-1 pr-3">
                    <Text className="text-sm font-bold text-foreground">
                      {item.label}
                    </Text>
                    <Text className="mt-0.5 text-xs text-muted">
                      {item.desc}
                    </Text>
                  </View>
                  {selected ? <Check size={18} color={primaryColor} /> : null}
                </Pressable>
              );
            })}
          </View>
        </View>
        <View>
          <View className="mb-2.5 flex-row items-center gap-2">
            <Volume2 size={16} color={primaryColor} />
            <Text className="text-xs font-bold uppercase tracking-widest text-primary">
              Audio Quality
            </Text>
          </View>
          <View className="gap-2">
            {QUALITIES.map((item) => {
              const selected = quality === item.key;
              return (
                <Pressable
                  key={item.key}
                  onPress={() => {
                    void Haptics.selectionAsync();
                    setQuality(item.key);
                  }}
                  accessibilityRole="radio"
                  accessibilityLabel={`${item.label}. ${item.desc}`}
                  accessibilityState={{ checked: selected }}
                  className={`min-h-14 flex-row items-center justify-between rounded-2xl border px-4 py-3.5 ${
                    selected
                      ? "border-primary bg-moment-soft/60"
                      : "border-border bg-surface"
                  }`}
                >
                  <View className="flex-1 pr-3">
                    <Text className="text-sm font-bold text-foreground">
                      {item.label}
                    </Text>
                    <Text className="mt-0.5 text-xs text-muted">
                      {item.desc}
                    </Text>
                  </View>
                  {selected ? <Check size={18} color={primaryColor} /> : null}
                </Pressable>
              );
            })}
          </View>
        </View>
        <View>
          <View className="mb-2.5 flex-row items-center gap-2">
            <HardDrive size={16} color={primaryColor} />
            <Text className="text-xs font-bold uppercase tracking-widest text-primary">
              Storage
            </Text>
          </View>
          <View className="flex-row items-center justify-between rounded-2xl border border-border bg-surface px-4 py-3.5">
            <View className="flex-1 flex-row items-center gap-3 pr-3">
              <HardDrive size={18} color={primaryColor} />
              <View className="flex-1">
                <Text className="text-sm font-bold text-foreground">
                  Cache played songs
                </Text>
                <Text className="mt-0.5 text-xs text-muted">
                  {cacheFiles} songs - {formatBytes(cacheBytes)} of 2 GB
                </Text>
              </View>
            </View>
            <Switch
              value={cacheSongs}
              onValueChange={setCacheSongs}
              accessibilityLabel="Cache played songs"
              thumbColorClassName="accent-white"
              trackColorOnClassName="accent-primary"
              trackColorOffClassName="accent-border"
            />
          </View>
          <Pressable
            onPress={() => {
              Alert.alert(
                "Clear song cache?",
                "Cached songs are removed. Downloads, likes and playlists stay.",
                [
                  { text: "Cancel", style: "cancel" },
                  {
                    text: "Clear",
                    style: "destructive",
                    onPress: () => {
                      setClearing(true);
                      void Haptics.selectionAsync();
                      void clearAllCaches().finally(() => setClearing(false));
                    },
                  },
                ],
              );
            }}
            accessibilityRole="button"
            accessibilityLabel="Clear song cache"
            className="mt-2 min-h-12 flex-row items-center justify-center gap-2 rounded-2xl border border-border bg-surface px-4 py-3 active:bg-surface-elevated"
          >
            <Trash2 size={16} color={dangerColor} />
            <Text className="text-sm font-bold text-danger">
              {clearing ? "Clearing..." : "Clear cache"}
            </Text>
          </Pressable>
        </View>
        <View className="gap-2.5">
          <View className="flex-row items-center gap-2">
            <Moon size={16} color={primaryColor} />
            <Text className="text-xs font-bold uppercase tracking-widest text-primary">
              Playback & Moments
            </Text>
          </View>
          <View className="rounded-2xl border border-border bg-surface px-4 py-3.5">
            <Text className="text-sm font-bold text-foreground">
              Playback engine
            </Text>
            <Text className="mt-0.5 text-xs text-muted">
              Automatic tries InnerTube first, then NewPipe. NewPipe only skips
              InnerTube.
            </Text>
            <View className="mt-3 flex-row gap-2">
              {(
                [
                  { key: "auto", label: "Automatic" },
                  { key: "newpipe", label: "NewPipe only" },
                ] as const
              ).map((item) => {
                const selected = playbackEngine === item.key;
                return (
                  <Pressable
                    key={item.key}
                    onPress={() => {
                      void Haptics.selectionAsync();
                      setPlaybackEngine(item.key);
                    }}
                    accessibilityRole="radio"
                    accessibilityState={{ checked: selected }}
                    accessibilityLabel={`${item.label} playback engine`}
                    className={`min-h-11 flex-1 items-center justify-center rounded-xl border px-3 py-2 ${
                      selected
                        ? "border-primary bg-moment-soft/60"
                        : "border-border bg-surface-elevated"
                    }`}
                  >
                    <Text className="text-xs font-bold text-foreground">
                      {item.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
          <View className="flex-row items-center justify-between rounded-2xl border border-border bg-surface px-4 py-3.5">
            <View className="flex-1 flex-row items-center gap-3 pr-3">
              <Radio size={18} color={primaryColor} />
              <View className="flex-1">
                <Text className="text-sm font-bold text-foreground">
                  Auto Moment Radio
                </Text>
                <Text className="mt-0.5 text-xs text-muted">
                  Queue similar YouTube Music tracks near the end of playback
                </Text>
              </View>
            </View>
            <Switch
              value={autoRadio}
              onValueChange={setAutoRadio}
              accessibilityLabel="Auto Moment Radio"
              thumbColorClassName="accent-white"
              trackColorOnClassName="accent-primary"
              trackColorOffClassName="accent-border"
            />
          </View>
        </View>
        {isExpoGoClient() ? (
          <View className="flex-row items-start gap-3 rounded-2xl border border-primary/30 bg-moment-soft/40 px-4 py-3.5">
            <Info size={18} color={primaryColor} />
            <View className="flex-1">
              <Text className="text-sm font-bold text-foreground">
                Expo Go Mode (Foreground Playback)
              </Text>
              <Text className="mt-0.5 text-xs leading-4 text-muted">
                Expo Go&apos;s Android shell excludes custom background audio
                services, so lock-screen media controls activate automatically
                in Development Builds (
                <Text className="font-mono text-foreground">
                  npx expo run:android
                </Text>{" "}
                or EAS Build).
              </Text>
            </View>
          </View>
        ) : null}
        <View className="items-center rounded-3xl border border-border bg-surface py-6">
          <PlayPalWordmark size="lg" showTagline />
          <Text className="mt-3 px-6 text-center text-xs leading-5 text-muted">
            Pal (पल) means Moment — Play Your Moment, directly on your Android
            device via InnerTube & LRCLIB.
          </Text>
        </View>
      </ScrollView>
    </SafeArea>
  );
}
