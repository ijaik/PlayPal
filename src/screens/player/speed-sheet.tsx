import { Column, ListItem, RadioButton, Text } from "@expo/ui/jetpack-compose";
import {
  clickable,
  fillMaxWidth,
  padding,
} from "@expo/ui/jetpack-compose/modifiers";
import {
  ComposeModalSheet,
  composeListColors,
  composeRadioColors,
} from "@/components/ui/compose-host";
import { useThemeTokens } from "@/theme/tokens";
const SPEED_OPTIONS = [0.5, 0.75, 1, 1.25, 1.5, 2] as const;
export function SpeedSheet({
  visible,
  selectedRate,
  onDismiss,
  onSelect,
}: {
  visible: boolean;
  selectedRate: number;
  onDismiss: () => void;
  onSelect: (rate: number) => void;
}) {
  const tokens = useThemeTokens();
  return (
    <ComposeModalSheet visible={visible} onDismiss={onDismiss}>
      <Column modifiers={[fillMaxWidth(), padding(0, 0, 0, 16)]}>
        <Column modifiers={[fillMaxWidth(), padding(20, 4, 20, 12)]}>
          <Text
            color={tokens.foreground}
            style={{ typography: "titleMedium", fontWeight: "700" }}
          >
            Playback Speed
          </Text>
          <Text color={tokens.muted} style={{ typography: "bodySmall" }}>
            Choose how fast audio plays.
          </Text>
        </Column>
        {SPEED_OPTIONS.map((rate) => {
          const selected = Math.abs(selectedRate - rate) < 0.01;
          const handlePress = () => {
            onSelect(rate);
            onDismiss();
          };
          return (
            <ListItem
              key={rate}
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
                  style={{
                    typography: "bodyLarge",
                    fontWeight: selected ? "700" : "500",
                  }}
                >
                  {rate === 1 ? "1x (Normal)" : `${rate}x`}
                </Text>
              </ListItem.HeadlineContent>
            </ListItem>
          );
        })}
      </Column>
    </ComposeModalSheet>
  );
}
