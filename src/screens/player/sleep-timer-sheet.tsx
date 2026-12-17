import { Column, ListItem, RadioButton, Text } from "@expo/ui/jetpack-compose";
import { clickable, fillMaxWidth, padding } from "@expo/ui/jetpack-compose/modifiers";
import {
  ComposeModalSheet,
  composeListColors,
  composeRadioColors,
} from "@/components/ui/compose-host";
import { useThemeTokens } from "@/theme/tokens";
const SLEEP_OPTIONS = [
  { label: "Off", minutes: null },
  { label: "15 minutes", minutes: 15 },
  { label: "30 minutes", minutes: 30 },
  { label: "45 minutes", minutes: 45 },
  { label: "60 minutes", minutes: 60 },
] as const;
type SleepTimerSheetProps = {
  visible: boolean;
  selectedMinutes: number | null;
  onDismiss: () => void;
  onSelect: (minutes: number | null) => void;
};
export function SleepTimerSheet({
  visible,
  selectedMinutes,
  onDismiss,
  onSelect,
}: SleepTimerSheetProps) {
  const tokens = useThemeTokens();
  return (
    <ComposeModalSheet visible={visible} onDismiss={onDismiss}>
      <Column modifiers={[fillMaxWidth(), padding(0, 0, 0, 16)]}>
        <Column modifiers={[fillMaxWidth(), padding(20, 4, 20, 12)]}>
          <Text
            color={tokens.foreground}
            style={{ typography: "titleMedium", fontWeight: "700" }}
          >
            Sleep Timer
          </Text>
          <Text color={tokens.muted} style={{ typography: "bodySmall" }}>
            Pause playback automatically after your chosen moment.
          </Text>
        </Column>
        {SLEEP_OPTIONS.map((opt) => {
          const selected = selectedMinutes === opt.minutes;
          const handlePress = () => {
            onSelect(opt.minutes);
            onDismiss();
          };
          return (
            <ListItem
              key={opt.label}
              colors={composeListColors(tokens)}
              modifiers={[fillMaxWidth(), clickable(handlePress)]}
            >
              <ListItem.LeadingContent>
                <RadioButton
                  selected={selected}
                  onClick={handlePress}
                  colors={composeRadioColors(tokens)}
                />
              </ListItem.LeadingContent>
              <ListItem.HeadlineContent>
                <Text
                  color={tokens.foreground}
                  style={{ typography: "bodyLarge", fontWeight: "500" }}
                >
                  {opt.label}
                </Text>
              </ListItem.HeadlineContent>
            </ListItem>
          );
        })}
      </Column>
    </ComposeModalSheet>
  );
}
