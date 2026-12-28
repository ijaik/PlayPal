import {
  Column,
  HorizontalDivider,
  LinearProgressIndicator,
  ListItem,
  RadioButton,
  RNHostView,
  Switch,
  Text,
} from "@expo/ui/jetpack-compose";
import {
  clickable,
  fillMaxWidth,
  height,
  padding,
  selectable,
  selectableGroup,
  toggleable,
} from "@expo/ui/jetpack-compose/modifiers";
import { useQuery } from "@tanstack/react-query";
import {
  ChevronRight,
  ExternalLink,
  HardDrive,
  Heart,
  Info,
  Palette,
  Radio,
  RefreshCw,
  Scale,
  Trash2,
  User,
  Volume2,
} from "lucide-react-native";
import { type ComponentType, type ReactNode, useState } from "react";
import { ScrollView, Text as RNText, View } from "react-native";
import {
  ComposeInlineHost,
  composeListColors,
  composeRadioColors,
  composeSwitchColors,
} from "@/components/ui/compose-host";
import { SafeArea } from "@/components/ui/primitives";
import {
  RadioOptionSheet,
  type RadioOption,
} from "@/components/ui/radio-option-sheet";
import { confirmClearSongCache } from "@/lib/confirm-clear-cache";
import { formatTrackCount } from "@/lib/format";
import { libraryKeys } from "@/lib/query-client";
import {
  CACHE_LIMIT_OPTIONS,
  formatBytes,
  getAudioCacheUsage,
} from "@/services/storage/audio-cache";
import {
  checkAndPromptForUpdate,
  getInstalledAppVersion,
  openExternalUrl,
} from "@/services/updates/check-update";
import {
  GITHUB_LICENSE_URL,
  GITHUB_PROFILE_URL,
} from "@/services/updates/release-utils";
import { useLibraryStore } from "@/stores/use-library-store";
import { useThemeTokens } from "@/theme/tokens";
import type { StreamQualityPreference, ThemePreference } from "@/types/music";
const THEMES: { key: ThemePreference; label: string; desc: string }[] = [
  {
    key: "system",
    label: "Follow System Theme",
    desc: "Matches your Android light or dark mode",
  },
  {
    key: "light",
    label: "Light Theme",
    desc: "Bright Snow canvas with Gunmetal ink",
  },
  {
    key: "dark",
    label: "Dark Theme",
    desc: "Shadow Grey canvas with Bright Snow ink",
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
const CACHE_OPTIONS: readonly RadioOption<number>[] = CACHE_LIMIT_OPTIONS.map(
  (opt) => ({ key: opt.key, label: opt.label, value: opt.bytes }),
);
type Tokens = ReturnType<typeof useThemeTokens>;
function SettingsSection({
  icon: Icon,
  title,
  children,
}: {
  icon: ComponentType<{ size?: number; color?: string }>;
  title: string;
  children: ReactNode;
}) {
  const tokens = useThemeTokens();
  return (
    <View>
      <View className="mb-2.5 flex-row items-center gap-2">
        <Icon size={16} color={tokens.primary} />
        <RNText className="text-xs font-bold uppercase tracking-widest text-primary">
          {title}
        </RNText>
      </View>
      <View className="overflow-hidden rounded-2xl border border-border bg-surface">
        <ComposeInlineHost>
          <Column modifiers={[fillMaxWidth()]}>{children}</Column>
        </ComposeInlineHost>
      </View>
    </View>
  );
}
function RadioSettingGroup<T extends string>({
  items,
  selected,
  onSelect,
  tokens,
}: {
  items: { key: T; label: string; desc: string }[];
  selected: T;
  onSelect: (key: T) => void;
  tokens: Tokens;
}) {
  const radioColors = composeRadioColors(tokens);
  return (
    <Column modifiers={[fillMaxWidth(), selectableGroup()]}>
      {items.map((item, idx) => {
        const isSelected = selected === item.key;
        const onPick = () => {
          onSelect(item.key);
        };
        return (
          <Column key={item.key} modifiers={[fillMaxWidth()]}>
            {idx > 0 ? <HorizontalDivider color={tokens.border} /> : null}
            <ListItem
              colors={composeListColors(tokens, isSelected)}
              modifiers={[
                fillMaxWidth(),
                selectable(isSelected, onPick, "radioButton"),
              ]}
            >
              <ListItem.HeadlineContent>
                <Text style={{ fontWeight: "700" }}>{item.label}</Text>
              </ListItem.HeadlineContent>
              <ListItem.SupportingContent>
                <Text color={tokens.muted}>{item.desc}</Text>
              </ListItem.SupportingContent>
              <ListItem.TrailingContent>
                <RadioButton selected={isSelected} colors={radioColors} />
              </ListItem.TrailingContent>
            </ListItem>
          </Column>
        );
      })}
    </Column>
  );
}
function SwitchSettingRow({
  icon: Icon,
  title,
  description,
  value,
  onValueChange,
  tokens,
}: {
  icon: ComponentType<{ size?: number; color?: string }>;
  title: string;
  description: string;
  value: boolean;
  onValueChange: (value: boolean) => void;
  tokens: Tokens;
}) {
  return (
    <ListItem
      colors={composeListColors(tokens)}
      modifiers={[
        fillMaxWidth(),
        toggleable(value, () => onValueChange(!value), {
          role: "switch",
          enabled: true,
        }),
      ]}
    >
      <ListItem.LeadingContent>
        <RNHostView matchContents>
          <View
            importantForAccessibility="no-hide-descendants"
            className="h-6 w-6 items-center justify-center"
          >
            <Icon size={18} color={tokens.primary} />
          </View>
        </RNHostView>
      </ListItem.LeadingContent>
      <ListItem.HeadlineContent>
        <Text style={{ fontWeight: "700" }}>{title}</Text>
      </ListItem.HeadlineContent>
      <ListItem.SupportingContent>
        <Text color={tokens.muted}>{description}</Text>
      </ListItem.SupportingContent>
      <ListItem.TrailingContent>
        <Switch value={value} colors={composeSwitchColors(tokens)} />
      </ListItem.TrailingContent>
    </ListItem>
  );
}
function LinkSettingRow({
  icon: Icon,
  title,
  description,
  url,
  tokens,
}: {
  icon: ComponentType<{ size?: number; color?: string }>;
  title: string;
  description: string;
  url: string;
  tokens: Tokens;
}) {
  return (
    <ListItem
      colors={composeListColors(tokens)}
      modifiers={[
        fillMaxWidth(),
        clickable(() => void openExternalUrl(url, `Open in browser:\n${url}`)),
      ]}
    >
      <ListItem.LeadingContent>
        <RNHostView matchContents>
          <View
            importantForAccessibility="no-hide-descendants"
            className="h-6 w-6 items-center justify-center"
          >
            <Icon size={18} color={tokens.primary} />
          </View>
        </RNHostView>
      </ListItem.LeadingContent>
      <ListItem.HeadlineContent>
        <Text style={{ fontWeight: "700" }}>{title}</Text>
      </ListItem.HeadlineContent>
      <ListItem.SupportingContent>
        <Text color={tokens.muted}>{description}</Text>
      </ListItem.SupportingContent>
      <ListItem.TrailingContent>
        <RNHostView matchContents>
          <View
            importantForAccessibility="no-hide-descendants"
            className="h-6 w-6 items-center justify-center"
          >
            <ExternalLink size={16} color={tokens.muted} />
          </View>
        </RNHostView>
      </ListItem.TrailingContent>
    </ListItem>
  );
}
export default function SettingsScreen() {
  const theme = useLibraryStore((s) => s.theme);
  const quality = useLibraryStore((s) => s.quality);
  const autoRadio = useLibraryStore((s) => s.autoRadio);
  const cacheSongs = useLibraryStore((s) => s.cacheSongs);
  const cacheLimitBytes = useLibraryStore((s) => s.cacheLimitBytes);
  const setTheme = useLibraryStore((s) => s.setTheme);
  const setQuality = useLibraryStore((s) => s.setQuality);
  const setAutoRadio = useLibraryStore((s) => s.setAutoRadio);
  const setCacheSongs = useLibraryStore((s) => s.setCacheSongs);
  const setCacheLimitBytes = useLibraryStore((s) => s.setCacheLimitBytes);
  const [clearing, setClearing] = useState(false);
  const [cacheLimitOpen, setCacheLimitOpen] = useState(false);
  const [checkingUpdates, setCheckingUpdates] = useState(false);
  const { data: cacheUsage = { bytes: 0, files: 0 } } = useQuery({
    queryKey: libraryKeys.cachedUsage,
    queryFn: getAudioCacheUsage,
    networkMode: "always",
    staleTime: Infinity,
  });
  const cacheBytes = cacheUsage.bytes;
  const cacheFiles = cacheUsage.files;
  const clearDisabled = clearing || (cacheFiles === 0 && cacheBytes === 0);
  const appVersion = getInstalledAppVersion();
  const tokens = useThemeTokens();
  const limitOption =
    CACHE_LIMIT_OPTIONS.find((o) => o.bytes === cacheLimitBytes) ??
    CACHE_LIMIT_OPTIONS[2];
  const cacheRatio =
    cacheLimitBytes > 0
      ? Math.min(1, Math.max(0, cacheBytes / cacheLimitBytes))
      : 0;
  const confirmClearCache = () =>
    confirmClearSongCache({ clearing, setClearing });
  const handleCheckUpdates = () => {
    if (checkingUpdates) return;
    setCheckingUpdates(true);
    void checkAndPromptForUpdate({ force: true }).finally(() =>
      setCheckingUpdates(false),
    );
  };
  return (
    <SafeArea
      edges={["bottom", "left", "right"]}
      className="flex-1 bg-background"
    >
      <ScrollView contentContainerClassName="w-full max-w-2xl gap-6 self-center px-4 pb-10 pt-4">
        <SettingsSection icon={Palette} title="Appearance">
          <RadioSettingGroup
            items={THEMES}
            selected={theme}
            onSelect={setTheme}
            tokens={tokens}
          />
        </SettingsSection>
        <SettingsSection icon={Volume2} title="Audio Quality">
          <RadioSettingGroup
            items={QUALITIES}
            selected={quality}
            onSelect={setQuality}
            tokens={tokens}
          />
        </SettingsSection>
        <SettingsSection icon={HardDrive} title="Storage & Playback">
          <SwitchSettingRow
            icon={HardDrive}
            title="Cache played songs"
            description={
              cacheLimitBytes > 0
                ? `${formatTrackCount(cacheFiles)} · ${formatBytes(cacheBytes)} of ${limitOption.label}`
                : `${formatTrackCount(cacheFiles)} · ${formatBytes(cacheBytes)} · Unlimited`
            }
            value={cacheSongs}
            onValueChange={setCacheSongs}
            tokens={tokens}
          />
          {cacheLimitBytes > 0 ? (
            <Column modifiers={[fillMaxWidth(), padding(16, 0, 16, 12)]}>
              <LinearProgressIndicator
                progress={cacheRatio}
                color={tokens.primary}
                trackColor={tokens.border}
                strokeCap="round"
                gapSize={0}
                drawStopIndicator={{ stopSize: 0 }}
                modifiers={[fillMaxWidth(), height(6)]}
              />
            </Column>
          ) : null}
          <HorizontalDivider color={tokens.border} />
          <ListItem
            colors={composeListColors(tokens)}
            modifiers={[
              fillMaxWidth(),
              clickable(() => setCacheLimitOpen(true)),
            ]}
          >
            <ListItem.LeadingContent>
              <RNHostView matchContents>
                <View
                  importantForAccessibility="no-hide-descendants"
                  className="h-6 w-6 items-center justify-center"
                >
                  <HardDrive size={17} color={tokens.primary} />
                </View>
              </RNHostView>
            </ListItem.LeadingContent>
            <ListItem.HeadlineContent>
              <Text style={{ fontWeight: "700" }}>Cache limit</Text>
            </ListItem.HeadlineContent>
            <ListItem.SupportingContent>
              <Text color={tokens.muted}>{limitOption.label}</Text>
            </ListItem.SupportingContent>
            <ListItem.TrailingContent>
              <RNHostView matchContents>
                <View
                  importantForAccessibility="no-hide-descendants"
                  className="h-6 w-6 items-center justify-center"
                >
                  <ChevronRight size={16} color={tokens.muted} />
                </View>
              </RNHostView>
            </ListItem.TrailingContent>
          </ListItem>
          <HorizontalDivider color={tokens.border} />
          <SwitchSettingRow
            icon={Radio}
            title="Auto Moment Radio"
            description="Queue similar YouTube Music tracks near the end of playback"
            value={autoRadio}
            onValueChange={setAutoRadio}
            tokens={tokens}
          />
          <HorizontalDivider color={tokens.border} />
          <ListItem
            colors={{
              containerColor: tokens.surface,
              contentColor: clearDisabled ? tokens.muted : tokens.danger,
            }}
            modifiers={
              clearDisabled
                ? [fillMaxWidth()]
                : [fillMaxWidth(), clickable(confirmClearCache)]
            }
          >
            <ListItem.LeadingContent>
              <RNHostView matchContents>
                <View
                  importantForAccessibility="no-hide-descendants"
                  className="h-6 w-6 items-center justify-center"
                >
                  <Trash2
                    size={17}
                    color={clearDisabled ? tokens.muted : tokens.danger}
                  />
                </View>
              </RNHostView>
            </ListItem.LeadingContent>
            <ListItem.HeadlineContent>
              <Text
                color={clearDisabled ? tokens.muted : tokens.danger}
                style={{ fontWeight: "700" }}
              >
                {clearing ? "Clearing cache..." : "Clear cache"}
              </Text>
            </ListItem.HeadlineContent>
          </ListItem>
        </SettingsSection>
        <SettingsSection icon={RefreshCw} title="App Updates">
          <ListItem
            colors={composeListColors(tokens)}
            modifiers={
              checkingUpdates
                ? [fillMaxWidth()]
                : [fillMaxWidth(), clickable(handleCheckUpdates)]
            }
          >
            <ListItem.LeadingContent>
              <RNHostView matchContents>
                <View
                  importantForAccessibility="no-hide-descendants"
                  className="h-6 w-6 items-center justify-center"
                >
                  <RefreshCw
                    size={17}
                    color={checkingUpdates ? tokens.muted : tokens.primary}
                  />
                </View>
              </RNHostView>
            </ListItem.LeadingContent>
            <ListItem.HeadlineContent>
              <Text
                color={checkingUpdates ? tokens.muted : tokens.foreground}
                style={{ fontWeight: "700" }}
              >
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
        </SettingsSection>
        <SettingsSection icon={Info} title="About">
          <LinkSettingRow
            icon={User}
            title="Jai"
            description="github.com/ijaik"
            url={GITHUB_PROFILE_URL}
            tokens={tokens}
          />
          <HorizontalDivider color={tokens.border} />
          <LinkSettingRow
            icon={Scale}
            title="GNU GPL v3.0"
            description="GPL-3.0-only · View license"
            url={GITHUB_LICENSE_URL}
            tokens={tokens}
          />
        </SettingsSection>
        <View
          accessible
          accessibilityLabel="Made with love by Jai"
          className="flex-row flex-wrap items-center justify-center gap-1"
        >
          <RNText className="text-xs font-semibold text-foreground">
            Made with
          </RNText>
          <Heart
            size={13}
            color={tokens.primary}
            fill={tokens.primary}
            accessible={false}
            importantForAccessibility="no"
          />
          <RNText className="text-xs font-semibold text-foreground">
            by Jai
          </RNText>
        </View>
      </ScrollView>
      <RadioOptionSheet
        visible={cacheLimitOpen}
        title="Cache Limit"
        subtitle="Maximum storage used for auto-cached songs."
        options={CACHE_OPTIONS}
        isSelected={(bytes) => bytes === cacheLimitBytes}
        onDismiss={() => setCacheLimitOpen(false)}
        onSelect={setCacheLimitBytes}
      />
    </SafeArea>
  );
}
