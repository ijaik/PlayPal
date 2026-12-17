import { Alert } from "react-native";
export function confirmClearSongCache({
  clearing,
  onConfirm,
}: {
  clearing: boolean;
  onConfirm: () => void;
}) {
  if (clearing) return;
  Alert.alert(
    "Clear song cache?",
    "Cached songs are removed. Downloads, likes and playlists stay.",
    [
      { text: "Cancel", style: "cancel" },
      {
        text: "Clear",
        style: "destructive",
        onPress: onConfirm,
      },
    ],
  );
}
