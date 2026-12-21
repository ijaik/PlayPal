import { ListItem, RNHostView, Text } from "@expo/ui/jetpack-compose";
import { clickable, fillMaxWidth } from "@expo/ui/jetpack-compose/modifiers";
import type { ReactNode } from "react";
import { View } from "react-native";
export function SheetActionRow({
  icon,
  label,
  trailing,
  textColor,
  surfaceColor,
  onPress,
}: {
  icon: ReactNode;
  label: string;
  trailing?: ReactNode;
  textColor: string;
  surfaceColor: string;
  onPress: () => void;
}) {
  return (
    <ListItem
      colors={{
        containerColor: surfaceColor,
        contentColor: textColor,
      }}
      modifiers={[fillMaxWidth(), clickable(onPress)]}
    >
      <ListItem.LeadingContent>
        <RNHostView matchContents>
          <View className="h-6 w-6 items-center justify-center">{icon}</View>
        </RNHostView>
      </ListItem.LeadingContent>
      <ListItem.HeadlineContent>
        <Text
          color={textColor}
          style={{ typography: "bodyLarge", fontWeight: "500" }}
        >
          {label}
        </Text>
      </ListItem.HeadlineContent>
      {trailing ? (
        <ListItem.TrailingContent>{trailing}</ListItem.TrailingContent>
      ) : null}
    </ListItem>
  );
}
