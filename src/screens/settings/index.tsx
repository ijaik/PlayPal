import {
  Column,
  HorizontalDivider,
  ListItem,
  RadioButton,
  RNHostView,
  Switch,
  Text,
} from "@expo/ui/jetpack-compose";
import { clickable, fillMaxWidth } from "@expo/ui/jetpack-compose/modifiers";
import {
  HardDrive,
  Moon,
  Palette,
  Radio,
  RefreshCw,
  Trash2,
  Volume2,
} from "lucide-react-native";
import { useEffect, useState } from "react";
import { Alert, ScrollView, Text as RNText, View } from "react-native";
import { ComposeInlineHost } from "@/components/ui/compose-host";
import { PlayPalWordmark } from "@/components/ui/playpal-logo";
import { SafeArea } from "@/components/ui/primitives";
import { getAudioCacheUsage } from "@/services/storage/audio-cache";
import { clearAllCaches } from "@/services/storage/downloads";
import {
  checkAndPromptForUpdate,
  getInstalledAppVersion,
} from "@/services/updates/check-update";
import { useLibraryStore } from "@/stores/use-library-store";
import { useThemeTokens } from "@/theme/tokens";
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
  const setTheme = useLibraryStore((s) => s.setTheme);
  const setQuality = useLibraryStore((s) => s.setQuality);
  const setAutoRadio = useLibraryStore((s) => s.setAutoRadio);
  const setCacheSongs = useLibraryStore((s) => s.setCacheSongs);
  const [cacheBytes, setCacheBytes] = useState(0);
  const [cacheFiles, setCacheFiles] = useState(0);
  const [clearing, setClearing] = useState(false);
  const [checkingUpdates, setCheckingUpdates] = useState(false);
  const appVersion = getInstalledAppVersion();
  const tokens = useThemeTokens();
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
  const confirmClearCache = () => {
    if (clearing) return;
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
            void clearAllCaches().finally(() => setClearing(false));
          },
        },
      ],
    );
  };
  const handleCheckUpdates = () => {
    if (checkingUpdates) return;
    setCheckingUpdates(true);
    void checkAndPromptForUpdate({ force: true }).finally(() =>
      setCheckingUpdates(false),
    );
  };
  return (
    <SafeArea edges={["bottom"]} className="flex-1 bg-background">
      <ScrollView contentContainerClassName="gap-6 px-4 pb-10 pt-4">
        <View>
          <View className="mb-2.5 flex-row items-center gap-2">
            <Palette size={16} color={tokens.primary} />
            <RNText className="text-xs font-bold uppercase tracking-widest text-primary">
              Appearance
            </RNText>
          </View>
          <View className="overflow-hidden rounded-2xl border border-border bg-surface">
            <ComposeInlineHost>
              <Column modifiers={[fillMaxWidth()]}>
                {THEMES.map((item, idx) => {
                  const selected = theme === item.key;
                  const onPick = () => {
                    setTheme(item.key);
                  };
                  return (
                    <Column key={item.key} modifiers={[fillMaxWidth()]}>
                      {idx > 0 ? <HorizontalDivider color={tokens.border} /> : null}
                      <ListItem
                        colors={{
                          containerColor: selected
                            ? tokens.momentSoft
                            : tokens.surface,
                          contentColor: tokens.foreground,
                          supportingContentColor: tokens.muted,
                        }}
                        modifiers={[fillMaxWidth(), clickable(onPick)]}
                      >
                        <ListItem.HeadlineContent>
                          <Text style={{ fontWeight: "700" }}>{item.label}</Text>
                        </ListItem.HeadlineContent>
                        <ListItem.SupportingContent>
                          <Text color={tokens.muted}>{item.desc}</Text>
                        </ListItem.SupportingContent>
                        <ListItem.TrailingContent>
                          <RadioButton
                            selected={selected}
                            onClick={onPick}
                            colors={{
                              selectedColor: tokens.primary,
                              unselectedColor: tokens.muted,
                            }}
                          />
                        </ListItem.TrailingContent>
                      </ListItem>
                    </Column>
                  );
                })}
              </Column>
            </ComposeInlineHost>
          </View>
        </View>
        <View>
          <View className="mb-2.5 flex-row items-center gap-2">
            <Volume2 size={16} color={tokens.primary} />
            <RNText className="text-xs font-bold uppercase tracking-widest text-primary">
              Audio Quality
            </RNText>
          </View>
          <View className="overflow-hidden rounded-2xl border border-border bg-surface">
            <ComposeInlineHost>
              <Column modifiers={[fillMaxWidth()]}>
                {QUALITIES.map((item, idx) => {
                  const selected = quality === item.key;
                  const onPick = () => {
                    setQuality(item.key);
                  };
                  return (
                    <Column key={item.key} modifiers={[fillMaxWidth()]}>
                      {idx > 0 ? <HorizontalDivider color={tokens.border} /> : null}
                      <ListItem
                        colors={{
                          containerColor: selected
                            ? tokens.momentSoft
                            : tokens.surface,
                          contentColor: tokens.foreground,
                          supportingContentColor: tokens.muted,
                        }}
                        modifiers={[fillMaxWidth(), clickable(onPick)]}
                      >
                        <ListItem.HeadlineContent>
                          <Text style={{ fontWeight: "700" }}>{item.label}</Text>
                        </ListItem.HeadlineContent>
                        <ListItem.SupportingContent>
                          <Text color={tokens.muted}>{item.desc}</Text>
                        </ListItem.SupportingContent>
                        <ListItem.TrailingContent>
                          <RadioButton
                            selected={selected}
                            onClick={onPick}
                            colors={{
                              selectedColor: tokens.primary,
                              unselectedColor: tokens.muted,
                            }}
                          />
                        </ListItem.TrailingContent>
                      </ListItem>
                    </Column>
                  );
                })}
              </Column>
            </ComposeInlineHost>
          </View>
        </View>
        <View>
          <View className="mb-2.5 flex-row items-center gap-2">
            <HardDrive size={16} color={tokens.primary} />
            <RNText className="text-xs font-bold uppercase tracking-widest text-primary">
              Storage & Playback
            </RNText>
          </View>
          <View className="overflow-hidden rounded-2xl border border-border bg-surface">
            <ComposeInlineHost>
              <Column modifiers={[fillMaxWidth()]}>
                <ListItem
                  colors={{
                    containerColor: tokens.surface,
                    contentColor: tokens.foreground,
                    supportingContentColor: tokens.muted,
                  }}
                  modifiers={[
                    fillMaxWidth(),
                    clickable(() => setCacheSongs(!cacheSongs)),
                  ]}
                >
                  <ListItem.LeadingContent>
                    <RNHostView matchContents>
                      <View className="h-6 w-6 items-center justify-center">
                        <HardDrive size={18} color={tokens.primary} />
                      </View>
                    </RNHostView>
                  </ListItem.LeadingContent>
                  <ListItem.HeadlineContent>
                    <Text style={{ fontWeight: "700" }}>Cache played songs</Text>
                  </ListItem.HeadlineContent>
                  <ListItem.SupportingContent>
                    <Text color={tokens.muted}>
                      {cacheFiles} songs - {formatBytes(cacheBytes)} of 2 GB
                    </Text>
                  </ListItem.SupportingContent>
                  <ListItem.TrailingContent>
                    <Switch
                      value={cacheSongs}
                      onCheckedChange={setCacheSongs}
                      colors={{
                        checkedThumbColor: tokens.primaryForeground,
                        checkedTrackColor: tokens.primary,
                        uncheckedThumbColor: tokens.muted,
                        uncheckedTrackColor: tokens.surfaceElevated,
                        uncheckedBorderColor: tokens.border,
                      }}
                    />
                  </ListItem.TrailingContent>
                </ListItem>
                <HorizontalDivider color={tokens.border} />
                <ListItem
                  colors={{
                    containerColor: tokens.surface,
                    contentColor: tokens.foreground,
                    supportingContentColor: tokens.muted,
                  }}
                  modifiers={[
                    fillMaxWidth(),
                    clickable(() => setAutoRadio(!autoRadio)),
                  ]}
                >
                  <ListItem.LeadingContent>
                    <RNHostView matchContents>
                      <View className="h-6 w-6 items-center justify-center">
                        <Radio size={18} color={tokens.primary} />
                      </View>
                    </RNHostView>
                  </ListItem.LeadingContent>
                  <ListItem.HeadlineContent>
                    <Text style={{ fontWeight: "700" }}>Auto Moment Radio</Text>
                  </ListItem.HeadlineContent>
                  <ListItem.SupportingContent>
                    <Text color={tokens.muted}>
                      Queue similar YouTube Music tracks near the end of playback
                    </Text>
                  </ListItem.SupportingContent>
                  <ListItem.TrailingContent>
                    <Switch
                      value={autoRadio}
                      onCheckedChange={setAutoRadio}
                      colors={{
                        checkedThumbColor: tokens.primaryForeground,
                        checkedTrackColor: tokens.primary,
                        uncheckedThumbColor: tokens.muted,
                        uncheckedTrackColor: tokens.surfaceElevated,
                        uncheckedBorderColor: tokens.border,
                      }}
                    />
                  </ListItem.TrailingContent>
                </ListItem>
                <HorizontalDivider color={tokens.border} />
                <ListItem
                  colors={{
                    containerColor: tokens.surface,
                    contentColor: tokens.danger,
                  }}
                  modifiers={[fillMaxWidth(), clickable(confirmClearCache)]}
                >
                  <ListItem.LeadingContent>
                    <RNHostView matchContents>
                      <View className="h-6 w-6 items-center justify-center">
                        <Trash2 size={17} color={tokens.danger} />
                      </View>
                    </RNHostView>
                  </ListItem.LeadingContent>
                  <ListItem.HeadlineContent>
                    <Text color={tokens.danger} style={{ fontWeight: "700" }}>
                      {clearing ? "Clearing cache..." : "Clear cache"}
                    </Text>
                  </ListItem.HeadlineContent>
                </ListItem>
              </Column>
            </ComposeInlineHost>
          </View>
        </View>
        <View>
          <View className="mb-2.5 flex-row items-center gap-2">
            <RefreshCw size={16} color={tokens.primary} />
            <RNText className="text-xs font-bold uppercase tracking-widest text-primary">
              App Updates
            </RNText>
          </View>
          <View className="overflow-hidden rounded-2xl border border-border bg-surface">
            <ComposeInlineHost>
              <Column modifiers={[fillMaxWidth()]}>
                <ListItem
                  colors={{
                    containerColor: tokens.surface,
                    contentColor: tokens.foreground,
                    supportingContentColor: tokens.muted,
                  }}
                  modifiers={[fillMaxWidth(), clickable(handleCheckUpdates)]}
                >
                  <ListItem.LeadingContent>
                    <RNHostView matchContents>
                      <View className="h-6 w-6 items-center justify-center">
                        <RefreshCw size={17} color={tokens.primary} />
                      </View>
                    </RNHostView>
                  </ListItem.LeadingContent>
                  <ListItem.HeadlineContent>
                    <Text style={{ fontWeight: "700" }}>
                      {checkingUpdates
                        ? "Checking for updates..."
                        : "Check for updates"}
                    </Text>
                  </ListItem.HeadlineContent>
                  <ListItem.SupportingContent>
                    <Text color={tokens.muted}>
                      Version v{appVersion} · GitHub Releases
                    </Text>
                  </ListItem.SupportingContent>
                </ListItem>
              </Column>
            </ComposeInlineHost>
          </View>
        </View>
        <View className="items-center rounded-3xl border border-border bg-surface py-6">
          <PlayPalWordmark size="lg" showTagline />
          <View className="mt-3 flex-row items-center gap-1.5">
            <Moon size={13} color={tokens.muted} />
            <RNText className="text-xs font-medium text-muted">
              Play Your Moment
            </RNText>
          </View>
          <RNText className="mt-1.5 px-6 text-center text-xs leading-5 text-muted">
            Pal (पल) means Moment — directly on your Android device via NewPipe,
            InnerTube & LRCLIB.
          </RNText>
        </View>
      </ScrollView>
    </SafeArea>
  );
}
