import { Text, View } from "react-native";
import type { Theme } from "./controls";

export function StageMessage({ text, theme, danger = false }: { text: string; theme: Theme; danger?: boolean }) {
  return (
    <View style={{ flex: 1, alignItems: "center", justifyContent: "center", padding: 24 }}>
      <Text
        style={{
          maxWidth: 360,
          textAlign: "center",
          fontSize: 13,
          lineHeight: 19,
          color: danger ? theme.colors.statusDanger : theme.colors.foregroundMuted,
        }}
      >
        {text}
      </Text>
    </View>
  );
}
