import { Icon, ScrollView, TextInput } from "@getpaseo/plugin/client/ui";
import { Pressable, Text, View } from "react-native";
import type { Theme } from "./controls";
import type { Point } from "./geometry";
import type { Pin } from "./pins";

const MARKER_SIZE = 22;

function Marker({ number, theme }: { number: number; theme: Theme }) {
  return (
    <View
      style={{
        width: MARKER_SIZE,
        height: MARKER_SIZE,
        borderRadius: MARKER_SIZE / 2,
        alignItems: "center",
        justifyContent: "center",
        // The ring keeps the marker visible on an image of the same colour.
        borderWidth: 2,
        borderColor: theme.colors.accentForeground,
        backgroundColor: theme.colors.accent,
      }}
    >
      <Text style={{ fontSize: 11, lineHeight: 14, fontWeight: "700", color: theme.colors.accentForeground }}>
        {number}
      </Text>
    </View>
  );
}

/** The numbers on the image. */
export function PinMarkers({
  pins,
  theme,
  locate,
}: {
  pins: readonly Pin[];
  theme: Theme;
  locate: (at: Point) => Point;
}) {
  return pins.map((pin, index) => {
    const { x, y } = locate(pin.at);
    return (
      <View key={pin.id} style={{ position: "absolute", left: x - MARKER_SIZE / 2, top: y - MARKER_SIZE / 2 }}>
        <Marker number={index + 1} theme={theme} />
      </View>
    );
  });
}

function TextButton({
  label,
  theme,
  primary = false,
  disabled = false,
  onPress,
}: {
  label: string;
  theme: Theme;
  primary?: boolean;
  disabled?: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={{
        paddingVertical: 6,
        paddingHorizontal: 12,
        borderRadius: 7,
        opacity: disabled ? 0.4 : 1,
        backgroundColor: primary ? theme.colors.accent : theme.colors.surface2,
      }}
    >
      <Text
        style={{
          fontSize: 12,
          fontWeight: "600",
          color: primary ? theme.colors.accentForeground : theme.colors.foreground,
        }}
      >
        {label}
      </Text>
    </Pressable>
  );
}

/** The list under the image: a note for every pin, and what to do with them. */
export function PinNotes({
  pins,
  theme,
  sendLabel,
  onChange,
  onSend,
}: {
  pins: readonly Pin[];
  theme: Theme;
  sendLabel: string;
  onChange: (pins: readonly Pin[]) => void;
  onSend: () => void;
}) {
  const setNote = (id: number, note: string) => onChange(pins.map((pin) => (pin.id === id ? { ...pin, note } : pin)));
  return (
    <View
      style={{
        maxHeight: "45%",
        gap: 8,
        padding: 10,
        borderTopWidth: 1,
        borderTopColor: theme.colors.border,
        backgroundColor: theme.colors.surface0,
      }}
    >
      {pins.length === 0 ? (
        <Text style={{ fontSize: 12, lineHeight: 17, color: theme.colors.foregroundMuted }}>
          Press a spot on the image to pin a note to it.
        </Text>
      ) : (
        <ScrollView
          style={{ flexGrow: 0, flexShrink: 1 }}
          // The padding leaves room for the focus ring, which the list would cut off.
          contentContainerStyle={{ gap: 6, padding: 3 }}
          keyboardShouldPersistTaps="handled"
        >
          {pins.map((pin, index) => (
            <View key={pin.id} style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
              <Marker number={index + 1} theme={theme} />
              <TextInput
                accessibilityLabel={`Note for pin ${index + 1}`}
                placeholder="What about this spot?"
                placeholderTextColor={theme.colors.foregroundMuted}
                autoFocus={pin.note === "" && index === pins.length - 1}
                value={pin.note}
                onChangeText={(note) => setNote(pin.id, note)}
                style={{
                  flex: 1,
                  minWidth: 0,
                  paddingVertical: 6,
                  paddingHorizontal: 9,
                  borderRadius: 7,
                  borderWidth: 1,
                  borderColor: theme.colors.border,
                  backgroundColor: theme.colors.surface1,
                  fontSize: 13,
                  color: theme.colors.foreground,
                }}
              />
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Remove pin ${index + 1}`}
                onPress={() => onChange(pins.filter((other) => other.id !== pin.id))}
                style={{ padding: 6 }}
              >
                <Icon name="X" size={14} color={theme.colors.foregroundMuted} />
              </Pressable>
            </View>
          ))}
        </ScrollView>
      )}
      {pins.length > 0 ? (
        <View style={{ flexDirection: "row", justifyContent: "flex-end", gap: 8 }}>
          <TextButton label="Clear" theme={theme} onPress={() => onChange([])} />
          <TextButton label={sendLabel} theme={theme} primary onPress={onSend} />
        </View>
      ) : null}
    </View>
  );
}
