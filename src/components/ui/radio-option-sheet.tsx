import { Column, ListItem, RadioButton, Text } from "@expo/ui/jetpack-compose";
import {
  fillMaxWidth,
  padding,
  selectable,
  selectableGroup,
} from "@expo/ui/jetpack-compose/modifiers";
import {
  ComposeModalSheet,
  composeListColors,
  composeRadioColors,
} from "@/components/ui/compose-host";
import { useThemeTokens } from "@/theme/tokens";
export type RadioOption<T> = {
  key: string;
  label: string;
  value: T;
};
export function RadioOptionSheet<T>({
  visible,
  title,
  subtitle,
  options,
  isSelected,
  onDismiss,
  onSelect,
}: {
  visible: boolean;
  title: string;
  subtitle: string;
  options: readonly RadioOption<T>[];
  isSelected: (value: T) => boolean;
  onDismiss: () => void;
  onSelect: (value: T) => void;
}) {
  const tokens = useThemeTokens();
  return (
    <ComposeModalSheet visible={visible} onDismiss={onDismiss}>
      <Column
        modifiers={[fillMaxWidth(), padding(0, 0, 0, 16), selectableGroup()]}
      >
        <Column modifiers={[fillMaxWidth(), padding(20, 4, 20, 12)]}>
          <Text
            color={tokens.foreground}
            style={{ typography: "titleMedium", fontWeight: "700" }}
          >
            {title}
          </Text>
          <Text color={tokens.muted} style={{ typography: "bodySmall" }}>
            {subtitle}
          </Text>
        </Column>
        {options.map((opt) => {
          const selected = isSelected(opt.value);
          const handlePress = () => {
            onSelect(opt.value);
            onDismiss();
          };
          return (
            <ListItem
              key={opt.key}
              colors={composeListColors(tokens)}
              modifiers={[
                fillMaxWidth(),
                selectable(selected, handlePress, "radioButton"),
              ]}
            >
              <ListItem.LeadingContent>
                <RadioButton
                  selected={selected}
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
