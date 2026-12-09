import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { Check, Info, Moon, Palette, Radio, Sparkles, Volume2, X } from 'lucide-react-native';
import React from 'react';
import { Pressable, ScrollView, Switch, Text, View } from 'react-native';

import { PlayPalWordmark } from '@/components/ui/playpal-logo';
import { SafeArea } from '@/components/ui/primitives';
import { isExpoGoClient } from '@/lib/runtime';
import { useThemeColor } from '@/lib/use-theme-color';
import { useLibraryStore } from '@/stores/useLibraryStore';
import type { StreamQualityPreference, ThemePreference } from '@/types/music';

const THEMES: { key: ThemePreference; label: string; desc: string }[] = [
  { key: 'dark', label: 'Warm Obsidian', desc: 'Golden amber glow on deep charcoal' },
  { key: 'amoled', label: 'AMOLED Black', desc: 'Pure #000000 canvas for OLED Android' },
  { key: 'light', label: 'Daylight Paper', desc: 'Soft warm cream & amber' },
  { key: 'system', label: 'Follow System', desc: 'Matches Android dark mode' },
];

const QUALITIES: { key: StreamQualityPreference; label: string; desc: string }[] = [
  { key: 'high', label: 'High Quality', desc: 'Best available AAC/Opus audio bitrate' },
  { key: 'medium', label: 'Balanced', desc: 'Target ~128 kbps for smooth streaming' },
  { key: 'saver', label: 'Data Saver', desc: 'Lowest mobile data footprint (~48–64 kbps)' },
];

export default function SettingsScreen() {
  const theme = useLibraryStore((s) => s.theme);
  const quality = useLibraryStore((s) => s.quality);
  const autoRadio = useLibraryStore((s) => s.autoRadio);
  const dynamicGlow = useLibraryStore((s) => s.dynamicGlow);
  const setTheme = useLibraryStore((s) => s.setTheme);
  const setQuality = useLibraryStore((s) => s.setQuality);
  const setAutoRadio = useLibraryStore((s) => s.setAutoRadio);
  const setDynamicGlow = useLibraryStore((s) => s.setDynamicGlow);

  const fgColor = useThemeColor('--color-foreground', '#FAF6EE');
  const primaryColor = useThemeColor('--color-primary', '#F59E0B');

  return (
    <SafeArea edges={['top', 'bottom']} className="flex-1 bg-background">
      <View className="flex-row items-center justify-between border-b border-border px-4 py-3.5">
        <Text className="text-lg font-extrabold text-foreground">PlayPal Settings</Text>
        <Pressable
          onPress={() => router.back()}
          className="h-9 w-9 items-center justify-center rounded-full bg-surface-elevated"
        >
          <X size={18} color={fgColor} />
        </Pressable>
      </View>

      <ScrollView contentContainerClassName="gap-6 px-4 pb-10 pt-4">
        {/* Theme Selector */}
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
                  className={`flex-row items-center justify-between rounded-2xl border px-4 py-3.5 ${
                    selected ? 'border-primary bg-moment-soft/60' : 'border-border bg-surface'
                  }`}
                >
                  <View className="flex-1 pr-3">
                    <Text className="text-sm font-bold text-foreground">{item.label}</Text>
                    <Text className="mt-0.5 text-xs text-muted">{item.desc}</Text>
                  </View>
                  {selected ? <Check size={18} color={primaryColor} /> : null}
                </Pressable>
              );
            })}
          </View>
        </View>

        {/* Streaming Quality */}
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
                  className={`flex-row items-center justify-between rounded-2xl border px-4 py-3.5 ${
                    selected ? 'border-primary bg-moment-soft/60' : 'border-border bg-surface'
                  }`}
                >
                  <View className="flex-1 pr-3">
                    <Text className="text-sm font-bold text-foreground">{item.label}</Text>
                    <Text className="mt-0.5 text-xs text-muted">{item.desc}</Text>
                  </View>
                  {selected ? <Check size={18} color={primaryColor} /> : null}
                </Pressable>
              );
            })}
          </View>
        </View>

        {/* Playback Behavior */}
        <View className="gap-2.5">
          <View className="flex-row items-center gap-2">
            <Moon size={16} color={primaryColor} />
            <Text className="text-xs font-bold uppercase tracking-widest text-primary">
              Playback & Moments
            </Text>
          </View>

          <View className="flex-row items-center justify-between rounded-2xl border border-border bg-surface px-4 py-3.5">
            <View className="flex-1 flex-row items-center gap-3 pr-3">
              <Radio size={18} color={primaryColor} />
              <View className="flex-1">
                <Text className="text-sm font-bold text-foreground">Auto Moment Radio</Text>
                <Text className="mt-0.5 text-xs text-muted">
                  Queue similar YouTube Music tracks near the end of playback
                </Text>
              </View>
            </View>
            <Switch
              value={autoRadio}
              onValueChange={setAutoRadio}
              thumbColorClassName="accent-white"
              trackColorOnClassName="accent-primary"
              trackColorOffClassName="accent-border"
            />
          </View>

          <View className="flex-row items-center justify-between rounded-2xl border border-border bg-surface px-4 py-3.5">
            <View className="flex-1 flex-row items-center gap-3 pr-3">
              <Sparkles size={18} color={primaryColor} />
              <View className="flex-1">
                <Text className="text-sm font-bold text-foreground">Dynamic Moment Glow</Text>
                <Text className="mt-0.5 text-xs text-muted">
                  Shift accent hue dynamically per playing track
                </Text>
              </View>
            </View>
            <Switch
              value={dynamicGlow}
              onValueChange={setDynamicGlow}
              thumbColorClassName="accent-white"
              trackColorOnClassName="accent-primary"
              trackColorOffClassName="accent-border"
            />
          </View>
        </View>

        {/* Brand Footer */}
        {isExpoGoClient() ? (
          <View className="flex-row items-start gap-3 rounded-2xl border border-primary/30 bg-moment-soft/40 px-4 py-3.5">
            <Info size={18} color={primaryColor} />
            <View className="flex-1">
              <Text className="text-sm font-bold text-foreground">
                Expo Go Mode (Foreground Playback)
              </Text>
              <Text className="mt-0.5 text-xs leading-4 text-muted">
                Expo Go&apos;s Android shell excludes custom background audio services, so
                lock-screen media controls activate automatically in Development Builds (
                <Text className="font-mono text-foreground">npx expo run:android</Text> or EAS
                Build).
              </Text>
            </View>
          </View>
        ) : null}

        <View className="items-center rounded-3xl border border-border bg-surface py-6">
          <PlayPalWordmark size="lg" showTagline />
          <Text className="mt-3 px-6 text-center text-xs leading-5 text-muted">
            Pal (पल) means Moment — Play a moment, directly on your Android device via
            InnerTube & LRCLIB.
          </Text>
        </View>
      </ScrollView>
    </SafeArea>
  );
}
